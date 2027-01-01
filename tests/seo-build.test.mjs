// Builds the real site (the same `vite build` the host runs) and checks what search engines, link previews and visitors get:
// one title, description and canonical address per page, no accidental noindex, no private page listed, working internal links,
// alt text, one h1, valid structured data, a correct sitemap.xml and robots.txt, and the Worker's answers for every kind of address.
// It takes about half a minute because it really builds, three times (the second time with SITE_URL and the Search Console token set,
// the third with Google ads switched on and the content security policy only reporting).
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import { handle } from '../worker/router.js'
import { APP_PATHS, DEFAULT_ORIGIN, PAGES, PUBLIC_PATHS, buildHead, headHtml, isAppPath, pageFor } from '../src/lib/seo.js'
import { fileOf, scriptsLast } from '../scripts/prerender.mjs'
import { BUILT_IN } from '../src/data/library/index.js'
import { BASE_HEADERS, CLOUDFLARE_BEACON_HOST, buildCsp } from '../src/lib/securityHeaders.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const OUT = join(root, 'node_modules/.cache', `ellt-test-site-${process.pid}`)
const OUT2 = join(root, 'node_modules/.cache', `ellt-test-site2-${process.pid}`)
const OUT3 = join(root, 'node_modules/.cache', `ellt-test-site3-${process.pid}`)
const ENV_KEYS = ['SITE_URL', 'GOOGLE_SITE_VERIFICATION', 'VITE_ADSENSE_LIVE', 'VITE_CONTACT_EMAIL', 'VITE_SUPABASE_URL', 'CSP_MODE']

async function buildInto(outDir, env) {
  const saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
  for (const k of ENV_KEYS) delete process.env[k]
  Object.assign(process.env, env)
  try { await build({ root, logLevel: 'silent', build: { outDir, emptyOutDir: true } }) }
  finally { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }
}

before(async () => { await buildInto(OUT, {}) }, { timeout: 240000 })
after(() => { for (const dir of [OUT, OUT2, OUT3]) rmSync(dir, { recursive: true, force: true }) })

// ── reading HTML (no browser, so a few plain helpers) ─────────────────────────────────────────────
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", '#39': "'" }
const decode = s => String(s).replace(/&(amp|lt|gt|quot|apos|#39);/g, (_, e) => ENT[e])
const file = (dir, name) => readFileSync(join(dir, name), 'utf8')
const page = (path, dir = OUT) => file(dir, fileOf(path))
function attrsOf(tag) {
  const out = {}
  for (const m of tag.matchAll(/([^\s"'<>/=]+)(?:="([^"]*)")?/g)) out[m[1].toLowerCase()] = m[2] === undefined ? '' : decode(m[2])
  return out
}
const tagsOf = (html, name) => [...html.matchAll(new RegExp(`<${name}\\b([^>]*?)/?>`, 'gi'))].map(m => attrsOf(m[1]))
const head = html => html.slice(html.indexOf('<head'), html.indexOf('</head>'))
const body = html => html.slice(html.indexOf('<body'))
const metaContent = (html, key) => tagsOf(head(html), 'meta').filter(m => m.name === key || m.property === key).map(m => m.content)
const title = html => [...head(html).matchAll(/<title>([\s\S]*?)<\/title>/g)].map(m => decode(m[1]))
const visibleText = html => decode(body(html).replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()
const headings = html => [...body(html).matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/g)].map(m => ({ level: Number(m[1]), text: decode(m[2].replace(/<[^>]+>/g, '')).trim() }))
const ids = html => new Set([...body(html).matchAll(/\sid="([^"]+)"/g)].map(m => m[1]))
const ldBlocks = html => [...head(html).matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]))

// ── every public page ─────────────────────────────────────────────────────────────────────────────

test('every public page is a file of its own, with the content already in it', () => {
  for (const p of PAGES) {
    const html = page(p.path)
    assert.ok(html.includes(`<div id="root" data-prerendered="${p.path}">`), `${p.path}: the page is not written into the HTML`)
    const words = visibleText(html).split(' ').length
    assert.ok(words >= 80, `${p.path}: only ${words} words of text without scripts`)
    assert.ok(headings(html).some(h => h.level === 1 && h.text.length > 3), `${p.path}: no heading`)
  }
  assert.ok(visibleText(page('/')).includes('Practise English'), 'the home page text is in the HTML')
  assert.ok(visibleText(page('/privacy')).includes('What we keep'))
})

test('each page has one title, one description, one canonical address, and says it may be indexed', () => {
  const titles = new Set(), descriptions = new Set()
  for (const p of PAGES) {
    const html = page(p.path)
    const url = p.path === '/' ? `${DEFAULT_ORIGIN}/` : `${DEFAULT_ORIGIN}${p.path}`
    assert.deepEqual(title(html), [p.title], `${p.path}: title`)
    assert.deepEqual(metaContent(html, 'description'), [p.description], `${p.path}: description`)
    assert.deepEqual(tagsOf(head(html), 'link').filter(l => l.rel === 'canonical').map(l => l.href), [url], `${p.path}: canonical`)
    const robots = metaContent(html, 'robots')
    assert.equal(robots.length, 1, `${p.path}: one robots tag`)
    // the library's file is the empty one (what is shown while the database cannot be reached): the Worker lists the real pages
    if (p.dynamic) assert.match(robots[0], /^noindex/, `${p.path}: the empty library must not be listed`)
    else assert.ok(!/noindex|nofollow|none/i.test(robots[0]), `${p.path}: robots says "${robots[0]}"`)
    assert.ok(!titles.has(p.title) && !descriptions.has(p.description), `${p.path}: duplicate`)
    titles.add(p.title); descriptions.add(p.description)
    // the head is exactly what the list in src/lib/seo.js says (the build did not change or skip anything)
    assert.ok(head(html).includes(headHtml(buildHead(p.path, DEFAULT_ORIGIN))), `${p.path}: the head differs from buildHead()`)
    assert.match(html, /^<!DOCTYPE html>\s*<html lang="en">/)
    assert.ok(metaContent(html, 'viewport').length === 1)
    assert.ok(!/<meta name="google-site-verification"/.test(html), 'no verification tag unless a token is set')
    assert.deepEqual(metaContent(html, 'google-adsense-account'), ['ca-pub-9621185672226779'], `${p.path}: the AdSense account tag`)
  }
})

test('every page has complete link-preview tags, and the share picture exists', () => {
  for (const p of PAGES) {
    const html = page(p.path)
    const url = p.path === '/' ? `${DEFAULT_ORIGIN}/` : `${DEFAULT_ORIGIN}${p.path}`
    for (const key of ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt', 'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) {
      assert.equal(metaContent(html, key).length, 1, `${p.path}: ${key} should appear once`)
      assert.ok(metaContent(html, key)[0].trim(), `${p.path}: ${key} is empty`)
    }
    assert.equal(metaContent(html, 'og:url')[0], url)
    assert.equal(metaContent(html, 'og:description')[0], p.description)
    const image = metaContent(html, 'og:image')[0]
    assert.ok(image.startsWith(`${DEFAULT_ORIGIN}/`), `${p.path}: the share picture is on this site`)
    assert.ok(existsSync(join(OUT, new URL(image).pathname)), `${p.path}: ${image} is missing from the build`)
    assert.equal(metaContent(html, 'twitter:image')[0], image)
    assert.equal(metaContent(html, 'twitter:card')[0], 'summary_large_image')
  }
})

test('each page has one h1, headings that do not skip a level, alt text on every image and safe outside links', () => {
  for (const p of [...PAGES, { path: '/404' }]) {
    const html = p.path === '/404' ? file(OUT, '404.html') : page(p.path)
    const hs = headings(html)
    assert.equal(hs.filter(h => h.level === 1).length, 1, `${p.path}: needs exactly one h1 (has ${hs.filter(h => h.level === 1).length})`)
    assert.ok(hs.every(h => h.text.length > 0), `${p.path}: an empty heading`)
    assert.equal(hs[0].level, 1, `${p.path}: the first heading is not the h1`)
    for (let i = 1; i < hs.length; i += 1) assert.ok(hs[i].level <= hs[i - 1].level + 1, `${p.path}: "${hs[i - 1].text}" (h${hs[i - 1].level}) is followed by "${hs[i].text}" (h${hs[i].level})`)
    for (const img of tagsOf(body(html), 'img')) {
      assert.ok('alt' in img, `${p.path}: an image without alt text: ${img.src}`)
      if (img.alt) assert.ok(img.alt.length >= 3 && !/\.(png|jpe?g|webp|svg|gif)$/i.test(img.alt), `${p.path}: alt text "${img.alt}" is not a description`)
      if (img.src?.startsWith('/')) assert.ok(existsSync(join(OUT, img.src)), `${p.path}: ${img.src} is missing`)
    }
    for (const a of tagsOf(body(html), 'a')) {
      if (a.target === '_blank') assert.match(a.rel || '', /noopener/, `${p.path}: ${a.href} opens a new tab without noopener`)
    }
  }
})

test('every internal link and in-page anchor goes somewhere that exists', () => {
  const pages = new Map(PAGES.map(p => [p.path, page(p.path)]))
  pages.set('/404', file(OUT, '404.html'))
  for (const [path, html] of pages) {
    const own = ids(html)
    for (const a of tagsOf(body(html), 'a')) {
      const href = a.href
      assert.ok(href !== undefined && href !== '' && href !== '#' && !/^javascript:/i.test(href), `${path}: a link with no real address (${JSON.stringify(href)})`)
      if (/^(mailto:|tel:)/.test(href)) continue
      if (/^https?:\/\//.test(href)) { assert.ok(!href.startsWith('http://'), `${path}: ${href} is not https`); continue }
      if (href.startsWith('#')) { assert.ok(own.has(decodeURIComponent(href.slice(1))), `${path}: ${href} points at nothing on the page`); continue }
      assert.ok(href.startsWith('/') && !href.startsWith('//'), `${path}: odd link ${href}`)
      const url = new URL(href, DEFAULT_ORIGIN)
      const target = url.pathname.replace(/\/+$/, '') || '/'
      // an article's page is drawn by the Worker for each visit, so it is not a file of the build: it is a real page when it is one of the articles that come with the site
      const article = BUILT_IN.some(a => target === `/library/${a.meta.slug}`)
      assert.ok(pages.has(target) || article || isAppPath(target) || (existsSync(join(OUT, url.pathname)) && statSync(join(OUT, url.pathname)).isFile()), `${path}: ${href} goes nowhere (it would be a 404)`)
      if (url.hash && pages.has(target)) assert.ok(ids(pages.get(target)).has(decodeURIComponent(url.hash.slice(1))), `${path}: ${href} points at a heading that no longer exists`)
    }
  }
})

test('the scripts, stylesheets and preloads each page names are in the build', () => {
  for (const p of [...PAGES, { path: '/404' }]) {
    const html = p.path === '/404' ? file(OUT, '404.html') : page(p.path)
    const refs = [...tagsOf(head(html), 'script').filter(s => s.src?.startsWith('/')), ...tagsOf(head(html), 'link').filter(l => /^\/assets\//.test(l.href || ''))].map(r => r.src || r.href)
    assert.ok(refs.some(r => /\.css$/.test(r)), `${p.path}: no stylesheet`)
    assert.ok(refs.some(r => /\.js$/.test(r)), `${p.path}: no script`)
    for (const r of refs) assert.ok(existsSync(join(OUT, r)), `${p.path}: ${r} is not in the build`)
  }
  const home = tagsOf(head(page('/')), 'link').filter(l => l.rel === 'stylesheet').map(l => l.href)
  assert.ok(home.some(h => /Landing-/.test(h)), 'the home page loads its own stylesheet before the script, so it is styled before anything runs')
})

test('a page that holds its content has its scripts fetched last; the stylesheet, the typefaces and the big picture go first; the app shell keeps its script at normal priority', () => {
  const isLow = tag => tag.fetchpriority === 'low'
  const names = [...PAGES.map(p => p.path), '/404']
  for (const path of names) {
    const html = path === '/404' ? file(OUT, '404.html') : page(path)
    const h = head(html)
    const modules = tagsOf(h, 'script').filter(s => s.type === 'module')
    const preloads = tagsOf(h, 'link').filter(l => l.rel === 'modulepreload')
    assert.ok(modules.length >= 1 && preloads.length >= 1, `${path}: the app's script and its preloads are there`)
    for (const s of modules) assert.ok(isLow(s), `${path}: ${s.src} is fetched last`)
    for (const l of preloads) assert.ok(isLow(l), `${path}: ${l.href} is fetched last`)
    for (const l of tagsOf(h, 'link').filter(l => l.rel === 'stylesheet' || (l.rel === 'preload' && l.as === 'font'))) assert.ok(!isLow(l), `${path}: ${l.href} must not wait`)
  }
  for (const name of ['library.tpl', 'library-article.tpl']) {
    const h = head(file(OUT, name))
    assert.ok(tagsOf(h, 'script').filter(s => s.type === 'module').every(isLow) && tagsOf(h, 'link').filter(l => l.rel === 'modulepreload').every(isLow), `${name}: the Worker's templates follow the same rule`)
  }
  // The shell of the signed-in app is empty until its script runs: that script must not be held back
  const shell = head(file(OUT, 'app.html'))
  const shellScripts = tagsOf(shell, 'script').filter(s => s.type === 'module')
  assert.ok(shellScripts.length >= 1 && !shellScripts.some(isLow), 'the app shell loads its script at normal priority')
  assert.ok(!tagsOf(shell, 'link').filter(l => l.rel === 'modulepreload').some(isLow), 'and so do its preloads')
  // The picture that is the largest thing on the home page is asked for first
  assert.match(page('/'), /<img class="lp-mascot"[^>]*fetchpriority="high"/)
})

test('the home page preloads its big picture at high priority, for exactly the address the picture uses; no other page preloads a picture', () => {
  const home = page('/')
  const preloads = tagsOf(head(home), 'link').filter(l => l.rel === 'preload' && l.as === 'image')
  assert.equal(preloads.length, 1, 'one picture is preloaded on the home page')
  const [pre] = preloads
  assert.equal(pre.fetchpriority, 'high')
  assert.equal(pre.type, 'image/webp')
  assert.ok(!('crossorigin' in pre), 'an <img> is not a CORS request: a preload with crossorigin would fetch the file twice')
  const hero = tagsOf(body(home), 'img').find(i => /\blp-mascot\b/.test(i.class || ''))
  assert.ok(hero, 'the hero picture is in the page')
  assert.equal(pre.href, hero.src, 'the preload and the picture name the same file')
  assert.ok(existsSync(join(OUT, pre.href)), 'and the file is in the build')
  for (const p of PAGES.filter(p => p.path !== '/')) assert.equal(tagsOf(head(page(p.path)), 'link').filter(l => l.as === 'image').length, 0, `${p.path}: no picture preload`)
  assert.equal(tagsOf(head(file(OUT, 'app.html')), 'link').filter(l => l.as === 'image').length, 0, 'the app shell has none either')
})

test('scriptsLast changes the two tags Vite writes, once, and nothing else', () => {
  const html = '<script type="module" crossorigin src="/a.js"></script><link rel="modulepreload" crossorigin href="/b.js"><link rel="stylesheet" crossorigin href="/c.css"><script async src="/ads.js"></script>'
  const out = scriptsLast(html)
  assert.equal(out, '<script type="module" crossorigin fetchpriority="low" src="/a.js"></script><link rel="modulepreload" crossorigin fetchpriority="low" href="/b.js"><link rel="stylesheet" crossorigin href="/c.css"><script async src="/ads.js"></script>')
  assert.equal(scriptsLast(out), out, 'a second pass adds nothing')
})

test('structured data is valid JSON, matches the page, and claims nothing untrue', () => {
  for (const p of PAGES) {
    const blocks = ldBlocks(page(p.path))
    assert.equal(blocks.length, 1, `${p.path}: one structured data block`)
    assert.deepEqual(blocks[0], buildHead(p.path, DEFAULT_ORIGIN).jsonLd, `${p.path}: differs from the list in src/lib/seo.js`)
    const text = JSON.stringify(blocks[0])
    assert.ok(!/aggregateRating|"review"|ratingValue|"offers"|sameAs|contactPoint/.test(text), `${p.path}: a claim we cannot back up`)
    assert.ok(!text.includes('http://'), `${p.path}: a plain http address`)
  }
})

// ── the pages nobody should list ─────────────────────────────────────────────────────────────────

test('the app shell and the not-found page say noindex, and have nothing to list', () => {
  for (const name of ['app.html', '404.html']) {
    const html = file(OUT, name)
    assert.deepEqual(metaContent(html, 'robots'), ['noindex, nofollow'], name)
    assert.equal(tagsOf(head(html), 'link').filter(l => l.rel === 'canonical').length, 0, `${name}: no canonical address`)
    assert.equal(ldBlocks(html).length, 0, `${name}: no structured data`)
    assert.equal(metaContent(html, 'og:url').length, 0)
  }
  const shell = file(OUT, 'app.html')
  assert.ok(shell.includes('<div id="root"></div>'), 'the shell is empty: the app fills it')
  assert.ok(!shell.includes('data-prerendered'))
  assert.deepEqual(title(file(OUT, '404.html')), ['Page not found | ELLTPulse'])
  assert.ok(!PAGES.some(p => p.title === title(shell)[0]), 'the shell\'s title belongs to no public page')
})

test('the Worker answers every kind of address from the built site the way search engines need', async () => {
  const env = {
    ASSETS: {
      // The host serves about.html at /about and index.html at /
      fetch: async request => {
        const path = new URL(request.url).pathname
        const candidates = path === '/' ? ['index.html'] : [path.slice(1), `${path.slice(1)}.html`]
        const hit = candidates.find(c => existsSync(join(OUT, c)) && statSync(join(OUT, c)).isFile())
        return hit ? new Response(request.method === 'HEAD' ? null : readFileSync(join(OUT, hit)), { headers: { 'Content-Type': hit.endsWith('.html') ? 'text/html' : 'application/octet-stream' } }) : new Response('Not found', { status: 404 })
      },
    },
  }
  const get = async path => { const res = await handle(new Request(`${DEFAULT_ORIGIN}${path}`), env); return { res, text: await res.text() } }
  for (const p of PAGES) {
    const { res, text } = await get(p.path)
    assert.equal(res.status, 200, p.path)
    assert.equal(res.headers.get('x-robots-tag'), null, `${p.path} must not be marked noindex`)
    assert.deepEqual(title(text), [p.title])
  }
  for (const path of [...APP_PATHS, '/today/plan/edit', '/learn/lesson/f1-l1', '/det/speaking', '/mentor/x']) {
    const { res, text } = await get(path)
    assert.equal(res.status, 200, path)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow', path)
    assert.deepEqual(metaContent(text, 'robots'), ['noindex, nofollow'], path)
    assert.ok(text.includes('<div id="root"></div>'), `${path} gets the app shell`)
  }
  for (const path of ['/nope', '/Privacy-old', '/index-old', '/wp-admin', '/assets/gone.js']) {
    const { res, text } = await get(path)
    assert.equal(res.status, 404, path)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow')
    assert.deepEqual(title(text), ['Page not found | ELLTPulse'])
    assert.equal(headings(text).filter(h => h.level === 1).length, 1)
  }
  assert.equal((await get('/Privacy')).res.status, 301)
  for (const f of ['/robots.txt', '/sitemap.xml', '/ads.txt', '/manifest.webmanifest', '/og-image.jpg']) assert.equal((await get(f)).res.status, 200, f)
})

// ── sitemap.xml, robots.txt and the other files ──────────────────────────────────────────────────

test('sitemap.xml lists every public page once, with real addresses and dates, and nothing else', () => {
  const xml = file(OUT, 'sitemap.xml')
  const entries = [...xml.matchAll(/<url><loc>([^<]+)<\/loc>(?:<lastmod>([^<]+)<\/lastmod>)?<\/url>/g)].map(m => ({ loc: m[1], lastmod: m[2] }))
  assert.equal((xml.match(/<url>/g) || []).length, entries.length, 'every entry has the expected shape')
  // the library's pages come from the database, so the Worker adds them (tests/library-worker.test.mjs); the file lists the fixed pages
  assert.deepEqual(entries.map(e => e.loc), PAGES.filter(p => !p.dynamic).map(p => (p.path === '/' ? `${DEFAULT_ORIGIN}/` : `${DEFAULT_ORIGIN}${p.path}`)))
  assert.ok(!xml.includes('/library'), 'the empty library is not listed')
  assert.equal(new Set(entries.map(e => e.loc)).size, entries.length, 'duplicate address')
  const today = new Date().toISOString().slice(0, 10)
  for (const e of entries) {
    assert.match(e.loc, /^https:\/\/elltpulse\.com(\/[a-z0-9-]*)?$/, `${e.loc}: not a clean https address on the site`)
    assert.ok(!/[?#]/.test(e.loc) && (e.loc === `${DEFAULT_ORIGIN}/` || !e.loc.endsWith('/')), `${e.loc}: not the canonical form`)
    assert.match(e.lastmod, /^\d{4}-\d{2}-\d{2}$/); assert.ok(e.lastmod <= today, `${e.loc}: lastmod in the future`)
    const path = new URL(e.loc).pathname
    assert.ok(!isAppPath(path) && path !== '/404' && path !== '/app', `${e.loc}: a page nobody should list`)
    // and the page it points to agrees: it exists, is indexable, and names itself as canonical
    const html = page(pageFor(path).path)
    assert.deepEqual(tagsOf(head(html), 'link').filter(l => l.rel === 'canonical').map(l => l.href), [e.loc])
  }
})

test('robots.txt blocks only the API, points at the sitemap, and blocks no public page', () => {
  const text = file(OUT, 'robots.txt')
  const rules = text.split('\n').filter(l => /^(Dis)?[Aa]llow:/.test(l)).map(l => l.split(':')[1].trim())
  assert.deepEqual(rules, ['/api/'])
  for (const p of PUBLIC_PATHS) for (const r of rules) assert.ok(!p.startsWith(r), `${r} would block ${p}`)
  assert.ok(text.includes(`Sitemap: ${DEFAULT_ORIGIN}/sitemap.xml`))
  assert.ok(text.startsWith('User-agent: *\n'))
})

test('ads.txt is exactly Google\'s line, and the headers file marks the app shell and 404 page noindex', () => {
  assert.equal(file(OUT, 'ads.txt'), 'google.com, pub-9621185672226779, DIRECT, f08c47fec0942fa0\n')
  const headers = file(OUT, '_headers')
  assert.match(headers, /^\/app\n  X-Robots-Tag: noindex, nofollow$/m)
  assert.match(headers, /^\/404\n  X-Robots-Tag: noindex, nofollow$/m)
  assert.ok(!/^\/(\*|about|privacy|play|)\n[^\n]*\n?\s*X-Robots-Tag/m.test(headers.replace(/^\/\*\n(  [^\n]+\n)*/m, '')), 'no public address is marked noindex')
})

// ── SITE_URL and the Search Console token ────────────────────────────────────────────────────────

test('SITE_URL and the Search Console token reach every page, the sitemap and robots.txt', async () => {
  await buildInto(OUT2, { SITE_URL: 'https://staging.example.org/', GOOGLE_SITE_VERIFICATION: 'AbCdEfGhIjKlMnOp_-0123456789', VITE_SUPABASE_URL: 'https://abcdefghijklmnop.supabase.co' })
  for (const p of PAGES) {
    const html = page(p.path, OUT2)
    const url = p.path === '/' ? 'https://staging.example.org/' : `https://staging.example.org${p.path}`
    assert.deepEqual(tagsOf(head(html), 'link').filter(l => l.rel === 'canonical').map(l => l.href), [url])
    assert.equal(metaContent(html, 'og:image')[0], 'https://staging.example.org/og-image.jpg')
    assert.ok(!html.includes('https://elltpulse.com'), `${p.path}: still names the real domain`)
    assert.deepEqual(metaContent(html, 'google-site-verification'), p.path === '/' ? ['AbCdEfGhIjKlMnOp_-0123456789'] : [], `${p.path}: the Search Console tag belongs on the home page only`)
  }
  assert.ok(file(OUT2, 'sitemap.xml').includes('<loc>https://staging.example.org/about</loc>'))
  assert.ok(!file(OUT2, 'sitemap.xml').includes('elltpulse.com'))
  assert.ok(file(OUT2, 'robots.txt').includes('Sitemap: https://staging.example.org/sitemap.xml'))
  assert.ok(!file(OUT2, 'app.html').includes('google-site-verification'))
  // the policy allows exactly the database address the site was built with
  assert.match(file(OUT2, '_headers'), /connect-src 'self' https:\/\/abcdefghijklmnop\.supabase\.co;/)
  assert.ok(!file(OUT2, '_headers').includes('*.supabase.co'))
}, { timeout: 240000 })

// ── security headers and the content security policy ─────────────────────────────────────────────

/** The hash of every script a browser would run from the page itself, found by a reader of its own (not the one the build uses). */
function inlineScriptHashes(dir) {
  const hashes = new Map()
  const walk = folder => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name)
      if (name === 'assets' || name === 'node_modules') continue
      if (statSync(path).isDirectory()) { walk(path); continue }
      if (!/\.(html|tpl)$/.test(name)) continue
      for (const m of readFileSync(path, 'utf8').matchAll(/<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/type\s*=\s*["']?(application\/(ld\+)?json|text\/plain)/i.test(m[1])) continue
        const hash = `'sha256-${createHash('sha256').update(m[2]).digest('base64')}'`
        hashes.set(hash, [...(hashes.get(hash) ?? []), name])
      }
    }
  }
  walk(dir)
  return hashes
}
/** The header lines of the rule for every address in a built _headers file. */
function everyAddressRule(text) {
  const blocks = [...text.matchAll(/^\/\*\n((?:[ \t]+.*\n?)+)/gm)]
  assert.equal(blocks.length, 1, 'exactly one rule for every address (two would send each header twice)')
  return Object.fromEntries(blocks[0][1].trimEnd().split('\n').map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }))
}

test('the built headers file gives every address the basic headers and a content security policy that trusts exactly the scripts the built pages contain', () => {
  const text = file(OUT, '_headers')
  const rule = everyAddressRule(text)
  for (const [name, value] of Object.entries(BASE_HEADERS)) assert.equal(rule[name], value, name)
  const policy = rule['Content-Security-Policy']
  assert.ok(policy, 'the policy is in force')
  assert.ok(!('Content-Security-Policy-Report-Only' in rule))
  const trusted = policy.match(/script-src ([^;]+)/)[1].split(' ')
  const hashesInPolicy = trusted.filter(s => s.startsWith("'sha256-"))
  const inPages = inlineScriptHashes(OUT)
  assert.deepEqual([...hashesInPolicy].sort(), [...inPages.keys()].sort(), 'the policy names every inline script of every page, and no other')
  assert.ok(inPages.size >= 2 && inPages.size <= 6, `${inPages.size} inline scripts: every one is trusted by the policy, so keep them few and small`)
  assert.deepEqual(trusted.filter(s => !s.startsWith("'sha256-")), ["'self'", CLOUDFLARE_BEACON_HOST])
  // the start-up script of every page (it marks a signed-in student before the page is drawn) is among them
  const startUp = [...readFileSync(join(OUT, 'index.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1])
  assert.equal(startUp.length, 1, 'the home page has one classic inline script: the start-up script')
  assert.ok(hashesInPolicy.includes(`'sha256-${createHash('sha256').update(startUp[0]).digest('base64')}'`), 'the start-up script is trusted')
  assert.equal(policy, buildCsp({ scriptHashes: hashesInPolicy, supabase: '' }), 'the file holds exactly what buildCsp gives for those scripts')
  // the limits Cloudflare reads the file by
  assert.ok(text.split('\n').every(l => l.length <= 2000))
  assert.ok(text.split('\n').filter(l => /^\S/.test(l) && !l.startsWith('#')).length <= 100)
  // the hand-written rules are all still there
  for (const path of ['/app', '/404', '/offline', '/offline.html', '/library.tpl', '/library-article.tpl', '/sw.js', '/assets/*', '/audio/*', '/brand/*']) assert.ok(text.includes(`\n${path}\n`) || text.startsWith(`${path}\n`), `${path} keeps its rule`)
})

test('every inline script of every built page is one the policy trusts, none is written with an event attribute or a javascript: address, and the offline page is covered too', () => {
  const trusted = new Set(everyAddressRule(file(OUT, '_headers'))['Content-Security-Policy'].match(/'sha256-[^']+'/g))
  const seen = inlineScriptHashes(OUT)
  for (const [hash, names] of seen) assert.ok(trusted.has(hash), `${names.join(', ')}: an inline script the policy does not trust (it would not run)`)
  assert.ok([...seen.values()].flat().includes('offline.html'), 'the offline page has scripts of its own, and they are trusted')
  const walk = folder => readdirSync(folder).flatMap(name => {
    const path = join(folder, name)
    if (name === 'assets' || name === 'node_modules') return []
    return statSync(path).isDirectory() ? walk(path) : /\.(html|tpl)$/.test(name) ? [path] : []
  })
  for (const path of walk(OUT)) {
    const html = readFileSync(path, 'utf8')
    assert.ok(!/<[a-z][^>]*\son[a-z]{3,}\s*=/i.test(html), `${path}: an event attribute (onclick and the like) would be blocked by the policy`)
    assert.ok(!/\b(?:href|src|action|formaction)\s*=\s*["']?\s*javascript:/i.test(html), `${path}: a javascript: address`)
  }
})

test('with Google ads on and the policy only reporting, the file says so: the ads-safe rules, sent as a report', async () => {
  await buildInto(OUT3, { VITE_ADSENSE_LIVE: 'true', CSP_MODE: 'report-only' })
  const rule = everyAddressRule(file(OUT3, '_headers'))
  assert.ok(!('Content-Security-Policy' in rule), 'reporting does not also enforce')
  assert.equal(rule['Content-Security-Policy-Report-Only'], "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
  for (const [name, value] of Object.entries(BASE_HEADERS)) assert.equal(rule[name], value, name)
}, { timeout: 240000 })


// ── what the first load of a public page downloads ─────────────────────────────────────────────────────────────────

/** The scripts a page loads before it can take over (its own script tags and preload links, and everything those import in turn), by file name. */
function firstLoad(html, dir = OUT) {
  const start = [
    ...[...html.matchAll(/<script[^>]*type="module"[^>]*src="\/assets\/([^"]+)"/g)].map(m => m[1]),
    ...[...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="\/assets\/([^"]+)"/g)].map(m => m[1]),
  ]
  const seen = new Set()
  const queue = [...start]
  while (queue.length) {
    const name = queue.pop()
    if (seen.has(name) || !existsSync(join(dir, 'assets', name))) continue
    seen.add(name)
    const code = file(dir, `assets/${name}`)
    // ordinary imports only: import{a}from"./x.js", import"./x.js" and export{a}from"./x.js" (a lazy import("./x.js") has a bracket and is not matched)
    for (const m of code.matchAll(/(?:import|export)\s*(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?|\w+)?\s*(?:from)?\s*["']\.\/([^"']+\.js)["']/g)) queue.push(m[1])
  }
  return [...seen]
}

test('no public page downloads the charts library, the test questions or the big screens on its first load', () => {
  const BIG = /^(BarChart|data-tests|Practice|MockTests|Progress|TodaySession|FullMockTest|ReadingHub|ListeningHub|WritingHub|SpeakingHub)-/
  for (const p of PUBLIC_PATHS) {
    const names = firstLoad(page(p))
    assert.ok(names.length > 3, `${p}: the first load was not found (${names.length} files)`)
    const big = names.filter(n => BIG.test(n))
    assert.deepEqual(big, [], `${p} downloads ${big.join(', ')} on its first load`)
    for (const n of names) assert.ok(!/CartesianGrid|ResponsiveContainer/.test(file(OUT, `assets/${n}`)), `${p}: ${n} carries the charts library`)
  }
})

test('the home page\'s first load stays small', () => {
  const names = firstLoad(page('/'))
  const gz = names.reduce((sum, n) => sum + gzipSync(readFileSync(join(OUT, 'assets', n))).length, 0)
  // It was about 440 kB (compressed) when every page carried the charts library and the test questions; it is about 220 kB now.
  assert.ok(gz < 300 * 1024, `the home page's scripts are ${Math.round(gz / 1024)} kB compressed: something big is loading on every page again (${names.join(', ')})`)
  assert.ok(names.some(n => n.startsWith('react-vendor-')), 'React has a file of its own')
  assert.ok(file(OUT, `assets/${names.find(n => n.startsWith('react-vendor-'))}`).length > 100000, 'the React file is empty: React was put in another file')
})


// ── typefaces ────────────────────────────────────────────────────────────────────────────────────────────────────────

test('every page preloads the Latin file of the text typeface (the home page also the headline one), and the files are real', () => {
  // font preloads only: the home page's picture preload has a test of its own
  const preloadsOf = html => tagsOf(head(html), 'link').filter(l => l.rel === 'preload' && l.as === 'font')
  const assets = readdirSync(join(OUT, 'assets'))
  const fontFile = prefix => assets.find(n => n.startsWith(`${prefix}-latin-wght-normal-`) && n.endsWith('.woff2'))
  const nunito = `/assets/${fontFile('nunito')}`
  const fredoka = `/assets/${fontFile('fredoka')}`
  assert.ok(fontFile('nunito') && fontFile('fredoka'), 'the build must contain the Latin files of both typefaces')
  const wanted = path => (path === '/' ? [nunito, fredoka] : [nunito])
  for (const p of [...PAGES.map(x => x.path), '/404']) {
    const html = p === '/404' ? file(OUT, '404.html') : page(p)
    const links = preloadsOf(html)
    assert.deepEqual(links.map(l => l.href), wanted(p), `${p}: font preloads`)
    for (const l of links) {
      assert.equal(l.as, 'font'); assert.equal(l.type, 'font/woff2')
      assert.ok('crossorigin' in l, `${p}: a font preload needs crossorigin, or the browser fetches the file twice`)
    }
  }
  for (const name of ['app.html', 'library.tpl', 'library-article.tpl']) assert.deepEqual(preloadsOf(file(OUT, name)).map(l => l.href), [nunito], `${name}: font preloads`)
  // every alphabet file really is a separate WOFF2 file (none was written into a style sheet)
  const woff = assets.filter(n => n.endsWith('.woff2'))
  assert.equal(woff.length, 5, `expected five font files, found ${woff.join(', ')}`)
  for (const n of woff) assert.equal(readFileSync(join(OUT, 'assets', n)).subarray(0, 4).toString('latin1'), 'wOF2', `${n} is not a WOFF2 file`)
  for (const n of assets.filter(x => x.endsWith('.css'))) assert.ok(!/data:(font|application\/(font|x-font|octet))/.test(file(OUT, `assets/${n}`)), `${n} carries a font as text`)
})

test('nothing in the built site points at a font company', () => {
  const all = [...readdirSync(OUT).filter(n => /\.(html|txt|xml|webmanifest|json)$/.test(n)), ...readdirSync(join(OUT, 'assets')).filter(n => /\.(css|js)$/.test(n)).map(n => `assets/${n}`)]
  for (const name of all) assert.ok(!/fonts\.googleapis\.com|fonts\.gstatic\.com/.test(file(OUT, name)), `${name} still names Google Fonts`)
  assert.ok(file(OUT, 'fonts/LICENSE.txt').includes('SIL Open Font License'), 'the font licence is published at /fonts/LICENSE.txt')
})
