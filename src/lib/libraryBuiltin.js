// The articles that come with the site (src/data/library), as rows shaped like the library table's, so that the code that draws the
// library reads a built-in article exactly as it reads a published one. Server side only: the app never imports this (it would carry
// every article's text to every visitor).

import { BUILT_IN } from '../data/library/index.js'
import { wordCount } from './library.js'

/** '2027-01-01' as the timestamp the database would hold. */
const stamp = day => `${day}T00:00:00Z`

/**
 * What every built-in article says about how it was made, as its last line (the study guides say the same at their foot). It goes away
 * when a mentor publishes a version at the same address: the version that a person has checked replaces this one, note and all.
 */
export const MADE_NOTE = '*This article was written with the help of AI and has not been checked by a teacher yet.*'
const NOTE_WORDS = wordCount(MADE_NOTE)

function rowOf({ meta, body }) {
  return {
    slug: meta.slug, title: meta.title, description: meta.description, category: meta.category, body: `${body.trim()}\n\n${MADE_NOTE}`,
    word_count: meta.words + NOTE_WORDS, published_at: stamp(meta.published), updated_at: stamp(meta.updated),
  }
}

const BY_SLUG = new Map(BUILT_IN.map(a => [a.meta.slug, rowOf(a)]))

/** What the index needs: every built-in article without its text, in the order the folder lists them. */
export function builtInSummaries() {
  return [...BY_SLUG.values()].map(({ body, ...rest }) => rest)
}

/** One built-in article with its text, or null. */
export const builtInArticle = slug => BY_SLUG.get(String(slug)) ?? null
