// The small part of the library that the whole app needs (src/lib/seo.js and src/lib/boot.js read it): where the library lives, its topics,
// the limits on an article, what an article's address looks like, and which addresses are the library's. Everything that turns an article
// into a page is in src/lib/library.js, which is only downloaded by the pages that need it. Keep this file small: every visitor loads it.

export const LIBRARY_PATH = '/library'

export const CATEGORIES = [
  { id: 'grammar', label: 'Grammar' },
  { id: 'vocabulary', label: 'Vocabulary' },
  { id: 'reading', label: 'Reading' },
  { id: 'listening', label: 'Listening' },
  { id: 'writing', label: 'Writing' },
  { id: 'speaking', label: 'Speaking' },
  { id: 'exam-tips', label: 'Exam tips' },
  { id: 'study-habits', label: 'Study habits' },
]
export const categoryLabel = id => CATEGORIES.find(c => c.id === id)?.label || ''

/** The most articles the index page shows, and the limits on what an article holds. docs/sql/library.sql keeps the same limits in the database. */
export const LIMITS = { list: 200, title: [10, 70], description: [70, 160], slug: [3, 80], body: [20, 30000], publishWords: 200 }

export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/

/** Whether a piece of an address can be an article's address: the right shape and length. */
export const isSlug = value => typeof value === 'string' && SLUG.test(value) && value.length >= LIMITS.slug[0] && value.length <= LIMITS.slug[1]

/** What a public address is in the library: 'index' for /library, 'article' for /library/<address>, otherwise null. */
export function libraryKind(pathname) {
  const path = String(pathname ?? '/').split(/[?#]/)[0].replace(/\/+$/, '')
  if (path === LIBRARY_PATH) return 'index'
  const m = /^\/library\/([^/]+)$/.exec(path)
  return m && isSlug(m[1]) ? 'article' : null
}

/** The article address in /library/<address>, or '' when the path is not an article's. */
export const slugOf = pathname => (libraryKind(pathname) === 'article' ? String(pathname).split(/[?#]/)[0].replace(/\/+$/, '').slice(LIBRARY_PATH.length + 1) : '')

/** The newest day (YYYY-MM-DD) that any of these article summaries was last changed; empty when there are none. */
export const newestDay = articles => articles.map(a => a.updated || a.published || '').filter(Boolean).sort().pop() || ''

/** '2026-12-20T09:30:00Z' as '2026-12-20' (empty when it is not a date). */
export function isoDay(value) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '' : d.toISOString().slice(0, 10)
}
