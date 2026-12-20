// The pages anyone can open without signing in. Each loads on its own, so none adds to the app itself, and signed-in students
// never download the home page. src/entry-server.jsx draws the same pages into the HTML at build time.
import lazyPage from './lazyPage.js'
import { pageKind } from './boot.js'
import { cleanPath } from './seo.js'

export const Landing = lazyPage(() => import('../components/Landing'))
export const Play = lazyPage(() => import('../components/game/Play'))
export const Privacy = lazyPage(() => import('../components/game/Privacy'))
// About, Help, Contact, Terms, Cookies, AI use, the exam disclaimer, Accessibility and What's new (one piece; src/lib/trust.js lists them)
export const TrustPage = lazyPage(() => import('../components/trust'))
export const NotFound = lazyPage(() => import('../components/NotFound'))
// The Learning Library: its index and one article (src/lib/library.js, docs/LIBRARY.md). Their words come from the database.
export const LibraryIndex = lazyPage(() => import('../components/library/LibraryIndex'))
export const LibraryArticle = lazyPage(() => import('../components/library/LibraryArticle'))

// The study guides, one for each address in src/lib/topics.js. Each is its own piece (they share one template), so opening a guide
// downloads that guide and nothing else. A test checks that every guide in the list has a line here and in src/entry-server.jsx.
export const topicPages = {
  '/english-learning': lazyPage(() => import('../components/topics/EnglishLearning')),
  '/english-grammar-practice': lazyPage(() => import('../components/topics/Grammar')),
  '/english-vocabulary-practice': lazyPage(() => import('../components/topics/Vocabulary')),
  '/english-reading-practice': lazyPage(() => import('../components/topics/Reading')),
  '/english-listening-practice': lazyPage(() => import('../components/topics/Listening')),
  '/english-writing-practice': lazyPage(() => import('../components/topics/Writing')),
  '/english-speaking-practice': lazyPage(() => import('../components/topics/Speaking')),
  '/duolingo-english-test-practice': lazyPage(() => import('../components/topics/DuolingoEnglishTest')),
  '/oxford-ellt-practice': lazyPage(() => import('../components/topics/OxfordEllt')),
}

const BY_KIND = { home: Landing, play: Play, privacy: Privacy, info: TrustPage, library: LibraryIndex, article: LibraryArticle, missing: NotFound }

/**
 * Loads the page an address needs, so that it can replace the ready-made one without a gap. Never rejects: a failed load just
 * means the usual loading step. Someone who is signed in only needs the pages they can still see (the others send them to the app).
 */
export function preloadFor(pathname, signedIn = false) {
  const kind = pageKind(pathname)
  if (signedIn && !['privacy', 'info', 'topic', 'library', 'article'].includes(kind)) return Promise.resolve()
  const page = kind === 'topic' ? topicPages[cleanPath(pathname)] : BY_KIND[kind]
  return page ? page.preload().catch(() => {}) : Promise.resolve()
}
