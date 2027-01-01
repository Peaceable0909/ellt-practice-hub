// Adsterra's banner on the home page: the ad company the owner chose while Google AdSense is still reviewing the site (docs/ADSTERRA.md).
//
// What is in place:
//   - Nothing from Adsterra is in the site until the owner sets one build variable, VITE_ADSTERRA_BANNER, to the address of the banner
//     script that Adsterra gives them (//host/<32 letters and digits>/invoke.js). Without it, or with an address that does not look exactly
//     like that, nothing is shown, nothing is downloaded, and the Privacy, Cookies, Help and Terms pages do not name Adsterra.
//   - One banner, on the home page only (ADSTERRA_PAGE). Never for someone who is signed in, never inside the Android app, never when the
//     browser sends "Global Privacy Control", never on a screen too narrow to hold it, and never before the visitor taps "Allow ads" in the
//     small box on the page itself (src/components/AdBanner.jsx). If Google ads are switched on too, Google wins: one company per page.
//   - Adsterra's publisher terms do not allow its code inside a frame of ours, or any change to the code, so it is loaded the way Adsterra
//     describes: its own script with its own settings (atOptions) on the page. What keeps that safe instead: the visitor's yes comes first;
//     the script is only asked for when its place is about to be seen; the page starts again when the visitor leaves the home page or takes
//     the yes back, so the code never stays around in the signed-in app; and the content security policy of the home page (scripts/headers.mjs)
//     adds Adsterra's one host and nothing else, while every other page keeps the full policy.
//   - Adsterra does not give publishers an ads.txt line (its help says so), so public/ads.txt stays exactly Google's.
// tests/adsterra.test.mjs holds all of this to the code.

import { ADS_LIVE, adsLive } from './adsense.js'
import { isAdHost } from './adHost.js'

export { isAdHost }

/** The name this company has in the visitor's saved choice (readChoice and saveChoice in adsense.js). */
export const ADSTERRA_NETWORK = 'adsterra'

/** The one page that can carry the banner: the home page. */
export const ADSTERRA_PAGE = '/'

/** The sizes Adsterra offers for a banner, as [width, height]. The owner makes ONE banner; docs/ADSTERRA.md says which. */
export const BANNER_SIZES = Object.freeze([[300, 250], [320, 50], [468, 60], [728, 90], [160, 300], [160, 600]])
export const DEFAULT_SIZE = '300x250'

/**
 * The banner the owner asked for, or null when the address is not exactly Adsterra's banner address.
 *   address  //host/<key>/invoke.js (or https://host/<key>/invoke.js): the part after src= in the code Adsterra shows for a banner
 *   size     "300x250" and so on (VITE_ADSTERRA_SIZE); empty means 300x250, and a size Adsterra does not offer gives null
 * Nothing else is accepted: no port, no login part, no query, no other path. The key is public (it is in every page that shows the banner).
 */
export function parseBanner(address, size) {
  const m = /^(?:https:)?\/\/([^/?#\s@:]+)\/([0-9a-f]{32})\/invoke\.js$/.exec(String(address ?? '').trim().toLowerCase())
  if (!m || !isAdHost(m[1])) return null
  const wanted = /^(\d{2,3})x(\d{2,3})$/.exec(String(size ?? '').trim().toLowerCase() || DEFAULT_SIZE)
  if (!wanted) return null
  const width = Number(wanted[1])
  const height = Number(wanted[2])
  if (!BANNER_SIZES.some(([w, h]) => w === width && h === height)) return null
  return Object.freeze({ key: m[2], host: m[1], width, height, src: `https://${m[1]}/${m[2]}/invoke.js` })
}

/**
 * What the build variables say. `asked` is true when VITE_ADSTERRA_BANNER has anything in it, `banner` is the banner or null, and `live` is
 * true only for a good banner while Google ads are off (one company per page).
 */
export function adsterraFrom(env = import.meta.env, { adsenseLive = adsLive(env) } = {}) {
  const asked = String(env?.VITE_ADSTERRA_BANNER ?? '').trim() !== ''
  const banner = parseBanner(env?.VITE_ADSTERRA_BANNER, env?.VITE_ADSTERRA_SIZE)
  return { asked, banner, live: Boolean(banner) && !adsenseLive }
}

const NOW = adsterraFrom()
/** The banner this build was given (null when none), and whether it is switched on. */
export const ADSTERRA_BANNER = NOW.banner
export const ADSTERRA_LIVE = NOW.live
/** True when any ad company is switched on: the footer's "Cookie settings" button and the box behind it exist only then. */
export const ANY_ADS_LIVE = ADS_LIVE || ADSTERRA_LIVE

/** Can this address carry the banner? Only the home page. */
export function adsterraAllowedOn(pathname) {
  return (String(pathname || '/').replace(/\/+$/, '') || '/') === ADSTERRA_PAGE
}

/** True when the browser sends "Global Privacy Control" (the visitor's own signal that they do not want this): it counts as "No thanks". */
export const privacySignal = nav => Boolean(nav && nav.globalPrivacyControl === true)

/**
 * True when the page the visitor opened was the home page itself (not a page they reached later inside the app). The home page's security
 * policy is the one this document was sent with, so only a document that was opened at "/" may run the banner.
 */
export function loadedAtHome(win = typeof window === 'undefined' ? null : window) {
  try {
    const name = win?.performance?.getEntriesByType?.('navigation')?.[0]?.name
    return Boolean(name) && new URL(name).pathname === ADSTERRA_PAGE
  } catch { return false }
}

/**
 * What the home page's place for the banner does right now:
 *   'off'   nothing is drawn: the banner is not switched on, or this page, visitor or screen can never carry it
 *   'ask'   the small question is drawn (two equal buttons) and nothing from Adsterra loads
 *   'show'  the visitor said yes: the reserved box is drawn, and Adsterra's script may load once the box is about to be seen
 */
export function slotPlan({ live, choice, pathname, loadedHome, inApp, signedIn, optedOut, roomFor } = {}) {
  if (!live || !adsterraAllowedOn(pathname) || !loadedHome || inApp || signedIn || optedOut || !roomFor) return 'off'
  if (choice === 'yes') return 'show'
  return choice === 'no' ? 'off' : 'ask'
}

/** The settings Adsterra's script reads from the page (window.atOptions), exactly as Adsterra's own code sets them. */
export const atOptions = banner => ({ key: banner.key, format: 'iframe', height: banner.height, width: banner.width, params: {} })

/** The mark on the script, so a page can tell whether Adsterra's code was put on it. */
export const BANNER_SCRIPT_MARK = 'data-ellt-adsterra'
/** How long to wait for the banner to appear before giving its place back (milliseconds). */
export const BANNER_WAIT_MS = 8000

export const bannerScriptLoaded = (doc = document) => Boolean(doc.querySelector(`script[${BANNER_SCRIPT_MARK}]`))

/**
 * Put Adsterra's script into `container`, with its settings set first. The script is left as Adsterra wrote it: nothing is changed in it.
 * Calls onLoad when the script has run, onShown when a banner (a frame) has appeared in the container, and onFail('blocked' | 'empty') when
 * the script could not load (an ad blocker, no connection) or nothing appeared within `wait`. Returns a function that takes it all out again.
 * The `doc`, `win`, `observer` and `timers` options are there so that a test can stand in for the browser.
 */
export function loadBanner(container, banner, { doc = document, win = window, wait = BANNER_WAIT_MS, onLoad, onShown, onFail, observer, timers } = {}) {
  const clock = timers || { set: (fn, ms) => setTimeout(fn, ms), clear: id => clearTimeout(id) }
  const watch = observer || (callback => new MutationObserver(callback))
  const appeared = () => container.querySelector('iframe') !== null
  let settled = false
  let timer = null
  const settle = (callback, why) => {
    if (settled) return
    settled = true
    watcher.disconnect()
    clock.clear(timer)
    callback?.(why)
  }
  const watcher = watch(() => { if (appeared()) settle(onShown) })
  win.atOptions = atOptions(banner)
  const script = doc.createElement('script')
  script.async = true
  script.src = banner.src
  // Cloudflare's Rocket Loader, if it is ever switched on for the site, must leave Adsterra's script alone (Adsterra's own advice)
  script.setAttribute('data-cfasync', 'false')
  script.setAttribute(BANNER_SCRIPT_MARK, '')
  script.onload = () => onLoad?.()
  script.onerror = () => settle(onFail, 'blocked')
  watcher.observe(container, { childList: true, subtree: true })
  timer = clock.set(() => (appeared() ? settle(onShown) : settle(onFail, 'empty')), wait)
  container.appendChild(script)
  return function stop() {
    settled = true
    watcher.disconnect()
    clock.clear(timer)
    script.onload = null
    script.onerror = null
    while (container.firstChild) container.removeChild(container.firstChild)
    try { delete win.atOptions } catch { win.atOptions = undefined }
  }
}
