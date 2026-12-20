// The study guides (src/lib/topics.js lists them, src/components/topics/ holds them). Each guide is a public page that a search engine may
// list, so this file holds every one to the same standard before it can ship: the text is its own, it says only what we can back up,
// the facts are the ones we checked, and the guide is wired into the app, the server render, the build, the footer and the sitemap.
// See docs/SEO.md ("Adding a study guide").
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { TOPIC_PAGES, TOPIC_PATHS } from '../src/lib/topics.js'
import { PUBLIC_PATHS, buildSitemap, isAppPath, pageFor } from '../src/lib/seo.js'
import { pageKind } from '../src/lib/boot.js'
import { footerColumns } from '../src/lib/trustData.js'
import { adsAllowedOn } from '../src/lib/adsense.js'
import { CHALLENGE_QUESTIONS, DAILY5_KINDS, REVIEW_DAYS_SHOWN } from '../src/lib/landing.js'
import { INDEX } from '../src/lib/learn/engine.js'
import { plain, tokens } from '../src/lib/inline.js'
import { loadModule, renderPage, visibleText } from './helpers/render.mjs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const DIR = 'src/components/topics'
const ORIGIN = 'https://elltpulse.com'

// Every guide with its text. The guides' own files export CONTENT, so a test reads the very words a visitor reads.
const { slug } = await loadModule(`${DIR}/TopicPage.jsx`)
const guides = await Promise.all(TOPIC_PAGES.map(async t => ({ ...t, content: (await loadModule(`${DIR}/${t.file}.jsx`)).CONTENT })))
const guide = path => guides.find(g => g.path === path)

// Outside sites a guide may link to: the pages of the exams it is about, and nothing else.
const OUTSIDE_HOSTS = ['oidigitalinstitute.com', 'oxfordellt.com', 'englishtest.duolingo.com']
const BLOCK_KINDS = ['h3', 'ul', 'ol', 'tip', 'example', 'fix', 'table']
const RESERVED_IDS = ['try-it', 'try-it-h', 'practise', 'practise-h', 'keep-going']

function blockStrings(b) {
  if (typeof b === 'string') return [b]
  if (b.h3) return [b.h3]
  if (b.ul) return b.ul
  if (b.ol) return b.ol
  if (b.tip) return [b.tip]
  if (b.example) return [b.example.label ?? '', ...b.example.lines]
  if (b.fix) return b.fix.flatMap(f => [f.wrong, f.right, f.why ?? ''])
  if (b.table) return [b.table.caption, ...b.table.head, ...b.table.rows.flat()]
  return []
}

/** Every piece of text a guide holds, with its markup still in it. */
function strings(c) {
  const out = [c.h1, c.lead, ...c.short]
  for (const s of c.sections) out.push(s.h2, ...s.blocks.flatMap(blockStrings))
  const ex = c.exercise
  out.push(ex.heading, ex.intro)
  if (ex.text) out.push(ex.text.label, ex.text.title ?? '', ...ex.text.paragraphs)
  for (const i of ex.items) out.push(i.q, ...(i.options || []), ...(i.options ? [] : [i.answer]), i.why ?? '')
  out.push(c.practise.heading, c.practise.intro, ...c.practise.items, ...c.related.map(r => r.text))
  return out.filter(Boolean)
}
const allText = c => strings(c).map(plain).join('\n')
const linksOf = c => strings(c).flatMap(s => tokens(s)).filter(t => t.type === 'link').map(t => t.href)
const words = text => plain(text).toLowerCase().replace(/[^a-z0-9' ]+/g, ' ').split(/\s+/).filter(Boolean)

// ── the list ──────────────────────────────────────────────────────────────────────────────────────────────────

test('the guides are listed once each, with addresses the app cannot take, and a component each', () => {
  assert.ok(TOPIC_PAGES.length >= 9, 'the nine study guides are all listed')
  for (const key of ['path', 'file', 'label', 'title', 'description', 'headline']) assert.equal(new Set(TOPIC_PAGES.map(t => t[key])).size, TOPIC_PAGES.length, `two guides have the same ${key}`)
  for (const t of TOPIC_PAGES) {
    assert.match(t.path, /^\/[a-z0-9]+(-[a-z0-9]+)*$/, `${t.path}: an address is lowercase words joined by hyphens`)
    assert.ok(!isAppPath(t.path), `${t.path} starts like an address of the signed-in app, which would answer with the app and not the guide`)
    assert.ok(['skills', 'exams'].includes(t.group), `${t.path}: group is skills or exams`)
    assert.ok(t.headline.length <= 110 && !t.headline.includes('|'), `${t.path}: the headline is a heading, up to 110 characters`)
    assert.ok(existsSync(new URL(`${DIR}/${t.file}.jsx`, root)), `${t.path}: ${t.file}.jsx is missing`)
    assert.equal(pageKind(t.path), 'topic'); assert.equal(pageKind(`${t.path}/`), 'topic')
    assert.ok(PUBLIC_PATHS.includes(t.path), `${t.path} must be a public page in src/lib/seo.js`)
  }
  const files = readdirSync(new URL(`${DIR}/`, root)).filter(f => f.endsWith('.jsx') && f !== 'TopicPage.jsx').map(f => f.replace('.jsx', ''))
  assert.deepEqual([...files].sort(), TOPIC_PAGES.map(t => t.file).sort(), 'every file in src/components/topics/ is a guide in src/lib/topics.js, and the other way round')
  assert.equal(pageKind('/about'), 'info'); assert.equal(pageKind('/nope'), 'missing'); assert.equal(pageKind('/today'), null)
})

test('every guide is wired in: the app, the server render, the build, the footer and the sitemap', () => {
  const pages = read('src/lib/pages.js'), server = read('src/entry-server.jsx'), build = read('scripts/prerender.mjs'), app = read('src/App.jsx')
  for (const t of TOPIC_PAGES) {
    assert.ok(pages.includes(`'${t.path}': lazyPage(() => import('../components/topics/${t.file}'))`), `src/lib/pages.js does not load ${t.path}`)
    assert.match(server, new RegExp(`from './components/topics/${t.file}'`), `src/entry-server.jsx does not import ${t.file}`)
    assert.ok(server.includes(`'${t.path}':`), `src/entry-server.jsx does not draw ${t.path}`)
  }
  assert.ok(build.includes('TOPIC_PAGES') && build.includes('src/components/topics/'), 'the build must find each guide through the list')
  assert.ok(app.includes('...TOPIC_PATHS') && app.includes('topicPages[publicPath]'), 'App.jsx must show the guides')
  assert.ok(read('src/lib/boot.js').includes('TOPIC_PATHS'))
  for (const loggedIn of [false, true]) {
    const column = footerColumns(loggedIn).find(c => c.heading === 'Guides')
    assert.ok(column, 'the footer has a Guides column')
    assert.deepEqual(column.links, TOPIC_PAGES.map(t => ({ to: t.path, label: t.label })), 'the footer lists every guide, in the same order')
  }
  const sitemap = buildSitemap(ORIGIN)
  for (const path of TOPIC_PATHS) assert.ok(sitemap.includes(`<loc>${ORIGIN}${path}</loc>`), `${path} is not in the sitemap`)
})

test('the guides carry no ads', () => {
  // Ads are allowed only where src/lib/adsense.js says (see docs/ADSENSE.md). A guide that carries ads needs the owner's say-so first, and the Privacy page changed.
  for (const path of TOPIC_PATHS) assert.equal(adsAllowedOn(path), false, `${path} would carry ads`)
})

// ── the text of each guide ────────────────────────────────────────────────────────────────────────────────────

test('each guide has the shape the page needs', () => {
  for (const g of guides) {
    const c = g.content, where = g.path
    assert.equal(c.path, g.path, `${where}: CONTENT.path`)
    assert.equal(c.h1, g.headline, `${where}: the page heading must be the headline in src/lib/topics.js (the structured data repeats it)`)
    assert.ok(c.lead.length >= 150 && c.lead.length <= 520, `${where}: the lead is ${c.lead.length} characters (150 to 520)`)
    assert.ok(c.short.length >= 2 && c.short.length <= 5 && c.short.every(s => s.length <= 170), `${where}: "the short version" is two to five short lines`)
    assert.ok(c.sections.length >= 4 && c.sections.length <= 9, `${where}: ${c.sections.length} sections (4 to 9)`)
    const ids = new Set()
    for (const s of c.sections) {
      const id = slug(s.h2)
      assert.ok(id && !ids.has(id) && !RESERVED_IDS.includes(id), `${where}: the section "${s.h2}" has a repeated or reserved id`)
      ids.add(id)
      assert.ok(s.blocks.length >= 1 && typeof s.blocks[0] === 'string', `${where}: "${s.h2}" must begin with a paragraph`)
      for (const b of s.blocks) {
        if (typeof b === 'string') continue
        const kinds = BLOCK_KINDS.filter(k => k in b)
        assert.equal(kinds.length, 1, `${where}: a block in "${s.h2}" must be exactly one of ${BLOCK_KINDS.join(', ')}`)
        if (b.ul || b.ol) assert.ok((b.ul || b.ol).length >= 2, `${where}: a list in "${s.h2}" needs two items`)
        if (b.example) assert.ok(b.example.lines.length >= 1)
        if (b.fix) { assert.ok(b.fix.length >= 2 && b.fix.every(f => f.wrong && f.right)); if (b.labels) assert.equal(b.labels.length, 2) }
        if (b.table) {
          const { caption, head, rows } = b.table
          assert.ok(caption && head.length >= 2 && rows.length >= 2, `${where}: a table in "${s.h2}" needs a caption, two columns and two rows`)
          for (const r of rows) assert.equal(r.length, head.length, `${where}: a row of the table in "${s.h2}" has the wrong number of cells`)
        }
      }
    }
    const ex = c.exercise
    assert.ok(ex.items.length >= 4 && ex.items.length <= 8, `${where}: ${ex.items.length} exercise questions (4 to 8)`)
    if (ex.text) assert.ok(ex.text.label && ex.text.paragraphs.length >= 1)
    for (const item of ex.items) {
      assert.ok(item.q && item.why && item.why.length >= 15, `${where}: every question has a reason: ${item.q}`)
      if (item.options) {
        assert.ok(item.options.length >= 2 && item.options.length <= 4 && new Set(item.options).size === item.options.length, `${where}: options of "${item.q}"`)
        assert.ok(Number.isInteger(item.answer) && item.answer >= 0 && item.answer < item.options.length, `${where}: the answer to "${item.q}" must be the number of one of its options`)
      } else assert.equal(typeof item.answer, 'string', `${where}: "${item.q}" has no options, so its answer is words`)
    }
    // The right answer must not sit in the same place every time, or the exercise can be passed without reading
    const picks = ex.items.filter(i => i.options).map(i => i.answer)
    if (picks.length >= 3) {
      const top = Math.max(...[...new Set(picks)].map(n => picks.filter(p => p === n).length))
      assert.ok(top / picks.length <= 0.6, `${where}: the right answer is in the same place in ${top} of ${picks.length} questions: change the order of some options`)
    }
    assert.ok(c.practise.items.length >= 3 && c.practise.items.length <= 6, `${where}: what ELLTPulse offers is three to six points`)
    assert.ok(c.related.length >= 3 && c.related.length <= 4, `${where}: three or four places to go next`)
    assert.equal(new Set(c.related.map(r => r.to)).size, c.related.length)
    for (const r of c.related) {
      assert.ok(TOPIC_PATHS.includes(r.to) && r.to !== g.path && r.text.length >= 20, `${where}: "${r.to}" must be another guide, with a line saying why`)
    }
  }
})

test('the text uses only the small markup the page understands, and every link goes somewhere real', () => {
  for (const g of guides) {
    for (const text of strings(g.content)) {
      assert.ok(!/[<>]/.test(text), `${g.path}: "${text.slice(0, 50)}" holds an angle bracket: the guides cannot contain HTML`)
      assert.ok(!/\s{2,}|^\s|\s$/.test(text), `${g.path}: stray spaces in "${text.slice(0, 50)}"`)
      for (const t of tokens(text)) {
        if (t.type === 'link') {
          if (t.href.startsWith('/')) assert.ok(PUBLIC_PATHS.includes(t.href) || isAppPath(t.href), `${g.path}: a link to ${t.href}, which is not a page`)
          else {
            const url = new URL(t.href)
            assert.equal(url.protocol, 'https:', `${g.path}: ${t.href} must be https`)
            assert.ok(OUTSIDE_HOSTS.includes(url.hostname), `${g.path}: ${url.hostname} is not an outside site the guides may link to (see OUTSIDE_HOSTS in tests/topics.test.mjs)`)
          }
          assert.ok(t.text.trim().length >= 3 && !/^(click )?here$/i.test(t.text.trim()), `${g.path}: a link needs words that say where it goes`)
        } else assert.ok(!/\*\*|\]\(|\[|\]/.test(t.text), `${g.path}: broken markup in "${t.text.slice(0, 50)}"`)
      }
    }
  }
})

test('the writing is British English, plain and complete', () => {
  const US = /\b(color|colors|colorful|organize[ds]?|organizing|realize[ds]?|recognize[ds]?|analyze[ds]?|favorite|center|centers|behavior|neighbor|neighbors|meter|theater|catalog|defense|license plate|mom|gray)\b/i
  for (const g of guides) {
    const text = allText(g.content)
    assert.ok(!US.test(text), `${g.path}: American spelling "${text.match(US)?.[0]}": the site uses British English`)
    assert.ok(!/\u2014|\u2013/.test(text), `${g.path}: no long dashes: use a comma, a colon or a new sentence`)
    assert.ok(!/\b(TODO|FIXME|lorem ipsum|XXX)\b/i.test(text), `${g.path}: unfinished text`)
    assert.ok(!/\b(delve|tapestry|testament to|game-changer|unlock your potential|in today's fast-paced|it is important to note|navigate the complexities)\b/i.test(text), `${g.path}: wording that reads as filler`)
    assert.ok(!/(.)\1{4,}/.test(text.replace(/_+/g, '')), `${g.path}: repeated characters`)
  }
})

test('the guides promise nothing they cannot, and claim no connection to any exam board', () => {
  const PROMISES = /\b(guarantee[ds]?|guaranteed|100\s?%|certified|accredited|official partner|partnered|partnership|approved by|authorised by|authorized by|get (a |an )?(band|score) of|pass(ed)? (first time|on your first)|score higher in \d+ days?)\b/i
  const CONNECTIONS = /\b(affiliated|endorsed|sponsored|connected to|connected with|part of (Duolingo|Oxford|Cambridge|IELTS|OI Digital|the (test|exam)|any exam|an exam))\b/gi
  for (const g of guides) {
    const text = allText(g.content)
    assert.ok(!PROMISES.test(text), `${g.path}: promises or credentials the site cannot back up: "${text.match(PROMISES)?.[0]}"`)
    for (const m of text.matchAll(CONNECTIONS)) {
      const before = text.slice(Math.max(0, m.index - 24), m.index)
      assert.ok(/\b(not|no|never|isn't|is not)\s+(\w+\s+)?$/i.test(before), `${g.path}: "…${before}${m[0]}" can read as a claim of a connection: say that the site is independent`)
    }
    // No marks are promised, and no prices are given for a test we do not run
    assert.ok(!/[£$€₦]\s?\d|\b\d[\d,]*\s?(USD|GBP|NGN|dollars|pounds|naira)\b/i.test(text), `${g.path}: a price: they change, so send people to the provider`)
  }
})

test('each guide is its own page: nothing is copied from another guide', () => {
  const sets = guides.map(g => {
    const w = words(strings(g.content).join(' '))
    const s = new Set()
    for (let i = 0; i + 6 <= w.length; i += 1) s.add(w.slice(i, i + 6).join(' '))
    return s
  })
  for (let i = 0; i < guides.length; i += 1) {
    for (let j = i + 1; j < guides.length; j += 1) {
      const shared = [...sets[i]].filter(x => sets[j].has(x)).length
      const similarity = shared / (sets[i].size + sets[j].size - shared)
      assert.ok(similarity < 0.04, `${guides[i].path} and ${guides[j].path} share too much wording (${(similarity * 100).toFixed(1)}%): write each guide for its own subject`)
    }
  }
  for (const key of ['lead']) assert.equal(new Set(guides.map(g => g.content[key])).size, guides.length)
  assert.equal(new Set(guides.flatMap(g => g.content.short)).size, guides.flatMap(g => g.content.short).length, 'a "short version" line is used twice')
})

test('each guide has enough to read: more than a thin page', () => {
  for (const g of guides) {
    const n = words(allText(g.content)).length
    assert.ok(n >= 900, `${g.path}: ${n} words of guide text: a guide needs at least 900`)
  }
})

// ── the page that is drawn ────────────────────────────────────────────────────────────────────────────────────

test('each guide draws a clean page: one heading 1, headings in order, working jumps, honest closing note', async () => {
  for (const g of guides) {
    const html = await renderPage(`${DIR}/${g.file}.jsx`, { route: g.path })
    const h1s = [...html.matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)]
    assert.equal(h1s.length, 1, `${g.path}: one heading 1`)
    assert.equal(visibleText(h1s[0][1]), g.headline)
    const heads = [...html.matchAll(/<h([1-6])\b/g)].map(m => Number(m[1]))
    assert.equal(heads[0], 1, `${g.path}: the first heading is the heading 1`)
    heads.forEach((level, i) => { if (i) assert.ok(level <= heads[i - 1] + 1, `${g.path}: a heading jumps from ${heads[i - 1]} to ${level}`) })
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1])
    assert.equal(new Set(ids).size, ids.length, `${g.path}: an id is used twice`)
    const jumps = [...html.matchAll(/<a href="#([^"]+)"/g)].map(m => m[1])
    assert.ok(jumps.length >= g.content.sections.length + 2, `${g.path}: "In this guide" lists every section, the exercise and the practice`)
    for (const j of jumps) assert.ok(ids.includes(j), `${g.path}: the jump #${j} has no target`)
    const text = visibleText(html)
    assert.ok(html.toLowerCase().includes(`datetime="${pageFor(g.path).modified}"`), `${g.path}: the page prints the day it was last updated`)
    assert.equal((html.match(/<details\b/g) || []).length, g.content.exercise.items.length, `${g.path}: each exercise question hides its answer`)
    assert.ok(text.includes('is not connected to any exam board or test provider') && text.includes('has not been checked by a teacher yet'), `${g.path}: the closing note must stay`)
    assert.ok(text.includes('Create a free account') && text.includes("Try today's Daily 5"))
    assert.ok(!/<img\b(?![^>]*\balt=)/.test(html), `${g.path}: a picture without alt text`)
    for (const m of html.matchAll(/<a\b[^>]*\bhref="(https?:[^"]+)"[^>]*>/g)) {
      assert.ok(OUTSIDE_HOSTS.includes(new URL(m[1].replace(/&amp;/g, '&')).hostname), `${g.path}: ${m[1]}`)
      assert.match(m[0], /rel="noopener noreferrer"/, `${g.path}: an outside link must not hand the page to the other site`)
    }
    // The text of the guide is what the search engine reads: it must be in the page, not only in a script
    assert.ok(text.split(' ').length >= 1000, `${g.path}: the drawn page has ${text.split(' ').length} words (at least 1000)`)
  }
})

// ── the facts ─────────────────────────────────────────────────────────────────────────────────────────────────

test('what the guides say about ELLTPulse matches the app', () => {
  const learn = allText(guide('/english-learning').content)
  const days = REVIEW_DAYS_SHOWN.join(', ').replace(/, (\d+)$/, ' and $1')
  assert.ok(learn.includes(`${INDEX.order.length} short lessons in ${INDEX.units.length} units`), `the Learn path now has ${INDEX.order.length} lessons in ${INDEX.units.length} units: update the learning guide`)
  assert.ok(learn.includes(`after ${days} days`), `lessons come back after ${days} days: update the learning guide`)
  assert.ok(learn.includes(`${CHALLENGE_QUESTIONS}-question challenge`), `a unit challenge has ${CHALLENGE_QUESTIONS} questions: update the learning guide`)
  assert.equal(DAILY5_KINDS.length, 5, 'the Daily 5 has five kinds of question: update the learning guide')
  assert.ok(/five questions a day/.test(learn) && /vocabulary, word choice, grammar, fixing a sentence and reading/.test(learn), 'the learning guide must name the five kinds of the Daily 5')
  const speaking = allText(guide('/english-speaking-practice').content)
  assert.ok(/cannot judge your pronunciation/.test(speaking), 'the speaking guide must say that the feedback cannot judge pronunciation: it works from the words, not the sound')
  assert.ok(read('src/components/Practice/SpeakingHub.jsx').includes('Type your response below'), 'speaking practice must keep a typing option, as the guide says')
})

test('what the guides say about the exams matches what we checked, and says where it came from', () => {
  const writing = allText(guide('/english-writing-practice').content)
  assert.ok(/60 minutes/.test(writing) && /at least 150 words/.test(writing) && /at least 250 words/.test(writing), 'IELTS Academic writing: 60 minutes, Task 1 at least 150 words, Task 2 at least 250 words')
  assert.ok(/one-hour test with three passages/.test(allText(guide('/english-reading-practice').content)), 'IELTS Academic reading: one hour, three passages')
  assert.ok(/fluency and coherence/.test(allText(guide('/english-speaking-practice').content)) && /pronunciation/.test(allText(guide('/english-speaking-practice').content)))

  const det = guide('/duolingo-english-test-practice'), detText = allText(det.content)
  for (const fact of ['10 to 160', 'about one hour', 'adaptive', 'literacy', 'comprehension', 'conversation', 'production']) assert.ok(detText.includes(fact), `the Duolingo guide must say "${fact}"`)
  assert.ok(det.content.short.some(s => s.includes('not part of Duolingo')) && linksOf(det.content).includes('https://englishtest.duolingo.com'), 'the Duolingo guide must say it is independent and point to Duolingo\'s own site')
  assert.ok(detText.includes('belongs to Duolingo, Inc.'), 'the Duolingo guide must credit the sample questions booklet, as the DET area does')
  // Question types are the ones the DET area of the app teaches
  const types = read('src/lib/det/types.js')
  for (const name of ['Read and Complete', 'Read and Select', 'Fill in the Blanks', 'Interactive Reading', 'Listen and Type', 'Interactive Listening', 'Read Aloud', 'Listen Then Speak', 'Read Then Speak', 'Speak About the Photo', 'Speaking Sample', 'Write About the Photo', 'Interactive Writing', 'Writing Sample']) {
    assert.ok(types.includes(`title: '${name}'`), `${name} is no longer a question type in the app: update the Duolingo guide`)
    assert.ok(detText.includes(name), `the Duolingo guide does not explain ${name}`)
  }

  const ellt = guide('/oxford-ellt-practice'), elltText = allText(ellt.content)
  for (const fact of ['OI Digital Institute', '19 December 2026', '40 minutes', '30 questions', '50 minutes', '2 questions', '25 minutes', '32 questions', '4 sections', '12-point scale', '48 hours', 'not an IELTS certificate', 'live conversation with an examiner']) {
    assert.ok(elltText.includes(fact), `the Oxford ELLT guide must say "${fact}" (as the provider's own pages did on 19 December 2026)`)
  }
  const elltLinks = linksOf(ellt.content)
  assert.ok(elltLinks.includes('https://oidigitalinstitute.com/oxford-language-level-test-oxford-ellt/') && elltLinks.includes('https://oxfordellt.com/sample-tests/'), 'the Oxford ELLT guide must point to the provider\'s own page and sample tests')
  assert.ok(ellt.content.short.some(s => s.includes('independent') && s.includes('not connected to the test provider')))
  assert.ok(!/University of Oxford|Oxford University|Oxford University Press|\bOUP\b|\bCambridge\b/.test(elltText), 'the Oxford ELLT guide says nothing about who the test provider is linked to: it names only the provider')
  assert.ok(/which we read on 19 December 2026/.test(elltText) && /Tests change/.test(elltText) && /before you book/.test(elltText), 'the Oxford ELLT guide must say when its facts were read, and that they can change')
})
