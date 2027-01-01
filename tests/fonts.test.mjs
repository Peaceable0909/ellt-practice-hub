// The site serves its own typefaces: nothing goes to a font company, every alphabet file is named by a rule that says which letters it holds (so a
// browser downloads an extra alphabet only when a page needs it), and the privacy wording matches what the site really does.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = file => readFileSync(join(root, file), 'utf8')
const FONT_CSS = { nunito: 'src/index.css', fredoka: 'src/components/landing/landing.css' }

/** Every @font-face rule of a style sheet: the family, weight, display, file and the letters (as a list of [from, to] code points). */
function faces(cssFile) {
  const css = read(cssFile)
  return [...css.matchAll(/@font-face\s*\{([^}]*)\}/g)].map(m => {
    const body = m[1]
    const get = re => (body.match(re) || [])[1]
    const ranges = (get(/unicode-range:\s*([^;]+);?/) || '').split(',').map(s => s.trim()).filter(Boolean).map(s => {
      const [a, b] = s.replace(/^U\+/i, '').split('-')
      return [parseInt(a, 16), parseInt(b || a, 16)]
    })
    return { family: get(/font-family:\s*'([^']+)'/), weight: get(/font-weight:\s*([^;]+);/)?.trim(), display: get(/font-display:\s*(\w+)/), file: get(/url\('([^']+)'\)/), format: get(/format\('([^']+)'\)/), ranges }
  })
}
const covers = (face, cp) => face.ranges.some(([a, b]) => cp >= a && cp <= b)

function walk(dir, out = []) {
  for (const name of readdirSync(join(root, dir))) {
    const rel = `${dir}/${name}`
    if (statSync(join(root, rel)).isDirectory()) walk(rel, out); else out.push(rel)
  }
  return out
}

test('no page, style sheet or script of the site names a font company\'s address', () => {
  const files = ['index.html', 'public/offline.html', ...walk('src').filter(f => /\.(js|jsx|css|html)$/.test(f)), ...walk('worker'), ...walk('api')]
  for (const f of files) {
    const text = read(f)
    assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com|use\.typekit|fonts\.bunny\.net|cdn\.fontawesome/i.test(text), `${f} loads a font from another company`)
  }
})

test('every font file the style sheets name is in src/fonts/, and every file there is used', () => {
  const named = new Set()
  for (const [family, cssFile] of Object.entries(FONT_CSS)) {
    const list = faces(cssFile)
    assert.ok(list.length >= 2, `${cssFile} must declare ${family}`)
    for (const f of list) {
      assert.equal(f.family.toLowerCase(), family, `${cssFile}: unexpected family ${f.family}`)
      assert.equal(f.display, 'swap', `${cssFile}: ${f.file} must use font-display: swap (text shows at once in a system font if a file is late)`)
      assert.equal(f.format, 'woff2')
      const path = join(dirOf(cssFile), f.file)
      assert.ok(existsSync(join(root, path)), `${cssFile} names ${f.file}, which is not there`)
      assert.equal(readFileSync(join(root, path)).subarray(0, 4).toString('latin1'), 'wOF2', `${path} is not a WOFF2 file`)
      named.add(path)
    }
  }
  const present = readdirSync(join(root, 'src/fonts')).filter(n => n.endsWith('.woff2')).map(n => `src/fonts/${n}`)
  assert.deepEqual([...named].sort(), present.sort(), 'the font files and the rules that name them must match')
})
const dirOf = file => file.slice(0, file.lastIndexOf('/'))

test('the Latin file holds the English letters and the Yoruba dot-below letters; the other alphabets are fetched only when needed', () => {
  for (const [family, cssFile] of Object.entries(FONT_CSS)) {
    const list = faces(cssFile)
    const latin = list.filter(f => /-latin-wght/.test(f.file))
    assert.equal(latin.length, 1, `${family}: exactly one Latin file`)
    for (const cp of [...'ABCXYZabcxyz0123456789 .,;:!?\'"()-'.split('').map(c => c.codePointAt(0)), 0xA0, 0x2019]) assert.ok(covers(latin[0], cp), `${family}: the Latin file must cover U+${cp.toString(16).toUpperCase()}`)
    // An extra alphabet that also claimed the space would be downloaded for every page, so only the Latin file may name it.
    for (const f of list.filter(x => x !== latin[0])) {
      for (const cp of [0x20, 0xA0, 0x0, 0xD, 0x41, 0x61]) assert.ok(!covers(f, cp), `${family}: ${f.file} must not claim U+${cp.toString(16).toUpperCase()}: every page would download it`)
    }
    // the Latin file is declared last, so it wins wherever ranges overlap
    assert.equal(list[list.length - 1], latin[0], `${family}: declare the Latin file last`)
  }
  const nunito = faces(FONT_CSS.nunito)
  const latin = nunito.find(f => /-latin-wght/.test(f.file))
  for (const cp of [0x1EB8, 0x1EB9, 0x1ECC, 0x1ECD, 0x300, 0x301, 0xE8, 0xE9]) assert.ok(covers(latin, cp), `Nunito's Latin file must cover U+${cp.toString(16).toUpperCase()} (Yoruba and French letters)`)
  for (const cp of [0x103, 0x1EA1]) assert.ok(covers(nunito.find(f => /vietnamese/.test(f.file)), cp), 'the Vietnamese file covers Vietnamese letters')
  for (const cp of [0x141, 0x15F]) assert.ok(covers(nunito.find(f => /latin-ext/.test(f.file)), cp), 'the Latin Extended file covers Central European letters')
})

test('the weights the app asks for are inside what each file holds', () => {
  const used = new Set()
  for (const f of walk('src').filter(f => /\.(css|jsx?)$/.test(f))) {
    for (const m of read(f).matchAll(/font-?[wW]eight:\s*['"]?(\d{3})/g)) used.add(Number(m[1]))
  }
  const [lo, hi] = faces(FONT_CSS.nunito)[0].weight.split(' ').map(Number)
  for (const w of used) assert.ok(w >= lo && w <= hi, `font-weight ${w} is outside Nunito's ${lo}-${hi}`)
  // Fredoka is only used for the home page's headlines, in the weights the page asks for (500 to 700 before the typefaces were hosted here)
  const [flo, fhi] = faces(FONT_CSS.fredoka)[0].weight.split(' ').map(Number)
  assert.ok(flo <= 500 && fhi >= 700, `Fredoka must cover 500 to 700 (it holds ${flo}-${fhi})`)
})

test('the licence is published with the fonts, and the privacy wording matches what the site does', () => {
  const licence = read('public/fonts/LICENSE.txt')
  for (const phrase of ['Nunito', 'Fredoka', 'SIL Open Font License', 'Version 1.1']) assert.ok(licence.includes(phrase), `public/fonts/LICENSE.txt must mention ${phrase}`)
  const privacy = read('src/components/game/Privacy.jsx')
  assert.ok(!/Google Fonts/i.test(privacy), 'the privacy page must not say fonts come from Google any more')
  assert.ok(privacy.includes('typefaces are stored on the site itself'))
  assert.ok(!/asks Google's servers for its typefaces/.test(read('src/components/trust/Cookies.jsx')), 'the cookies page must not say the site asks Google for typefaces')
})
