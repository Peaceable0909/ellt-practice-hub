// Small web-crypto helpers for the payment code. They work the same on Vercel's edge runtime, on a Cloudflare Worker and in Node 20+.

const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')

/** HMAC of `message` with `secret`, as lower-case hex. hash: 'SHA-256' (Stripe) or 'SHA-512' (Paystack). */
export async function hmacHex(hash, secret, message) {
  const key = await globalThis.crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash }, false, ['sign'])
  return hex(await globalThis.crypto.subtle.sign('HMAC', key, enc.encode(message)))
}

/** Compares two strings without stopping at the first difference, so the time taken does not reveal how much matched. */
export function safeEqual(a, b) {
  const x = String(a), y = String(b)
  let diff = x.length ^ y.length
  const n = Math.max(x.length, y.length)
  for (let i = 0; i < n; i++) diff |= (x.charCodeAt(i) || 0) ^ (y.charCodeAt(i) || 0)
  return diff === 0
}

/** A random lower-case hex string of `bytes` bytes (so 2 * bytes characters). */
export function randomHex(bytes = 12) {
  const a = new Uint8Array(bytes)
  globalThis.crypto.getRandomValues(a)
  return hex(a)
}
