// The pages anyone can open without signing in. Each loads on its own, so none adds to the app itself, and signed-in students
// never download the home page. src/entry-server.jsx draws the same pages into the HTML at build time.
import lazyPage from './lazyPage.js'
import { pageKind } from './boot.js'

export const Landing = lazyPage(() => import('../components/Landing'))
export const Play = lazyPage(() => import('../components/game/Play'))
export const Privacy = lazyPage(() => import('../components/game/Privacy'))
// About, Help, Contact, Terms, Cookies, AI use, the exam disclaimer, Accessibility and What's new (one piece; src/lib/trust.js lists them)
export const TrustPage = lazyPage(() => import('../components/trust'))
export const NotFound = lazyPage(() => import('../components/NotFound'))

const BY_KIND = { home: Landing, play: Play, privacy: Privacy, info: TrustPage, missing: NotFound }

/**
 * Loads the page an address needs, so that it can replace the ready-made one without a gap. Never rejects: a failed load just
 * means the usual loading step. Someone who is signed in only needs the pages they can still see (the others send them to the app).
 */
export function preloadFor(pathname, signedIn = false) {
  const kind = pageKind(pathname)
  if (signedIn && kind !== 'privacy' && kind !== 'info') return Promise.resolve()
  const page = BY_KIND[kind]
  return page ? page.preload().catch(() => {}) : Promise.resolve()
}
