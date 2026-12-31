// "ELLTPulse is for any English test." The owner asked for the site to say so, with Pearson named next to IELTS and the Duolingo English Test.
// These tests keep every place that says who the site is for in step, so a later edit cannot quietly narrow it to two or three exams again.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PAGES, SHELL_TEXT } from '../src/lib/seo.js'
import { WHATS_NEW } from '../src/lib/trustData.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')

test('the home page, the About page and the app shell say the site is for any English test', () => {
  const home = PAGES.find(p => p.path === '/')
  assert.match(home.title, /any English test/)
  assert.match(home.description, /any English test/)
  for (const name of ['IELTS', 'Duolingo', 'ELLT', 'Pearson PTE', 'TOEFL']) assert.ok(home.description.includes(name), `the home description names ${name}`)
  assert.match(PAGES.find(p => p.path === '/about').title, /any English test/)
  assert.match(SHELL_TEXT.title, /any English test/)
  assert.match(SHELL_TEXT.description, /any English test/)
})

test('the static page head and the web app manifest say the same as the app shell', () => {
  const html = read('index.html')
  assert.ok(html.includes(`<title>${SHELL_TEXT.title}</title>`), 'the index.html title is the app shell title')
  assert.ok(html.includes(`content="${SHELL_TEXT.description}"`), 'the index.html description is the app shell description')
  assert.match(html, /property="og:title" content="[^"]*any English test/)
  assert.match(html, /property="og:description" content="[^"]*PTE[^"]*TOEFL[^"]*any English test/)
  assert.match(JSON.parse(read('public/manifest.webmanifest')).description, /any English test/)
})

test('the exam picker offers every test the site names, and "Other" stays for the rest', () => {
  const list = read('src/components/ExamCard.jsx').match(/const TYPES = \[(.*)\]\n/)
  assert.ok(list, 'the TYPES list is still on one line: update this test if it moved')
  const types = [...list[1].matchAll(/\['([^']+)', '([^']+)'\]/g)].map(m => ({ value: m[1], label: m[2] }))
  assert.deepEqual(types.map(t => t.value), ['ELLT', 'DET', 'IELTS', 'PTE', 'TOEFL', 'Other'], '"Other" stays, because accounts already saved with it')
  assert.equal(types.find(t => t.value === 'PTE').label, 'Pearson PTE')
  assert.equal(types.at(-1).label, 'Another English test')
  for (const t of types) assert.ok(t.value.length <= 20, `${t.value}: the saved test name is cut to 20 characters`)
})

test('the home page rolls through the tests, has a card for any other test, and answers "Which English tests is it for?" honestly', () => {
  const src = read('src/components/Landing.jsx')
  const roll = src.match(/const ROLL = \[(.*)\]/)[1].match(/'([^']+)'/g).map(s => s.slice(1, -1))
  assert.deepEqual(roll, ['IELTS', 'ELLT', 'DET', 'PTE', 'TOEFL'])
  assert.match(src, /id: 'any', name: 'Any test'/)
  assert.match(src, /q: 'Which English tests is it for\?'/)
  assert.ok(src.includes('not in the same format as that test'), 'the answer says other tests are not practised in their own format')
  assert.match(read('src/components/landing/landing.css'), /\.lp-exam--any\s*\{[^}]*grid-column: 1 \/ -1/, 'the card runs the full width, so it is never left alone in a row')
})

test('About says the same, with the same honest note about format', () => {
  const about = read('src/components/trust/About.jsx')
  assert.match(about, /any English test, such as IELTS, the Oxford ELLT, the Duolingo English Test, Pearson PTE or TOEFL/)
  assert.ok(about.includes('not in the same format as that test'))
})

test('every independence line that names providers names Pearson and TOEFL too', () => {
  const places = ['src/components/Landing.jsx', 'src/components/SiteFooter.jsx', 'src/components/trust/Disclaimer.jsx', 'src/components/trust/About.jsx',
    'src/components/Auth.jsx', 'src/components/game/Privacy.jsx', 'play/en-GB/full_description.txt', 'README.md']
  for (const file of places) {
    const m = read(file).match(/Oxford[^\n]{0,160}?any exam board/)
    assert.ok(m, `${file} has the independence line`)
    assert.ok(m[0].includes('Pearson') && m[0].includes('TOEFL'), `${file}: "${m[0]}" must name Pearson and TOEFL`)
  }
})

test('the store listing says any English test and names Pearson PTE, within the limits Google sets', () => {
  const short = read('play/en-GB/short_description.txt').trim()
  const full = read('play/en-GB/full_description.txt')
  assert.ok(short.length <= 80, `the short description is ${short.length} characters, the limit is 80`)
  assert.match(short, /any English test/)
  assert.match(full, /any English test, such as IELTS, the Oxford ELLT, the Duolingo English Test, Pearson PTE or TOEFL/)
})

test('the welcome email and What\'s new describe the site the same way', () => {
  assert.ok(read('src/lib/email/lifecycleTemplates.js').includes('practise for any English test, such as IELTS, the ELLT, the Duolingo English Test, Pearson PTE or TOEFL'))
  const entry = WHATS_NEW.find(n => /^Practice for any English test\./.test(n.title))
  assert.ok(entry, "What's new has the announcement")
  assert.match(entry.title, /Pearson PTE/)
})
