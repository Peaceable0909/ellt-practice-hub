// The Learning Library's public pages, drawn for each visit: /library, /library/<address> and the library's lines in /sitemap.xml.
//
// The library is the articles that come with the site plus the ones the mentors publish in the database (src/lib/libraryCatalog.js), and
// the database ones change without a new build, so these pages cannot be files. The build writes two page templates (dist/library.tpl and
// dist/library-article.tpl: scripts/prerender.mjs) with a marker wherever an article's words go; this code reads what has been published,
// puts the words in, and answers with a complete page, exactly as the study guides and the information pages are complete. A search engine
// (and a phone on a slow connection) gets the article without running a script; the app then draws the same page again from the data in
// the page, so nothing moves (src/components/library).
//
// Nothing here can ruin the rest of the site: if there is nothing to show (no built-in articles and a database that is not set up or
// empty), the answer is the plain file that the build wrote (dist/library.html, "noindex") or a real 404, never a half page, and every
// other address never comes here.
//
// Kept free of Cloudflare-only imports so tests can run it with plain Node (tests/library-worker.test.mjs).

import { articleView, fillTemplate, indexView, publicArticle, relatedTo, summary, templateValues } from '../src/lib/library.js'
import { LIBRARY_PATH, isSlug, libraryKind, newestDay } from '../src/lib/libraryCore.js'
import { StoreError, storeConfig } from '../src/lib/libraryStore.js'
import { publishedArticle, publishedList } from '../src/lib/libraryCatalog.js'
import { PAGES, buildArticleHead, buildLibraryHead, buildSitemap, headHtml, jsonLdText, libraryPages, siteOrigin } from '../src/lib/seo.js'
import { pageHeadersFrom } from '../src/lib/securityHeaders.js'

const START = '<!--seo:start-->'
const END = '<!--seo:end-->'
const PAGE_CACHE = 'public, max-age=30'

/** True for the addresses this file answers (the router asks): the library, an article, and the sitemap. Capitals count: they are sent to the right address. */
export function isLibraryAddress(pathname) {
  const p = String(pathname).toLowerCase()
  return p === '/sitemap.xml' || p === LIBRARY_PATH || p.startsWith(`${LIBRARY_PATH}/`)
}

/** The database address and keys, and the address of the site (SITE_URL, the same variable the build reads), from the environment. */
function settings(env) {
  const vars = { ...(typeof process !== 'undefined' ? process.env : {}), ...(env || {}) }
  return { cfg: storeConfig(vars), origin: siteOrigin(vars.SITE_URL) }
}

/**
 * A page template from the built site: its text and its safety headers (the content security policy the build worked out for the scripts in
 * it, see scripts/headers.mjs); null when it is not there. A fresh request, so nothing the visitor sent can change the answer.
 * The page made from it is sent with the same headers, so it runs exactly the scripts the template has.
 */
async function templateFile(env, request, path) {
  try {
    const res = await env.ASSETS.fetch(new Request(new URL(path, request.url)))
    return res.ok ? { text: await res.text(), safety: pageHeadersFrom(res) } : null
  } catch {
    return null
  }
}

const html = (request, body, status = 200, extra = {}) => new Response(request.method === 'HEAD' ? null : body, {
  status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': PAGE_CACHE, ...extra },
})

/**
 * Finishes a template: the words go in (one pass, so nothing a writer typed is ever read as a marker), the head between the
 * markers is replaced with this page's own, and the page's data is put at the end of the head for the app to pick up.
 */
export function complete(template, { head, values, data }) {
  const a = template.indexOf(START)
  const b = template.indexOf(END)
  const c = template.indexOf('</head>')
  if (a < 0 || b < a || c < b) throw new Error('the library template has lost its head markers')
  return fillTemplate(template.slice(0, a), values)
    + headHtml(head)
    + fillTemplate(template.slice(b + END.length, c), values)
    + `<script type="application/json" id="library-data">${jsonLdText(data)}</script>\n  `
    + fillTemplate(template.slice(c), values)
}

/** The page for a database that is there but cannot answer just now: not a 404 (the article is not gone) and never listed. */
function unavailable(request) {
  const page = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow"><title>The library is busy | ELLTPulse</title>
<style>body{margin:0;font-family:system-ui,sans-serif;background:#131f24;color:#fff;line-height:1.6}main{max-width:560px;margin:0 auto;padding:48px 20px}a{color:#84d8ff}</style></head>
<body><main><h1>The library is busy</h1><p>The articles could not be loaded just now. Please try again in a minute.</p>
<p><a href="/">Home</a> · <a href="/english-learning">Study guides</a> · <a href="/play">Today's Daily 5</a></p></main></body></html>`
  return html(request, page, 503, {
    'Cache-Control': 'no-store', 'Retry-After': '60', 'X-Robots-Tag': 'noindex, nofollow',
    'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'self'",
  })
}

const redirect = (to, ttl = 3600) => new Response(null, { status: 301, headers: { Location: to, 'Cache-Control': `public, max-age=${ttl}` } })

/** Reads the published articles, built in and from the database (summaries, newest first). Throws StoreError. */
async function published(cfg) {
  return (await publishedList(cfg)).articles.map(summary)
}

async function indexPage(request, env, { cfg, origin }) {
  let all
  try { all = await published(cfg) } catch (e) {
    if (e instanceof StoreError && e.code === 'not_set_up') return null
    return unavailable(request)
  }
  if (!all.length) return null                       // nothing to list yet: the plain file (an empty library, "noindex")
  const template = await templateFile(env, request, '/library.tpl')
  if (!template) return null
  const head = buildLibraryHead(origin, { count: all.length, updated: newestDay(all) })
  return html(request, complete(template.text, { head, values: templateValues(indexView(all)), data: { kind: 'index', articles: all } }), 200, template.safety)
}

async function articlePage(request, env, slug, { cfg, origin }) {
  let article, all
  try { [article, all] = await Promise.all([publishedArticle(cfg, slug), published(cfg)]) } catch (e) {
    if (e instanceof StoreError && e.code === 'not_set_up') return null
    return unavailable(request)
  }
  if (!article) return null                           // no such article (or it was taken down): a real 404
  const template = await templateFile(env, request, '/library-article.tpl')
  if (!template) return null
  const related = relatedTo(article, all)
  const view = articleView(article, related)
  const head = buildArticleHead(summary(article), origin)
  return html(request, complete(template.text, { head, values: templateValues(view), data: { kind: 'article', article: publicArticle(article), related } }), 200, template.safety)
}

/** The sitemap: the file the build wrote, plus the library's index and every published article when there are any. */
async function sitemap(request, env, { cfg, origin }) {
  const plain = await env.ASSETS.fetch(request)
  if (!plain.ok) return plain
  let all
  try { all = await published(cfg) } catch { return plain }
  const lines = libraryPages(all)
  if (!lines.length) return plain
  return new Response(request.method === 'HEAD' ? null : buildSitemap(origin, [...PAGES, ...lines]), {
    headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=300' },
  })
}

/**
 * Answers a request for a library address, or returns null to leave it to the plain files (the router then sends the file the build
 * wrote, or a real 404): that is what happens for an address that is not an article, and for a library with nothing in it. A database that
 * is not set up or not answering costs the library only its own articles; the built-in ones are still there. An address that is not built
 * in, while the database is not answering, gets a 503, so that a search engine comes back later instead of forgetting the page.
 */
export async function handleLibrary(request, env) {
  if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } })
  const url = new URL(request.url)
  if (url.pathname.toLowerCase() === '/sitemap.xml') {
    // Whatever goes wrong, the sitemap is still the file the build wrote
    try { return await sitemap(request, env, settings(env)) } catch { return env.ASSETS.fetch(request) }
  }
  try { return await route(request, env, url) } catch { return unavailable(request) }
}

async function route(request, env, url) {
  const here = settings(env)

  // /library/ is /library, and a capital letter in an address is never a different page
  const tidy = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : url.pathname
  if (tidy !== url.pathname) return redirect(`${tidy}${url.search}`)
  const lower = tidy.toLowerCase()
  if (lower !== tidy && libraryKind(lower)) return redirect(`${lower}${url.search}`)

  const kind = libraryKind(tidy)
  if (kind === 'index') return indexPage(request, env, here)
  if (kind === 'article') {
    const slug = tidy.slice(LIBRARY_PATH.length + 1)
    return isSlug(slug) ? articlePage(request, env, slug, here) : null
  }
  return null
}
