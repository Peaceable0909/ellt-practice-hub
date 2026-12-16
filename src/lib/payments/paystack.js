// Paystack, through its plain HTTPS API. Same shape as stripe.js: the student pays on Paystack's page, and we only believe what
// Paystack itself tells us when we ask with our secret key. Paystack needs the student's email address to start a payment.

import { toMajor } from './config.js'
import { hmacHex, safeEqual, randomHex } from './crypto.js'

const API = 'https://api.paystack.co'
const REF = /^[A-Za-z0-9_-]{8,64}$/

export const isPaystackRef = ref => REF.test(String(ref || ''))
/** Our own reference for a payment, made before the student is sent to Paystack so that we always know what to check afterwards. */
export const newReference = () => `ell_${randomHex(12)}`

const auth = key => ({ Authorization: `Bearer ${key}` })
const hostOk = url => { try { const u = new URL(url); return u.protocol === 'https:' && (u.hostname === 'paystack.com' || u.hostname.endsWith('.paystack.com')) } catch { return false } }
const metaOf = v => {
  if (v && typeof v === 'object') return v
  if (typeof v === 'string') { try { const o = JSON.parse(v); return o && typeof o === 'object' ? o : {} } catch { return {} } }
  return {}
}

/** Starts a payment. Returns { ok: true, url, ref } or { ok: false, status }. */
export async function createCheckout({ key, price, userId, email, reference, callbackUrl, fetchImpl = globalThis.fetch }) {
  let res
  try {
    res = await fetchImpl(`${API}/transaction/initialize`, {
      method: 'POST',
      headers: { ...auth(key), 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, amount: price.minor, currency: price.currency, reference, callback_url: callbackUrl, metadata: { user_id: userId, amount: price.minor, currency: price.currency } }),
    })
  } catch { return { ok: false, status: 0 } }
  const body = await res.json().catch(() => null)
  const d = body?.data
  if (!res.ok || body?.status !== true || !d || d.reference !== reference || !hostOk(d.authorization_url)) return { ok: false, status: res.status }
  return { ok: true, url: d.authorization_url, ref: d.reference }
}

/** Asks Paystack about a payment. Same answers as stripe.js verifyPayment. */
export async function verifyPayment({ key, ref, userId = null, price, fetchImpl = globalThis.fetch }) {
  if (!isPaystackRef(ref)) return { state: 'not_found' }
  let res
  try { res = await fetchImpl(`${API}/transaction/verify/${encodeURIComponent(ref)}`, { headers: auth(key) }) }
  catch { return { state: 'error' } }
  if (res.status === 404) return { state: 'not_found' }
  if (!res.ok) return { state: 'error' }
  const body = await res.json().catch(() => null)
  const d = body?.data
  if (body?.status !== true || !d || d.reference !== ref) return { state: 'error' }

  const meta = metaOf(d.metadata)
  const owner = typeof meta.user_id === 'string' ? meta.user_id : ''
  if (!owner || (userId && owner !== userId)) return { state: 'mismatch' }
  if (d.status !== 'success') return { state: ['ongoing', 'pending', 'processing', 'queued'].includes(d.status) ? 'pending' : 'unpaid' }

  const expectedMinor = Number.isInteger(Number(meta.amount)) && Number(meta.amount) > 0 ? Number(meta.amount) : price.minor
  const expectedCurrency = String(meta.currency || price.currency).toUpperCase()
  if (String(d.currency || '').toUpperCase() !== expectedCurrency || !(Number(d.amount) >= expectedMinor)) return { state: 'mismatch' }
  return { state: 'paid', userId: owner, grant: { provider: 'paystack', ref, amount: toMajor(d.amount, expectedCurrency), currency: expectedCurrency } }
}

/** Paystack signs the raw body with the secret key (HMAC SHA-512, hex, header x-paystack-signature). Returns the event or null. */
export async function verifyWebhook({ raw, signature, key }) {
  if (!key || typeof raw !== 'string' || typeof signature !== 'string') return null
  const expected = await hmacHex('SHA-512', key, raw)
  if (!safeEqual(signature.trim().toLowerCase(), expected)) return null
  try { return JSON.parse(raw) } catch { return null }
}
