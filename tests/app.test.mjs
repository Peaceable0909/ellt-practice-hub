// ELLTPulse as an installable app: the service worker (public/sw.js, run here with a pretend browser: caches, a network that can fail
// and events), the page it shows without a connection, the manifest, the header rules, and how the app starts the worker.
// The install prompt itself is in tests/install.test.mjs. The real thing in a real browser is checked as described in docs/APP.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import vm from 'node:vm'
import { APP_PATHS, pageFor, isAppPath } from '../src/lib/seo.js'
import { registerServiceWorker } from '../src/lib/serviceWorker.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const SOURCE = read('public/sw.js')
const BASE = 'https://elltpulse.com'

// ── a pretend browser around the worker ───────────────────────────────────────────────────────────────────────────────
const basic = res => Object.defineProperty(res, 'type', { value: 'basic' })
const page = (body, { status = 200, headers = {} } = {}) => basic(new Response(body, { status, headers: { 'content-type': 'text/html; charset=utf-8', ...headers } }))
const file = (body, type = 'text/javascript') => basic(new Response(body, { status: 200, headers: { 'content-type': type } }))
const req = (path, { method = 'GET', mode = 'cors', destination = '', headers = {} } = {}) => ({ url: path.startsWith('http') ? path : BASE + path, method, mode, destination, headers: new Headers(headers) })
const nav = path => req(path, { mode: 'navigate', destination: 'document' })
const tick = () => new Promise(resolve => setImmediate(resolve))
async function until(test, what = 'something') {
  for (let i = 0; i < 200; i += 1) { if (test()) return; await tick() }
  throw new Error(`gave up waiting for ${what}`)
}

// Cache storage that keeps its entries in the order they were put (a second put of the same address moves it to the end)
function makeCaches() {
  const stores = new Map()
  const keyOf = r => (typeof r === 'string' ? new URL(r, BASE).href : r.url)
  class Cache {
    constructor() { this.map = new Map() }
    async put(r, res) { const k = keyOf(r); this.map.delete(k); this.map.set(k, { request: typeof r === 'string' ? { url: k } : r, res }) }
    async match(r) { const e = this.map.get(keyOf(r)); return e ? e.res.clone() : undefined }
    async delete(r) { return this.map.delete(keyOf(r)) }
    async keys() { return [...this.map.values()].map(e => e.request) }
    paths() { return [...this.map.keys()].map(k => k.slice(BASE.length)) }
  }
  return {
    stores,
    async open(name) { if (!stores.has(name)) stores.set(name, new Cache()); return stores.get(name) },
    async keys() { return [...stores.keys()] },
    async delete(name) { return stores.delete(name) },
  }
}

function load({ source = SOURCE } = {}) {
  const caches = makeCaches()
  const calls = []
  const routes = new Map()
  const listeners = {}
  const timers = []
  const log = { skipWaiting: 0, claim: 0, unregister: 0 }
  const route = (path, make) => routes.set(BASE + path, make)
  const fetchImpl = async (input, init = {}) => {
    const url = typeof input === 'string' ? new URL(input, BASE).href : input.url
    calls.push({ url, path: url.slice(BASE.length), cache: init.cache })
    // The site answers the same page whatever is in the query, and with or without an ending slash
    const u = new URL(url)
    const make = routes.get(url) || routes.get(u.origin + u.pathname.replace(/(.)\/$/, '$1'))
    if (!make) throw new TypeError('Failed to fetch')
    return make()
  }
  const self = {
    location: new URL(`${BASE}/sw.js`),
    addEventListener: (type, fn) => { listeners[type] = fn },
    skipWaiting: async () => { log.skipWaiting += 1 },
    clients: { claim: async () => { log.claim += 1 } },
    registration: { unregister: async () => { log.unregister += 1 } },
  }
  const context = vm.createContext({ self, caches, fetch: fetchImpl, Response, URL, Promise, setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length } })
  vm.runInContext(source, context)

  // Send the worker an event, as the browser would, and collect what it answered and what it asked to wait for
  function dispatch(type, init = {}) {
    const waits = []
    const out = { handled: false, response: null }
    const event = { ...init, waitUntil: p => { waits.push(Promise.resolve(p)) }, respondWith: p => { out.handled = true; out.response = Promise.resolve(p) } }
    listeners[type](event)
    out.settle = async () => { await Promise.all(waits); await tick() }
    return out
  }
  const get = request => dispatch('fetch', { request })
  return { caches, calls, routes, route, timers, log, dispatch, get, listeners,
    pages: () => caches.stores.get('ellt-pages-v1'), files: () => caches.stores.get('ellt-files-v1') }
}

const SHELL_HTML = '<!doctype html><link rel="modulepreload" crossorigin href="/assets/react-vendor-A1.js"><link rel="stylesheet" crossorigin href="/assets/index-B2.css"><script type="module" crossorigin src="/assets/index-C3.js"></script><img src="/img/logo.png"><script src="https://cdn.example.com/assets/not-ours.js"></script><div id="root"></div>'
const OFFLINE_HTML = '<!doctype html><title>You are offline</title>'

function online(w) {
  w.route('/offline', () => page(OFFLINE_HTML))
  w.route('/app', () => page(SHELL_HTML))
  w.route('/assets/react-vendor-A1.js', () => file('vendor'))
  w.route('/assets/index-B2.css', () => file('css', 'text/css'))
  w.route('/assets/index-C3.js', () => file('entry'))
}
const text = async res => res.text()

// ── what the worker leaves alone ──────────────────────────────────────────────────────────────────────────────────────
test('the worker answers only this site\'s pages, scripts and pictures: everything else goes straight to the internet', () => {
  const w = load()
  const left = [
    req('/api/email', { method: 'POST' }),
    req('/api/library?x=1'),
    nav('/api/email'),
    nav('/sw.js'),
    nav('/sitemap.xml'),
    nav('/robots.txt'),
    nav('/ads.txt'),
    nav('/.well-known/assetlinks.json'),
    req('/today', { method: 'POST', mode: 'navigate' }),
    req('/assets/index-C3.js', { headers: { range: 'bytes=0-9' } }),
    req('https://fonts.googleapis.com/css2?family=Fredoka', { mode: 'navigate' }),
    req('https://xyz.supabase.co/rest/v1/results'),
    req('https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js'),
    req('https://elltpulse.com.evil.example/assets/a.js'),
    req('/audio/listening-1.mp3', { destination: 'audio' }),
    req('/manifest.webmanifest', { destination: 'manifest' }),
    req('/data.json'),
  ]
  for (const r of left) assert.equal(w.get(r).handled, false, `${r.method} ${r.url} must not be answered by the worker`)
  assert.equal(w.get(req('https://other.example/pic.png', { destination: 'image' })).handled, false)
})

test('the three kinds of request it does answer: pages, files under /assets and pictures', async () => {
  const w = load(); online(w)
  w.route('/today', () => page('the app'))
  w.route('/img/logo.png', () => file('logo', 'image/png'))
  for (const r of [nav('/today'), req('/assets/index-C3.js', { destination: 'script' }), req('/img/logo.png', { destination: 'image' })]) {
    const e = w.get(r)
    assert.equal(e.handled, true, `${r.url} must be answered by the worker`)
    assert.equal((await e.response).status, 200)
    await e.settle()
  }
})

// ── install and activate ───────────────────────────────────────────────────────────────────────────────────────────────
test('install keeps the offline page, the app shell and the files the shell starts with, asking the internet only where a fresh copy matters', async () => {
  const w = load(); online(w)
  const e = w.dispatch('install'); await e.settle()
  assert.deepEqual(w.pages().paths().sort(), ['/app', '/offline'])
  assert.deepEqual(w.files().paths().sort(), ['/assets/index-B2.css', '/assets/index-C3.js', '/assets/react-vendor-A1.js'], 'only the files under /assets of this site, nothing from another site or a picture')
  for (const c of w.calls.filter(c => ['/offline', '/app'].includes(c.path))) assert.equal(c.cache, 'reload', `${c.path} must be fetched fresh, not from the browser's own copy`)
  for (const c of w.calls.filter(c => c.path.startsWith('/assets/'))) assert.equal(c.cache, undefined, `${c.path} has a hash in its name and was just downloaded for the page: the browser's copy is used, so the visitor's data is not spent twice`)
  assert.equal(w.log.skipWaiting, 1, 'a new worker takes over at once')
})

test('install never fails because the internet is down or a file is missing: the worker still starts', async () => {
  const w = load()
  await w.dispatch('install').settle()
  assert.equal(w.log.skipWaiting, 1)
  const w2 = load(); online(w2); w2.routes.delete(BASE + '/assets/index-B2.css')
  await w2.dispatch('install').settle()
  assert.equal(w2.log.skipWaiting, 1)
  assert.ok(w2.files().paths().includes('/assets/index-C3.js'), 'the other files were still kept')
  // an error page or a redirect is not a copy worth keeping
  const w3 = load(); online(w3)
  w3.route('/offline', () => page('nope', { status: 404 }))
  await w3.dispatch('install').settle()
  assert.ok(!w3.pages().paths().includes('/offline'))
})

test('activate removes the copies of older versions, leaves other caches alone, and takes over the open pages', async () => {
  const w = load()
  for (const name of ['ellt-pages-v0', 'ellt-files-v0', 'ellt-pages-v1', 'ellt-files-v1', 'somebody-elses-cache']) await w.caches.open(name)
  await w.dispatch('activate').settle()
  assert.deepEqual([...w.caches.stores.keys()].sort(), ['ellt-files-v1', 'ellt-pages-v1', 'somebody-elses-cache'])
  assert.equal(w.log.claim, 1)
})

// ── pages: the internet first ──────────────────────────────────────────────────────────────────────────────────────────
test('a page comes from the internet, and what came is kept as the newest copy', async () => {
  const w = load(); online(w)
  w.route('/play', () => page('play one'))
  const a = w.get(nav('/play'))
  assert.equal(await text(await a.response), 'play one')
  await a.settle()
  assert.equal(await text(await w.pages().match('/play')), 'play one')
  w.route('/play', () => page('play two'))
  const b = w.get(nav('/play'))
  assert.equal(await text(await b.response), 'play two', 'a visitor gets the newest page, not the copy')
  await b.settle()
  assert.equal(await text(await w.pages().match('/play')), 'play two')
})

test('a copy is kept under the address alone: no query, no ending slash, and one shell for every signed-in address', async () => {
  const w = load(); online(w)
  w.route('/', () => page('home'))
  w.route('/privacy', () => page('privacy'))
  for (const path of ['/?code=one-time-sign-in-code&state=x', '/privacy/', '/today?signup=1', '/learn/unit-1/lesson-2', '/det/reading', '/mentor']) {
    w.route(path.replace(/\?.*$/, '').replace(/(.)\/$/, '$1'), () => page(`page for ${path}`))
    const e = w.get(nav(path)); await e.response; await e.settle()
  }
  const kept = w.pages().paths()
  assert.ok(kept.every(p => !p.includes('?') && !p.includes('code')), `nothing in an address may be kept: ${kept}`)
  assert.ok(kept.includes('/') && kept.includes('/privacy'))
  assert.ok(!kept.includes('/today') && !kept.some(p => p.startsWith('/learn') || p.startsWith('/det') || p === '/mentor'), 'signed-in addresses share the one shell')
  assert.ok(kept.includes('/app'))
})

test('only whole, ordinary pages are kept: not errors, not other kinds of file, not redirects, not what says no-store', async () => {
  const w = load(); online(w)
  w.route('/missing', () => page('not found', { status: 404 }))
  w.route('/data', () => basic(new Response('{}', { headers: { 'content-type': 'application/json' } })))
  w.route('/private', () => page('secret', { headers: { 'cache-control': 'private, no-store' } }))
  w.route('/moved', () => Object.defineProperty(page('landed'), 'redirected', { value: true }))
  w.route('/partial', () => page('part', { status: 206 }))
  w.route('/other-site', () => new Response('x', { headers: { 'content-type': 'text/html' } })) // type is "default", not "basic"
  for (const path of ['/missing', '/data', '/private', '/moved', '/partial', '/other-site']) {
    const e = w.get(nav(path)); await e.response; await e.settle()
  }
  assert.deepEqual(w.pages()?.paths() ?? [], [])
  // and the visitor still gets every one of the answers
  assert.equal((await w.get(nav('/missing')).response).status, 404)
})

test('without a connection: the copy of that page, else the app shell for a signed-in address, else the offline page', async () => {
  const w = load(); online(w)
  w.route('/play', () => page('play'))
  await w.dispatch('install').settle()
  const seen = w.get(nav('/play')); await seen.response; await seen.settle()
  w.routes.clear() // the connection is gone
  assert.equal(await text(await w.get(nav('/play')).response), 'play', 'a page that was visited opens')
  assert.equal(await text(await w.get(nav('/play/')).response), 'play', 'with or without the ending slash')
  assert.equal(await text(await w.get(nav('/today')).response), SHELL_HTML, 'the app opens from its shell')
  assert.equal(await text(await w.get(nav('/learn/unit-3/lesson-1')).response), SHELL_HTML)
  assert.equal(await text(await w.get(nav('/about')).response), OFFLINE_HTML, 'a page never visited gets the offline page')
  assert.equal(await text(await w.get(nav('/library/some-article')).response), OFFLINE_HTML)
})

test('without a connection and with nothing kept, the visitor still gets a plain answer, not a broken page', async () => {
  const w = load()
  const res = await w.get(nav('/today')).response
  assert.equal(res.status, 503)
  assert.match(await res.text(), /offline/i)
})

test('when the site itself answers with a server error, the last good copy of the page is shown instead', async () => {
  const w = load(); online(w)
  w.route('/play', () => page('play'))
  const first = w.get(nav('/play')); await first.response; await first.settle()
  w.route('/play', () => page('Bad gateway', { status: 502 }))
  const res = await w.get(nav('/play')).response
  assert.equal(await res.text(), 'play')
  w.route('/about', () => page('Bad gateway', { status: 502 }))
  assert.equal((await w.get(nav('/about')).response).status, 502, 'with no copy, the error is shown as it is')
  w.route('/gone', () => page('nothing here', { status: 404 }))
  const g = w.get(nav('/gone')); assert.equal((await g.response).status, 404)
  const first404 = w.get(nav('/play')); await first404.response
  w.route('/play', () => page('nothing here', { status: 404 }))
  assert.equal((await w.get(nav('/play')).response).status, 404, 'a 404 is the truth, not a trouble: it is not covered up by a copy')
})

test('a very slow connection gets the copy after a few seconds, and the page that finally arrives becomes the new copy', async () => {
  const w = load(); online(w)
  w.route('/play', () => page('old play'))
  const first = w.get(nav('/play')); await first.response; await first.settle()
  let release
  const gate = new Promise(resolve => { release = resolve })
  w.route('/play', () => gate.then(() => page('new play')))
  const slow = w.get(nav('/play'))
  await until(() => w.timers.length > 0, 'the worker to start its timer')
  const limit = Number(SOURCE.match(/const SLOW_MS = (\d+)/)[1])
  assert.ok(limit >= 3000 && limit <= 15000, `waiting ${limit} ms is neither too eager nor too patient`)
  assert.equal(w.timers.at(-1).ms, limit)
  w.timers.at(-1).fn()
  assert.equal(await text(await slow.response), 'old play')
  release(); await slow.settle()
  assert.equal(await text(await w.pages().match('/play')), 'new play')

  // with no copy there is nothing better to show, so the page is waited for however long it takes
  const w2 = load(); online(w2)
  let release2
  w2.route('/play', () => new Promise(resolve => { release2 = () => resolve(page('late play')) }))
  const none = w2.get(nav('/play'))
  await until(() => release2, 'the request')
  assert.equal(w2.timers.length, 0, 'no timer is needed when there is no copy')
  release2()
  assert.equal(await text(await none.response), 'late play')
})

// ── files and pictures ─────────────────────────────────────────────────────────────────────────────────────────────────
test('a script or style under /assets is fetched once and then comes from the copy', async () => {
  const w = load()
  w.route('/assets/index-C3.js', () => file('entry'))
  const r = req('/assets/index-C3.js', { destination: 'script' })
  const a = w.get(r); assert.equal(await text(await a.response), 'entry'); await a.settle()
  assert.equal(w.calls.length, 1)
  w.routes.clear()
  assert.equal(await text(await w.get(r).response), 'entry', 'offline, from the copy')
  assert.equal(w.calls.length, 1, 'no second visit to the internet')
  await assert.rejects(w.get(req('/assets/other-D4.js', { destination: 'script' })).response, 'a file that was never kept and cannot be fetched fails as it would without the worker')
})

test('a file that is missing is not kept: a visitor must not be handed a "not found" page as a script', async () => {
  const w = load()
  w.route('/assets/gone-E5.js', () => page('<h1>Not found</h1>', { status: 404 }))
  const a = w.get(req('/assets/gone-E5.js', { destination: 'script' }))
  assert.equal((await a.response).status, 404)
  await a.settle()
  assert.deepEqual(w.files()?.paths() ?? [], [])
})

test('a picture shows its copy at once and fetches a fresh one for next time; with no copy it waits for the internet', async () => {
  const w = load()
  w.route('/img/logo.png', () => file('logo v1', 'image/png'))
  const r = req('/img/logo.png', { destination: 'image' })
  const a = w.get(r); assert.equal(await text(await a.response), 'logo v1'); await a.settle()
  w.route('/img/logo.png', () => file('logo v2', 'image/png'))
  const b = w.get(r); assert.equal(await text(await b.response), 'logo v1', 'the copy, at once'); await b.settle()
  assert.equal(await text(await w.files().match('/img/logo.png')), 'logo v2', 'and the fresh one is kept for next time')
  w.routes.clear()
  assert.equal(await text(await w.get(r).response), 'logo v2', 'offline, the copy')
  await assert.rejects(w.get(req('/img/never-seen.png', { destination: 'image' })).response)
})

// ── limits ────────────────────────────────────────────────────────────────────────────────────────────────────────────
test('the oldest copies go when there are too many, but never the offline page or the app shell', async () => {
  const w = load(); online(w)
  await w.dispatch('install').settle()
  const max = Number(SOURCE.match(/const MAX_PAGES = (\d+)/)[1])
  for (let i = 0; i < max + 15; i += 1) {
    w.route(`/page-${i}`, () => page(`page ${i}`))
    const e = w.get(nav(`/page-${i}`)); await e.response; await e.settle()
  }
  const kept = w.pages().paths()
  assert.equal(kept.length, max)
  assert.ok(kept.includes('/offline') && kept.includes('/app'), 'the two that make offline work stay')
  assert.ok(!kept.includes('/page-0') && kept.includes(`/page-${max + 14}`), 'the oldest went, the newest stayed')

  const maxFiles = Number(SOURCE.match(/const MAX_FILES = (\d+)/)[1])
  assert.ok(maxFiles >= 150, 'a whole build is well under it, so a build\'s own files are never pushed out by each other')
  for (let i = 0; i < maxFiles + 5; i += 1) {
    w.route(`/assets/chunk-${i}.js`, () => file(`chunk ${i}`))
    const e = w.get(req(`/assets/chunk-${i}.js`, { destination: 'script' })); await e.response; await e.settle()
  }
  assert.equal(w.files().paths().length, maxFiles)
})

// ── switching it off ───────────────────────────────────────────────────────────────────────────────────────────────────
test('the worker ships switched on, and switching it off makes it delete its copies, remove itself and answer nothing', async () => {
  assert.match(SOURCE, /const SWITCHED_OFF = false\n/, 'public/sw.js must ship with SWITCHED_OFF = false')
  const off = load({ source: SOURCE.replace('const SWITCHED_OFF = false', 'const SWITCHED_OFF = true') })
  online(off)
  for (const name of ['ellt-pages-v1', 'ellt-files-v1', 'somebody-elses-cache']) await off.caches.open(name)
  await off.dispatch('install').settle()
  assert.equal(off.calls.length, 0, 'nothing is fetched or kept')
  assert.equal(off.log.skipWaiting, 1, 'it still takes over, so that it can remove itself')
  await off.dispatch('activate').settle()
  assert.deepEqual([...off.caches.stores.keys()], ['somebody-elses-cache'])
  assert.equal(off.log.unregister, 1)
  assert.equal(off.log.claim, 0)
  assert.equal(off.get(nav('/today')).handled, false)
  assert.equal(off.get(req('/assets/index-C3.js', { destination: 'script' })).handled, false)
})

// ── the worker holds to the app's real addresses, and the files it relies on exist ─────────────────────────────────────
test('the worker\'s list of signed-in addresses is the app\'s own list', () => {
  const m = SOURCE.match(/const APP_PATHS = \[(.*?)\]/)
  assert.ok(m, 'public/sw.js has lost its APP_PATHS list')
  const listed = [...m[1].matchAll(/'([^']+)'/g)].map(x => x[1]).sort()
  assert.deepEqual(listed, [...APP_PATHS].sort())
  const left = [...SOURCE.match(/const LEFT_ALONE = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)].map(x => x[1])
  assert.ok(left.includes('/api/'), 'the server addresses are never touched')
})

test('the shell and the offline page the worker keeps are real addresses of the built site', () => {
  assert.match(SOURCE, /const OFFLINE = '\/offline'/)
  assert.match(SOURCE, /const SHELL = '\/app'/)
  assert.ok(existsSync(new URL('public/offline.html', root)), '/offline is public/offline.html')
  assert.match(read('scripts/prerender.mjs'), /write\('app\.html'/, '/app is the shell the build writes')
  assert.equal(pageFor('/offline'), null, 'the offline page is not a public page of the site (it is not in the sitemap)')
  assert.equal(isAppPath('/offline'), false)
  assert.equal(isAppPath('/app'), false)
})

test('the offline page stands on its own, is kept out of search results, and lets the visitor try again', () => {
  const html = read('public/offline.html')
  assert.match(html, /<meta name="robots" content="noindex, nofollow"/)
  assert.match(html, /<title>[^<]*offline/i)
  assert.match(html, />Try again</)
  assert.match(html, /window\.location\.reload\(\)/)
  assert.ok(!/<link\b/i.test(html) && !/<script[^>]*\ssrc=/i.test(html) && !/<img\b/i.test(html), 'nothing else can be loaded when this page is shown')
  assert.ok(!/https?:\/\//.test(html.replace(/<!--[\s\S]*?-->/g, '')), 'no address of any other site')
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(html), 'no emoji')
})

test('the header rules: a browser always looks for a new worker, and the offline page is not listed by search engines', () => {
  const headers = read('public/_headers')
  const block = name => { const m = headers.match(new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\n((?:[ \\t]+.*\\n?)+)`, 'm')); return m ? m[1] : '' }
  assert.match(block('/sw.js'), /Cache-Control:\s*no-cache/)
  assert.match(block('/offline'), /X-Robots-Tag:\s*noindex/)
  assert.match(block('/offline.html'), /X-Robots-Tag:\s*noindex/)
})

// ── the manifest ──────────────────────────────────────────────────────────────────────────────────────────────────────
test('the manifest is a complete, valid description of the app', () => {
  const m = JSON.parse(read('public/manifest.webmanifest'))
  for (const f of ['id', 'name', 'short_name', 'description', 'start_url', 'scope', 'display', 'background_color', 'theme_color', 'lang', 'icons']) assert.ok(m[f], `the manifest has no ${f}`)
  assert.equal(m.display, 'standalone')
  assert.ok(m.short_name.length <= 12, 'a short name that fits under an icon')
  assert.ok(isAppPath(m.start_url), 'the app opens on the signed-in app')
  assert.ok(m.start_url.startsWith(m.scope))
  assert.equal(m.id, m.start_url, 'the id stays what it was (the start address), so phones that already have the app keep one app, not two')
  assert.match(m.theme_color, /^#[0-9A-Fa-f]{6}$/)
  assert.match(m.background_color, /^#[0-9A-Fa-f]{6}$/)
  assert.ok(m.categories.includes('education'))
  const purposes = m.icons.map(i => `${i.sizes}:${i.purpose || 'any'}`)
  for (const need of ['192x192:any', '512x512:any', '512x512:maskable']) assert.ok(purposes.includes(need), `an icon ${need} is needed`)
  for (const icon of m.icons) assert.ok(existsSync(new URL(`public${icon.src}`, root)), `${icon.src} does not exist`)
  assert.match(read('index.html'), /<link rel="manifest" href="\/manifest\.webmanifest"/)
})

test('the shortcuts on the app icon open real places, inside the app\'s scope', () => {
  const m = JSON.parse(read('public/manifest.webmanifest'))
  assert.ok(m.shortcuts.length >= 2 && m.shortcuts.length <= 4, 'phones show four at most')
  for (const s of m.shortcuts) {
    assert.ok(s.name && s.short_name && s.url, `a shortcut is incomplete: ${JSON.stringify(s)}`)
    assert.ok(s.url.startsWith(m.scope))
    assert.ok(isAppPath(s.url) || pageFor(s.url), `${s.url} is neither the signed-in app nor a public page`)
    for (const icon of s.icons || []) assert.ok(existsSync(new URL(`public${icon.src}`, root)), `${icon.src} does not exist`)
  }
  assert.equal(new Set(m.shortcuts.map(s => s.url)).size, m.shortcuts.length)
})

test('the page shell has the tags that make a home-screen launch an app, and the screens still carry the same icon and colour', () => {
  const html = read('index.html')
  for (const tag of ['mobile-web-app-capable', 'apple-mobile-web-app-capable', 'apple-mobile-web-app-title', 'apple-mobile-web-app-status-bar-style']) assert.match(html, new RegExp(`<meta name="${tag}"`), `${tag} is missing`)
  assert.match(html, /<link rel="apple-touch-icon" href="\/apple-touch-icon\.png"/)
  const m = JSON.parse(read('public/manifest.webmanifest'))
  assert.match(html, new RegExp(`<meta name="theme-color" content="${m.theme_color}"`, 'i'), 'the browser bar and the manifest agree on the colour')
})

// ── how the app starts the worker ─────────────────────────────────────────────────────────────────────────────────────
function pretendBrowser({ readyState = 'loading', register = async () => ({}), supported = true } = {}) {
  const calls = []; const waiting = []
  const nav = supported ? { serviceWorker: { register: (...a) => { calls.push(a); return register(...a) } } } : {}
  const win = { document: { readyState }, addEventListener: (type, fn, opts) => waiting.push({ type, fn, opts }) }
  return { nav, win, calls, waiting }
}

test('the worker is started after the page has loaded, with the whole site as its scope', async () => {
  const b = pretendBrowser()
  assert.equal(registerServiceWorker({ enabled: true, nav: b.nav, win: b.win }), true)
  assert.equal(b.calls.length, 0, 'it waits for the page to finish loading, so it never competes with the page')
  assert.equal(b.waiting[0].type, 'load')
  assert.equal(b.waiting[0].opts.once, true)
  b.waiting[0].fn()
  assert.deepEqual(b.calls, [['/sw.js', { scope: '/', updateViaCache: 'none' }]])

  const done = pretendBrowser({ readyState: 'complete' })
  registerServiceWorker({ enabled: true, nav: done.nav, win: done.win })
  assert.equal(done.calls.length, 1, 'a page that has already loaded starts it at once')
})

test('the worker is not started while the site is being worked on, in a browser without service workers, or when asked not to', () => {
  const b = pretendBrowser({ readyState: 'complete' })
  assert.equal(registerServiceWorker({ enabled: false, nav: b.nav, win: b.win }), false)
  assert.equal(registerServiceWorker({ enabled: undefined, nav: b.nav, win: b.win }), false)
  const old = pretendBrowser({ readyState: 'complete', supported: false })
  assert.equal(registerServiceWorker({ enabled: true, nav: old.nav, win: old.win }), false)
  assert.equal(registerServiceWorker({ enabled: true, nav: null, win: null }), false)
  assert.equal(b.calls.length + old.calls.length, 0)
})

test('a worker that cannot start never breaks the page', async () => {
  const refused = pretendBrowser({ readyState: 'complete', register: async () => { throw new Error('SecurityError') } })
  assert.equal(registerServiceWorker({ enabled: true, nav: refused.nav, win: refused.win }), true)
  const thrown = pretendBrowser({ readyState: 'complete', register: () => { throw new Error('boom') } })
  assert.doesNotThrow(() => registerServiceWorker({ enabled: true, nav: thrown.nav, win: thrown.win }))
  await tick()
})

test('the app starts the worker only in the built site, and starts listening for the install announcement first', () => {
  const main = read('src/main.jsx')
  assert.match(main, /registerServiceWorker\(\{ enabled: import\.meta\.env\.PROD \}\)/)
  assert.ok(main.indexOf('watchInstall()') < main.indexOf('function start()'), 'the browser announces "installable" once, early: listening must start before the app is drawn')
})
