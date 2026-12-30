// Is this page open inside the ELLTPulse app from Google Play?
//
// The Play app is a Trusted Web Activity (android/, docs/PLAY.md): Chrome shows the site full screen, and the first page it loads
// arrives with the referrer "android-app://com.elltpulse.learning" (the check Google's own sample uses to tell a Trusted Web Activity from a
// Custom Tab). Nothing else tells the site it is inside the app, so that first referrer is read once and remembered for the rest of
// the visit in sessionStorage (one tab only). It must not be localStorage:
// the app shares Chrome's storage with the ordinary website, and the website must look exactly as it always did.
//
// For checking the app's view without the app, a link ending in ?play=1 turns the same view on for that tab, and ?play=0 turns it off.
//
// What the Play app leaves out is decided in src/lib/playContent.js and src/data/providerSets.js.

export const PLAY_PACKAGE = 'com.elltpulse.learning'
export const PLAY_KEY = 'ellt-play-app'

/**
 * Pure: what the page can see in, and whether to remember it.
 *   referrer  document.referrer of the page that was loaded
 *   search    location.search ("?play=1")
 *   stored    what sessionStorage held for PLAY_KEY earlier in this visit ('1' or nothing)
 * Returns { play, store } where store is 'remember', 'forget' or null (leave the storage alone).
 */
export function readPlayApp({ referrer = '', search = '', stored = null } = {}) {
  let asked = null
  try { asked = new URLSearchParams(search || '').get('play') } catch { asked = null }
  if (asked === '0') return { play: false, store: 'forget' }
  if (asked === '1') return { play: true, store: 'remember' }
  if (isPlayReferrer(referrer)) return { play: true, store: 'remember' }
  return { play: stored === '1', store: null }
}

/** True for the referrer Chrome gives a page opened by this app (and by no other app): android-app://com.elltpulse.learning/ */
function isPlayReferrer(referrer) {
  if (typeof referrer !== 'string' || !referrer.trim()) return false
  try {
    const url = new URL(referrer.trim())
    return url.protocol === 'android-app:' && url.hostname === PLAY_PACKAGE
  } catch { return false }
}

let answer

/** True inside the Play app (or a tab opened with ?play=1). Always false on the server and in tests unless they stand in a browser. */
export function inPlayApp() {
  if (answer !== undefined) return answer
  answer = false
  if (typeof window === 'undefined' || typeof document === 'undefined') return answer
  let storage = null
  let stored = null
  try { storage = window.sessionStorage; stored = storage.getItem(PLAY_KEY) } catch { /* storage is blocked: the first page still counts */ }
  const { play, store } = readPlayApp({ referrer: document.referrer, search: window.location?.search, stored })
  try {
    if (store === 'remember') storage?.setItem(PLAY_KEY, '1')
    else if (store === 'forget') storage?.removeItem(PLAY_KEY)
  } catch { /* storage is blocked */ }
  answer = play
  return answer
}

/** For tests only: forget the answer so the next inPlayApp() looks at the page again. */
export function forgetPlayAppForTests() { answer = undefined }
