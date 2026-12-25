// Makes the Facebook pictures and the readable post list from posts.cjs.
//
//   node marketing/social/render.cjs
//
// Writes to marketing/social/out/ (not kept in git):
//   post-02.png ... post-10.png   the picture for each post (1080 x 1350)
//   cover.png                     the Page cover picture (1640 x 624)
//   sheet.png                     all the post pictures on one page, to check them at a glance
//   posts.md                      every post in order: day, picture, link and the words to paste
//
// Needs Node and Playwright with Chromium (all there in the cloud session), and `npm i` once in marketing/video for the font files.

const http = require('http')
const fs = require('fs')
const path = require('path')
const { chromium } = require('playwright')
const posts = require('./posts.cjs')

const root = path.resolve(__dirname, '..') // marketing/
const OUT = path.join(__dirname, 'out')
const MIME = { '.html': 'text/html', '.json': 'application/json', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2' }
const pad = n => String(n).padStart(2, '0')

;(async () => {
  fs.mkdirSync(OUT, { recursive: true })

  // A tiny local web server, so fonts and pictures load the way they do on a real site
  const server = http.createServer((req, res) => {
    const file = path.join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname))
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end() }
    res.writeHead(200, { 'content-type': MIME[path.extname(file)] || 'application/octet-stream' })
    fs.createReadStream(file).pipe(res)
  })
  await new Promise(r => server.listen(0, '127.0.0.1', r))
  const base = `http://127.0.0.1:${server.address().port}`

  const browser = await chromium.launch()
  const problems = []
  const open = async (width, height) => {
    const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    page.on('pageerror', e => problems.push('page error: ' + e.message))
    page.on('requestfailed', r => problems.push('failed to load: ' + r.url()))
    await page.goto(base + '/social/card.html')
    return page
  }

  // The post pictures
  const card = await open(1080, 1350)
  for (const post of posts.filter(p => p.card)) {
    await card.evaluate(c => window.setCard(c), post.card)
    await card.evaluate(() => document.fonts.ready)
    await card.locator('#card').screenshot({ path: path.join(OUT, `post-${pad(post.n)}.png`) })
  }

  // The Page cover
  const cover = await open(1640, 624)
  await cover.evaluate(() => window.setCover())
  await cover.evaluate(() => document.fonts.ready)
  await cover.locator('#cover').screenshot({ path: path.join(OUT, 'cover.png') })

  // One sheet with every post picture, to look at them together
  const withCards = posts.filter(p => p.card)
  fs.writeFileSync(path.join(OUT, 'sheet.html'),
    `<!doctype html><meta charset="utf-8"><body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(3,520px);gap:24px;padding:24px;width:1632px">` +
    withCards.map(p => `<img src="post-${pad(p.n)}.png" style="width:520px;height:650px;display:block">`).join('') + `</body>`)
  const sheet = await browser.newPage({ viewport: { width: 1632, height: 800 }, deviceScaleFactor: 1 })
  await sheet.goto(base + '/social/out/sheet.html')
  await sheet.evaluate(() => Promise.all([...document.images].map(i => i.decode())))
  await sheet.screenshot({ path: path.join(OUT, 'sheet.png'), fullPage: true })

  // The readable list
  const md = ['# ELLTPulse on Facebook: the ten posts', '',
    'One post a day, in the evening. Paste the words as they are, attach the picture, and keep the link in the text.', ''].concat(
    posts.map(p => [
      `## Post ${p.n}: ${p.name} (day ${p.day})`, '',
      p.video ? 'Picture: the promo video, `marketing/video/out/elltpulse-promo-9x16.mp4` (29 seconds, upright).' : `Picture: \`post-${pad(p.n)}.png\``,
      `Link: ${p.link}`, '', '```', p.caption + '\n\n' + p.tags.join(' '), '```',
      ...(p.firstComment ? ['', 'First comment, posted a few hours later:', '', '```', p.firstComment, '```'] : []), '',
    ].join('\n'))).join('\n')
  fs.writeFileSync(path.join(OUT, 'posts.md'), md + '\n')

  await browser.close()
  server.close()
  if (problems.length) { console.error(problems.join('\n')); process.exit(1) }
  console.log('wrote', fs.readdirSync(OUT).sort().join(', '))
})().catch(e => { console.error(e); process.exit(1) })
