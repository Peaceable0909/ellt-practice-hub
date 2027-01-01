// Colours, fonts and small safety helpers shared by every email ELLTPulse sends.
// Pure code with no network or browser calls, so it runs on the server, in the Mentor preview and in tests.

import { isTemporaryHost } from '../siteHosts.js'

export const BRAND = {
  name: 'ELLTPulse',
  navy: '#06256E',      // wordmark and headings
  blue: '#3464DC',
  blueSoft: '#EEF3FF',
  green: '#58CC02',     // the app's green
  greenDark: '#46A302',
  greenSoft: '#EAF8DC',
  greenText: '#2F7D00',
  ink: '#1E293B',       // body text
  muted: '#64748B',
  faint: '#94A3B8',
  line: '#E2E8F0',
  page: '#EEF2F7',
  soft: '#F6F8FB',
  amber: '#B45309',
  amberSoft: '#FFF4E5',
}

// Email apps do not load web fonts reliably, so use what the reader's device already has.
export const FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif"

// Used only when nothing else says where the site lives (a scheduled job has no visitor). It is the real address, the same one the search
// engine code assumes (a test keeps the two equal). SITE_URL replaces it, for example to try the site on another domain.
export const FALLBACK_SITE = 'https://elltpulse.com'

/** Makes any text safe to put inside HTML, including inside a quoted attribute. */
export const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;')

/** 'https://host' (no path, no trailing slash) when `v` is a plain https address, otherwise ''. */
export function cleanOrigin(v) {
  const m = /^(https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?)\/*$/i.exec(String(v || '').trim())
  return m ? m[1].toLowerCase() : ''
}

/**
 * Where the links in an email should point. In order: SITE_URL, then the address the request came in on
 * (unless it is a local or internal one; pass no request for jobs that have no visitor), then the fallback.
 * A SITE_URL that holds a host's temporary address (workers.dev, vercel.app, ...) is ignored: a person who taps a link there lands on a
 * different website from the one they are signed in to, so they would have to sign in again (src/lib/siteHosts.js).
 *
 * Vercel's own "production domain" variable is deliberately not used. It names any domain added to the project,
 * including one that has not been pointed at the site yet, and that gave links and logos that went nowhere.
 */
export function siteOrigin(env = {}, requestUrl = '') {
  const explicit = cleanOrigin(env.SITE_URL)
  if (explicit && !isTemporaryHost(explicit.replace(/^https:\/\//, '').replace(/:\d+$/, ''))) return explicit
  try {
    const u = new URL(requestUrl)
    const o = cleanOrigin(u.origin)
    if (o && !/(^|\.)(localhost|invalid|internal|local)$/.test(u.hostname) && !/^\d+\.\d+\.\d+\.\d+$/.test(u.hostname)) return o
  } catch { /* no usable request address */ }
  return FALLBACK_SITE
}

/** A person's first name for a greeting. Anything that is not a real name becomes "there". */
export function firstName(n) {
  const w = String(n || '').trim().split(/\s+/)[0] || ''
  const clean = w.replace(/[^\p{L}\p{M}'’.-]/gu, '').slice(0, 30)
  return clean || 'there'
}

/** A display name that is safe to use in a From line: no quotes, brackets, line breaks or addresses. */
export function displayName(n, max = 40) {
  const s = String(n || '').replace(/[\u0000-\u001f\u007f"<>@\;,:]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
  return s
}

/** Turns plain text into HTML paragraphs, with line breaks kept and web links made clickable. */
export function textToHtml(text, { linkColor = BRAND.blue } = {}) {
  const linkify = escaped => escaped.replace(/https?:\/\/[^\s<]+/g, raw => {
    // The text is already escaped, so &amp; is part of the address. Trailing punctuation is not.
    const m = /^(.*?)([.,;:!?)\]]*)$/.exec(raw)
    const url = m[1], tail = m[2]
    return `<a href="${url}" target="_blank" style="color:${linkColor};text-decoration:underline;">${url}</a>${tail}`
  })
  return String(text || '').replace(/\r\n?/g, '\n').trim().split(/\n{2,}/)
    .map(par => `<p style="margin:0 0 16px;font-family:${FONT};font-size:16px;line-height:26px;color:${BRAND.ink};">${linkify(esc(par)).replace(/\n/g, '<br>')}</p>`)
    .join('')
}
