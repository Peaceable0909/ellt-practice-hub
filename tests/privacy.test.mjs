// The privacy page makes promises ("no analytics scripts", who receives what). These tests tie
// those promises to the files that could break them, so a new script or font host cannot slip in
// without someone updating the page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const privacy = read('src/components/game/Privacy.jsx')
const indexHtml = read('index.html')
const indexCss = read('src/index.css')

test('no external script is loaded by the page shell (the privacy page says there are no analytics scripts)', () => {
  const external = [...indexHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](https?:)?\/\/[^"']+["']/gi)].map(m => m[0])
  assert.deepEqual(external, [], 'an external <script> in index.html needs a privacy page update first')
})

test('every outside host the page shell loads from is named on the privacy page', () => {
  const hosts = new Set()
  for (const text of [indexHtml, indexCss]) {
    for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase())
  }
  // Hosts that are only used as identifiers or documentation, not requested by visitors' browsers.
  const ignored = new Set(['www.w3.org', 'schema.org'])
  const loaded = [...hosts].filter(h => !ignored.has(h))
  const known = { 'fonts.googleapis.com': 'Google Fonts', 'fonts.gstatic.com': 'Google Fonts' }
  for (const h of loaded) {
    assert.ok(known[h], `index.html or index.css loads from ${h}; add it to this list and to the privacy page`)
    assert.ok(privacy.includes(known[h]), `the privacy page must mention ${known[h]} because the site loads from ${h}`)
  }
})

test('the privacy page keeps its core promises in plain words', () => {
  for (const phrase of ['do not sell', 'mentor', 'Supabase', 'Vercel', 'Cloudflare', 'delete', '13']) {
    assert.ok(privacy.includes(phrase), `the privacy page should still say "${phrase}"`)
  }
})

test('lessons that wait on the device are disclosed, and the page says what Learn keeps', () => {
  const pending = read('src/lib/learn/pending.js')
  assert.ok(pending.includes('ellt-learn-pending'), 'the waiting-lessons key moved: update this test and the privacy page together')
  assert.ok(privacy.includes('lessons that could not be sent yet'), 'the privacy page must say unsent lessons are kept on the device')
  assert.ok(privacy.includes('your lessons (which ones you finished'), 'the privacy page must list lessons among what we keep')
})
