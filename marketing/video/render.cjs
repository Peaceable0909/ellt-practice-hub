// Renders the promo video: every frame of video.html is drawn by headless Chromium, then ffmpeg joins them into an MP4.
//
//   node marketing/video/render.cjs                      the whole video  ->  marketing/video/out/elltpulse-promo-9x16.mp4
//   node marketing/video/render.cjs --cues               only work out when each sound happens  ->  out/cues.json  (instant)
//   node marketing/video/render.cjs --stills=1.2,4.5     only these moments (seconds), as pictures in out/stills/
//   node marketing/video/render.cjs --url=my.site.com    change the web address shown on the last screen
//   node marketing/video/render.cjs --from=8 --to=14     only render this part (for checking; the MP4 then has just that part)
//
// Sound: run `--cues` and then `python3 audio/build.py` first. If out/audio/mix-voice.wav and out/audio/mix-no-voice.wav exist,
// the video comes out twice, with the voice-over (elltpulse-promo-9x16.mp4) and without it (elltpulse-promo-9x16-no-voice.mp4,
// for recording your own voice). With no sound files the video is silent.
//
// Needs Node, ffmpeg and Playwright with Chromium (all there in the cloud session). No account, no network.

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
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 })
  const problems = []
  page.on('pageerror', e => problems.push('page error: ' + e.message))
  page.on('requestfailed', r => problems.push('failed to load: ' + r.url()))
  await page.goto(base + '/video.html')

  const url = arg('url')
  if (url) await page.evaluate(u => { document.getElementById('s6-url-text').textContent = u }, url)

  // Wait for the fonts and every picture, or the first frames would be wrong
  await page.evaluate(async () => {
    await Promise.all(['700 100px Fredoka', '700 40px Nunito', '800 40px Nunito', '900 40px Nunito'].map(f => document.fonts.load(f)))
    await document.fonts.ready
    await Promise.all([...document.images].map(i => i.decode().catch(() => {})))
  })
  const info = await page.evaluate(() => window.VIDEO)
  const duration = info.duration

  const stills = arg('stills')
  if (flag('cues')) {
    fs.mkdirSync(OUT, { recursive: true })
    const file = path.join(OUT, 'cues.json')
    fs.writeFileSync(file, JSON.stringify(info, null, 1))
    console.log(`${info.cues.length} cues for a ${duration} s video written to ${file}`)
  } else if (stills) {
    const dir = path.join(OUT, 'stills')
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    for (const s of stills.split(',').map(Number)) {
      await page.evaluate(t => window.seek(t), s)
      await page.screenshot({ path: path.join(dir, `t${s.toFixed(2).padStart(5, '0')}.png`) })
    }
    console.log('stills written to', dir)
  } else {
    const from = Number(arg('from') || 0), to = Number(arg('to') || duration)
    const dir = path.join(OUT, 'frames')
    fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true })
    const first = Math.round(from * FPS), last = Math.round(to * FPS)
    const started = Date.now()
    for (let f = first; f < last; f++) {
      await page.evaluate(t => window.seek(t), f / FPS)
      await page.screenshot({ path: path.join(dir, String(f - first).padStart(5, '0') + '.png') })
      if ((f - first) % 60 === 0) console.log(`frame ${f - first} of ${last - first}  (${((Date.now() - started) / 1000).toFixed(0)} s)`)
    }
    // The pictures first, once (the slow part) ...
    const picture = path.join(OUT, '.picture.mp4')
    execFileSync('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-framerate', String(FPS), '-i', path.join(dir, '%05d.png'),
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '17', '-profile:v', 'high', '-level', '4.1',
      '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
      '-an', picture,
    ])
    // ... then each sound track on top, without touching the pictures again
    const name = arg('name') || 'elltpulse-promo-9x16.mp4'
    const versions = [
      { file: name, audio: path.join(OUT, 'audio', 'mix-voice.wav') },
      { file: name.replace(/\.mp4$/, '') + '-no-voice.mp4', audio: path.join(OUT, 'audio', 'mix-no-voice.wav') },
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
