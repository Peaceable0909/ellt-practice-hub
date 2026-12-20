// What the library's pages do in the browser, apart from drawing: taking the data the Worker put in the page (once), asking the server for
// anything else, and deciding which clicks on links written as HTML text stay inside the app. A small stand-in for the page is enough.
import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { buildLibraryHead } from '../src/lib/seo.js'
import { newestDay } from '../src/lib/libraryCore.js'
import { loadModule } from './helpers/render.mjs'

const real = { document: globalThis.document, fetch: globalThis.fetch }
afterEach(() => { globalThis.document = real.document; globalThis.fetch = real.fetch })

/** A fresh copy of the module, so that "the first page has been shown" starts false in each test. */
let copies = 0
const fresh = () => import(`../src/lib/libraryClient.js?copy=${++copies}`)

const pageWith = json => ({ getElementById: id => (id === 'library-data' && json !== null ? { textContent: typeof json === 'string' ? json : JSON.stringify(json) } : null) })
const ARTICLE = { kind: 'article', article: { slug: 'present-perfect', title: 'T', description: 'D', category: 'grammar', body: '## A\n\ntext', words: 230, published: '2026-12-11', updated: '2026-12-12' }, related: [] }
const INDEX = { kind: 'index', articles: [{ slug: 'present-perfect', title: 'T', description: 'D', category: 'grammar', words: 230, published: '2026-12-11', updated: '2026-12-12' }] }

test('the data in the page is used for the page it is for, and for no other', async () => {
  const { embeddedData } = await fresh()
  globalThis.document = pageWith(ARTICLE)
  assert.equal(embeddedData('article', 'present-perfect').article.slug, 'present-perfect')
  assert.equal(embeddedData('article', 'another-article'), null, 'another article is another page')
  assert.equal(embeddedData('index'), null, 'an article page does not hold the list')
  globalThis.document = pageWith(INDEX)
  assert.equal(embeddedData('index').articles.length, 1)
  assert.equal(embeddedData('article', 'present-perfect'), null)
})

test('data that is missing, damaged or the wrong shape is ignored, never an error', async () => {
  const { embeddedData } = await fresh()
  for (const doc of [null, '', '{not json', 'null', '[]', JSON.stringify({ kind: 'article' }), JSON.stringify({ kind: 'article', article: { slug: 'present-perfect' } }), JSON.stringify({ kind: 'index', articles: 'many' })]) {
    globalThis.document = pageWith(doc)
    assert.equal(embeddedData('article', 'present-perfect'), null, String(doc))
    assert.equal(embeddedData('index'), null, String(doc))
  }
  globalThis.document = undefined
  assert.equal(embeddedData('index'), null, 'no page at all (the server build)')
})

test('the data is for the page that opened first: after that, a visit asks the server again', async () => {
  const { embeddedData, spendEmbedded } = await fresh()
  globalThis.document = pageWith(INDEX)
  assert.ok(embeddedData('index'))
  spendEmbedded()
  assert.equal(embeddedData('index'), null)
})

test('asking the server: the list, one article, and every way it can fail', async () => {
  const { fetchArticle, fetchIndex } = await fresh()
  const seen = []
  globalThis.fetch = async (url, init) => { seen.push([url, init?.headers?.Accept]); return new Response(JSON.stringify({ ok: true, articles: [{ slug: 'a-b-c' }] }), { status: 200 }) }
  assert.deepEqual(await fetchIndex(), { ok: true, articles: [{ slug: 'a-b-c' }] })
  assert.deepEqual(seen[0], ['/api/library', 'application/json'])
  await fetchArticle('a b&c')
  assert.equal(seen[1][0], '/api/library?slug=a%20b%26c', 'the address is made safe')

  globalThis.fetch = async () => new Response(JSON.stringify({ ok: false, error: 'not_found' }), { status: 404 })
  assert.deepEqual(await fetchArticle('nope-nope'), { ok: false, status: 404 })
  globalThis.fetch = async () => new Response('<html>oops</html>', { status: 502 })
  assert.deepEqual(await fetchIndex(), { ok: false, status: 502 })
  globalThis.fetch = async () => new Response('{"ok":true}', { status: 200 })
  assert.deepEqual(await fetchIndex(), { ok: true }, 'an answer with no articles is still an answer')
  globalThis.fetch = async () => { throw new TypeError('offline') }
  assert.deepEqual(await fetchIndex(), { ok: false, status: 0 })
})

// ── links written as HTML text ────────────────────────────────────────────────────────────────────

function click(href, { button = 0, target = '', download = false, ...modifiers } = {}) {
  const link = href === null ? null : { getAttribute: () => href, target, hasAttribute: name => name === 'download' && download }
  const event = { button, defaultPrevented: false, ...modifiers, target: { closest: () => link }, preventDefault() { this.defaultPrevented = true } }
  return event
}

test('a link to a page of the site moves inside the app; every other link is left to the browser', async () => {
  const { internalLinks } = await fresh()
  const went = []
  const follow = internalLinks(to => went.push(to))
  const stays = ['/library', '/library/present-perfect', '/english-grammar-practice', '/privacy', '/today', '/learn/unit-1', '/library/present-perfect#the-form', '/library?q=perfect']
  for (const href of stays) { const e = click(href); follow(e); assert.ok(e.defaultPrevented, `${href} stays in the app`) }
  assert.deepEqual(went, stays)

  went.length = 0
  const leaves = ['https://example.org/x', '//example.org/x', '#the-form', 'mailto:hello@example.org', '/api/library', '/audio/clip.mp3', '/not-a-page-of-this-site', '/library/Not_A_Slug', 'javascript:alert(1)', '', 'relative/link']
  for (const href of leaves) { const e = click(href); follow(e); assert.ok(!e.defaultPrevented, `${href} is left to the browser`) }
  assert.deepEqual(went, [])
})

test('a click with a modifier key, a middle click, a new-tab link or a download is never taken over', async () => {
  const { internalLinks } = await fresh()
  const went = []
  const follow = internalLinks(to => went.push(to))
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }, { target: '_blank' }, { download: true }]) {
    const e = click('/library', extra); follow(e); assert.ok(!e.defaultPrevented, JSON.stringify(extra))
  }
  const handled = click('/library'); handled.defaultPrevented = true; follow(handled)
  const noLink = click(null); follow(noLink)
  assert.deepEqual(went, [], 'nothing moved')
})

// ── the head follows the newest article ───────────────────────────────────────────────────────────

test('the library is "modified" on the day its newest article changed', () => {
  assert.equal(newestDay([]), '')
  assert.equal(newestDay([{ updated: '2026-12-12', published: '2026-12-01' }, { updated: '', published: '2026-12-20' }, { updated: '2026-12-15' }]), '2026-12-20')
  const modified = head => head.jsonLd['@graph'].find(n => n['@type'] === 'CollectionPage').dateModified
  assert.equal(modified(buildLibraryHead('https://elltpulse.com', { count: 2, updated: '2026-12-15' })), '2026-12-15')
  assert.equal(modified(buildLibraryHead('https://elltpulse.com', { count: 0 })), '2026-12-20', 'with nothing to go by, the date the page was made')
  assert.match(buildLibraryHead('https://elltpulse.com', { count: 0 }).robots, /noindex/)
  assert.doesNotMatch(buildLibraryHead('https://elltpulse.com', { count: 1 }).robots, /noindex/)
})

// ── what a mentor is told ─────────────────────────────────────────────────────────────────────────

test('when saving fails, a mentor is told what to do in plain words; with no sign-in nothing is sent', async () => {
  const { libraryAdvice, callLibrary } = await loadModule('src/lib/libraryApi.js')
  assert.match(libraryAdvice({ error: 'library_not_set_up' }).text, /docs\/sql\/library\.sql/)
  assert.match(libraryAdvice({ error: 'needs_service_key' }).text, /SUPABASE_SERVICE_ROLE_KEY/)
  assert.match(libraryAdvice({ error: 'not_connected' }).text, /VITE_SUPABASE_URL/)
  assert.match(libraryAdvice({ error: 'forbidden' }).text, /MENTOR_EMAILS/)
  assert.equal(libraryAdvice({ error: 'something_else', message: 'The server said no.' }).text, 'The server said no.')
  assert.ok(libraryAdvice(null).text.length > 10, 'even with nothing to go on, there is something to say')
  globalThis.fetch = async () => { throw new Error('nothing should be sent without a sign-in') }
  const res = await callLibrary('whoami')
  assert.deepEqual([res.ok, res.status, res.error], [false, 401, 'unauthorized'])
})
