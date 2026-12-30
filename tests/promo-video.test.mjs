// The promo videos (marketing/video) are not part of the website, but what they say is public, so the rules in marketing/video/README.md are
// checked here: the small print is on the last screen, nothing is claimed that the site does not say (no scores, "number one",
// testimonials or student counts), no emojis, no exam board's logo, under 30 seconds (WhatsApp Status cuts longer ones), and the moving-text
// video's claims still match what the Daily 5 page says.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
// Just this short line: the owner chose to drop the "Not affiliated with ..." sentence from the videos and the Facebook posts.
const SMALL_PRINT = 'Independent study tool.'
const PAGES = { 'video.html': read('marketing/video/video.html'), 'kinetic.html': read('marketing/video/kinetic.html') }
const voice = JSON.parse(read('marketing/video/audio/script.json')).lines

// The words a viewer can read: the page without its styles, scripts, comments and tags.
const visible = html => html
  .replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&ldquo;|&rdquo;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
const spoken = voice.map(l => l.say).join(' ')

for (const [name, html] of Object.entries(PAGES)) {
  test(`${name}: the last screen carries the small print`, () => {
    const at = html.indexOf(SMALL_PRINT)
    assert.ok(at > 0, 'the small print is missing')
    assert.ok(at > html.lastIndexOf('<section'), 'the small print must be inside the last scene')
    assert.match(html, />Independent study tool\.<\/div>/, 'the small print is the short line on its own')
    assert.ok(!/not affiliated/i.test(visible(html)), 'the "Not affiliated with ..." sentence is gone')
  })

  test(`${name}: says only what the site says`, () => {
    const words = visible(html) + ' ' + spoken
    const banned = [
      /number\s*(one|1)\b/i, /\bno\.?\s?1\b/i, /#\s?1\b/, /\bbest\b/i, /guarantee/i, /\bofficial/i, /certified/i, /testimonial/i,
      /\d[\d,.]*\s*(students|learners|users|people|members)/i, /\b\d+\s*%/, /\bband\s*\d/i, /score of/i, /\bpass(ed)?\b/i,
    ]
    for (const re of banned) assert.ok(!re.test(words), `${name} must not say ${re}`)
  })

  test(`${name}: no emojis and no exam board or company logos`, () => {
    assert.ok(!/\p{Extended_Pictographic}/u.test(visible(html) + spoken), 'emoji found')
    const srcs = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1])
    for (const s of srcs) assert.ok(!/oxford|cambridge|ielts|duolingo|whatsapp|facebook/i.test(s), `a logo-like picture: ${s}`)
    assert.ok(srcs.length > 0)
  })

  test(`${name}: stays under 30 seconds`, () => {
    const d = Number(/const DURATION = ([\d.]+)/.exec(html)?.[1])
    assert.ok(d > 20 && d < 30, `duration ${d}`)
  })
}

test('the Facebook pack: post 1 ends with the same short small print as the videos, and no post says "not affiliated"', () => {
  const posts = createRequire(import.meta.url)('../marketing/social/posts.cjs')
  assert.equal(posts.length, 10)
  assert.ok(posts[0].caption.endsWith(SMALL_PRINT), 'post 1 must end with the small print')
  for (const p of posts) assert.ok(!/affiliated/i.test(p.caption + ' ' + (p.firstComment || '')), `post ${p.n} says "not affiliated"`)
  assert.ok(!/affiliated/i.test(read('marketing/social/README.md')), 'the pack notes still say "not affiliated"')
})

test('kinetic.html: every scene starts on the beat of the music (120 a minute)', () => {
  const T = /const T = \{([^}]+)\}/.exec(PAGES['kinetic.html'])[1]
  const times = [...T.matchAll(/s\d:\s*([\d.]+)/g)].map(m => Number(m[1]))
  assert.equal(times.length, 6)
  for (const t of times) assert.equal((t * 2) % 1, 0, `scene start ${t} is not a multiple of 0.5 s`)
})

test('kinetic.html: its stickers and share message match the Daily 5 page and the real share text', () => {
  const html = PAGES['kinetic.html']
  const play = read('src/components/game/Play.jsx')
  assert.match(play, /about two minutes/i)
  assert.match(play, /do not need an account/i)
  for (const sticker of ['5 questions', 'About 2 minutes', 'No account']) assert.ok(html.includes(`>${sticker}</div>`), sticker)
  const share = read('src/lib/daily5Days.js')
  assert.match(share, /`ELLTPulse Daily 5 · \$\{prettyDate\(dateKey\)\}`/)
  assert.match(html, /ELLTPulse Daily 5 &middot; \d{1,2} [A-Z][a-z]{2}</)
  assert.ok(html.includes('elltpulse.com/play'))
})

test('kinetic.html: the voice lines it cues all exist, and the sound builder knows every cue it writes', () => {
  const html = PAGES['kinetic.html']
  const lines = new Set(voice.map(l => l.id))
  for (const m of html.matchAll(/'vo', \{ line: '(\w+)'/g)) assert.ok(lines.has(m[1]), `voice line ${m[1]}`)
  const known = new Set([...read('marketing/video/audio/kinetic.py').matchAll(/"(\w+)"/g)].map(m => m[1]))
  const sfx = read('marketing/video/audio/sfx.py')
  for (const m of sfx.matchAll(/^\s+"(\w+)": lambda/gm)) known.add(m[1])
  const ignored = new Set(['start', 'vo', 'end'])   // cues that make no sound of their own
  const kinds = new Set([...html.matchAll(/cue\([^,]+, '(\w+)'/g)].map(m => m[1]))
  for (const k of kinds) assert.ok(ignored.has(k) || known.has(k), `no sound for the "${k}" cue`)
})
