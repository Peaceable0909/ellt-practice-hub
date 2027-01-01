// Two small checks every handler in api/ makes before it does anything else with a request. Shared, so that they are the same everywhere
// and a new handler can use them in one line. Free of Node-only imports: the handlers run on Cloudflare and on Vercel's edge.
//
//   readText / readJson   read the body, but never more than a limit: a request that is too big is refused as soon as it is known
//                         (from its Content-Length, or while reading, without keeping the rest), not after it has been read whole.
//   crossSite             says whether a request was made by a page of another website.

const encoder = new TextEncoder()

export const TOO_BIG_MESSAGE = 'That request is too big.'
export const CROSS_SITE_MESSAGE = 'This request did not come from the site itself.'

/** True when the request says, before its body is read, that it is bigger than `limit` bytes. */
export function declaredTooBig(req, limit) {
  const declared = Number(req?.headers?.get?.('content-length'))
  return Number.isFinite(declared) && declared > limit
}

/**
 * The body as text, at most `limit` bytes. { ok: true, text } or { ok: false, reason }, where reason is 'too_big' or 'unreadable'.
 * Sizes are in bytes, not characters ("é" is two). A body that is too big is cancelled, not kept: reading stops at the limit.
 */
export async function readText(req, limit) {
  if (declaredTooBig(req, limit)) return { ok: false, reason: 'too_big' }
  const stream = req?.body
  if (!stream || typeof stream.getReader !== 'function') {
    // Nothing to stream: no body at all (a GET, an empty POST), or a stand-in for a request that can only hand over its text
    if (!stream && typeof req?.text === 'function') {
      try {
        const text = await req.text()
        return encoder.encode(text).length > limit ? { ok: false, reason: 'too_big' } : { ok: true, text }
      } catch { return { ok: false, reason: 'unreadable' } }
    }
    return { ok: true, text: '' }
  }
  const reader = stream.getReader()
  const chunks = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > limit) {
        await reader.cancel().catch(() => {})
        return { ok: false, reason: 'too_big' }
      }
      chunks.push(value)
    }
  } catch {
    return { ok: false, reason: 'unreadable' }
  }
  const bytes = new Uint8Array(total)
  let at = 0
  for (const chunk of chunks) { bytes.set(chunk, at); at += chunk.byteLength }
  return { ok: true, text: new TextDecoder('utf-8').decode(bytes) }
}

/** The body as JSON, at most `limit` bytes. { ok: true, body } or { ok: false, reason: 'too_big' | 'unreadable' | 'bad_json' }. What the JSON holds is for the handler to check. */
export async function readJson(req, limit) {
  const read = await readText(req, limit)
  if (!read.ok) return read
  try { return { ok: true, body: JSON.parse(read.text) } } catch { return { ok: false, reason: 'bad_json' } }
}

/**
 * True when a request was made by a page of another website. Browsers say so themselves: every request carries `Sec-Fetch-Site`
 * ("same-origin", "same-site", "cross-site", or "none" for something the person did directly), and older browsers at least send `Origin`
 * with a POST. A request with neither did not come from a web page (a server, curl, the daily job), and is not what this guards against.
 * A page of a sister address such as www.elltpulse.com counts as another site here: the site's own pages only ever call its own address.
 * `own` is a list of host names that count as this site besides the one in the request's own address (SITE_URL's, for example).
 */
export function crossSite(req, own = []) {
  const header = name => String(req?.headers?.get?.(name) ?? '').trim()
  const site = header('sec-fetch-site').toLowerCase()
  if (site) return site !== 'same-origin' && site !== 'none'
  const origin = header('origin')
  if (!origin) return false
  let host
  try { host = new URL(origin).host.toLowerCase() } catch { return true }   // "null" (a sandboxed page) and anything else that is not an address
  const mine = new Set(own.filter(Boolean).map(h => String(h).toLowerCase()))
  try { mine.add(new URL(req.url).host.toLowerCase()) } catch { /* no address */ }
  return !mine.has(host)
}

/** The host name of SITE_URL, when it is set: another address the site may be called from (a staging copy, for one). */
export function siteHosts(env = {}) {
  try { return env.SITE_URL ? [new URL(env.SITE_URL).host] : [] } catch { return [] }
}
