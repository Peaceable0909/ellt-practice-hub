/* ELLTPulse service worker. The plain-words version, and how to switch it off, is in docs/APP.md.
 *
 * What it does:
 *   - keeps a copy of the app's own scripts, styles and pictures, so the app opens fast and still opens when the connection drops;
 *   - asks the internet for every page first, so a visitor always gets the newest one. Only when the internet does not answer
 *     (or is very slow) does it show the last copy of that page, the signed-in app's empty shell, or a short "you are offline" page;
 *   - keeps no personal data. It stores pages and files that every visitor gets, never anything from an account or its results.
 *
 * What it never touches: other websites (the sign-in service, the database, Google, the ads), every /api/ address, and the
 * files that search engines read. They go to the internet exactly as they would without this file.
 *
 * Browsers fetch this file again on every visit (public/_headers) and replace the old copy when it has changed.
 * tests/app.test.mjs runs this file with a pretend browser, and holds it to the rules above.
 */
'use strict'

// Set to true and deploy to switch the offline help off for everyone: each browser then deletes the copies and removes this
// worker the next time it looks at the file (docs/APP.md, "Switching it off").
const SWITCHED_OFF = false

const VERSION = 1
const PAGES = `ellt-pages-v${VERSION}` // copies of pages, one for each address
const FILES = `ellt-files-v${VERSION}` // scripts, styles and pictures

const OFFLINE = '/offline' // the "you are offline" page (public/offline.html)
const SHELL = '/app' // the empty shell that every signed-in address starts from (worker/router.js)
const KEPT = [OFFLINE, SHELL] // never thrown away to make room

const MAX_PAGES = 40
const MAX_FILES = 300
const SLOW_MS = 6000 // a page that takes longer than this is answered from its copy, if there is one

// The addresses of the signed-in app. Keep in step with APP_PATHS in src/lib/seo.js (tests/app.test.mjs fails if they differ).
const APP_PATHS = ['/today', '/learn', '/profile', '/practice', '/mock', '/det', '/progress', '/league', '/plan', '/mentor', '/admin']
// Left alone: the server code, the files search engines and Google read, and this file.
const LEFT_ALONE = ['/api/', '/.well-known/']
const LEFT_ALONE_FILES = ['/sw.js', '/sitemap.xml', '/robots.txt', '/ads.txt']

const isApp = path => APP_PATHS.some(p => path === p || path.startsWith(`${p}/`))
const leftAlone = path => LEFT_ALONE.some(p => path.startsWith(p)) || LEFT_ALONE_FILES.includes(path)
const isHtml = res => /\btext\/html\b/i.test(res.headers.get('content-type') || '')

// An answer that is worth a copy: a whole, ordinary answer from this site that does not forbid being kept.
const keepable = res => res.status === 200 && res.type === 'basic' && !res.redirected && !/no-store/i.test(res.headers.get('cache-control') || '')

// Where a page's copy is kept: the address without its query and its ending slash (a sign-in link carries a one-time code in its
// query, which must not be kept), and every signed-in address shares the one shell.
function pageKey(url) {
  const path = url.pathname.replace(/\/+$/, '') || '/'
  return isApp(path) ? SHELL : path
}

// The scripts and styles a page starts with, found in its HTML.
function assetsIn(html) {
  const found = new Set()
  for (const m of html.matchAll(/\b(?:src|href)=["'](\/assets\/[^"'?#\s]+)["']/g)) found.add(m[1])
  return [...found]
}

// Browsers stop a worker that has nothing to do, so work that is not part of the answer asks to be waited for. Too late to ask
// (the answer is already sent) is not a problem: the work still runs, it is only no longer protected.
function keepAlive(event, promise) {
  try { event.waitUntil(promise) } catch (e) { /* nothing to do */ }
}

// Put a copy of an answer in a cache. The copy is taken first (before anything reads the answer), and the oldest copies go when
// there are too many.
async function remember(name, key, res, max) {
  if (!keepable(res)) return
  const copy = res.clone()
  const cache = await caches.open(name)
  await cache.put(key, copy)
  const keys = await cache.keys()
  if (keys.length <= max) return
  const old = keys.filter(k => !KEPT.includes(new URL(k.url).pathname))
  await Promise.all(old.slice(0, keys.length - max).map(k => cache.delete(k)))
}

// ── The first visit: keep what the app needs to start ──────────────────────────────────────────────────────────────
async function fetchInto(cache, path, fresh) {
  try {
    // `fresh` asks the internet and not the browser's own copy. Wanted for the two pages (small, and they must be current), not for
    // the scripts and styles: their names carry a hash, and the browser has just downloaded them for the page, so asking again would
    // cost the visitor's data for nothing.
    const res = await fetch(path, fresh ? { cache: 'reload' } : undefined)
    if (res.status === 200 && res.type === 'basic' && !res.redirected) await cache.put(path, res)
  } catch (e) { /* a missing copy only means less help offline */ }
}

async function precache() {
  const pages = await caches.open(PAGES)
  await Promise.all(KEPT.map(path => fetchInto(pages, path, true)))
  const shell = await pages.match(SHELL)
  if (!shell) return
  const files = await caches.open(FILES)
  await Promise.all(assetsIn(await shell.clone().text()).map(path => fetchInto(files, path)))
}

self.addEventListener('install', event => {
  event.waitUntil((SWITCHED_OFF ? Promise.resolve() : precache()).catch(() => {}).then(() => self.skipWaiting()))
})

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const names = (await caches.keys()).filter(n => n.startsWith('ellt-'))
    if (SWITCHED_OFF) {
      await Promise.all(names.map(n => caches.delete(n)))
      await self.registration.unregister()
      return
    }
    // Copies kept by an older version of this worker
    await Promise.all(names.filter(n => n !== PAGES && n !== FILES).map(n => caches.delete(n)))
    await self.clients.claim()
  })())
})

// ── Pages: the internet first ──────────────────────────────────────────────────────────────────────────────────────
function offlineAnswer(pages, url) {
  return (async () => {
    if (isApp(url.pathname)) {
      const shell = await pages.match(SHELL)
      if (shell) return shell
    }
    return (await pages.match(OFFLINE)) || new Response('You are offline. Check your connection and try again.', {
      status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    })
  })()
}

async function servePage(event, request, url) {
  const key = pageKey(url)
  const network = fetch(request)
  // Every good answer from the internet becomes the new copy (taken before the page reads it, see remember)
  keepAlive(event, network.then(res => (isHtml(res) ? remember(PAGES, key, res, MAX_PAGES) : null)).catch(() => {}))
  const pages = await caches.open(PAGES)
  const copy = await pages.match(key)
  try {
    const res = copy
      ? await Promise.race([network, new Promise(resolve => setTimeout(() => resolve(copy), SLOW_MS))])
      : await network
    // The site itself is in trouble: the last good copy of the page is better than an error
    if (copy && res.status >= 500) return copy
    return res
  } catch (e) {
    return copy || offlineAnswer(pages, url)
  }
}

// ── Files: scripts and styles have a hash in their name, so a copy never goes out of date ────────────────────────────
async function serveFile(event, request) {
  const files = await caches.open(FILES)
  const hit = await files.match(request, { ignoreVary: true })
  if (hit) return hit
  const res = await fetch(request)
  keepAlive(event, remember(FILES, request, res, MAX_FILES))
  return res
}

// ── Pictures: the copy at once, and a fresh one for next time ────────────────────────────────────────────────────────
async function servePicture(event, request) {
  const files = await caches.open(FILES)
  const hit = await files.match(request, { ignoreVary: true })
  const fresh = fetch(request).then(res => { keepAlive(event, remember(FILES, request, res, MAX_FILES)); return res })
  if (!hit) return fresh
  keepAlive(event, fresh.catch(() => {}))
  return hit
}

self.addEventListener('fetch', event => {
  if (SWITCHED_OFF) return
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || leftAlone(url.pathname)) return
  if (request.mode === 'navigate') event.respondWith(servePage(event, request, url))
  else if (url.pathname.startsWith('/assets/')) event.respondWith(serveFile(event, request))
  else if (request.destination === 'image') event.respondWith(servePicture(event, request))
})
