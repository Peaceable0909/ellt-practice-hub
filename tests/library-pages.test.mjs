// The Learning Library's public pages, from the build to the answer a visitor gets. It builds the real site (the same `vite build` the host
// runs), then asks the real Worker for each kind of address with the built files behind it and a stand-in for the database
// (tests/helpers/fakeLibraryDb.mjs). It checks that a search engine gets a complete page with its own title, address and structured data;
// that an unpublished or unknown article is a real 404; that a database that is missing or broken never damages the rest of the site;
// that nothing a writer types can break a page; and that the page the Worker sends and the page the app draws from the same data are the same.
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { handle } from '../worker/router.js'
import { PAGES } from '../src/lib/seo.js'
import { TOPIC_PAGES } from '../src/lib/topics.js'
import { GUIDE_LIBRARY, HOME_ARTICLES } from '../src/lib/libraryLinks.js'
import { articleView, indexView } from '../src/lib/library.js'
import { BUILT_IN } from '../src/data/library/index.js'
import { MADE_NOTE, builtInArticle } from '../src/lib/libraryBuiltin.js'
import { siteAssets, withWorld } from './helpers/fakeSite.mjs'
import { ANON, SERVICE, URL_BASE, fakeLibraryDb } from './helpers/fakeLibraryDb.mjs'
import { renderPage } from './helpers/render.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(root, 'node_modules/.cache', `ellt-test-library-site-${process.pid}`)
const ENV_KEYS = ['SITE_URL', 'GOOGLE_SITE_VERIFICATION', 'VITE_ADSENSE_LIVE', 'VITE_CONTACT_EMAIL']
const SITE = 'https://elltpulse.com'

before(async () => {
  const saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  try { await build({ root, logLevel: 'silent', build: { outDir: OUT, emptyOutDir: true } }) }
  finally { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }
}, { timeout: 240000 })
after(() => { rmSync(OUT, { recursive: true, force: true }) })

// ── reading HTML (no browser, so a few plain helpers) ─────────────────────────────────────────────
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'", '#x27': "'" }
const decode = s => String(s).replace(/&(amp|lt|gt|quot|apos|#39|#x27);/g, (_, e) => ENT[e])
const file = name => readFileSync(join(OUT, name), 'utf8')
function attrsOf(tag) {
  const out = {}
  for (const m of tag.matchAll(/([^\s"'<>/=]+)(?:="([^"]*)")?/g)) out[m[1].toLowerCase()] = m[2] === undefined ? '' : decode(m[2])
  return out
}
const tagsOf = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*?)/?>`, 'gi'))].map(m => attrsOf(m[1]))
const head = html => html.slice(html.indexOf('<head'), html.indexOf('</head>'))
const bodyOf = html => html.slice(html.indexOf('<body'))
const meta = (html, key) => tagsOf(head(html), 'meta').filter(m => m.name === key || m.property === key).map(m => m.content)
const canonical = html => tagsOf(head(html), 'link').filter(l => l.rel === 'canonical').map(l => l.href)
const titles = html => [...head(html).matchAll(/<title>([\s\S]*?)<\/title>/g)].map(m => decode(m[1]))
const visible = html => decode(bodyOf(html).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const h1s = html => [...bodyOf(html).matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map(m => decode(m[1].replace(/<[^>]+>/g, '')).trim())
const ldBlocks = html => [...head(html).matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]))
const ldNodes = html => ldBlocks(html).flatMap(b => b['@graph'] ?? [b])
const DATA = /<script type="application\/json" id="library-data">([\s\S]*?)<\/script>/g
const dataOf = html => { const all = [...html.matchAll(DATA)]; assert.equal(all.length, 1, 'the page carries its data exactly once'); return JSON.parse(all[0][1]) }
/** What is inside the page's root element (the part the app replaces). */
const rootOf = html => html.slice(html.indexOf('>', html.indexOf('<div id="root"')) + 1, html.lastIndexOf('</div>', html.indexOf('</body>')))
const tagsIn = html => [...html.matchAll(/<[^>]+>/g)].map(m => m[0])
const locs = xml => [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
const robots = html => meta(html, 'robots').join(' ')

// ── what the database holds, and the world the Worker runs in ─────────────────────────────────────
const BODY = [
  '## Why it matters',
  'You use the present perfect to talk about **experience**. Read the [grammar guide](/english-grammar-practice) first, and the [Cambridge dictionary](https://dictionary.cambridge.org/) when a word is new.',
  '## The form',
  '- have + past participle\n- has + past participle',
  '## A short table',
  '| Tense | Example |\n|---|---|\n| Present perfect | I have seen it |',
  '## Mistakes to avoid',
  '1. Do not use it with finished times.\n2. Do not forget the participle.',
].join('\n\n')

const row = (n, over = {}) => ({
  id: `22222222-2222-4222-8222-${String(n).padStart(12, '0')}`, status: 'published', slug: `article-number-${n}`, title: `Article number ${n} about grammar`,
  description: `A summary of article number ${n} that is long enough to be a proper description for a search result page.`,
  category: n % 2 ? 'grammar' : 'writing', body: BODY, word_count: 230, published_at: `2026-12-${String(10 + n).padStart(2, '0')}T09:00:00Z`,
  created_at: '2026-12-01T00:00:00Z', updated_at: `2026-12-${String(10 + n).padStart(2, '0')}T09:00:00Z`, ...over,
})
const DRAFT = row(3, { status: 'draft', published_at: null, slug: 'secret-draft', title: 'A draft nobody may see yet' })
const TWO = () => [row(1), row(2), DRAFT]

// The articles that come with the site are switched off here (LIBRARY_BUILTIN), so that these tests are about the database's articles alone;
// the built-in ones, and how they mix with these, are in tests/library-builtin.test.mjs.
const CONFIGURED = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, SITE_URL: undefined, LIBRARY_BUILTIN: 'off' }
const UNCONFIGURED = { VITE_SUPABASE_URL: undefined, VITE_SUPABASE_ANON_KEY: undefined, SUPABASE_SERVICE_ROLE_KEY: undefined, SITE_URL: undefined, LIBRARY_BUILTIN: 'off' }

/** One request to the Worker with the built site behind it. `db` is the database stand-in (or none); `vars` are the settings. */
async function ask(path, { db, vars = CONFIGURED, method = 'GET', origin = SITE, headers, assets = siteAssets(OUT) } = {}) {
  const calls = []
  const fetchImpl = db ? db.fetch : async (...a) => { calls.push(a); throw new Error('the page should not have called the database') }
  const res = await withWorld({ env: vars, fetch: fetchImpl }, () => handle(new Request(`${origin}${path}`, { method, headers }), { ASSETS: assets }))
  const text = await res.text()
  return { res, text, status: res.status, calls, header: name => res.headers.get(name) }
}

// ── the links into the library from the rest of the site, as the build writes them ────────────────

const hrefs = html => [...html.matchAll(/<a\b[^>]*?\shref="([^"]+)"/g)].map(m => decode(m[1]))

test('the home page, the guides and the footer of every public page lead into the library', () => {
  const home = hrefs(file('index.html'))
  assert.ok(home.includes('/library'), 'the home page links to the library index')
  for (const h of HOME_ARTICLES) assert.ok(home.includes(`/library/${h.slug}`), `the home page does not link to ${h.slug}`)
  for (const [path, slugs] of Object.entries(GUIDE_LIBRARY)) {
    const links = hrefs(file(`${path.slice(1)}.html`))
    for (const s of slugs) assert.ok(links.includes(`/library/${s}`), `${path} does not link to ${s}`)
  }
  for (const p of PAGES.filter(p => !p.dynamic && p.path !== '/')) assert.ok(hrefs(file(`${p.path.slice(1)}.html`)).includes('/library'), `the footer of ${p.path} has no link to the library`)
})

test('the Daily 5 page explains itself in words a reader and a search engine can use, with its way into the library', () => {
  const html = file('play.html')
  const words = visible(html).split(/\s+/).filter(Boolean).length
  assert.ok(words >= 450, `the Daily 5 page has ${words} words on it (450 or more, footer included)`)
  const links = hrefs(html)
  for (const slug of ['collocations-that-make-english-sound-natural', 'the-four-conditionals-with-examples', 'common-grammar-mistakes-that-cost-marks', 'paraphrasing-five-techniques']) assert.ok(links.includes(`/library/${slug}`), `the Daily 5 page does not link to ${slug}`)
  assert.ok(links.includes('/library'))
  for (const heading of ['How the Daily 5 works', 'The five questions', 'How the score works', 'Why five questions a day', 'Where to go next']) assert.ok(html.includes(`>${heading}</h`), `the Daily 5 page has no "${heading}" heading`)
})

// ── what the build writes ─────────────────────────────────────────────────────────────────────────

test('the plain library page is what a library with nothing in it shows, and it asks not to be listed', () => {
  const html = file('library.html')
  assert.ok(html.includes('<div id="root" data-prerendered="/library">'))
  assert.match(robots(html), /noindex/)
  assert.deepEqual(titles(html), ['Learning Library: English study articles | ELLTPulse'])
  assert.deepEqual(h1s(html), ['Learning Library'])
  assert.equal((html.match(/data-count="0"/g) || []).length, 1, 'the page knows it has no articles')
  for (const t of TOPIC_PAGES) assert.ok(html.includes(`href="${t.path}"`), `${t.path}: the study guides are the way out of an empty library`)
  assert.ok(!html.includes('[[LIB_'), 'no marker left in the plain page')
  assert.ok(!html.includes('id="library-data"'))
})

test('the two templates keep one head between the markers, and the places where the words go', () => {
  const index = file('library.tpl')
  const article = file('library-article.tpl')
  for (const html of [index, article]) {
    assert.equal(html.split('<!--seo:start-->').length - 1, 1)
    assert.equal(html.split('<!--seo:end-->').length - 1, 1)
    assert.ok(html.indexOf('<!--seo:start-->') < html.indexOf('<!--seo:end-->') && html.indexOf('<!--seo:end-->') < html.indexOf('</head>'))
    assert.match(head(html), /noindex/, 'a template that was served by mistake would not be listed')
  }
  for (const key of ['COUNT', 'CHIPS_HTML', 'RESULTS_HTML']) assert.ok(index.includes(`[[LIB_${key}]]`), `the index has a place for ${key}`)
  for (const key of ['SLUG', 'TITLE', 'DESCRIPTION', 'CATEGORY_LABEL', 'MINUTES', 'UPDATED', 'UPDATED_LABEL', 'TOC_HTML', 'BODY_HTML', 'RELATED_HTML']) {
    assert.ok(article.includes(`[[LIB_${key}]]`), `the article has a place for ${key}`)
  }
  assert.ok(article.includes('data-prerendered="/library/[[LIB_SLUG]]"'))
})

test('nothing else the build writes has a marker in it, and the templates ask to stay out of search results', () => {
  const pages = [...PAGES.filter(p => !p.dynamic).map(p => `${p.path === '/' ? 'index' : p.path.slice(1)}.html`), '404.html', 'app.html']
  for (const name of pages) assert.ok(!file(name).includes('[[LIB_'), `${name} has a marker in it`)
  const headers = file('_headers')
  for (const name of ['/library.tpl', '/library-article.tpl']) {
    const at = headers.indexOf(name)
    assert.ok(at >= 0, `${name} has a rule in _headers`)
    assert.match(headers.slice(at, at + 120), /X-Robots-Tag:\s*noindex/)
  }
  assert.ok(!file('sitemap.xml').includes('/library'), 'the file sitemap lists no library address (the Worker adds the published ones)')
})

// ── the library index ─────────────────────────────────────────────────────────────────────────────

test('a library with nothing published shows the plain page, listed nowhere, and never asks for more than the public key', async () => {
  const db = fakeLibraryDb({ rows: [DRAFT] })
  const { status, text, header } = await ask('/library', { db })
  assert.equal(status, 200)
  assert.equal(text, file('library.html'), 'exactly the page the build wrote')
  assert.match(robots(text), /noindex/)
  assert.ok(header('content-type').startsWith('text/html'))
  assert.ok(db.calls.every(c => c.key === ANON), 'the public page never uses the service key')
})

test('the index lists what is published, drawn on the server, with its own head and its data', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const { status, text, header } = await ask('/library', { db })
  assert.equal(status, 200)
  assert.ok(header('content-type').startsWith('text/html'))
  assert.equal(header('cache-control'), 'public, max-age=30')
  assert.ok(db.calls.length >= 1 && db.calls.every(c => c.method === 'GET' && c.key === ANON), 'it only reads, with the public key')

  // the head
  assert.deepEqual(titles(text), ['Learning Library: English study articles | ELLTPulse'])
  assert.deepEqual(canonical(text), [`${SITE}/library`])
  assert.doesNotMatch(robots(text), /noindex/, 'a library with articles is listed')
  assert.equal(meta(text, 'og:url')[0], `${SITE}/library`)
  const collection = ldNodes(text).find(n => n['@type'] === 'CollectionPage')
  assert.ok(collection, 'the page says what it is')
  assert.equal(collection.dateModified, '2026-12-12', 'it was last changed when its newest article was')
  assert.ok(!text.includes('[[LIB_'), 'every marker was filled in')
  assert.equal(titles(text).length, 1)

  // the body: complete without scripts
  const words = visible(text)
  assert.deepEqual(h1s(text), ['Learning Library'])
  assert.ok(words.includes('Article number 1 about grammar') && words.includes('Article number 2 about grammar'))
  assert.ok(!words.includes('A draft nobody may see yet'), 'a draft is never shown')
  assert.ok(text.includes('href="/library/article-number-1"') && text.includes('href="/library/article-number-2"'))
  assert.ok(!text.includes('secret-draft'))
  assert.ok(text.includes('data-category="" aria-pressed="true">All <span class="lib-chip-n">2</span>'), 'the topic buttons count the articles')
  assert.ok(text.includes('data-count="2"'))
  assert.ok(!words.includes('Loading'), 'the page is not waiting for a script')

  // the data for the app: what anyone may see, and nothing else
  const data = dataOf(text)
  assert.equal(data.kind, 'index')
  assert.deepEqual(data.articles.map(a => a.slug), ['article-number-2', 'article-number-1'], 'newest first')
  for (const a of data.articles) assert.deepEqual(Object.keys(a).sort(), ['category', 'description', 'published', 'slug', 'title', 'updated', 'words'])
})

test('a visit with a search in the address is the same page, and its address does not carry the search', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const plain = await ask('/library', { db })
  const searched = await ask('/library?q=perfect&utm_source=x', { db })
  assert.equal(searched.status, 200)
  assert.equal(searched.text, plain.text)
  assert.deepEqual(canonical(searched.text), [`${SITE}/library`])
})

test('the library says where the site is from the SITE_URL setting, as the rest of the site does', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const index = await ask('/library', { db, vars: { ...CONFIGURED, SITE_URL: 'https://learn.example.org/' } })
  assert.deepEqual(canonical(index.text), ['https://learn.example.org/library'])
  const article = await ask('/library/article-number-1', { db, vars: { ...CONFIGURED, SITE_URL: 'https://learn.example.org' } })
  assert.deepEqual(canonical(article.text), ['https://learn.example.org/library/article-number-1'])
  assert.equal(meta(article.text, 'og:url')[0], 'https://learn.example.org/library/article-number-1')
  const map = await ask('/sitemap.xml', { db, vars: { ...CONFIGURED, SITE_URL: 'https://learn.example.org' } })
  assert.ok(locs(map.text).every(u => u.startsWith('https://learn.example.org/')), 'every address in the sitemap is on that site')
})

test('a SITE_URL left on a host\'s temporary address (workers.dev) never becomes the site address: the pages and the sitemap keep the real domain', async () => {
  // This happened live: the Cloudflare setting still held the workers.dev address from before the domain, and the canonical links, the
  // share addresses and every line of the sitemap named it, so search engines were told the site lives there
  const db = fakeLibraryDb({ rows: TWO() })
  const vars = { ...CONFIGURED, SITE_URL: 'https://my-site.someone.workers.dev' }
  const index = await ask('/library', { db, vars })
  assert.deepEqual(canonical(index.text), [`${SITE}/library`])
  const article = await ask('/library/article-number-1', { db, vars })
  assert.deepEqual(canonical(article.text), [`${SITE}/library/article-number-1`])
  assert.equal(meta(article.text, 'og:url')[0], `${SITE}/library/article-number-1`)
  const map = await ask('/sitemap.xml', { db, vars })
  assert.ok(locs(map.text).length > 3, 'the sitemap has the pages and the articles')
  assert.ok(locs(map.text).every(u => u.startsWith(`${SITE}/`)), 'every address in the sitemap is on the real domain')
  for (const page of [index, article, map]) assert.ok(!page.text.includes('workers.dev'), 'the temporary address is nowhere in the answer')
})

// ── an article ────────────────────────────────────────────────────────────────────────────────────

test('an article is a complete page: its own title, address, structured data, contents list and text', async () => {
  const db = fakeLibraryDb({ rows: [row(1), row(2), row(4), DRAFT] })
  const { status, text } = await ask('/library/article-number-1', { db })
  assert.equal(status, 200)
  assert.ok(!text.includes('[[LIB_'), 'every marker was filled in')
  assert.ok(db.calls.every(c => c.method === 'GET' && c.key === ANON))

  // head
  assert.deepEqual(titles(text), ['Article number 1 about grammar | ELLTPulse'])
  assert.deepEqual(meta(text, 'description'), [row(1).description])
  assert.deepEqual(canonical(text), [`${SITE}/library/article-number-1`])
  assert.doesNotMatch(robots(text), /noindex/)
  assert.deepEqual(meta(text, 'og:type'), ['article'])
  assert.deepEqual(meta(text, 'og:title'), ['Article number 1 about grammar'], 'a shared link shows the article, and the site name beside it')
  assert.deepEqual(meta(text, 'og:site_name'), ['ELLTPulse'])
  assert.equal(meta(text, 'og:url')[0], `${SITE}/library/article-number-1`)
  const ld = ldNodes(text)
  const article = ld.find(b => b['@type'] === 'Article')
  assert.ok(article, 'Article structured data')
  assert.equal(article.headline, 'Article number 1 about grammar')
  assert.equal(article.mainEntityOfPage?.['@id'] ?? article.mainEntityOfPage, `${SITE}/library/article-number-1`)
  assert.equal(article.datePublished?.slice(0, 10), '2026-12-11')
  assert.equal(article.dateModified?.slice(0, 10), '2026-12-11')
  assert.equal(article.articleSection, 'Grammar')
  assert.equal(article.author?.['@type'], 'Organization', 'the author is the site, not an invented person')
  assert.ok(!('aggregateRating' in article) && !('review' in article), 'no invented ratings')
  const crumbs = ld.find(b => b['@type'] === 'BreadcrumbList')
  assert.deepEqual(crumbs.itemListElement.map(i => [i.position, i.name, i.item]), [
    [1, 'Home', `${SITE}/`], [2, 'Library', `${SITE}/library`], [3, 'Article number 1 about grammar', `${SITE}/library/article-number-1`],
  ])

  // body
  assert.deepEqual(h1s(text), ['Article number 1 about grammar'])
  assert.ok(text.includes('<h2 id="why-it-matters">Why it matters</h2>'))
  assert.ok(text.includes('<nav class="lib-toc" aria-label="In this article">') && text.includes('<a href="#mistakes-to-avoid">Mistakes to avoid</a>'), 'a list of the parts, linked to them')
  assert.ok(text.includes('<a href="/english-grammar-practice">grammar guide</a>'), 'an inside link stays inside')
  assert.ok(text.includes('href="https://dictionary.cambridge.org/" rel="noopener noreferrer"'), 'an outside link says so')
  assert.ok(text.includes('<th scope="col">Tense</th>'))
  assert.match(text, /<time datetime="2026-12-11">11 December 2026<\/time>/i)
  assert.ok(visible(text).includes('By ELLTPulse'))

  // more to read: the same topic first, never itself, never a draft
  const more = text.slice(text.indexOf('id="more"'))
  assert.ok(more.includes('/library/article-number-1') === false)
  assert.ok(more.indexOf('/library/article-number-4') < more.indexOf('/library/article-number-2') || !more.includes('/library/article-number-4'), 'the same topic comes first')
  assert.ok(more.includes('href="/library/article-number-2"') && more.includes('href="/library/article-number-4"'))
  assert.ok(!text.includes('secret-draft') && !visible(text).includes('A draft nobody may see yet'))

  // the data for the app
  const data = dataOf(text)
  assert.equal(data.kind, 'article')
  assert.deepEqual(Object.keys(data.article).sort(), ['body', 'category', 'description', 'published', 'slug', 'title', 'updated', 'words'])
  assert.equal(data.article.body, BODY)
  assert.ok(data.related.length >= 1 && data.related.every(a => a.slug !== 'article-number-1' && !('body' in a)))
})

test('the only article in the library has nothing to suggest, and the page does not pretend otherwise', async () => {
  const db = fakeLibraryDb({ rows: [row(1)] })
  const { status, text } = await ask('/library/article-number-1', { db })
  assert.equal(status, 200)
  assert.ok(!text.includes('More from the library') && !text.includes('lib-cards'))
})

test('a second request after a change gives the new answer: unpublished is gone, newly published is there', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  assert.equal((await ask('/library/article-number-1', { db })).status, 200)
  db.db.find(r => r.slug === 'article-number-1').status = 'draft'
  const gone = await ask('/library/article-number-1', { db })
  assert.equal(gone.status, 404)
  assert.match(gone.header('x-robots-tag') || '', /noindex/)
  assert.ok(!(await ask('/library', { db })).text.includes('article-number-1'))
  assert.ok(!locs((await ask('/sitemap.xml', { db })).text).some(u => u.includes('article-number-1')))

  db.db.push(row(5, { slug: 'a-brand-new-article', title: 'A brand new article for today' }))
  assert.equal((await ask('/library/a-brand-new-article', { db })).status, 200)
  assert.ok((await ask('/library', { db })).text.includes('A brand new article for today'))
  assert.ok(locs((await ask('/sitemap.xml', { db })).text).includes(`${SITE}/library/a-brand-new-article`))
})

// ── what nobody can break ─────────────────────────────────────────────────────────────────────────

test('words typed by a writer are only ever words: they cannot add a tag, a script, a link to a script or a marker', async () => {
  const hostile = row(7, {
    slug: 'hostile-article', category: 'grammar',
    title: 'Say "hello" & <b>bye</b> </title><script>alert(1)</script>',
    description: 'A description with "quotes", <tags>, an ampersand & a closing </script> tag that is long enough to count as one.',
    body: [
      '## Heading with <i>tags</i> & "quotes"',
      'Plain text with [[LIB_TITLE]] and [[LIB_BODY_HTML]] and </script><script>alert(2)</script> and <img src=x onerror=alert(3)> and &lt;b&gt; done.',
      '[bad link](javascript:alert(4)) and [data link](data:text/html;base64,AAAA) and [good](/library)',
      '**bold <u>text</u>** and `code` and *<em>x</em>*',
    ].join('\n\n'),
  })
  const calm = await ask('/library/article-number-1', { db: fakeLibraryDb({ rows: [row(1)] }) })
  const db = fakeLibraryDb({ rows: [hostile, row(1)] })
  const { status, text } = await ask('/library/hostile-article', { db })
  assert.equal(status, 200)

  // no tag beyond the ones a calm article has, no event handler, no script link
  const count = (html, re) => (html.match(re) || []).length
  assert.equal(count(text, /<script\b/g), count(calm.text, /<script\b/g) + 0, 'the same scripts as any other article page')
  assert.equal(count(text, /<img\b/g), count(calm.text, /<img\b/g))
  for (const tag of tagsIn(text)) assert.ok(!/\son[a-z]+\s*=|javascript:|data:text/i.test(tag), `a tag that could run something: ${tag}`)
  assert.ok(!text.includes('<b>bye</b>') && !text.includes('<i>tags</i>') && !text.includes('<u>text</u>'))

  // the words are all there, as words
  assert.deepEqual(h1s(text), [hostile.title])
  assert.equal(titles(text).length, 1)
  assert.ok(titles(text)[0].startsWith('Say "hello" & <b>bye</b>'))
  assert.ok(meta(text, 'og:title')[0].startsWith('Say "hello" & <b>bye</b>'))
  assert.equal(meta(text, 'description')[0], hostile.description)
  const words = visible(text)
  assert.ok(words.includes('Heading with <i>tags</i> & "quotes"'))
  assert.ok(words.includes('<img src=x onerror=alert(3)>') && words.includes('&lt;b&gt;'))
  assert.ok(words.includes('bad link') && words.includes('data link'), 'the words of a bad link stay, the link goes')
  assert.ok(text.includes('<a href="/library">good</a>'))

  // a marker typed by a writer is read as the writer's words, once in the page (and once in its data), not filled in with something else
  const shown = rootOf(text)
  assert.equal(count(shown, /\[\[LIB_TITLE\]\]/g), 1)
  assert.equal(count(shown, /\[\[LIB_BODY_HTML\]\]/g), 1)
  assert.ok(words.includes('Plain text with [[LIB_TITLE]] and [[LIB_BODY_HTML]]'))

  // the data stays valid and holds exactly what was written
  const data = dataOf(text)
  assert.equal(data.article.title, hostile.title)
  assert.equal(data.article.body, hostile.body)
})

test('addresses that are not an article are a real 404, never a half page', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  for (const path of ['/library/nope', '/library/secret-draft', '/library/a', '/library/not_a_slug', '/library/two%20words', '/library/a/b', '/library/..%2Fapi', '/library/article-number-1.json']) {
    const { status, text, header } = await ask(path, { db })
    assert.equal(status, 404, path)
    assert.match(header('x-robots-tag') || '', /noindex/, `${path}: a 404 is not listed`)
    assert.ok(!text.includes('library-data') && !text.includes('[[LIB_'), `${path}: no half page`)
  }
})

test('a capital letter or a closing slash is sent to the one right address, with the search kept', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const to = async path => { const r = await ask(path, { db }); return [r.status, r.header('location')] }
  assert.deepEqual(await to('/library/'), [301, '/library'])
  assert.deepEqual(await to('/library//'), [301, '/library'])
  assert.deepEqual(await to('/Library'), [301, '/library'])
  assert.deepEqual(await to('/LIBRARY/Article-Number-1'), [301, '/library/article-number-1'])
  assert.deepEqual(await to('/library/article-number-1/'), [301, '/library/article-number-1'])
  assert.deepEqual(await to('/library/?q=grammar'), [301, '/library?q=grammar'])
  assert.equal(db.calls.length, 0, 'nothing is read to work that out')
})

test('only reading is allowed: a page cannot be written to, and a HEAD request gets the headers only', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  for (const method of ['POST', 'PUT', 'DELETE', 'PATCH']) {
    const r = await ask('/library/article-number-1', { db, method })
    assert.equal(r.status, 405, method)
    assert.equal(r.header('allow'), 'GET, HEAD')
  }
  assert.equal((await ask('/library', { db, method: 'POST' })).status, 405)
  assert.equal((await ask('/sitemap.xml', { db, method: 'POST' })).status, 405)
  for (const path of ['/library', '/library/article-number-1', '/sitemap.xml']) {
    const r = await ask(path, { db, method: 'HEAD' })
    assert.equal(r.status, 200, path)
    assert.equal(r.text, '', `${path}: no body on HEAD`)
  }
  assert.deepEqual(db.db.map(r => r.slug).sort(), ['article-number-1', 'article-number-2', 'secret-draft'], 'nothing was changed')
})

// ── when the database is not there, or is not well ────────────────────────────────────────────────

test('with the database settings missing, the library is the plain page and an article is a 404, and nothing is called', async () => {
  const index = await ask('/library', { vars: UNCONFIGURED })
  assert.equal(index.status, 200)
  assert.equal(index.text, file('library.html'))
  assert.equal((await ask('/library/article-number-1', { vars: UNCONFIGURED })).status, 404)
  const map = await ask('/sitemap.xml', { vars: UNCONFIGURED })
  assert.equal(map.text, file('sitemap.xml'))
  assert.equal(index.calls.length, 0)
})

test('with the table not created yet, the same: the plain page, a 404 for an article, the file sitemap', async () => {
  const db = fakeLibraryDb({ rows: TWO(), missingTable: true })
  const index = await ask('/library', { db })
  assert.equal(index.status, 200)
  assert.equal(index.text, file('library.html'))
  assert.match(robots(index.text), /noindex/)
  assert.equal((await ask('/library/article-number-1', { db })).status, 404)
  assert.equal((await ask('/sitemap.xml', { db })).text, file('sitemap.xml'))
})

test('with the database not answering, a library page says "try again" (503) and is not listed or kept, and the sitemap is still the file', async () => {
  const db = fakeLibraryDb({ rows: TWO(), down: true })
  for (const path of ['/library', '/library/article-number-1']) {
    const { status, text, header } = await ask(path, { db })
    assert.equal(status, 503, path)
    assert.equal(header('retry-after'), '60')
    assert.equal(header('cache-control'), 'no-store')
    assert.match(header('x-robots-tag') || '', /noindex/)
    assert.match(robots(text), /noindex/)
    assert.ok(text.includes('try again'))
  }
  const map = await ask('/sitemap.xml', { db })
  assert.equal(map.status, 200)
  assert.equal(map.text, file('sitemap.xml'))
})

// The host puts the safety headers on the files it serves (public/_headers), the templates among them. The Worker writes the library's pages
// itself, so it passes those headers on: the page runs exactly the scripts its template has, and nothing else the template says (noindex) comes along.
const POLICY = `default-src 'self'; script-src 'self' 'sha256-${'B'.repeat(43)}='`
function templatesWithHeaders(extra) {
  const assets = siteAssets(OUT)
  return { fetch: async request => {
    const res = await assets.fetch(request)
    if (!/\.tpl$/.test(new URL(request.url).pathname)) return res
    const headers = new Headers(res.headers)
    for (const [k, v] of Object.entries(extra)) headers.set(k, v)
    return new Response(await res.text(), { status: res.status, headers })
  } }
}

test('a library page carries the safety headers of the template it is made from, and not the template\'s own noindex or caching', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const assets = templatesWithHeaders({
    'Content-Security-Policy': POLICY, 'X-Frame-Options': 'SAMEORIGIN', 'Strict-Transport-Security': 'max-age=31536000',
    'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'max-age=999999',
  })
  for (const path of ['/library', '/library/article-number-1']) {
    const { status, header } = await ask(path, { db, assets })
    assert.equal(status, 200, path)
    assert.equal(header('content-security-policy'), POLICY, `${path}: the policy of the template`)
    assert.equal(header('x-content-type-options'), 'nosniff', path)
    assert.equal(header('permissions-policy') !== null, true, path)
    assert.equal(header('x-robots-tag'), null, `${path}: a public page must not inherit the template's noindex`)
    assert.equal(header('cache-control'), 'public, max-age=30', path)
  }
})

test('a library page made from a template that has no policy sends the basic headers and invents no policy', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const { status, header } = await ask('/library', { db })
  assert.equal(status, 200)
  assert.equal(header('content-security-policy'), null)
  for (const name of ['x-content-type-options', 'x-frame-options', 'strict-transport-security', 'referrer-policy', 'permissions-policy', 'cross-origin-opener-policy']) assert.ok(header(name), name)
})

test('the "try again" page has a small policy of its own and the basic headers', async () => {
  const db = fakeLibraryDb({ rows: TWO(), down: true })
  const { status, header } = await ask('/library', { db })
  assert.equal(status, 503)
  assert.equal(header('content-security-policy'), "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'")
  assert.equal(header('x-content-type-options'), 'nosniff')
  assert.ok(header('strict-transport-security'))
})

test('a broken database cannot touch any other page, and the other pages never reach it', async () => {
  const db = fakeLibraryDb({ rows: TWO(), down: true })
  for (const path of ['/', '/about', '/english-grammar-practice', '/privacy', '/nothing-here', '/today']) {
    const { status } = await ask(path, { db })
    assert.equal(status, path === '/nothing-here' ? 404 : 200, path)
  }
  assert.equal(db.calls.length, 0)
})

// ── the sitemap ───────────────────────────────────────────────────────────────────────────────────

test('the sitemap lists the library and each published article, with the day it was changed, on top of every other page', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const { status, text, header } = await ask('/sitemap.xml', { db })
  assert.equal(status, 200)
  assert.ok(header('content-type').startsWith('application/xml'))
  const urls = locs(text)
  const fixed = PAGES.filter(p => !p.dynamic)
  assert.equal(urls.length, fixed.length + 3)
  for (const p of fixed) assert.ok(urls.includes(`${SITE}${p.path === '/' ? '/' : p.path}`), `${p.path} is still listed`)
  assert.ok(urls.includes(`${SITE}/library`) && urls.includes(`${SITE}/library/article-number-1`) && urls.includes(`${SITE}/library/article-number-2`))
  assert.ok(!urls.some(u => u.includes('secret-draft')))
  assert.equal(new Set(urls).size, urls.length, 'no address twice')
  assert.match(text, /<loc>https:\/\/elltpulse\.com\/library\/article-number-1<\/loc>\s*<lastmod>2026-12-11<\/lastmod>/)
})

test('with nothing published the sitemap is exactly the file the build wrote', async () => {
  const db = fakeLibraryDb({ rows: [DRAFT] })
  const { text } = await ask('/sitemap.xml', { db })
  assert.equal(text, file('sitemap.xml'))
  assert.ok(!locs(text).some(u => u.includes('/library')))
})

// ── the public data address ───────────────────────────────────────────────────────────────────────

test('/api/library gives the published articles to anyone, through the same Worker', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const list = await ask('/api/library', { db })
  assert.equal(list.status, 200)
  assert.deepEqual(JSON.parse(list.text).articles.map(a => a.slug), ['article-number-2', 'article-number-1'])
  const one = await ask('/api/library?slug=article-number-1', { db })
  assert.equal(JSON.parse(one.text).article.slug, 'article-number-1')
  assert.equal((await ask('/api/library?slug=secret-draft', { db })).status, 404)
})

// ── the page from the server and the page from the app ────────────────────────────────────────────

const quiet = () => {}
const normal = html => html.replace(/<!-- -->/g, '').replace(/\s+/g, ' ').trim()

test('an article from the Worker and the same article drawn by the app from its data are the same page', async () => {
  const db = fakeLibraryDb({ rows: [row(1), row(2), row(4)] })
  const { text } = await ask('/library/article-number-1', { db })
  const data = dataOf(text)
  const view = articleView(data.article, data.related)
  const app = await renderPage('src/components/library/LibraryArticle.jsx', { route: '/library/article-number-1', props: { view, loggedIn: false, dark: true, setDark: quiet } })
  assert.equal(normal(app), normal(rootOf(text)))
})

test('the library index from the Worker and the same list drawn by the app from its data are the same page', async () => {
  const db = fakeLibraryDb({ rows: TWO() })
  const { text } = await ask('/library', { db })
  const data = dataOf(text)
  const app = await renderPage('src/components/library/LibraryIndex.jsx', { route: '/library', props: { view: indexView(data.articles), loggedIn: false, dark: true, setDark: quiet } })
  assert.equal(normal(app), normal(rootOf(text)))
})

// ── the articles that come with the site ──────────────────────────────────────────────────────────
// Everything above is about the database's articles alone (LIBRARY_BUILTIN is off). From here the built-in articles are on, as they are
// for a visitor: the library is never empty and never "busy" because of the database.

const WITH_BUILT_IN = { ...CONFIGURED, LIBRARY_BUILTIN: undefined }
const NO_DATABASE = { ...UNCONFIGURED, LIBRARY_BUILTIN: undefined }
const FIRST = BUILT_IN[0]
const built = a => `/library/${a.meta.slug}`

test('with no database at all, the library is a complete page that search engines may list, and the database is never called', async () => {
  const { status, text, calls } = await ask('/library', { vars: NO_DATABASE })
  assert.equal(status, 200)
  assert.equal(calls.length, 0, 'nothing was sent anywhere')
  assert.doesNotMatch(robots(text), /noindex/, 'a library with articles is listed')
  assert.deepEqual(canonical(text), [`${SITE}/library`])
  assert.ok(!text.includes('[[LIB_'))
  const words = visible(text)
  for (const a of BUILT_IN) {
    assert.ok(text.includes(`href="${built(a)}"`), `${a.meta.slug} is linked from the index`)
    assert.ok(words.includes(a.meta.title), `${a.meta.slug}: its title is on the page`)
  }
  assert.ok(text.includes(`data-count="${BUILT_IN.length}"`))
  const data = dataOf(text)
  assert.equal(data.kind, 'index')
  assert.deepEqual(data.articles.map(a => a.slug).sort(), BUILT_IN.map(a => a.meta.slug).sort())
  for (const a of data.articles) assert.ok(!('body' in a), 'the index carries no text')
  const collection = ldNodes(text).find(n => n['@type'] === 'CollectionPage')
  assert.equal(collection.dateModified, BUILT_IN.map(a => a.meta.updated).sort().at(-1))
})

test('with the built-in articles and a temporary address in SITE_URL, the pages and the sitemap still name the real domain', async () => {
  const vars = { ...NO_DATABASE, SITE_URL: 'https://my-site.someone.workers.dev' }
  const map = await ask('/sitemap.xml', { vars })
  const addresses = locs(map.text)
  assert.ok(addresses.includes(`${SITE}/library`))
  for (const a of BUILT_IN) assert.ok(addresses.includes(`${SITE}${built(a)}`), `${a.meta.slug} is in the sitemap, on the real domain`)
  assert.ok(addresses.every(u => u.startsWith(`${SITE}/`)), 'every address in the sitemap is on the real domain')
  const index = await ask('/library', { vars })
  assert.deepEqual(canonical(index.text), [`${SITE}/library`])
  const article = await ask(built(FIRST), { vars })
  assert.deepEqual(canonical(article.text), [`${SITE}${built(FIRST)}`])
  assert.equal(meta(article.text, 'og:url')[0], `${SITE}${built(FIRST)}`)
  for (const page of [map, index, article]) assert.ok(!page.text.includes('workers.dev'))
})

test('a built-in article is a complete page: its own title, address, structured data, contents list, text and more to read', async () => {
  const { status, text, calls } = await ask(built(FIRST), { vars: NO_DATABASE })
  assert.equal(status, 200)
  assert.equal(calls.length, 0)
  assert.ok(!text.includes('[[LIB_'))
  assert.ok(titles(text)[0].startsWith(FIRST.meta.title))
  assert.equal(titles(text).length, 1)
  assert.deepEqual(canonical(text), [`${SITE}${built(FIRST)}`])
  assert.equal(meta(text, 'description')[0], FIRST.meta.description)
  assert.doesNotMatch(robots(text), /noindex/)
  assert.deepEqual(h1s(text), [FIRST.meta.title])
  const article = ldNodes(text).find(n => n['@type'] === 'Article')
  assert.equal(article.headline, FIRST.meta.title)
  assert.equal(article.datePublished, FIRST.meta.published)
  assert.equal(article.dateModified, FIRST.meta.updated)
  assert.equal(article.wordCount, builtInArticle(FIRST.meta.slug).word_count)
  // the text itself, without running a script
  const words = visible(text)
  const firstSentence = FIRST.body.trim().split('\n')[0].replace(/[*_`]/g, '').slice(0, 60)
  assert.ok(words.includes(firstSentence), 'the opening of the article is on the page')
  assert.ok(words.includes(MADE_NOTE.replaceAll('*', '')), 'and how it was made, at the end')
  for (const h of FIRST.body.match(/^## .+$/gm)) assert.ok(words.includes(h.slice(3).replace(/[*_`]/g, '')), `the part "${h}" is on the page`)
  assert.ok(text.includes('id="lib-practise"') && text.includes('href="/today?signup=1"'), 'and the way to practise on the site')
  const data = dataOf(text)
  assert.equal(data.kind, 'article')
  assert.equal(data.article.slug, FIRST.meta.slug)
  assert.ok(data.related.length >= 1 && data.related.every(r => r.slug !== FIRST.meta.slug), 'more to read, never itself')
})

test('the sitemap lists the library and every built-in article with the day it changed, with or without a database', async () => {
  for (const [name, vars, db] of [['no database', NO_DATABASE, undefined], ['an empty library table', WITH_BUILT_IN, fakeLibraryDb({ rows: [] })], ['a missing table', WITH_BUILT_IN, fakeLibraryDb({ missingTable: true })]]) {
    const { status, text } = await ask('/sitemap.xml', { vars, db })
    assert.equal(status, 200, name)
    const urls = locs(text)
    assert.ok(urls.includes(`${SITE}/library`), name)
    for (const a of BUILT_IN) assert.ok(urls.includes(`${SITE}${built(a)}`), `${name}: ${a.meta.slug}`)
    assert.equal(urls.length, PAGES.filter(p => !p.dynamic).length + 1 + BUILT_IN.length, `${name}: every fixed page, the library, and each article`)
    assert.equal(new Set(urls).size, urls.length, `${name}: no address twice`)
    assert.ok(text.includes(`<loc>${SITE}${built(FIRST)}</loc><lastmod>${FIRST.meta.updated}</lastmod>`) || new RegExp(`<loc>${SITE}${built(FIRST)}</loc>\\s*<lastmod>${FIRST.meta.updated}</lastmod>`).test(text), name)
  }
})

test('a table that was never created, or an empty one, costs the library nothing; an address that is not an article is still a real 404', async () => {
  for (const db of [fakeLibraryDb({ missingTable: true }), fakeLibraryDb({ rows: [] })]) {
    assert.equal((await ask('/library', { db, vars: WITH_BUILT_IN })).status, 200)
    assert.equal((await ask(built(FIRST), { db, vars: WITH_BUILT_IN })).status, 200)
    assert.equal((await ask('/library/no-such-article-at-all', { db, vars: WITH_BUILT_IN })).status, 404)
    assert.ok(db.calls.every(c => c.key === ANON), 'the public key only')
  }
})

test('a database that is down takes only its own articles: built-in pages answer, and an address that may be the database\'s says "try again"', async () => {
  const down = () => fakeLibraryDb({ down: true })
  const index = await ask('/library', { db: down(), vars: WITH_BUILT_IN })
  assert.equal(index.status, 200)
  assert.ok(index.text.includes(`href="${built(FIRST)}"`))
  assert.equal((await ask(built(FIRST), { db: down(), vars: WITH_BUILT_IN })).status, 200)
  const other = await ask('/library/an-article-in-the-database', { db: down(), vars: WITH_BUILT_IN })
  assert.equal(other.status, 503, 'not a 404: the article may exist')
  assert.equal(other.header('cache-control'), 'no-store')
  assert.equal(other.header('retry-after'), '60')
  const map = await ask('/sitemap.xml', { db: down(), vars: WITH_BUILT_IN })
  assert.equal(map.status, 200)
  assert.ok(locs(map.text).includes(`${SITE}${built(FIRST)}`))
})

test('articles the mentors publish are listed with the built-in ones, and one at a built-in address is the one shown', async () => {
  const fresh = row(7, { slug: 'fresh-from-a-mentor', title: 'Fresh from a mentor about grammar', published_at: '2027-02-01T09:00:00Z', updated_at: '2027-02-01T09:00:00Z' })
  const better = row(8, { slug: FIRST.meta.slug, title: 'A better version from a mentor', published_at: '2027-03-01T09:00:00Z', updated_at: '2027-03-01T09:00:00Z' })
  const db = fakeLibraryDb({ rows: [fresh, better, DRAFT] })
  const index = await ask('/library', { db, vars: WITH_BUILT_IN })
  const data = dataOf(index.text)
  assert.deepEqual(data.articles.map(a => a.slug).sort(), [...BUILT_IN.map(a => a.meta.slug), 'fresh-from-a-mentor'].sort())
  assert.equal(data.articles.find(a => a.slug === FIRST.meta.slug).title, 'A better version from a mentor')
  assert.ok(!index.text.includes('secret-draft'))
  const one = await ask(built(FIRST), { db, vars: WITH_BUILT_IN })
  assert.deepEqual(h1s(one.text), ['A better version from a mentor'])
  assert.ok(!visible(one.text).includes(FIRST.meta.title), 'the built-in text is replaced, not shown beside it')
  const theirs = await ask('/library/fresh-from-a-mentor', { db, vars: WITH_BUILT_IN })
  assert.equal(theirs.status, 200)
  const map = await ask('/sitemap.xml', { db, vars: WITH_BUILT_IN })
  assert.equal(locs(map.text).length, PAGES.filter(p => !p.dynamic).length + 1 + BUILT_IN.length + 1)
})

test('a built-in article from the Worker and the same article drawn by the app from its data are the same page', async () => {
  const { text } = await ask(built(FIRST), { vars: NO_DATABASE })
  const data = dataOf(text)
  const view = articleView(data.article, data.related)
  const app = await renderPage('src/components/library/LibraryArticle.jsx', { route: built(FIRST), props: { view, loggedIn: false, dark: true, setDark: quiet } })
  assert.equal(normal(app), normal(rootOf(text)))
})

test('the library index of the built-in articles from the Worker and the same list drawn by the app are the same page', async () => {
  const { text } = await ask('/library', { vars: NO_DATABASE })
  const data = dataOf(text)
  const app = await renderPage('src/components/library/LibraryIndex.jsx', { route: '/library', props: { view: indexView(data.articles), loggedIn: false, dark: true, setDark: quiet } })
  assert.equal(normal(app), normal(rootOf(text)))
})
