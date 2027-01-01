// Google AdSense, kept switched off until the owner turns ads on AND a visitor allows them.
//
// What is in place (the owner's steps are in docs/ADSENSE.md):
//   - index.html carries Google's three "connect your site" items: the account meta tag, the ads.txt file (public/ads.txt)
//     and Google's own script tag. The script tag is inert (type="text/plain"): a browser neither downloads nor runs it.
//   - Nothing from Google's ad service runs unless BOTH are true: ads are live (the build variable VITE_ADSENSE_LIVE is
//     "true") and the visitor chose "Allow ads" (components/AdChoice.jsx). Only then does loadAdScript turn the inert tag
//     into a real script.
//   - Ads load only on pages that have something to read (AD_PAGE_PREFIXES), never on practice, exam, sign-in or legal screens.
// tests/adsense.test.mjs holds all of this to the code, and the Privacy, Cookies and Terms pages say the same things.

/** The owner's AdSense publisher ID. It is not a secret: every site that shows AdSense ads prints it in its pages. */
export const ADSENSE_CLIENT = 'ca-pub-9621185672226779'

/** The ads.txt line Google asks for (public/ads.txt holds the same line). */
export const ADS_TXT_LINE = 'google.com, pub-9621185672226779, DIRECT, f08c47fec0942fa0'

/** Where the visitor's choice is kept on their device (listed on the Cookies page through STORAGE_ITEMS). */
export const CONSENT_KEY = 'ellt-consent'
/** Raise this when the wording of the choice changes in a way that needs asking again. */
export const CONSENT_VERSION = 1
/** Fired on window by the "Cookie settings" button in the footer; AdChoice listens for it. */
export const CONSENT_EVENT = 'ellt:cookie-settings'
/**
 * Fired on window after a choice is saved, with { network, choice } in its detail, so the two places that can ask (the box opened from
 * the footer and the home page's own question, src/components/AdBanner.jsx) always agree, even in a browser that cannot keep the answer.
 */
export const CONSENT_CHANGED_EVENT = 'ellt:consent-changed'
/** The ad companies a choice can be about. A yes to one is never a yes to another: the record says which one it was for. */
export const AD_NETWORKS = Object.freeze(['adsense', 'adsterra'])

/** Pages that may carry ads, by address (a prefix covers the pages under it). Everything else never loads Google's ad code. */
export const AD_PAGE_PREFIXES = ['/library']

/** True when the owner has switched ads on (build variable VITE_ADSENSE_LIVE=true). Anything else is off. */
export function adsLive(env = import.meta.env) {
  return String(env?.VITE_ADSENSE_LIVE ?? '').trim().toLowerCase() === 'true'
}
export const ADS_LIVE = adsLive()

/** The browser's storage, or a stand-in that remembers nothing when the browser blocks it. */
export function deviceStorage() {
  try { return window.localStorage } catch { return { getItem: () => null, setItem: () => {} } }
}

/**
 * The visitor's choice about one ad company: 'yes', 'no', or null when they have not chosen (or chose under an older wording, or
 * chose about another company: a record that does not name a company is the one about Google, which is all there was before).
 */
export function readChoice(storage, network = 'adsense') {
  if (!AD_NETWORKS.includes(network)) return null
  try {
    const saved = JSON.parse(storage.getItem(CONSENT_KEY))
    if (saved && saved.v === CONSENT_VERSION && (saved.ads === 'yes' || saved.ads === 'no') && (saved.n ?? 'adsense') === network) return saved.ads
  } catch { /* nothing saved, or unreadable: the same as not chosen */ }
  return null
}

/**
 * Remember the choice (and the day it was made) about one company. Returns 'yes' or 'no'. If storage is blocked it is simply not remembered.
 * The record for Google is exactly what it always was; the record for another company also names it.
 */
export function saveChoice(storage, ads, now = new Date(), network = 'adsense') {
  const value = ads === 'yes' ? 'yes' : 'no'
  const record = { ads: value, at: now.toISOString().slice(0, 10), v: CONSENT_VERSION }
  if (network !== 'adsense') record.n = AD_NETWORKS.includes(network) ? network : 'unknown'
  try { storage.setItem(CONSENT_KEY, JSON.stringify(record)) } catch { /* not remembered */ }
  return value
}

/** Can this address carry ads? */
export function adsAllowedOn(pathname) {
  const path = String(pathname || '/').replace(/\/+$/, '') || '/'
  return AD_PAGE_PREFIXES.some(p => path === p || path.startsWith(`${p}/`))
}

/** Should Google's ad code run on this page for this visitor? Ads being live and the visitor's yes are both needed. */
export function shouldLoadAds({ live, choice, pathname }) {
  return Boolean(live) && choice === 'yes' && adsAllowedOn(pathname)
}

/** Turn Google's inert tag into a real script. Returns true when the script is on the page. Safe to call twice. */
export function loadAdScript(doc = document) {
  if (doc.querySelector('script[data-ellt-ads-loaded]')) return true
  const inert = doc.querySelector('script[data-ellt-ads]')
  const src = inert?.getAttribute('src') || ''
  if (!src.startsWith('https://pagead2.googlesyndication.com/')) return false
  const script = doc.createElement('script')
  script.async = true
  script.src = src
  script.crossOrigin = 'anonymous'
  script.setAttribute('data-ellt-ads-loaded', '')
  doc.head.appendChild(script)
  return true
}
