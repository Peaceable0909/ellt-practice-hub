// Renders a video: every frame of a page (video.html, or the moving-text one, kinetic.html) is drawn by headless Chromium, then ffmpeg joins them into an MP4.
//
//   node marketing/video/render.cjs                      the whole video  ->  marketing/video/out/elltpulse-promo-9x16.mp4
//   node marketing/video/render.cjs --cues               only work out when each sound happens  ->  out/cues.json  (instant)
//   node marketing/video/render.cjs --stills=1.2,4.5     only these moments (seconds), as pictures in out/stills/
//   node marketing/video/render.cjs --url=my.site.com    change the web address shown on the last screen
//   node marketing/video/render.cjs --from=8 --to=14     only render this part (for checking; the MP4 then has just that part)
//   node marketing/video/render.cjs --page=kinetic.html  the moving-text video instead (files get "-kinetic" in their names:
//                                                        out/cues-kinetic.json, out/audio/mix-voice-kinetic.wav, out/elltpulse-kinetic-9x16.mp4)
//
// Motion blur: a page can list the moments when things move fast (window.VIDEO.motion). Inside those moments each frame is drawn
// several times, a little apart in time, and the pictures are blended, which is how a camera blurs a fast move. --blur=0 turns it off,
// --blur=N sets how many pictures (default 10), --shutter=1 how much of a frame the shutter stays open (1 = the whole frame).
// --jobs=N draws N frames at the same time (default 3; the computer has to have the cores for it).
//
// Sound: run `--cues` and then `python3 audio/build.py` (or build_kinetic.py) first. If the mix files exist, the video comes out twice,
// with the voice-over and without it (-no-voice, for recording your own voice). With no sound files the video is silent.
//
// Needs Node, ffmpeg and Playwright with Chromium (all there in the cloud session), and Python with numpy and Pillow for the motion blur. No account, no network.

const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')
const { execFileSync } = require('child_process')

const root = __dirname
const arg = name => { const a = process.argv.find(x => x.startsWith('--' + name + '=')); return a ? a.slice(name.length + 3) : null }
const flag = name => process.argv.includes('--' + name)
const FPS = 30
const OUT = path.join(root, 'out')
const PAGE = arg('page') || 'video.html'
const KEY = path.basename(PAGE, '.html')
const TAG = KEY === 'video' ? '' : '-' + KEY            // the extra bit in the names of this page's files
const BLUR_N = Number(arg('blur') == null ? 10 : arg('blur'))
const SHUTTER = Number(arg('shutter') || 1)
const JOBS = Math.max(1, Number(arg('jobs') || 3))
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }

;(async () => {
  // A tiny local web server, so fonts and pictures load the way they do on a real site
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`

  const browser = await chromium.launch()
  const problems = []
  const url = arg('url')
  const openPage = async () => {
    const pg = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
    pg.on('pageerror', e => problems.push('page error: ' + e.message))
    pg.on('requestfailed', r => problems.push('failed to load: ' + r.url()))
    await pg.goto(base + '/' + PAGE)
    if (url) await pg.evaluate(u => { document.getElementById('s6-url-text').textContent = u }, url)
    // Wait for the fonts and every picture, or the first frames would be wrong
    await pg.evaluate(async () => {
      await Promise.all(['700 100px Fredoka', '700 40px Nunito', '800 40px Nunito', '900 40px Nunito'].map(f => document.fonts.load(f)))
      await document.fonts.ready
      await Promise.all([...document.images].map(i => i.decode().catch(() => {})))
      if (window.ready) await window.ready   // pages that measure their text once the fonts are in
      window.seek(0)
    })
    return pg
  }
  const page = await openPage()
  const info = await page.evaluate(() => window.VIDEO)
  const duration = info.duration

  const stills = arg('stills')
  if (flag('cues')) {
    fs.mkdirSync(OUT, { recursive: true })
    const file = path.join(OUT, `cues${TAG}.json`)
    fs.writeFileSync(file, JSON.stringify(info, null, 1))
    console.log(`${info.cues.length} cues for a ${duration} s video written to ${file}`)
  } else if (stills) {
    const dir = path.join(OUT, 'stills' + TAG)
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    for (const s of stills.split(',').map(Number)) {
      await page.evaluate(t => window.seek(t), s)
      await page.screenshot({ path: path.join(dir, `t${s.toFixed(2).padStart(5, '0')}.png`) })
    }
    console.log('stills written to', dir)
  } else {
    const from = Number(arg('from') || 0), to = Number(arg('to') || duration)
    const dir = path.join(OUT, 'frames' + TAG), sub = path.join(OUT, 'sub' + TAG)
    for (const d of [dir, sub]) { fs.rmSync(d, { recursive: true, force: true }); fs.mkdirSync(d, { recursive: true }) }
    const first = Math.round(from * FPS), last = Math.round(to * FPS)
    const started = Date.now()
    // How many pictures each frame needs: one, or several (a little apart in time) when something moves fast
    const motion = info.motion || []
    const samplesFor = f => {
      if (BLUR_N <= 1) return 1
      const t = f / FPS
      let n = 1
      for (const w of motion) if (t >= w[0] - 0.5 / FPS && t <= w[1] + 0.5 / FPS) n = Math.max(n, w[2] || BLUR_N)
      return n
    }
    const pad = x => String(x).padStart(5, '0')
    const blends = []   // [output file, [sub pictures]]
    const pages = [page]
    for (let i = 1; i < JOBS; i++) pages.push(await openPage())
    let next = first, done = 0
    await Promise.all(pages.map(async pg => {
      for (;;) {
        const f = next++
        if (f >= last) return
        const n = samplesFor(f), out = path.join(dir, pad(f - first) + '.png')
        if (n === 1) {
          await pg.evaluate(t => window.seek(t), f / FPS)
          await pg.screenshot({ path: out })
        } else {
          const files = []
          for (let k = 0; k < n; k++) {
            const file = path.join(sub, `${pad(f - first)}-${String(k).padStart(2, '0')}.jpg`)
            await pg.evaluate(t => window.seek(t), f / FPS + ((k + 0.5) / n - 0.5) * SHUTTER / FPS)
            await pg.screenshot({ path: file, type: 'jpeg', quality: 97 })
            files.push(file)
          }
          blends.push([out, files])
        }
        if (++done % 60 === 0) console.log(`frame ${done} of ${last - first}  (${((Date.now() - started) / 1000).toFixed(0)} s)`)
      }
    }))
    if (blends.length) {
      console.log(`blending ${blends.length} frames with motion blur ...`)
      const job = path.join(OUT, 'blend-jobs.json')
      fs.writeFileSync(job, JSON.stringify(blends))
      execFileSync('python3', [path.join(root, 'blend-frames.py'), job], { stdio: 'inherit' })
      fs.rmSync(job, { force: true })
    }
    fs.rmSync(sub, { recursive: true, force: true })
    // The pictures first, once (the slow part) ...
    const picture = path.join(OUT, `.picture${TAG}.mp4`)
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-framerate', String(FPS), '-i', path.join(dir, '%05d.png'),
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-level', '4.1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-an', picture,
    ])
    // ... then each sound track on top, without touching the pictures again
    const name = arg('name') || (KEY === 'video' ? 'elltpulse-promo-9x16.mp4' : `elltpulse-${KEY}-9x16.mp4`)
    const versions = [
      { file: name, audio: path.join(OUT, 'audio', `mix-voice${TAG}.wav`) },
      { file: name.replace(/\.mp4$/, '') + '-no-voice.mp4', audio: path.join(OUT, 'audio', `mix-no-voice${TAG}.wav`) },
    ]
    let any = false
    for (const v of versions) {
      if (!fs.existsSync(v.audio)) continue
      any = true
      const file = path.join(OUT, v.file)
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', picture,
        '-ss', String(from), '-t', String(to - from), '-i', v.audio,
        '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2',
        '-shortest', '-movflags', '+faststart', file,
      ])
      console.log('video written to', file, `(${(fs.statSync(file).size / 1e6).toFixed(1)} MB)`)
    }
    if (!any) {
      const file = path.join(OUT, name)
      execFileSync('ffmpeg', [
        '-y', '-loglevel', 'error', '-i', picture,
        '-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=48000',
        '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '96k', '-shortest', '-movflags', '+faststart', file,
      ])
      console.log('video written to', file, `(${(fs.statSync(file).size / 1e6).toFixed(1)} MB) with no sound (see audio/README in the folder README)`)
    }
    fs.rmSync(picture, { force: true })
  }

  if (problems.length) console.log('PROBLEMS:\n' + problems.join('\n'))
  await browser.close()
  server.close()
})().catch(e => { console.error('FAILED', e); process.exit(1) })
