// The site's security headers, in one place. Three things read this file, so a header cannot be on one and forgotten on another:
//   - the build (scripts/prerender.mjs, scripts/headers.mjs) writes them into dist/_headers, which Cloudflare applies to every file it serves;
//   - the Worker (worker/router.js, worker/library.js) adds them to what it writes itself: the API's answers, the library's pages, redirects;
//   - the tests (tests/headers.test.mjs, tests/seo-build.test.mjs) hold the built site and the Worker to it.
// What each header does, how to change the policy and how to switch it off if it ever blocks something: docs/SECURITY.md.
//
// Free of Node-only imports: the Worker bundles this file.

import { isAdHost } from './adHost.js'

/** Sent with every page and file. */
export const BASE_HEADERS = Object.freeze({
  // A browser must believe the type the server names (never guess that a text file is a script)
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  // The site may not be shown inside another site's page (clickjacking). The policy below says the same with frame-ancestors.
  'X-Frame-Options': 'SAMEORIGIN',
  // Always use https for a year. No includeSubDomains and no preload: those are decisions for the owner (docs/SECURITY.md).
  'Strict-Transport-Security': 'max-age=31536000',
  // What the page may ask the browser for. The microphone is for the speaking practice (the browser still asks the student first).
  // Device motion is not listed: the home page's picture card can tilt with it. Only names that Chrome knows: it writes a warning to
  // the console of every visitor for a name it does not (it does, for "bluetooth").
  'Permissions-Policy': 'camera=(), geolocation=(), microphone=(self), payment=(), usb=()',
  // A window of another site that opened this one cannot reach back into it. Pop-ups this site opens keep working.
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'X-Permitted-Cross-Domain-Policies': 'none',
})

/** The headers of a page or file, as "Name: value" lines for the _headers file (indented, ready to go under a path). */
export const headerLines = headers => Object.entries(headers).map(([name, value]) => `  ${name}: ${value}`)

/** What the API's answers carry, when the code that wrote the answer did not set them itself. */
export const API_HEADERS = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
  'Strict-Transport-Security': BASE_HEADERS['Strict-Transport-Security'],
  // An answer of the API is data. If a browser were ever shown one as a page, it could run nothing, load nothing and not be framed.
  'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
  // Only this site's own pages may read it (no other site can embed or read an answer of the API)
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cache-Control': 'no-store',
})

/** The names of the headers a page carries for its own safety. The library's pages (written by the Worker) take them from the template they are made from. */
export const PAGE_HEADER_NAMES = Object.freeze([
  'content-security-policy', 'content-security-policy-report-only', ...Object.keys(BASE_HEADERS).map(n => n.toLowerCase()),
])

/** Where the analytics script that Cloudflare adds to pages comes from (it reports back to this site's own /cdn-cgi/rum). */
export const CLOUDFLARE_BEACON_HOST = 'https://static.cloudflareinsights.com'

/**
 * The address the browser may talk to for sign-in and the student's data: the origin of the Supabase address the build was given
 * (VITE_SUPABASE_URL). Without one (a local build) any Supabase project is allowed, because the address is not known yet.
 * Always a list of sources, never a raw value: nothing but an http(s) origin can get into the policy.
 */
export function supabaseSources(url) {
  try {
    const u = new URL(String(url || '').trim())
    if ((u.protocol === 'https:' || u.protocol === 'http:') && u.hostname && !/[\s;,'"]/.test(u.origin)) return [u.origin]
  } catch { /* not an address: fall through */ }
  return ['https://*.supabase.co']
}

/** 'sha256-...' as a CSP source: only a real base64 SHA-256 is accepted, so nothing else can be put into the policy by accident. */
const HASH = /^'sha256-[A-Za-z0-9+/]{43}='$/
export const isScriptHash = value => HASH.test(String(value))

/**
 * The content security policy: the page may load scripts, styles, pictures, sounds, fonts and data only from this site (and the database
 * address), and may run only the scripts the build wrote (by their hash), so a script that someone managed to put into a page does not run.
 *
 *   scriptHashes   the 'sha256-...' of every classic inline script in the built pages (scripts/headers.mjs finds them)
 *   supabase       the database address (VITE_SUPABASE_URL)
 *   adsLive        Google AdSense is switched on. Google supports only a policy with a fresh random nonce on every page for its ad code
 *                  (https://support.google.com/adsense/answer/16283098), which a host that serves ready-made files cannot add, and warns that
 *                  any other policy "may result in a disruption of ad serving". So while ads are on, the rules about scripts, pictures and
 *                  connections are left out and only the rules that cannot disturb ads stay (no plug-ins, no <base> tag, forms only to this
 *                  site, no framing by another site).
 *   adHost         Adsterra's banner script comes from this one host (src/lib/adsterra.js). It is the policy of the HOME PAGE ONLY (the build
 *                  writes a separate rule for it, scripts/headers.mjs): scripts and connections may also go to that host, and the banner's
 *                  frame may come from any https address. Everything else in the policy stays, including the ban on inline scripts that the
 *                  build did not write. Ignored while adsLive is on (that policy already leaves all of it out).
 */
export function buildCsp({ scriptHashes = [], supabase = '', adsLive = false, adHost = '' } = {}) {
  const always = ["object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'"]
  if (adsLive) return always.join('; ')
  const hashes = [...new Set(scriptHashes.map(String))]
  for (const h of hashes) if (!isScriptHash(h)) throw new Error(`not a script hash: ${h}`)
  if (adHost && !isAdHost(adHost)) throw new Error(`not a host name: ${adHost}`)
  const ad = adHost ? [`https://${adHost}`] : []
  return [
    "default-src 'self'",
    ["script-src 'self'", ...hashes, CLOUDFLARE_BEACON_HOST, ...ad].join(' '),
    // Pages set style="..." on many elements (the app draws its screens with them), so inline styles stay allowed
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: data:",
    "font-src 'self'",
    ['connect-src', "'self'", ...supabaseSources(supabase), ...ad].join(' '),
    "worker-src 'self'",
    "manifest-src 'self'",
    adHost ? 'frame-src https:' : "frame-src 'none'",
    ...always,
  ].join('; ')
}

/** The three ways to run the policy: in force, only reporting what it would block (to the browser's console), or off. docs/SECURITY.md. */
export const CSP_MODES = Object.freeze(['enforce', 'report-only', 'off'])
export const cspMode = value => {
  const v = String(value ?? '').trim().toLowerCase()
  return CSP_MODES.includes(v) ? v : 'enforce'
}
export const cspHeaderName = mode => (mode === 'report-only' ? 'Content-Security-Policy-Report-Only' : 'Content-Security-Policy')

/** A copy of an answer with the headers set that it does not have yet (the code that made the answer always wins). Works on answers whose headers cannot be changed. */
function withDefaults(response, defaults) {
  const headers = new Headers(response.headers)
  for (const [name, value] of Object.entries(defaults)) if (!headers.has(name)) headers.set(name, value)
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers })
}

/** An answer of the API (a JSON answer, or one of its few small pages): the API headers. */
export const withApiHeaders = response => withDefaults(response, API_HEADERS)

/** Anything else the Worker writes itself (redirects, errors, the library's pages, the sitemap): the basic headers, without a policy the answer did not get. */
export const withBaseHeaders = response => withDefaults(response, BASE_HEADERS)

/** The safety headers of a page or file answer, copied from another answer (the template a library page is made from), on top of the basic ones. */
export function pageHeadersFrom(source) {
  const out = {}
  for (const name of PAGE_HEADER_NAMES) {
    const v = source?.headers?.get?.(name)
    if (v) out[name] = v
  }
  return out
}
