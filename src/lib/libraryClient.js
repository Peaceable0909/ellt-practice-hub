// What the library's pages do in the browser (src/components/library): use the data the Worker wrote into the page, ask /api/library
// for anything else, and follow the links that were written as HTML text (an article's own links, the topic buttons, the cards).

import { isAppPath, pageFor } from './seo.js'
import { libraryKind } from './library.js'

let spent = false

/**
 * The data the Worker put in the page it sent (<script type="application/json" id="library-data">), when it is for this page: { kind: 'index', articles }
 * or { kind: 'article', article, related }. Null for any other page, and after the first page has appeared (see spendEmbedded).
 */
export function embeddedData(kind, slug = '') {
  if (spent || typeof document === 'undefined') return null
  try {
    const el = document.getElementById('library-data')
    const data = el ? JSON.parse(el.textContent || '') : null
    if (!data || data.kind !== kind) return null
    if (kind === 'index' && !Array.isArray(data.articles)) return null
    if (kind === 'article' && (data.article?.slug !== slug || typeof data.article?.body !== 'string')) return null
    return data
  } catch {
    return null
  }
}

/** The text in the page was for the page that opened first. Later visits to a library page ask the server again, so they are never out of date. */
export const spendEmbedded = () => { spent = true }

async function get(query) {
  try {
    const res = await fetch(`/api/library${query}`, { headers: { Accept: 'application/json' } })
    const body = await res.json().catch(() => null)
    return res.ok && body?.ok ? body : { ok: false, status: res.status }
  } catch {
    return { ok: false, status: 0 }
  }
}

/** Every published article without its text: { ok, articles } or { ok: false, status }. */
export const fetchIndex = () => get('')

/** One published article with its text and a few more to read: { ok, article, related } or { ok: false, status } (404 when there is none). */
export const fetchArticle = slug => get(`?slug=${encodeURIComponent(slug)}`)

/**
 * A click handler for a block of text that holds links written as HTML: a link to a page of this site moves inside the app (no new
 * page load), like every other link on the site. Links to other sites, to a place on the same page, to files and to the server's own
 * addresses are left to the browser, and so is any click with a modifier key (open in a new tab and so on).
 */
export function internalLinks(navigate) {
  return event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
    const link = event.target?.closest?.('a[href]')
    if (!link || link.target || link.hasAttribute('download')) return
    const href = link.getAttribute('href') || ''
    if (!href.startsWith('/') || href.startsWith('//')) return
    const path = href.split(/[?#]/)[0]
    if (!(isAppPath(path) || pageFor(path) || libraryKind(path))) return
    event.preventDefault()
    navigate(href)
  }
}
