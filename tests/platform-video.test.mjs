// The "One platform. Many tests." video (marketing/video/platform.html) is not part of the website, but what it says is public, so the rules in
// marketing/video/README.md are checked here, the same ones as for the other videos (promo-video.test.mjs, story-ad.test.mjs, dream-video.test.mjs):
// the small print is on the last scene, nothing is claimed that the site does not say, no emojis, no exam board or company logos. On top of that:
// the video is exactly thirty-five seconds, the five scenes come in order, it says the words the script gives it, every picture exists, the voice
// lines and the word times match the recordings, and the sound builder knows every cue and music mark the page writes. The post text
// (platform-post-text.md) is held to the same rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const SMALL_PRINT = 'Independent study tool.'
const html = read('marketing/video/platform.html')
const sound = read('marketing/video/audio/platform_sound.py')
const postText = read('marketing/video/platform-post-text.md')
const scriptFile = JSON.parse(read('marketing/video/audio/script-platform.json'))
const script = scriptFile.lines
const manifest = JSON.parse(read('marketing/video/audio/vo-platform/manifest.json'))
const spoken = script.map(l => l.say).join(' ')

// The words a viewer can read in the markup: the page without its styles, scripts, comments and tags.
const visible = h => h
  .replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
// The page's scripts, without comments.
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1')
// Every piece of text written in quotes in those scripts (the test names, the chips, the captions), so words made by the page are checked too.
const literals = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map(m => m[1] ?? m[2] ?? m[3])
// ... but not the styles and numbers the scripts also write in quotes ('50%', 'translate(10px, 4px)'): only what reads as text.
const texts = literals.map(s => (s.includes('<') ? visible(s) : s).replace(/\$\{[^}]*\}/g, ' ')).filter(s => /[a-z]{3}/i.test(s) && !/[(){};:#=]/.test(s) && !/^[\d.\s%,-]+$/.test(s))
const everything = [visible(html), texts.join(' '), spoken].join(' ')

const BANNED = [
  /number\s*(one|1)\b/i, /\bno\.?\s?1\b/i, /#\s?1\b/, /\bbest\b/i, /guarantee/i, /\bofficial/i, /certified/i, /testimonial/i,
  /\d[\d,.]*\s*(students|learners|users|people|members)/i, /\b\d+\s*%/, /\bband\s*\d/i, /score of/i, /\bpass(ed)?\b/i,
]

test('platform.html: the last scene carries the small print, and nothing says "not affiliated"', () => {
  assert.ok(code.includes(`'${SMALL_PRINT}'`), 'the small print is missing')
  assert.ok(code.indexOf(`'${SMALL_PRINT}'`) > code.indexOf('const K5 ='), 'the small print must be inside the last scene')
  assert.equal(code.split(SMALL_PRINT).length - 1, 1, 'the small print is said once, as the short line on its own')
  assert.ok(!/not affiliated/i.test(everything), 'the "Not affiliated with ..." sentence is gone')
})

test('platform.html: says only what the site says, and the address on the last screen is the site\'s own', () => {
  for (const re of BANNED) assert.ok(!re.test(everything), `platform.html must not say ${re}`)
  assert.ok(/<div class="cta" id="cta">Visit <b>ELLTPULSE<\/b>\.com<\/div>/.test(html), 'the address is missing or is not ELLTPULSE.com')
  // the page holds no address at all
  assert.ok(!/https?:\/\//.test(code), 'no outside address in the page')
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(everything), 'no e-mail address in the video')
})

test('platform.html: says the words of the script', () => {
  const must = [
    // scene 1 and the bottom line of scene 4: the test names, as the script writes them
    /\bIELTS\b/i, /\bTOEFL\b/i, /\bPTE\b/i, /\bDUOLINGO\b/i, /\bCAMBRIDGE\b/i, /\bDET\b/i, /\bAnd more\b/i,
    // scene 2
    /Where do you start\?/i,
    // scene 3: the four skill cards
    /\bSpeaking\b/, /\bListening\b/, /\bReading\b/, /\bWriting\b/,
    // scene 5
    /\bYour English\./i, /\bYour next Level\./i, /\bPrepare\./, /\bPractise\./, /\bProgress\./, /\bELLTPULSE\b/,
  ]
  for (const re of must) assert.ok(re.test(everything), `the video must say ${re}`)
  // the five test names of scene 1 are flown in as plain text stickers, in the script's order
  const names = [...code.matchAll(/lines:\s*\[([^\]]+)\]/g)].map(m => [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).join(' '))
  assert.deepEqual(names.slice(0, 5), ['IELTS.', 'TOEFL.', 'PTE.', 'DUOLINGO ENGLISH TEST.', 'CAMBRIDGE ENGLISH.'])
  // and what is spoken is what the script (the owner's words) says
  assert.deepEqual(script.map(l => l.say), [
    'Different tests. Different goals. One important skill.',
    'But preparing for your English language test doesn\'t have to feel overwhelming.',
    'Meet ELLTPULSE. Your online destination for English language test preparation, practice and learning.',
    'Explore different test preparation options, sharpen your English skills and build the confidence to take your next step.',
    'Whatever your English language test, start your journey with ELLTPULSE.',
    'ELLTPULSE. Prepare. Practise. Progress.',
  ])
})

test('platform.html: no emojis, no exam board or company logos, and every picture exists', () => {
  assert.ok(!/\p{Extended_Pictographic}/u.test(everything), 'emoji found')
  assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji found in the page source')
  assert.ok(!/<svg[^>]*>[^]*?<text/i.test(visible(html)), 'words must be real text, not drawn')
  const files = [...new Set([...html.matchAll(/(?:assets|screens)\/[\w./-]+\.(?:webp|jpg|png)/g)].map(m => m[0]))]
  assert.ok(files.length >= 8, `found only ${files.length} picture files`)
  for (const f of files) {
    assert.ok(!/oxford|cambridge|ielts|toefl|pte|duolingo|whatsapp|facebook|instagram|tiktok|youtube/i.test(f), `a logo-like picture: ${f}`)
    assert.ok(existsSync(new URL('marketing/video/' + f, root)), `missing picture ${f}`)
  }
  // the four laptop screens, the three phone screens and the logo with its white edge
  for (const f of ['laptop-today', 'laptop-learn', 'laptop-practice', 'laptop-progress', 'lesson-q', 'lesson-right', 'daily-result']) assert.ok(files.includes(`screens/${f}.jpg`), `the page does not use screens/${f}.jpg`)
  assert.ok(files.includes('assets/platform/logo-sticker.webp'))
  assert.ok(existsSync(new URL('marketing/video/make-logo-sticker.py', root)), 'the script that draws the logo\'s white edge is kept')
})

test('platform.html: exactly thirty-five seconds, five scenes in order, and the page is driven only by the time', () => {
  const d = Number(/const DURATION = ([\d.]+)/.exec(code)?.[1])
  assert.equal(d, 35, `duration ${d}`)
  const T = Object.fromEntries([...(/const T = \{([^}]+)\}/.exec(code)[1]).matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
  assert.deepEqual(Object.keys(T), ['s2', 's3', 's4', 's5'], 'T lists the four scene changes')
  assert.deepEqual(Object.values(T), [5, 10, 19, 27], 'the scenes start at 5, 10, 19 and 27 seconds, as the script says')
  assert.ok(Object.values(T).every((t, i, a) => i === 0 || t > a[i - 1]) && Object.values(T).at(-1) < d, 'the scenes come in order and end inside the video')
  assert.ok(/window\.seek = t =>/.test(code) && /window\.VIDEO = \{ duration: DURATION, fps: FPS,/.test(code) && /\bFPS = 30\b/.test(code), 'the page is a function of the time, at 30 frames a second')
  assert.ok(!/requestAnimationFrame|setInterval|setTimeout|Date\.now|Math\.random/.test(code), 'nothing in the page may run on its own clock or at random')
})

function voTimes() {
  const body = /const VO = \{([^}]+)\}/.exec(code)[1]
  return Object.fromEntries([...body.matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
}

test('platform.html: every voice line is cued once, recorded, says what the script says, and fits before the next one', () => {
  const ids = script.map(l => l.id)
  assert.ok(/Object\.keys\(VO\)\.forEach\(k => cue\(VO\[k\], 'vo', \{ line: k \}\)\)/.test(code), 'every line in VO is cued once as a voice line')
  const VO = voTimes()
  assert.deepEqual(Object.keys(VO).sort(), [...ids].sort(), 'every line of the script is in VO, and nothing else')
  assert.equal(scriptFile.voice, 'af_heart')
  for (const l of script) {
    assert.ok(existsSync(new URL(`marketing/video/audio/vo-platform/${l.id}.wav`, root)), `no recording for ${l.id}`)
    assert.equal(manifest[l.id]?.say, l.say, `the recording of "${l.id}" is not of the words in the script: record it again`)
    assert.equal(manifest[l.id]?.text, l.text, `the recording of "${l.id}" was made from other words than the script has now: record it again`)
    assert.equal(manifest[l.id]?.voice, l.voice || scriptFile.voice, `the recording of "${l.id}" is in another voice than the script names`)
    assert.ok(!/\p{Extended_Pictographic}/u.test(l.say))
  }
  const d = Number(/const DURATION = ([\d.]+)/.exec(code)[1])
  const order = ids.slice().sort((a, b) => VO[a] - VO[b])
  assert.deepEqual(order, ids, 'the lines are in story order')
  order.forEach((id, i) => {
    const end = VO[id] + manifest[id].seconds
    const next = i + 1 < order.length ? VO[order[i + 1]] : d
    assert.ok(end <= next + 1e-9, `"${id}" runs into the next line (ends ${end.toFixed(2)} s, next starts ${next} s)`)
  })
  // each line starts in the scene the script gives it (the last line ends before the video does)
  const T = Object.fromEntries([...(/const T = \{([^}]+)\}/.exec(code)[1]).matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
  assert.ok(VO.hook < T.s2 && VO.overwhelm >= T.s2 && VO.overwhelm < T.s3 && VO.meet >= T.s3 && VO.meet < T.s4 && VO.explore >= T.s4 && VO.explore < T.s5 && VO.start >= T.s5 - 1 && VO.tag > VO.start, 'each voice line starts in its own scene ("Whatever your English language test," starts in the last second before scene 5, so the boom lands in the pause after "test")')
})

test('platform.html: the words the pictures are timed to are said at those moments', () => {
  const VO = voTimes()
  const body = /const WORD = \{([\s\S]*?)\n\}/.exec(code)[1]
  const words = [...body.matchAll(/(\w+):\s*VO\.(\w+)(?: \+ ([\d.]+))?/g)]
  assert.ok(words.length >= 8, `found only ${words.length} word times`)
  const alias = { practise: 'practice' }          // written "Practise", said "practice" by the recording
  const norm = w => w.replace(/[^a-z]/gi, '').toLowerCase()
  let checked = 0
  for (const [, name, line, offset = '0'] of words) {
    assert.ok(VO[line] !== undefined, `${name}: no line called ${line}`)
    const want = name in alias ? alias[name] : name.replace(/\d+$/, '')
    const hit = manifest[line].words.find(x => norm(x.w) === want.replace(/[^a-z]/g, '') && Math.abs(x.start - Number(offset)) < 0.011)
    assert.ok(hit, `"${name}" is not said ${offset} s into "${line}" (the recording has: ${manifest[line].words.map(x => `${x.w}@${x.start}`).join(' ')})`)
    checked++
  }
  assert.ok(checked >= 8)
  // the name is spelled out as letters and then said as "pulse" in three lines: the recordings have it
  for (const id of ['meet', 'start', 'tag']) assert.ok(manifest[id].words.some(x => norm(x.w) === 'pulse'), `"${id}" does not say pulse`)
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

test('platform.html: the sound builder knows every cue the page writes, and the music marks it reads', () => {
  const kinds = cueKinds(code)
  assert.ok(kinds.size >= 20, `found only ${kinds.size} kinds of cue`)
  const known = new Set()
  for (const name of ['HITS', 'SMALL', 'SILENT']) {
    const set = new RegExp(`^${name} = \\{([^}]*)\\}`, 'm').exec(sound)
    assert.ok(set, `${name} is missing from platform_sound.py`)
    for (const k of set[1].matchAll(/"(\w+)"/g)) known.add(k[1])
  }
  for (const k of kinds) assert.ok(known.has(k), `no sound for the "${k}" cue`)
  // a kind that makes a sound must be handled where the sounds are made
  const silent = new Set([...(/^SILENT = \{([^}]*)\}/m.exec(sound)[1]).matchAll(/"(\w+)"/g)].map(m => m[1]))
  const body = sound.slice(sound.indexOf('def render_sfx'), sound.indexOf('# ── the music'))
  for (const k of known) if (!silent.has(k)) assert.ok(body.includes(`"${k}"`), `render_sfx does not play the "${k}" cue`)
  // the music follows the marks the page writes
  const marks = [...code.matchAll(/'mark', \{ name: '(\w+)' \}/g)].map(m => m[1]).sort()
  const read_ = [...(/^MARKS = \(([^)]*)\)/m.exec(sound)[1]).matchAll(/"(\w+)"/g)].map(m => m[1]).sort()
  assert.deepEqual(marks, read_, 'the marks the page writes and the marks platform_sound.py reads (MARKS) must be the same')
  // the sound module must not be called platform.py: Python already has a module of that name, and the builders put this folder first
  assert.ok(!existsSync(new URL('marketing/video/audio/platform.py', root)), 'audio/platform.py would hide Python\'s own platform module')
  assert.ok(existsSync(new URL('marketing/video/audio/build_platform.py', root)))
})

test('the post text: plain, true, and every caption ends with the small print', () => {
  assert.ok(!/\p{Extended_Pictographic}/u.test(postText), 'emoji found')
  assert.ok(!/affiliated/i.test(postText))
  const block = name => new RegExp(`\\*\\*${name}[^*]*\\*\\*[^\\n]*\\n\\n([\\s\\S]*?)(?=\\n\\*\\*|$)`).exec(postText)?.[1].trim()
  const short = block('Short caption'), long = block('Longer caption'), comment = block('First comment'), tags = block('Hashtags')
  for (const [name, t] of [['short caption', short], ['longer caption', long], ['first comment', comment], ['hashtags', tags]]) assert.ok(t, `${name} is missing`)
  for (const re of BANNED) for (const t of [short, long, comment, tags]) assert.ok(!re.test(t), `the post text must not say ${re}`)
  assert.ok(short.endsWith(SMALL_PRINT) && long.endsWith(SMALL_PRINT), 'the captions end with the small print')
  assert.ok(/elltpulse\.com/.test(short) && /elltpulse\.com\/play/.test(long), 'the captions carry the real address')
  assert.ok(/about two minutes/.test(long) && /no account needed/.test(long), 'the Daily 5 line says what the app says')
  const play = read('src/components/game/Play.jsx')
  assert.match(play, /about two minutes/i)
  assert.match(play, /do not need an account/i)
  assert.ok(tags.split(/\s+/).every(h => /^#[A-Za-z0-9]+$/.test(h)) && tags.split(/\s+/).length <= 5, 'three to five plain hashtags')
  assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(postText), 'no e-mail address in the post text')
})

test('the README describes the video and how to make it', () => {
  const readme = read('marketing/video/README.md')
  assert.ok(readme.includes('## The "One platform" video (`platform.html`)'))
  for (const s of ['build_platform.py', 'platform_sound.py', 'render.cjs --page=platform.html', 'make-logo-sticker.py', 'capture-laptop.cjs', 'platform-post-text.md', 'tests/platform-video.test.mjs']) assert.ok(readme.includes(s), `the README does not mention ${s}`)
})
