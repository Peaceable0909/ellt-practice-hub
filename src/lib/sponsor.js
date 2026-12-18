// The sponsor slot. It is a single, clearly labelled link to a sponsor you deal with directly: no ad network, no scripts
// loaded from anyone else, no tracking. It stays switched off until a sponsor is set in the build variables, and it only
// ever appears on the public Daily 5 page and after the Daily 5 in the app, never on practice or exam screens.
//
//   VITE_SPONSOR_URL    where the link goes (https only)       required
//   VITE_SPONSOR_TITLE  the headline, 60 characters at most    required
//   VITE_SPONSOR_TEXT   one line under the headline, 140 at most
//   VITE_SPONSOR_NAME   who the sponsor is, 40 at most
//   VITE_SPONSOR_IMAGE  a small logo: an https address, or a file in /public such as /sponsor/logo.png

export const SPONSOR_LIMITS = Object.freeze({ title: 60, text: 140, name: 40, url: 500 })

// (cleanText, httpsUrl and imageUrl are also used by the ad before a new unit, src/lib/learn/ads.js.)

// Visible text only: no control characters, no angle brackets, one space between words
export function cleanText(value, max) {
  return String(value ?? '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim()
}

// https addresses with a real host name and no embedded password. Anything else (http, javascript:, data:) is refused.
export function httpsUrl(value) {
  const text = String(value ?? '').trim()
  if (!text || text.length > SPONSOR_LIMITS.url) return null
  let url
  try { url = new URL(text) } catch { return null }
  if (url.protocol !== 'https:' || !url.hostname.includes('.') || url.username || url.password) return null
  return url.href
}

export function imageUrl(value) {
  const text = String(value ?? '').trim()
  if (!text) return null
  if (/^\/(?!\/)[A-Za-z0-9_./-]+$/.test(text) && !text.includes('..')) return text   // a file of this site
  return httpsUrl(text)
}

/** The sponsor to show, or null when there is none. `env` is import.meta.env in the app. */
export function sponsorConfig(env = {}) {
  const url = httpsUrl(env?.VITE_SPONSOR_URL)
  const title = cleanText(env?.VITE_SPONSOR_TITLE, SPONSOR_LIMITS.title)
  if (!url || !title) return null
  return {
    url,
    title,
    text: cleanText(env?.VITE_SPONSOR_TEXT, SPONSOR_LIMITS.text),
    name: cleanText(env?.VITE_SPONSOR_NAME, SPONSOR_LIMITS.name),
    image: imageUrl(env?.VITE_SPONSOR_IMAGE),
  }
}
