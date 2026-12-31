// The story ad (marketing/video/story.html) is not part of the website, but what it says is public, so the rules in marketing/video/README.md are
// checked here, the same ones as for the other two videos (promo-video.test.mjs): the small print is on the last scene, nothing is claimed that the
// site does not say, no emojis, no exam board or company logos. On top of that: the picture stays white, the video is short enough for a Story, the
// words on screen are the words of the voice, the buddy's outfits are the app's real level rewards, the voice lines and the word times match the
// recordings, and the sound builder knows every cue the page writes. The ad text for Meta Ads Manager (story-ad-text.md) is held to the same rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { GEARS } from '../src/lib/avatar.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const SMALL_PRINT = 'Independent study tool.'
const html = read('marketing/video/story.html')
const sound = read('marketing/video/audio/story.py')
const adText = read('marketing/video/story-ad-text.md')
const script = JSON.parse(read('marketing/video/audio/script-story.json')).lines
const manifest = JSON.parse(read('marketing/video/audio/vo-story/manifest.json'))
const spoken = script.map(l => l.say).join(' ')

// The words a viewer can read in the markup: the page without its styles, scripts, comments and tags.
const visible = h => h
  .replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
// The page's scripts, without comments.
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1')
// Every piece of text written in quotes in those scripts (the exam names on the chips, "TEST DAY", "LEVEL 1" ...), so words made by the page are checked too.
const literals = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map(m => m[1] ?? m[2] ?? m[3])
// ... but not the styles and numbers the scripts also write in quotes ('50%', 'translate(10px, 4px)'): only what reads as text.
const texts = literals.map(s => (s.includes('<') ? visible(s) : s).replace(/\$\{[^}]*\}/g, ' ')).filter(s => /[a-z]{3}/i.test(s) && !/[(){};:#=]/.test(s) && !/^[\d.\s%,-]+$/.test(s))
const everything = [visible(html), texts.join(' '), spoken].join(' ')

const BANNED = [
  /number\s*(one|1)\b/i, /\bno\.?\s?1\b/i, /#\s?1\b/, /\bbest\b/i, /guarantee/i, /\bofficial/i, /certified/i, /testimonial/i,
  /\d[\d,.]*\s*(students|learners|users|people|members)/i, /\b\d+\s*%/, /\bband\s*\d/i, /score of/i, /\bpass(ed)?\b/i,
]

test('story.html: the last scene carries the small print, and nothing says "not affiliated"', () => {
  const at = html.indexOf(SMALL_PRINT)
  assert.ok(at > 0, 'the small print is missing')
  assert.ok(at > html.lastIndexOf('<section'), 'the small print must be inside the last scene')
  assert.match(html, />Independent study tool\.<\/div>/, 'the small print is the short line on its own')
  assert.ok(!/not affiliated/i.test(everything), 'the "Not affiliated with ..." sentence is gone')
})

test('story.html: says only what the site says', () => {
  for (const re of BANNED) assert.ok(!re.test(everything), `story.html must not say ${re}`)
})

test('story.html: no emojis, and no exam board or company logos', () => {
  assert.ok(!/\p{Extended_Pictographic}/u.test(everything), 'emoji found')
  const srcs = [...html.matchAll(/<img[^>]+src="([^"]+)"/g)].map(m => m[1])
  assert.ok(srcs.length > 0)
  for (const s of srcs) {
    assert.ok(!/oxford|cambridge|ielts|toefl|pte|duolingo|whatsapp|facebook|instagram/i.test(s), `a logo-like picture: ${s}`)
    assert.ok(existsSync(new URL('marketing/video/' + s, root)), `missing picture ${s}`)
  }
  assert.ok(!/<svg[^>]*>[^]*?<text/i.test(visible(html)), 'words must be real text, not drawn')
})

test('story.html: the picture is white, as asked', () => {
  assert.match(html, /html, body \{[^}]*background: #fff;/)
  assert.match(html, /#stage \{[^}]*background: #fff;/)
})

test('story.html: short enough for a Story, and every scene starts on the beat of the music (120 a minute)', () => {
  const d = Number(/const DURATION = ([\d.]+)/.exec(html)?.[1])
  assert.ok(d >= 10 && d <= 20, `duration ${d}`)
  assert.equal((d * 2) % 1, 0, 'the video ends on a beat')
  const T = /const T = \{([^}]+)\}/.exec(html)[1]
  const times = [...T.matchAll(/s\d:\s*([\d.]+)/g)].map(m => Number(m[1]))
  assert.equal(times.length, 4)
  for (const t of times) assert.equal((t * 2) % 1, 0, `scene start ${t} is not a multiple of 0.5 s`)
  assert.ok(times.every((t, i) => i === 0 || t > times[i - 1]) && times.at(-1) < d)
})

test('story.html: the important words and pictures stay inside the safe area (270 to 1250 px from the top)', () => {
  const sections = [...html.matchAll(/<section[\s\S]*?<\/section>/g)].map(m => m[0])
  assert.equal(sections.length, 4)
  const tops = sections.flatMap(s => [...s.matchAll(/style="[^"]*\btop:\s*(\d+)px/g)].map(m => Number(m[1])))
  assert.ok(tops.length >= 10)
  for (const t of tops) assert.ok(t >= 260 && t <= 1250, `an element at top ${t}px is outside the safe area`)
})

test('story.html: the first thing on screen is the hook', () => {
  const VO = voTimes()
  assert.ok(VO.hook < 0.5, 'the voice must start at once')
  assert.match(html, /<div id="h1"[^>]*>Your English test<br>is in <span[^>]*>30 days\.<\/span>/)
  assert.equal(script[0].id, 'hook')
  assert.equal(script[0].say, 'Your English test is in thirty days.')
})

test('story.html: the claims match the app: Daily 5, no account, the real link, the real level rewards', () => {
  const play = read('src/components/game/Play.jsx')
  assert.match(play, /about two minutes/i)
  assert.match(play, /do not need an account/i)
  assert.ok(html.includes('Try today\'s Daily 5. About 2 minutes.'))
  assert.ok(html.includes('elltpulse.com/play'))
  assert.ok(existsSync(new URL('src/components/game/Play.jsx', root)))
  // the buddy gets, at level 1, 2, 3 and 4, what the app gives at those levels
  const outfits = [...(/const OUTFITS = \[([^\]]+)\]/.exec(html)[1]).matchAll(/'(\w+)'/g)].map(m => m[1])
  assert.equal(outfits.length, 4)
  assert.equal(outfits[0], 'none')
  outfits.slice(1).forEach((id, i) => assert.equal(GEARS.find(g => g.id === id)?.level, i + 2, `${id} is not a level ${i + 2} reward in the app`))
  const levels = [...(/const LV = \[([^\]]+)\]/.exec(html)[1]).matchAll(/T\.s3|[\d.]+/g)]
  assert.equal(levels.length, 4)
  assert.ok(/window\.BUDDIES/.test(read('marketing/video/buddies.js')) && ['none', 'explorer', 'gradcap', 'cape'].every(k => new RegExp(`"${k}":`).test(read('marketing/video/buddies.js'))))
})

function voTimes() {
  const body = /const VO = \{([^}]+)\}/.exec(html)[1]
  return Object.fromEntries([...body.matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
}

test('story.html: every voice line is cued once, recorded, says what the script says, and fits before the next one', () => {
  const ids = script.map(l => l.id)
  const cued = [...html.matchAll(/'vo', \{ line: '(\w+)'/g)].map(m => m[1])
  assert.deepEqual([...cued].sort(), [...ids].sort(), 'every line of the script is cued once, and nothing else')
  const VO = voTimes()
  assert.deepEqual(Object.keys(VO).sort(), [...ids].sort())
  for (const l of script) {
    assert.ok(existsSync(new URL(`marketing/video/audio/vo-story/${l.id}.wav`, root)), `no recording for ${l.id}`)
    assert.equal(manifest[l.id]?.say, l.say, `the recording of "${l.id}" is not of the words in the script: record it again`)
    assert.ok(!/\p{Extended_Pictographic}/u.test(l.say))
  }
  const d = Number(/const DURATION = ([\d.]+)/.exec(html)[1])
  const order = ids.slice().sort((a, b) => VO[a] - VO[b])
  assert.deepEqual(order, ids, 'the lines are in story order')
  order.forEach((id, i) => {
    const end = VO[id] + manifest[id].seconds
    const next = i + 1 < order.length ? VO[order[i + 1]] : d
    assert.ok(end <= next + 1e-9, `"${id}" runs into the next line (ends ${end.toFixed(2)} s, next starts ${next} s)`)
  })
})

test('story.html: the words the pictures are timed to are said at those moments', () => {
  const VO = voTimes()
  const body = /const WORD = \{([^\n]+)\}/.exec(html)[1]
  const words = [...body.matchAll(/(\w+):\s*VO\.(\w+) \+ ([\d.]+)/g)]
  assert.ok(words.length >= 8)
  const spelled = { thirty: '30' }
  for (const [, name, line, offset] of words) {
    const w = manifest[line].words.find(x => x.w.replace(/\W/g, '').toLowerCase() === (spelled[name] || name))
    assert.ok(w, `"${name}" is not in the recording of "${line}"`)
    assert.ok(Math.abs(w.start - Number(offset)) < 0.011, `"${name}" is said at ${w.start} s in "${line}", but the page uses ${offset}`)
    assert.ok(VO[line] !== undefined)
  }
  // the name is spelled out on the screen as the voice spells it
  assert.equal(script.find(l => l.id === 'brand').say, 'ELLTPulse.')
})

// every word a cue call names as its kind, found by reading each cue(...) call's second argument
function cueKinds(src) {
  const kinds = new Set()
  for (const m of src.matchAll(/\bcue\(/g)) {
    let depth = 0, quote = null, arg = ''
    const args = []
    for (let i = m.index + m[0].length; i < src.length; i++) {
      const c = src[i]
      if (quote) { arg += c; if (c === '\\') arg += src[++i]; else if (c === quote) quote = null; continue }
      if (c === '\'' || c === '"' || c === '`') { quote = c; arg += c; continue }
      if ('([{'.includes(c)) depth++
      if (')]}'.includes(c)) { if (depth === 0) break; depth-- }
      if (c === ',' && depth === 0) { args.push(arg); arg = ''; continue }
      arg += c
    }
    args.push(arg)
    if (args.length >= 2) for (const s of args[1].matchAll(/'(\w+)'/g)) kinds.add(s[1])
  }
  return kinds
}

test('story.html: the sound builder knows every cue the page writes, and the music marks it reads', () => {
  const kinds = cueKinds(code)
  assert.ok(kinds.size >= 25, `found only ${kinds.size} kinds of cue`)
  const known = new Set()
  for (const name of ['HITS', 'SMALL', 'SILENT']) {
    const set = new RegExp(`^${name} = \\{([^}]*)\\}`, 'm').exec(sound)
    assert.ok(set, `${name} is missing from story.py`)
    for (const k of set[1].matchAll(/"(\w+)"/g)) known.add(k[1])
  }
  for (const k of kinds) assert.ok(known.has(k), `no sound for the "${k}" cue`)
  // a kind that makes a sound must be handled where the sounds are made
  const silent = new Set([...(/^SILENT = \{([^}]*)\}/m.exec(sound)[1]).matchAll(/"(\w+)"/g)].map(m => m[1]))
  const body = sound.slice(sound.indexOf('def render_sfx'), sound.indexOf('# ── the music'))
  for (const k of known) if (!silent.has(k)) assert.ok(body.includes(`"${k}"`), `render_sfx does not play the "${k}" cue`)
  // the music follows the marks the page writes
  const marks = [...code.matchAll(/'mark', \{ name: '(\w+)' \}/g)].map(m => m[1]).sort()
  const read_ = [...new Set([...sound.matchAll(/\bmk\["(\w+)"\]/g)].map(m => m[1]))].sort()
  assert.deepEqual(marks, read_, 'the marks the page writes and the marks story.py reads must be the same')
})

test('the ad text: plain, true, and ends with the small print', () => {
  assert.ok(!/\p{Extended_Pictographic}/u.test(adText), 'emoji found')
  assert.ok(!/affiliated/i.test(adText))
  const field = name => new RegExp(`\\*\\*${name}:\\*\\*\\s*(.+)`).exec(adText)?.[1].trim()
  const primary = /\*\*Primary text\*\*[^\n]*\n\n([\s\S]*?)\n\n\*\*Headline/.exec(adText)?.[1].trim()
  assert.ok(primary, 'primary text')
  // the words of the ad itself (the notes around them may name what is not allowed)
  const ad = [primary, field('Headline'), field('Shorter headline \\(if the first one is cut off\\)'), field('Description'), field('Button')].join(' ')
  for (const re of BANNED) assert.ok(!re.test(ad), `the ad text must not say ${re}`)
  assert.ok(primary.endsWith(SMALL_PRINT), 'the primary text ends with the small print')
  assert.ok(primary.split('\n')[0].length <= 125, 'the first line must fit before "See more"')
  assert.ok(primary.startsWith('Your English test is in 30 days.'), 'the ad text starts with the hook of the video')
  assert.equal(field('Headline'), 'Free practice for any English test')
  assert.ok(field('Shorter headline \\(if the first one is cut off\\)').length <= 27)
  assert.equal(field('Website address'), 'https://elltpulse.com/play')
  assert.equal(field('Button'), 'Learn more')
  assert.ok(field('Description').length <= 60)
})
