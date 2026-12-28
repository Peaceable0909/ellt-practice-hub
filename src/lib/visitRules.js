// Counting visits, the private way. Pure rules shared by the page that sends a count (src/components/useVisitCounter.js), the server that
// receives it (api/visit.js) and the Admin screen that shows it, so all three agree on what a "page" or a "source" is.
//
// What is counted: whole numbers per day, in one small table (site_visits, docs/sql/admin.sql). Page views, page loads, and a few
// groupings of them (which page, where from, which country, phone or computer, signed in or not, app or browser).
// What is never kept: an address of any kind, the browser's name, a cookie, anything stored on the device, or anything that says
// who someone is. People who send "Do Not Track" or "Global Privacy Control", and robots, are not counted at all.
// The server never trusts what the browser says: it works the groups out again from this file's lists, so nothing made up can
// add new kinds of row to the table.
import { PAGES, cleanPath } from './seo.js'

/** The Google Play app opens the site with this referrer (src/lib/playApp.js): the browser sends 'play' for it. */
export const PLAY_SOURCE = 'play'

const SKIP = ['/admin', '/mentor', '/api']                                  // tools and the server: never counted
const SKILLS = ['listening', 'reading', 'writing', 'speaking']
const SECTIONS = ['/today', '/learn', '/profile', '/practice', '/mock', '/det', '/progress', '/plan']
const PUBLIC = new Set(PAGES.map(p => p.path.toLowerCase()))

/**
 * The group a page belongs to, or '' when it must not be counted. Anything unknown is "other", and the pages that carry something
 * personal in their address (a lesson, a test, an article) are folded into one line each, so the table holds a few dozen values, not thousands.
 */
export function pageGroup(pathname) {
  const raw = typeof pathname === 'string' ? pathname : ''
  if (!raw.startsWith('/') || raw.length > 300) return ''
  const p = cleanPath(raw).toLowerCase()
  if (SKIP.some(s => p === s || p.startsWith(`${s}/`))) return ''
  if (p === '/') return '/'
  if (p.startsWith('/library/')) return '/library/article'
  if (PUBLIC.has(p)) return p
  const section = SECTIONS.find(s => p === s || p.startsWith(`${s}/`))
  if (!section) return 'other'
  const rest = p.slice(section.length).split('/').filter(Boolean)
  if (section === '/practice') return SKILLS.includes(rest[0]) ? `/practice/${rest[0]}` : '/practice'
  if (section === '/today') return rest[0] === 'plan' ? '/today/plan' : rest[0] === 'session' ? '/today/session' : '/today'
  return section
}

// Where a visit came from. The browser sends only the name of the other website (never the page), or nothing.
// A search engine's or social site's own addresses only: the site's name, then a real ending ("com", "co.uk", "com.ng", "ng"), so a made-up
// address such as "google.evil.example" or "com.google.android.gm" is not mistaken for Google.
const TLD = '(?:com|org|net|[a-z]{2}|co\\.[a-z]{2}|com\\.[a-z]{2})'
const SOURCES = [
  [new RegExp(`(^|\\.)google\\.${TLD}$`), 'Google'],
  [/(^|\.)bing\.com$/, 'Bing'],
  [/(^|\.)duckduckgo\.com$/, 'DuckDuckGo'],
  [new RegExp(`(^|\\.)yahoo\\.${TLD}$`), 'Yahoo'],
  [new RegExp(`(^|\\.)(yandex|baidu|ecosia|brave|startpage|qwant|naver|seznam)\\.${TLD}$`), 'Other search'],
  [/(^|\.)(facebook\.com|fb\.com|fb\.me|messenger\.com)$/, 'Facebook'],
  [/(^|\.)instagram\.com$/, 'Instagram'],
  [/(^|\.)(whatsapp\.com|wa\.me)$/, 'WhatsApp'],
  [/(^|\.)(twitter\.com|x\.com|t\.co)$/, 'X (Twitter)'],
  [/(^|\.)(youtube\.com|youtu\.be)$/, 'YouTube'],
  [/(^|\.)tiktok\.com$/, 'TikTok'],
  [/(^|\.)(t\.me|telegram\.org|telegram\.me)$/, 'Telegram'],
  [/(^|\.)reddit\.com$/, 'Reddit'],
  [/(^|\.)(linkedin\.com|lnkd\.in)$/, 'LinkedIn'],
  [new RegExp(`(^|\\.)pinterest\\.${TLD}$`), 'Pinterest'],
]
export const FROM_NAMES = ['Direct', 'Play Store app', 'Other site', ...new Set(SOURCES.map(s => s[1]))]

/** The name of where a visit came from. `host` is the other site's name as the browser gave it; `own` is the names this site goes by. */
export function fromGroup(host, own = []) {
  if (host === PLAY_SOURCE) return 'Play Store app'
  const h = typeof host === 'string' ? host.trim().toLowerCase() : ''
  if (!h || h.length > 100 || !/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(h)) return 'Direct'
  if (own.some(o => o && (h === o || h.endsWith(`.${o}`)))) return 'Direct'
  const hit = SOURCES.find(([re]) => re.test(h))
  return hit ? hit[1] : 'Other site'
}

/** A label the owner put on a link ("?src=fb-post-3"): lower case letters, digits, dot, dash and underscore, at most 24. */
export function cleanTag(value) {
  const t = typeof value === 'string' ? value.trim().toLowerCase() : ''
  return /^[a-z0-9][a-z0-9._-]{0,23}$/.test(t) ? t : ''
}

export const DEVICES = ['phone', 'tablet', 'computer']
export const deviceOf = v => (DEVICES.includes(v) ? v : 'unknown')

/** The class of device by the width of the window: the browser only needs to send a word. */
export function deviceClass(width) {
  const w = Number(width)
  if (!Number.isFinite(w) || w <= 0) return 'unknown'
  return w < 600 ? 'phone' : w < 1024 ? 'tablet' : 'computer'
}

/** Two capital letters, or 'unknown'. Cloudflare says "XX" for a country it cannot tell and "T1" for the Tor network. */
export function countryOf(value) {
  const c = typeof value === 'string' ? value.trim().toUpperCase() : ''
  return /^[A-Z]{2}$/.test(c) && c !== 'XX' && c !== 'ZZ' ? c : 'unknown'
}

// Robots that run scripts (search engines drawing the page, speed tests, headless browsers) and plain tools that could post to the counter.
// It is kept narrow on purpose: a real person's browser must never match, whatever phone they have.
const BOT = /\bbot\b|bot[/;)-]|bot \(|crawl|spider|slurp|headless|lighthouse|pagespeed|pingdom|uptime|gtmetrix|prerender|phantomjs|puppeteer|playwright|curl\/|wget|python-|go-http|java\/|okhttp\/|axios|node-fetch|libwww|httpclient/i

/** True for robots and tools: a real browser's name never looks like these, and a missing name is not a person either. */
export const isBot = ua => !ua || typeof ua !== 'string' || BOT.test(ua)

/** The day a count belongs to, as the table keeps it: a UTC date ("2026-12-28"). */
export const visitDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10)

/**
 * What a count from the browser turns into: { ok: true, day, pairs, load }, or { ok: false, why } when it must not be counted
 * ('private', 'bot', 'bad', 'skip'). `pairs` are the [group, value] lines to add one to; `load` is true when the visit was a whole page load.
 * `b` is the body the browser sent: { p: path, e: whole page load, r: other site's name, t: link label, d: device, s: signed in, a: app }.
 */
export function readVisit({ body, ua = '', dnt = '', gpc = '', country = '', own = [], now = Date.now() }) {
  if (String(dnt).trim() === '1' || String(gpc).trim() === '1') return { ok: false, why: 'private' }
  if (isBot(ua)) return { ok: false, why: 'bot' }
  if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, why: 'bad' }
  const page = pageGroup(typeof body.p === 'string' ? body.p : '')
  if (!page) return { ok: false, why: 'skip' }
  const load = body.e === true
  const pairs = [
    ['all', 'all'], ['page', page], ['country', countryOf(country)], ['device', deviceOf(body.d)],
    ['who', body.s === true ? 'signed in' : 'visitor'], ['app', body.a === true ? 'app' : 'browser'],
  ]
  if (load) {
    pairs.push(['from', fromGroup(body.r, own)])
    const tag = cleanTag(body.t)
    if (tag) pairs.push(['tag', tag])
  }
  return { ok: true, day: visitDay(now), pairs, load }
}

/** What the browser sends for one page (or null when it should send nothing). Reads only what it is handed, so a test can hold it. */
export function visitBody({ pathname, search = '', referrer = '', entry = false, width = 0, signedIn = false, installed = false, ownHost = '' }) {
  if (!pageGroup(pathname)) return null
  const out = { p: String(pathname).slice(0, 200), e: !!entry, d: deviceClass(width), s: !!signedIn, a: !!installed }
  if (entry) {
    let host = ''
    try {
      const url = new URL(referrer)
      if (url.protocol === 'android-app:') host = PLAY_SOURCE
      else if (url.protocol === 'https:' || url.protocol === 'http:') host = url.hostname.toLowerCase()
    } catch { /* no referrer, or one that is not an address */ }
    if (host && host !== ownHost) out.r = host
    try {
      const params = new URLSearchParams(search)
      const tag = cleanTag(params.get('src') || params.get('utm_source') || '')
      if (tag) out.t = tag
    } catch { /* a search string that cannot be read */ }
  }
  return out
}

/**
 * True when this browser may be counted. A person who asked not to be tracked ("Do Not Track", "Global Privacy Control") is not
 * counted, and neither is a browser that is being driven by a program. Reads only what it is handed.
 */
export function visitAllowed(nav, win) {
  try {
    if (nav?.webdriver === true) return false
    if (nav?.doNotTrack === '1' || win?.doNotTrack === '1' || nav?.msDoNotTrack === '1') return false
    if (nav?.globalPrivacyControl === true) return false
    return true
  } catch { return false }
}

/** Sends one count. Never throws, never waits for an answer. */
export function postVisit(body, send = globalThis.fetch) {
  try {
    if (typeof send !== 'function' || !body) return
    Promise.resolve(send('/api/visit', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: true, credentials: 'omit', cache: 'no-store',
    })).catch(() => {})
  } catch { /* a count that cannot be sent is just not counted */ }
}
