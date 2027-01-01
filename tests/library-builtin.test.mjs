// The articles that come with the site (src/data/library): what each one must be before it is allowed to go live, how they mix with the
// articles mentors publish in the database (src/lib/libraryCatalog.js), and what /api/library answers with and without a database.
// The pages the Worker draws from them are in tests/library-pages.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import handler from '../api/library.js'
import { BUILT_IN } from '../src/data/library/index.js'
import { CATEGORIES, articleProblems, linksIn, parseBody, wordCount } from '../src/lib/library.js'
import { StoreError, storeConfig } from '../src/lib/libraryStore.js'
import { MADE_NOTE, builtInArticle, builtInSummaries } from '../src/lib/libraryBuiltin.js'
import { publishedArticle, publishedList } from '../src/lib/libraryCatalog.js'
import { PAGES } from '../src/lib/seo.js'
import { TOPIC_PATHS } from '../src/lib/topics.js'
import { GUIDE_LIBRARY, HOME_ARTICLES, LIBRARY_ARTICLES, guideArticles, homeArticles } from '../src/lib/libraryLinks.js'
import { ANON, URL_BASE, fakeLibraryDb } from './helpers/fakeLibraryDb.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const DATA = join(root, 'src/data/library')
const articleFiles = () => readdirSync(DATA).filter(f => f.endsWith('.js') && f !== 'index.js').sort()
const textOf = a => `${a.meta.title}\n${a.meta.description}\n${a.body}`
const SLUGS = new Set(BUILT_IN.map(a => a.meta.slug))
const SITE_PATHS = new Set(PAGES.map(p => p.path))

// ── what each article must be ────────────────────────────────────────────────────────────────────────────────────

test('every file in the folder is in the list, and every article in the list is a file of the same name', () => {
  assert.deepEqual(BUILT_IN.map(a => `${a.meta.slug}.js`).sort(), articleFiles())
  assert.equal(SLUGS.size, BUILT_IN.length, 'no two articles share an address')
  assert.equal(new Set(BUILT_IN.map(a => a.meta.title)).size, BUILT_IN.length, 'no two articles share a title')
  assert.equal(new Set(BUILT_IN.map(a => a.meta.description)).size, BUILT_IN.length, 'no two articles share a summary')
})

test('each article passes everything a mentor\'s article must pass to be published', () => {
  for (const { meta, body } of BUILT_IN) {
    const problems = articleProblems({ slug: meta.slug, title: meta.title, description: meta.description, category: meta.category, body }, { publish: true })
    assert.deepEqual(problems, [], `${meta.slug}: ${problems.map(p => `${p.field}: ${p.message}`).join(' | ')}`)
  }
})

test('each article says how long it is, the days are real days, and the topic exists', () => {
  const topics = new Set(CATEGORIES.map(c => c.id))
  for (const { meta, body } of BUILT_IN) {
    assert.equal(meta.words, wordCount(body), `${meta.slug}: set words to ${wordCount(body)}`)
    assert.match(meta.published, /^\d{4}-\d{2}-\d{2}$/, `${meta.slug}: published is a day`)
    assert.match(meta.updated, /^\d{4}-\d{2}-\d{2}$/, `${meta.slug}: updated is a day`)
    assert.ok(!Number.isNaN(Date.parse(meta.published)) && !Number.isNaN(Date.parse(meta.updated)), `${meta.slug}: the days exist`)
    assert.ok(meta.updated >= meta.published, `${meta.slug}: it cannot change before it was published`)
    assert.ok(topics.has(meta.category), `${meta.slug}: "${meta.category}" is a library topic`)
    assert.deepEqual(Object.keys(meta).sort(), ['category', 'description', 'published', 'slug', 'title', 'updated', 'words'], `${meta.slug}: the fields of meta`)
  }
})

test('each article is a real article: long enough, in parts, and it ends by sending the reader somewhere useful', () => {
  for (const { meta, body } of BUILT_IN) {
    const blocks = parseBody(body)
    assert.ok(meta.words >= 800, `${meta.slug}: ${meta.words} words is short for an article people will search for (800 at least)`)
    assert.ok(meta.words <= 2600, `${meta.slug}: ${meta.words} words is long: split it in two`)
    assert.ok(blocks.filter(b => b.type === 'h2').length >= 5, `${meta.slug}: at least five parts (## headings)`)
    assert.ok(blocks.some(b => b.type === 'ul' || b.type === 'ol'), `${meta.slug}: a list somewhere`)
    const last = blocks.filter(b => b.type === 'h2').at(-1)
    assert.match(last.text, /^(Keep practising|Where to go next|Next steps|Practise (it|this|now))/i, `${meta.slug}: the last part sends the reader on`)
    const tail = body.slice(body.lastIndexOf(`## ${last.text}`))
    assert.ok(linksIn(tail).length >= 2, `${meta.slug}: the last part links to at least two pages of the site`)
  }
})

test('every link is to a page of this site that exists: no other sites, no broken addresses, no link to itself', () => {
  for (const { meta, body } of BUILT_IN) {
    for (const { text, href } of linksIn(body)) {
      const path = href.split('#')[0].split('?')[0]
      assert.ok(href.startsWith('/'), `${meta.slug}: "${text}" goes to ${href}; articles link only to this site`)
      const library = path.startsWith('/library/')
      assert.ok(library ? SLUGS.has(path.slice('/library/'.length)) : SITE_PATHS.has(path) || path === '/today', `${meta.slug}: "${text}" goes to ${href}, which is not a page`)
      assert.notEqual(path, `/library/${meta.slug}`, `${meta.slug}: a link to itself`)
    }
  }
})

test('the articles promise nothing they cannot, claim no tie to any exam, and use no emoji or filler', () => {
  const PROMISES = /\b(guarantee[ds]?|100\s?%|certified|accredited|official partner|partnered|partnership|approved by|authorised by|authorized by|get (a |an )?(band|score) of|pass(ed)? (first time|on your first)|score higher in \d+ days?|secret trick|instantly)\b/i
  const CONNECTIONS = /\b(affiliated|endorsed|sponsored|connected to|connected with)\b/gi
  const FILLER = /\b(delve|tapestry|testament to|game-changer|unlock your potential|in today's fast-paced|it is important to note|navigate the complexities|in conclusion, it is clear)\b/i
  for (const a of BUILT_IN) {
    const text = textOf(a)
    assert.ok(!PROMISES.test(text), `${a.meta.slug}: a promise the site cannot keep: "${text.match(PROMISES)?.[0]}"`)
    for (const m of text.matchAll(CONNECTIONS)) {
      const before = text.slice(Math.max(0, m.index - 24), m.index)
      assert.ok(/\b(not|no|never|isn't|is not)\s+(\w+\s+)?$/i.test(before), `${a.meta.slug}: "…${before}${m[0]}" can read as a claim of a connection`)
    }
    assert.ok(!FILLER.test(text), `${a.meta.slug}: wording that reads as filler: "${text.match(FILLER)?.[0]}"`)
    assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${a.meta.slug}: no emoji`)
    assert.ok(!/[£$€₦]\s?\d|\b\d[\d,]*\s?(USD|GBP|NGN|dollars|pounds|naira)\b/i.test(text), `${a.meta.slug}: a price (prices change: send people to the provider)`)
    assert.ok(!/[^\x00-\x7F]/.test(a.body), `${a.meta.slug}: plain keyboard characters only in the text`)
    assert.ok(!/(.)\1{4,}/.test(text), `${a.meta.slug}: repeated characters`)
  }
})

test('the exam facts agree with the study guides, and nothing in an article pretends to be official', () => {
  for (const { meta, body } of BUILT_IN) {
    const flat = body.replace(/\s+/g, ' ')
    for (const m of flat.matchAll(/Task 1[^.|]{0,60}?(\d{2,3}) words/g)) assert.equal(m[1], '150', `${meta.slug}: IELTS Academic Writing Task 1 is at least 150 words`)
    for (const m of flat.matchAll(/Task 2[^.|]{0,60}?(\d{2,3}) words/g)) assert.equal(m[1], '250', `${meta.slug}: IELTS Writing Task 2 is at least 250 words`)
    // Anything said about a test's rules must send the reader to the provider: rules change
    if (/\b(IELTS|TOEFL|PTE|Duolingo English Test|Oxford ELLT)\b/.test(flat) && /\b(minutes|tasks?|sections?|parts?)\b/.test(flat) && /exam-tips|writing|speaking/.test(meta.category)) {
      assert.match(flat, /official (website|site|information|guidance)|test provider|exam provider|the provider|provider's (own )?(website|site)/i, `${meta.slug}: tell the reader to check the provider for the current rules`)
    }
    assert.ok(!/\b(official (IELTS|TOEFL|PTE|Duolingo) (question|materials?|tests?|practice tests?)|real exam questions?|leaked|past papers)\b/i.test(flat), `${meta.slug}: no claim to hold real exam questions`)
  }
})

// ── the summaries and rows the pages are drawn from ──────────────────────────────────────────────────────────────

test('the built-in articles are rows shaped like the library table, and a summary has no text', () => {
  const all = builtInSummaries()
  assert.equal(all.length, BUILT_IN.length)
  for (const s of all) assert.deepEqual(Object.keys(s).sort(), ['category', 'description', 'published_at', 'slug', 'title', 'updated_at', 'word_count'])
  const one = builtInArticle(BUILT_IN[0].meta.slug)
  assert.deepEqual(Object.keys(one).sort(), ['body', 'category', 'description', 'published_at', 'slug', 'title', 'updated_at', 'word_count'])
  assert.equal(one.body, `${BUILT_IN[0].body.trim()}\n\n${MADE_NOTE}`, 'the text, and then how it was made')
  assert.equal(one.word_count, BUILT_IN[0].meta.words + wordCount(MADE_NOTE))
  assert.match(MADE_NOTE, /written with the help of AI and has not been checked by a teacher yet/, 'as honest as the study guides')
  assert.match(one.published_at, /^\d{4}-\d{2}-\d{2}T00:00:00Z$/)
  assert.equal(builtInArticle('no-such-article'), null)
  assert.equal(builtInArticle('__proto__'), null, 'an address is looked up, never read as a property')
  assert.equal(builtInArticle(undefined), null)
})

test('the text of the articles reaches only the Worker and the API, never the app every visitor downloads', () => {
  const files = []
  const walk = dir => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) walk(p); else if (/\.(jsx?|mjs)$/.test(f)) files.push(p) } }
  walk(join(root, 'src')); walk(join(root, 'api')); walk(join(root, 'worker'))
  const readers = []
  for (const f of files) {
    const rel = relative(root, f)
    const source = readFileSync(f, 'utf8')
    if (/from '[^']*data\/library(\/[^']*)?'/.test(source) || /from '[^']*libraryBuiltin(\.js)?'/.test(source) || /from '[^']*libraryCatalog(\.js)?'/.test(source)) readers.push(rel)
  }
  assert.deepEqual(readers.filter(r => !r.startsWith('src/data/library/')).sort(), ['api/library.js', 'src/lib/libraryBuiltin.js', 'src/lib/libraryCatalog.js', 'worker/library.js'])
})

// ── where the rest of the site points to them (src/lib/libraryLinks.js) ──────────────────────────────────────────

test('the list the home page and the guides link from names every article, with the title and topic the article really has', () => {
  assert.deepEqual(LIBRARY_ARTICLES.map(a => a.slug).sort(), [...SLUGS].sort(), 'the same articles: add or remove one in src/lib/libraryLinks.js too')
  for (const a of LIBRARY_ARTICLES) {
    const real = BUILT_IN.find(b => b.meta.slug === a.slug)
    assert.equal(a.title, real.meta.title, `${a.slug}: the title in src/lib/libraryLinks.js is out of date`)
    assert.equal(a.category, real.meta.category, `${a.slug}: the topic in src/lib/libraryLinks.js is out of date`)
  }
})

test('the home page and every guide link to real articles, each guide to two, three or four, and nothing is left without a link', () => {
  const reached = new Set()
  assert.ok(HOME_ARTICLES.length >= 3 && HOME_ARTICLES.length <= 6, 'a handful on the home page')
  assert.equal(homeArticles().length, HOME_ARTICLES.length)
  for (const h of HOME_ARTICLES) {
    assert.ok(SLUGS.has(h.slug), `the home page links to ${h.slug}, which is not an article`)
    assert.ok(h.line.length >= 40 && h.line.length <= 120, `${h.slug}: its line is ${h.line.length} characters (40 to 120)`)
    assert.match(h.line, /^[\x20-\x7e]+$/, `${h.slug}: plain characters only in its line`)
    assert.doesNotMatch(h.line, /guarantee|promise|certain|official|partner|approved|\bsure\b/i, `${h.slug}: its line promises something`)
    reached.add(h.slug)
  }
  assert.deepEqual(Object.keys(GUIDE_LIBRARY).sort(), [...TOPIC_PATHS].sort(), 'every study guide has articles, and only guides do')
  for (const [path, slugs] of Object.entries(GUIDE_LIBRARY)) {
    assert.ok(slugs.length >= 2 && slugs.length <= 4, `${path}: ${slugs.length} articles (two to four)`)
    assert.equal(new Set(slugs).size, slugs.length, `${path}: an article twice`)
    assert.equal(guideArticles(path).length, slugs.length)
    for (const s of slugs) { assert.ok(SLUGS.has(s), `${path} links to ${s}, which is not an article`); reached.add(s) }
  }
  assert.deepEqual([...SLUGS].filter(s => !reached.has(s)), [], 'articles that no guide and not the home page link to')
  assert.deepEqual(guideArticles('/not-a-guide'), [], 'a page with no articles has none')
})

test('every link to an article that is written by hand anywhere in the app points to a real article', () => {
  const files = []
  const walk = dir => { for (const f of readdirSync(dir)) { const p = join(dir, f); if (statSync(p).isDirectory()) { if (!p.endsWith(join('src', 'data', 'library'))) walk(p) } else if (/\.(jsx?|mjs)$/.test(f)) files.push(p) } }
  walk(join(root, 'src'))
  let found = 0
  for (const f of files) {
    for (const m of readFileSync(f, 'utf8').matchAll(/['"`]\/library\/([a-z0-9][a-z0-9-]*)['"`]/g)) {
      if (m[1] === 'article') continue   // the Admin Visits screen's name for "all the articles together", not an address
      found += 1
      assert.ok(SLUGS.has(m[1]), `${relative(root, f)} links to /library/${m[1]}, which is not an article`)
    }
  }
  assert.ok(found >= 4, 'the Daily 5 page links to articles by hand')
})

test('the home page and the guide template draw those links, and the list stays out of the text of the articles', () => {
  assert.match(readFileSync(join(root, 'src/components/Landing.jsx'), 'utf8'), /homeArticles\(\)/)
  assert.match(readFileSync(join(root, 'src/components/topics/TopicPage.jsx'), 'utf8'), /guideArticles\(content\.path\)/)
  assert.ok(!/^\s*import .* from/m.test(readFileSync(join(root, 'src/lib/libraryLinks.js'), 'utf8')), 'the list of links imports nothing, so it can never pull an article into the app')
})

// ── how they mix with the database ───────────────────────────────────────────────────────────────────────────────

const CONFIG = storeConfig({ VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON })
const BODY = `## One\n\n${'A plain sentence that says something useful about English. '.repeat(40)}\n\n## Two\n\n${'Another plain sentence for the second part of the article. '.repeat(40)}`
const dbRow = (slug, over = {}) => ({
  id: '33333333-3333-4333-8333-333333333333', status: 'published', slug, title: `The database article ${slug}`, description: 'A summary of the article that is long enough to be a proper description for a search result page.',
  category: 'grammar', body: BODY, word_count: 260, published_at: '2026-12-01T09:00:00Z', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T09:00:00Z', ...over,
})

test('the settings: built-in articles are on unless LIBRARY_BUILTIN says off', () => {
  assert.equal(storeConfig({}).builtIn, true)
  assert.equal(storeConfig({ LIBRARY_BUILTIN: '' }).builtIn, true)
  assert.equal(storeConfig({ LIBRARY_BUILTIN: 'on' }).builtIn, true)
  for (const off of ['off', 'OFF', ' Off ', 'false', 'no', '0']) assert.equal(storeConfig({ LIBRARY_BUILTIN: off }).builtIn, false, `"${off}" switches them off`)
})

test('with no database at all, the library is the built-in articles, newest first, and a reader is never told it is empty', async () => {
  const none = storeConfig({})
  const { articles, setup } = await publishedList(none)
  assert.equal(setup, false)
  assert.deepEqual(articles.map(a => a.slug), BUILT_IN.map(a => a.meta.slug), 'the same day keeps the order of the folder')
  assert.ok(articles.every(a => !('body' in a)))
  assert.equal((await publishedArticle(none, BUILT_IN[0].meta.slug)).body, builtInArticle(BUILT_IN[0].meta.slug).body)
  assert.equal(await publishedArticle(none, 'no-such-article'), null)
})

test('switched off, the library is only what the database holds', async () => {
  const off = storeConfig({ LIBRARY_BUILTIN: 'off' })
  assert.deepEqual((await publishedList(off)).articles, [])
  assert.equal(await publishedArticle(off, BUILT_IN[0].meta.slug), null)
  const db = fakeLibraryDb({ rows: [dbRow('only-in-the-database')] })
  const on = { ...CONFIG, builtIn: false }
  assert.deepEqual((await publishedList(on, { fetchFn: db.fetch })).articles.map(a => a.slug), ['only-in-the-database'])
})

test('articles from the database are listed with the built-in ones, and the newest is first', async () => {
  const db = fakeLibraryDb({ rows: [dbRow('fresh-from-a-mentor', { published_at: '2027-02-01T09:00:00Z', updated_at: '2027-02-01T09:00:00Z' }), dbRow('older-from-a-mentor'), dbRow('a-draft', { status: 'draft', published_at: null })] })
  const { articles, setup } = await publishedList(CONFIG, { fetchFn: db.fetch })
  assert.equal(setup, true)
  const slugs = articles.map(a => a.slug)
  assert.equal(slugs[0], 'fresh-from-a-mentor')
  assert.equal(slugs.at(-1), 'older-from-a-mentor')
  assert.deepEqual(slugs.slice(1, -1), BUILT_IN.map(a => a.meta.slug))
  assert.ok(!slugs.includes('a-draft'))
  assert.ok(db.calls.every(c => c.key === ANON), 'only the public key')
})

test('an article a mentor publishes at a built-in address replaces the built-in one, in the list and on its own page', async () => {
  const slug = BUILT_IN[0].meta.slug
  const db = fakeLibraryDb({ rows: [dbRow(slug, { title: 'A better version from a mentor', published_at: '2027-03-01T09:00:00Z', updated_at: '2027-03-01T09:00:00Z' })] })
  const { articles } = await publishedList(CONFIG, { fetchFn: db.fetch })
  assert.equal(articles.filter(a => a.slug === slug).length, 1, 'once')
  assert.equal(articles.find(a => a.slug === slug).title, 'A better version from a mentor')
  assert.equal(articles.length, BUILT_IN.length)
  const one = await publishedArticle(CONFIG, slug, { fetchFn: db.fetch })
  assert.equal(one.title, 'A better version from a mentor')
  assert.equal(one.body, BODY)
  // the other built-in articles are untouched
  assert.equal((await publishedArticle(CONFIG, BUILT_IN[1].meta.slug, { fetchFn: db.fetch })).body, builtInArticle(BUILT_IN[1].meta.slug).body)
})

test('a library table that was never created costs nothing: the built-in articles are all there', async () => {
  const db = fakeLibraryDb({ missingTable: true })
  const { articles, setup } = await publishedList(CONFIG, { fetchFn: db.fetch })
  assert.equal(setup, false)
  assert.equal(articles.length, BUILT_IN.length)
  assert.equal((await publishedArticle(CONFIG, BUILT_IN[0].meta.slug, { fetchFn: db.fetch })).slug, BUILT_IN[0].meta.slug)
  assert.equal(await publishedArticle(CONFIG, 'no-such-article', { fetchFn: db.fetch }), null)
})

test('a database that is down costs only its own articles: built-in ones still answer, any other address is an error and not a "not found"', async () => {
  const db = fakeLibraryDb({ down: true })
  const { articles } = await publishedList(CONFIG, { fetchFn: db.fetch })
  assert.equal(articles.length, BUILT_IN.length)
  assert.equal((await publishedArticle(CONFIG, BUILT_IN[0].meta.slug, { fetchFn: db.fetch })).slug, BUILT_IN[0].meta.slug)
  await assert.rejects(() => publishedArticle(CONFIG, 'an-article-in-the-database', { fetchFn: db.fetch }), e => e instanceof StoreError && e.code === 'unavailable')
  // with nothing built in, a database that is down is an error for the list too
  await assert.rejects(() => publishedList({ ...CONFIG, builtIn: false }, { fetchFn: db.fetch }), e => e instanceof StoreError && e.code === 'unavailable')
})

test('a database that answers with nonsense, or refuses the key, is a database that cannot answer: the built-in articles still show', async () => {
  const notJson = async () => ({ ok: true, status: 200, json: async () => { throw new SyntaxError('not json') } })
  const notRows = async () => ({ ok: true, status: 200, json: async () => ({ hello: 'world' }) })
  const refused = async () => ({ ok: false, status: 401, json: async () => ({ message: 'Invalid API key' }) })
  for (const [what, fetchFn] of [['not JSON', notJson], ['not a list', notRows], ['a refused key', refused]]) {
    const soft = await publishedList(CONFIG, { fetchFn })
    assert.equal(soft.articles.length, BUILT_IN.length, what)
    assert.equal(soft.setup, false, what)
    await assert.rejects(() => publishedArticle(CONFIG, 'an-article-in-the-database', { fetchFn }), e => e instanceof StoreError, what)
  }
})

// ── /api/library ─────────────────────────────────────────────────────────────────────────────────────────────────

const original = { fetch: globalThis.fetch, env: { ...process.env } }
function api(options = {}, env = {}) {
  const fake = fakeLibraryDb(options)
  globalThis.fetch = fake.fetch
  Object.assign(process.env, { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, LIBRARY_BUILTIN: undefined, ...env })
  for (const [k, v] of Object.entries(process.env)) if (v === undefined || v === 'undefined') delete process.env[k]
  return fake
}
test.afterEach(() => { globalThis.fetch = original.fetch; process.env = { ...original.env } })
const get = async (query = '') => { const res = await handler(new Request(`https://site.test/api/library${query}`)); return { status: res.status, body: await res.json(), headers: res.headers } }

test('/api/library lists the built-in articles even with no database settings, with no text and no private fields', async () => {
  const fake = api({}, { VITE_SUPABASE_URL: undefined, VITE_SUPABASE_ANON_KEY: undefined })
  const { status, body, headers } = await get()
  assert.equal(status, 200)
  assert.equal(body.ok, true)
  assert.deepEqual(body.articles.map(a => a.slug), BUILT_IN.map(a => a.meta.slug))
  for (const a of body.articles) assert.deepEqual(Object.keys(a).sort(), ['category', 'description', 'published', 'slug', 'title', 'updated', 'words'])
  assert.match(headers.get('cache-control'), /public/)
  assert.equal(fake.calls.length, 0, 'no database, so nothing was called')
})

test('/api/library gives one built-in article with its text and a few more to read, and a 404 for an address that is nothing', async () => {
  api({ missingTable: true })
  const slug = BUILT_IN[0].meta.slug
  const one = await get(`?slug=${slug}`)
  assert.equal(one.status, 200)
  assert.equal(one.body.article.slug, slug)
  assert.equal(one.body.article.body, builtInArticle(slug).body)
  assert.equal(one.body.article.words, builtInArticle(slug).word_count)
  assert.ok(one.body.article.body.endsWith(MADE_NOTE))
  assert.ok(one.body.related.length >= 1 && one.body.related.every(r => r.slug !== slug && !('body' in r)))
  assert.equal((await get('?slug=no-such-article')).status, 404)
  assert.equal((await get('?slug=Not_A_Slug')).status, 404)
})

test('/api/library with the database down still gives the built-in articles, and says "bad gateway" for an address that may be the database\'s', async () => {
  api({ down: true })
  assert.equal((await get()).body.articles.length, BUILT_IN.length)
  assert.equal((await get(`?slug=${BUILT_IN[0].meta.slug}`)).status, 200)
  const other = await get('?slug=an-article-in-the-database')
  assert.equal(other.status, 502)
  assert.equal(other.body.ok, false)
})

test('/api/library with LIBRARY_BUILTIN=off is the database alone, as before', async () => {
  api({ missingTable: true }, { LIBRARY_BUILTIN: 'off' })
  const empty = await get()
  assert.deepEqual(empty.body, { ok: true, articles: [], setup: false })
  assert.equal((await get(`?slug=${BUILT_IN[0].meta.slug}`)).status, 404)
})
