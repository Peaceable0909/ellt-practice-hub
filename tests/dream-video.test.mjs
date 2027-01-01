// The "One dream" video (marketing/video/dream.html) is not part of the website, but what it says is public, so the rules in marketing/video/README.md
// are checked here, the same ones as for the other videos (promo-video.test.mjs, story-ad.test.mjs): the small print is on the last scene, nothing is
// claimed that the site does not say, no emojis, no exam board or company logos. On top of that: the video is about fifty seconds, the scenes come in
// order, every picture the page uses exists (and is one of the poses the Blender script makes), the voice lines and the word times match the
// recordings, and the sound builder knows every cue and music mark the page writes. The post text (dream-post-text.md) is held to the same rules.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const SMALL_PRINT = 'Independent study tool.'
const html = read('marketing/video/dream.html')
const sound = read('marketing/video/audio/dream.py')
const postText = read('marketing/video/dream-post-text.md')
const blender = read('marketing/video/blender/chars.py')
const scriptFile = JSON.parse(read('marketing/video/audio/script-dream.json'))
const script = scriptFile.lines
const manifest = JSON.parse(read('marketing/video/audio/vo-dream/manifest.json'))
const spoken = script.map(l => l.say).join(' ')

// The words a viewer can read in the markup: the page without its styles, scripts, comments and tags.
const visible = h => h
  .replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ')
  .replace(/<[^>]+>/g, ' ').replace(/&middot;/g, '·').replace(/&amp;/g, '&').replace(/\s+/g, ' ')
// The page's scripts, without comments.
const code = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]).join('\n').replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/(^|\s)\/\/.*$/gm, '$1')
// Every piece of text written in quotes in those scripts (the chips, the captions, the cards), so words made by the page are checked too.
const literals = [...code.matchAll(/'((?:[^'\\\n]|\\.)*)'|"((?:[^"\\\n]|\\.)*)"|`((?:[^`\\]|\\.)*)`/g)].map(m => m[1] ?? m[2] ?? m[3])
// ... but not the styles and numbers the scripts also write in quotes ('50%', 'translate(10px, 4px)'): only what reads as text.
const texts = literals.map(s => (s.includes('<') ? visible(s) : s).replace(/\$\{[^}]*\}/g, ' ')).filter(s => /[a-z]{3}/i.test(s) && !/[(){};:#=]/.test(s) && !/^[\d.\s%,-]+$/.test(s))
const everything = [visible(html), texts.join(' '), spoken].join(' ')

const BANNED = [
  /number\s*(one|1)\b/i, /\bno\.?\s?1\b/i, /#\s?1\b/, /\bbest\b/i, /guarantee/i, /\bofficial/i, /certified/i, /testimonial/i,
  /\d[\d,.]*\s*(students|learners|users|people|members)/i, /\b\d+\s*%/, /\bband\s*\d/i, /score of/i, /\bpass(ed)?\b/i,
]

test('dream.html: the last scene carries the small print, and nothing says "not affiliated"', () => {
  assert.ok(code.includes(`'${SMALL_PRINT}'`), 'the small print is missing')
  assert.ok(code.indexOf(`'${SMALL_PRINT}'`) > code.indexOf("const L6 = $('L6')"), 'the small print must be inside the last scene')
  assert.equal(code.split(SMALL_PRINT).length - 1, 1, 'the small print is said once, as the short line on its own')
  assert.ok(!/not affiliated/i.test(everything), 'the "Not affiliated with ..." sentence is gone')
})

test('dream.html: says only what the site says', () => {
  for (const re of BANNED) assert.ok(!re.test(everything), `dream.html must not say ${re}`)
  // the address on the last screen is the site's own
  assert.ok(texts.some(s => /Visit:/.test(s)) || /Visit: <b[^>]*>ELLTPulse<\/b>\.com/.test(code), 'the address is missing')
  // the only "address" the page may hold is the drawing-language namespace of the SVG shapes, which is a name, not a place on the internet
  assert.ok(!/https?:\/\//.test(code.replaceAll('http://www.w3.org/2000/svg', '')), 'no outside address in the page')
})

test('dream.html: no emojis, no exam board or company logos, and every picture exists', () => {
  assert.ok(!/\p{Extended_Pictographic}/u.test(everything), 'emoji found')
  assert.ok(!/\p{Extended_Pictographic}/u.test(html), 'emoji found in the page source')
  assert.ok(!/<svg[^>]*>[^]*?<text/i.test(visible(html)), 'words must be real text, not drawn')
  const files = [...new Set([...code.matchAll(/(?:assets|screens)\/[\w./-]+\.(?:webp|jpg|png)/g)].map(m => m[0]))]
  assert.ok(files.length >= 7, `found only ${files.length} picture files`)
  for (const f of files) {
    assert.ok(!/oxford|cambridge|ielts|toefl|pte|duolingo|whatsapp|facebook|instagram|tiktok|youtube/i.test(f), `a logo-like picture: ${f}`)
    assert.ok(existsSync(new URL('marketing/video/' + f, root)), `missing picture ${f}`)
  }
  // the students are drawn from poses: every pose the page names is a picture on disk
  const poses = [...new Set([...code.matchAll(/'([mw]_[a-z_]+)'/g)].map(m => m[1]))]
  assert.ok(poses.length >= 20, `found only ${poses.length} poses`)
  for (const p of poses) assert.ok(existsSync(new URL(`marketing/video/assets/dream/${p}.webp`, root)), `missing pose ${p}`)
  for (const w of ['prepare', 'practise', 'progress']) assert.ok(existsSync(new URL(`marketing/video/assets/dream/word-${w}.webp`, root)), `missing word-${w}`)
  assert.ok(existsSync(new URL('marketing/video/assets/dream/logo.webp', root)))
})

test('the Blender script makes exactly the poses the page uses (24: 10 for the man, 14 for the woman)', () => {
  const made = [...blender.matchAll(/^\s{4}'([mw]_[a-z_]+)':\s*\('(man|woman)'/gm)]
  assert.equal(made.length, 24)
  const onDisk = readdirSync(new URL('marketing/video/assets/dream/', root)).filter(f => /^[mw]_.*\.webp$/.test(f)).map(f => f.replace('.webp', ''))
  assert.deepEqual(made.map(m => m[1]).sort(), onDisk.sort(), 'the poses in chars.py and the pictures in assets/dream must be the same')
  assert.ok(made.every(m => (m[1][0] === 'm') === (m[2] === 'man')), 'm_ poses are the man, w_ poses are the woman')
  assert.ok(existsSync(new URL('marketing/video/blender/words.py', root)))
})

test('dream.html: about fifty seconds, six scenes in order, and the page is driven only by the time', () => {
  const d = Number(/const DURATION = ([\d.]+)/.exec(code)?.[1])
  assert.ok(d >= 45 && d <= 55, `duration ${d}`)
  const T = Object.fromEntries([...(/const T = \{([^}]+)\}/.exec(code)[1]).matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
  const order = ['s2', 's3', 'call', 's4', 's5', 's6'].map(k => T[k])
  assert.ok(order.every(t => Number.isFinite(t)), 'T lists s2, s3, call, s4, s5 and s6')
  assert.ok(order.every((t, i) => i === 0 || t > order[i - 1]) && order.at(-1) < d, 'the scenes come in order and end inside the video')
  assert.equal((code.match(/<section id="L\d" class="layer">/g) || []).length + (html.match(/<section id="L\d" class="layer">/g) || []).length, 6)
  assert.ok(/window\.seek = t =>/.test(code) && /window\.VIDEO = \{ duration: DURATION, fps: 30/.test(code), 'the page is a function of the time')
  assert.ok(!/requestAnimationFrame|setInterval|setTimeout|Date\.now|Math\.random/.test(code), 'nothing in the page may run on its own clock or at random')
})

function voTimes() {
  const body = /const VO = \{([^}]+)\}/.exec(code)[1]
  return Object.fromEntries([...body.matchAll(/(\w+):\s*([\d.]+)/g)].map(m => [m[1], Number(m[2])]))
}

test('dream.html: every voice line is cued once, recorded, says what the script says, and fits before the next one', () => {
  const ids = script.map(l => l.id)
  assert.ok(/Object\.keys\(VO\)\.forEach\(k => cue\(VO\[k\], 'vo', \{ line: k \}\)\)/.test(code), 'every line in VO is cued once as a voice line')
  const VO = voTimes()
  assert.deepEqual(Object.keys(VO).sort(), [...ids].sort(), 'every line of the script is in VO, and nothing else')
  const voices = new Set(['af_heart', 'af_bella', 'am_michael'])
  assert.ok(voices.has(scriptFile.voice))
  for (const l of script) {
    assert.ok(existsSync(new URL(`marketing/video/audio/vo-dream/${l.id}.wav`, root)), `no recording for ${l.id}`)
    assert.equal(manifest[l.id]?.say, l.say, `the recording of "${l.id}" is not of the words in the script: record it again`)
    assert.equal(manifest[l.id]?.text, l.text, `the recording of "${l.id}" was made from other words than the script has now: record it again`)
    assert.equal(manifest[l.id]?.voice, l.voice || scriptFile.voice, `the recording of "${l.id}" is in another voice than the script names`)
    assert.ok(!l.voice || voices.has(l.voice), `unknown voice ${l.voice}`)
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
})

test('dream.html: the words the pictures are timed to are said at those moments', () => {
  const VO = voTimes()
  const body = /const WORD = \{([\s\S]*?)\n\}/.exec(code)[1]
  const words = [...body.matchAll(/(\w+):\s*VO\.(\w+)(?: \+ ([\d.]+))?/g)]
  assert.ok(words.length >= 40, `found only ${words.length} word times`)
  const alias = { practise: 'practice', ellt6: null }          // said "practice"; the spelled-out E L L T has no single word
  const norm = w => w.replace(/[^a-z]/gi, '').toLowerCase()
  let checked = 0
  for (const [, name, line, offset = '0'] of words) {
    assert.ok(VO[line] !== undefined, `${name}: no line called ${line}`)
    const want = name in alias ? alias[name] : name.replace(/\d+$/, '')
    if (want === null) continue
    const hit = manifest[line].words.find(x => norm(x.w) === want.replace(/[^a-z]/g, '') && Math.abs(x.start - Number(offset)) < 0.011)
    assert.ok(hit, `"${name}" is not said ${offset} s into "${line}" (the recording has: ${manifest[line].words.map(x => `${x.w}@${x.start}`).join(' ')})`)
    checked++
  }
  assert.ok(checked >= 40)
  // the name is said as letters and then "pulse": the recording has them
  assert.ok(manifest.name.words.some(x => norm(x.w) === 'pulse') && manifest.journey.words.some(x => norm(x.w) === 'pulse'))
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

test('dream.html: the sound builder knows every cue the page writes, and the music marks it reads', () => {
  const kinds = cueKinds(code)
  assert.ok(kinds.size >= 25, `found only ${kinds.size} kinds of cue`)
  const known = new Set()
  for (const name of ['HITS', 'SMALL', 'SILENT']) {
    const set = new RegExp(`^${name} = \\{([^}]*)\\}`, 'm').exec(sound)
    assert.ok(set, `${name} is missing from dream.py`)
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
  assert.deepEqual(marks, read_, 'the marks the page writes and the marks dream.py reads (MARKS) must be the same')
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
})

test('the README describes the video and how to make it', () => {
  const readme = read('marketing/video/README.md')
  assert.ok(readme.includes('## The "One dream" video (`dream.html`)'))
  for (const s of ['build_dream.py', 'render.cjs --page=dream.html', 'blender/chars.py', 'blender/words.py', 'dream-post-text.md', 'tests/dream-video.test.mjs']) assert.ok(readme.includes(s), `the README does not mention ${s}`)
})
