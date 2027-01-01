// How the app starts on a page that already came with its content (see scripts/prerender.mjs and src/main.jsx).
//
// The public pages (home, Daily 5, privacy, the information pages, the study guides, the library and "not found") are written into the page at build time
// (the library's pages by the Worker, from the database, with the same markup: worker/library.js),
// so a search engine, a link preview and a slow phone can read them before any script runs. When the script arrives, the
// app draws the same page again and takes over. Pure code, so a test can hold it to the real rules.

import { cleanPath, isAppPath, pageFor } from './seo.js'
import { TOPIC_PATHS } from './topics.js'
import { libraryKind } from './libraryCore.js'
import { showsLanding, isAuthCallback } from './landing.js'

/** The key Supabase keeps a signed-in session under (sb-<project>-auth-token), and the temporary one while Google sign-in is under way. */
const SESSION_KEY = /^sb-.+-auth-token/

/** True when this browser holds a sign-in (or the start of one). Storage that cannot be read counts as "no". */
export function hasStoredSession(storage) {
  try {
    if (!storage) return false
    for (let i = 0; i < storage.length; i += 1) if (SESSION_KEY.test(String(storage.key(i)))) return true
  } catch { /* a browser that blocks storage: nobody is signed in on it */ }
  return false
}

/**
 * Whether the page can be drawn at once, without waiting to learn if someone is signed in. That is only so for a
 * visitor with no stored sign-in, on a page everyone sees: the home page, the Daily 5, privacy, the information pages,
 * or an address that does not exist. Sign-in links, the app's own addresses and anyone who is signed in wait as before.
 */
export function canShowAtOnce({ pathname = '/', search = '', hash = '' } = {}, storage) {
  if (hasStoredSession(storage) || isAuthCallback(search, hash)) return false
  const path = cleanPath(pathname)
  if (path === '/') return showsLanding({ pathname, search, hash })
  return !isAppPath(path)
}

/**
 * Which ready-made page an address needs when it opens: 'home', 'play', 'privacy', 'info' (an information page), 'topic' (a study guide),
 * 'library' (the library's index), 'article' (one article of the library) or 'missing'; null for the app.
 */
export function pageKind(pathname) {
  const path = cleanPath(pathname)
  if (path === '/') return 'home'
  if (isAppPath(path)) return null
  const library = libraryKind(path)
  if (library) return library === 'index' ? 'library' : 'article'
  const page = pageFor(path)
  if (!page) return 'missing'
  if (path === '/play') return 'play'
  if (path === '/privacy') return 'privacy'
  return TOPIC_PATHS.includes(path) ? 'topic' : 'info'
}

/**
 * How long the ready-made page has been on screen when the app takes over, in milliseconds, or null when the visitor has not seen it
 * (it was kept hidden for someone who looks signed in, or nothing has been drawn yet). The app's copy of the home page uses it to carry on
 * its start-up animation from where the ready-made copy had got to, instead of playing it again (.ellt-resumed in landing.css).
 * root: the element holding the page; perf and view: window.performance and window (passed in so a test can stand in for them).
 */
export function shownForMs(root, perf, view) {
  try {
    if (view.getComputedStyle(root).visibility === 'hidden') return null
    const paint = perf.getEntriesByName('first-contentful-paint')[0]
    return paint ? Math.max(0, Math.round(perf.now() - paint.startTime)) : null
  } catch { return null }
}

// Whether the page now opening replaced a ready-made copy. A reader who had already scrolled that copy keeps their place instead of
// being sent back to the top by the page's own "start at the top" step. Asked once: later page changes start at the top as usual.
let tookOver = false
export const markTakeOver = () => { tookOver = true }
export function consumeTakeOver() { const was = tookOver; tookOver = false; return was }
