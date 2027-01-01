// What the library shows: the articles that come with the site (src/data/library) together with the ones the mentors publish in the
// database. Used by the Worker's library pages (worker/library.js) and by /api/library, so that a visitor, a search engine and the app
// all see the same library.
//
// The rules:
//   - The built-in articles are always there. The library is never empty and never "busy" because of the database.
//   - A published article in the database with the same address replaces the built-in one (a mentor can improve it without a new build).
//   - The database being missing, not set up, or not answering only means its own articles are missing for now. The one exception: an
//     address that is not built in, while the database cannot answer, is an error (a 503) and not a "not found", because the article
//     may well exist and a search engine must come back for it later instead of forgetting the page.
//   - LIBRARY_BUILTIN=off hides the built-in articles (the library is then only what the database holds).

import { StoreError, getPublished, listPublished } from './libraryStore.js'
import { builtInArticle, builtInSummaries } from './libraryBuiltin.js'

const hasDatabase = cfg => !!(cfg.url && cfg.anon)
const time = value => Date.parse(value) || 0

/** Newest first. Two published on the same day keep the order they came in (the built-in articles in the order their folder lists them). */
const newestFirst = rows => rows.map((row, i) => [row, i]).sort(([a, i], [b, j]) => time(b.published_at) - time(a.published_at) || i - j).map(([row]) => row)

/**
 * Every published article, newest first, without its text: { articles, setup }. `setup` is true when the database answered. It is false when
 * the database is not connected, has no library table yet, or did not answer; the API tells a reader why an empty list is empty.
 * Throws a StoreError only when the database cannot answer and there is nothing built in to show instead.
 */
export async function publishedList(cfg, { fetchFn } = {}) {
  const own = cfg.builtIn === false ? [] : builtInSummaries()
  let rows = []
  let setup = false
  if (hasDatabase(cfg)) {
    try {
      rows = await listPublished(cfg, { fetchFn })
      setup = true
    } catch (e) {
      if (!(e instanceof StoreError)) throw e
      if (e.code !== 'not_set_up' && !own.length) throw e
    }
  }
  const taken = new Set(rows.map(r => r.slug))
  return { articles: newestFirst([...rows, ...own.filter(a => !taken.has(a.slug))]), setup }
}

/** One published article with its text, or null when there is none at that address. Throws a StoreError when the database cannot answer and the address is not built in. */
export async function publishedArticle(cfg, slug, { fetchFn } = {}) {
  const own = cfg.builtIn === false ? null : builtInArticle(slug)
  if (hasDatabase(cfg)) {
    try {
      const row = await getPublished(cfg, slug, { fetchFn })
      if (row) return row
    } catch (e) {
      if (!(e instanceof StoreError)) throw e
      if (e.code !== 'not_set_up' && !own) throw e
    }
  }
  return own
}
