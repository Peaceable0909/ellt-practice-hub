// Stripe Checkout, through its plain HTTPS API (no SDK, so it runs on the edge and on Workers).
// The student pays on Stripe's own page: card details never touch this app. We only ever ask Stripe "was this session paid, by
// whom, for how much", using our secret key, and believe nothing that came from the browser.

import { toMajor } from './config.js'
import { hmacHex, safeEqual } from './crypto.js'

const API = 'https://api.stripe.com/v1'
export const PRODUCT_NAME = 'ELLTPulse: the full course'
const PRODUCT_NOTE = 'One payment, no subscription. Opens every unit, including the ones added later.'
const SESSION_ID = /^cs_(test|live)_[A-Za-z0-9]{8,200}$/

export const isStripeRef = ref => SESSION_ID.test(String(ref || ''))

/** Stripe wants form fields, with nesting written as a[b][0][c]=value. */
export function formEncode(obj, prefix = '') {
  const out = []
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue
    const name = prefix ? `${prefix}[${k}]` : k
    if (Array.isArray(v)) v.forEach((item, i) => (item && typeof item === 'object' ? out.push(formEncode(item, `${name}[${i}]`)) : out.push(`${encodeURIComponent(`${name}[${i}]`)}=${encodeURIComponent(item)}`)))
    else if (typeof v === 'object') out.push(formEncode(v, name))
    else out.push(`${encodeURIComponent(name)}=${encodeURIComponent(v)}`)
  }
  return out.filter(Boolean).join('&')
}

const auth = key => ({ Authorization: `Bearer ${key}` })
const hostOk = url => { try { const u = new URL(url); return u.protocol === 'https:' && (u.hostname === 'stripe.com' || u.hostname.endsWith('.stripe.com')) } catch { return false } }

/** Starts a payment. Returns { ok: true, url, ref } (send the student to `url`) or { ok: false, status }. */
export async function createCheckout({ key, price, userId, successUrl, cancelUrl, fetchImpl = globalThis.fetch }) {
  const body = formEncode({
    mode: 'payment',
    success_url: successUrl,
    cancel_url: cancelUrl,
    client_reference_id: userId,
    line_items: [{ quantity: 1, price_data: { currency: price.currency.toLowerCase(), unit_amount: price.minor, product_data: { name: PRODUCT_NAME, description: PRODUCT_NOTE } } }],
    // What we asked for, written on the payment itself: confirming later compares what was paid with this, not with today's setting
    metadata: { user_id: userId, amount: String(price.minor), currency: price.currency },
    payment_intent_data: { description: PRODUCT_NAME, metadata: { user_id: userId } },
  })
  let res
  try { res = await fetchImpl(`${API}/checkout/sessions`, { method: 'POST', headers: { ...auth(key), 'Content-Type': 'application/x-www-form-urlencoded' }, body }) }
  catch { return { ok: false, status: 0 } }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data || !isStripeRef(data.id) || !hostOk(data.url)) return { ok: false, status: res.status, code: data?.error?.code || null }
  return { ok: true, url: data.url, ref: data.id }
}

/**
 * Asks Stripe about a session.
 *   { state: 'paid', userId, grant }   paid in full, for this user: `grant` is what to record
 *   { state: 'pending' }               the student finished, the money has not arrived yet (some bank payments take days)
 *   { state: 'unpaid' }                never paid, or the session expired
 *   { state: 'mismatch' }              a real payment, but for someone else, or not the amount we asked for
 *   { state: 'not_found' } / { state: 'error' }
 * `userId` null means "whoever the payment names" (the webhook has no signed-in student to compare with).
 */
export async function verifyPayment({ key, ref, userId = null, price, fetchImpl = globalThis.fetch }) {
  if (!isStripeRef(ref)) return { state: 'not_found' }
  let res
  try { res = await fetchImpl(`${API}/checkout/sessions/${encodeURIComponent(ref)}`, { headers: auth(key) }) }
  catch { return { state: 'error' } }
  if (res.status === 404) return { state: 'not_found' }
  if (!res.ok) return { state: 'error' }
  const s = await res.json().catch(() => null)
  if (!s || s.object !== 'checkout.session' || s.id !== ref) return { state: 'error' }

  const owner = typeof s.client_reference_id === 'string' ? s.client_reference_id : ''
  if (s.mode !== 'payment' || !owner || (userId && owner !== userId)) return { state: 'mismatch' }
  if (s.payment_status !== 'paid') return { state: s.status === 'complete' && s.payment_status === 'unpaid' ? 'pending' : 'unpaid' }

  const expectedMinor = Number.isInteger(Number(s.metadata?.amount)) && Number(s.metadata.amount) > 0 ? Number(s.metadata.amount) : price.minor
  const expectedCurrency = String(s.metadata?.currency || price.currency).toUpperCase()
  if (String(s.currency || '').toUpperCase() !== expectedCurrency || !(Number(s.amount_total) >= expectedMinor)) return { state: 'mismatch' }
  return { state: 'paid', userId: owner, grant: { provider: 'stripe', ref: s.id, amount: toMajor(s.amount_total, expectedCurrency), currency: expectedCurrency } }
}

/**
 * Checks the signature Stripe puts on every webhook (https://docs.stripe.com/webhooks#verify-manually) and returns the event,
 * or null when it is not genuine or too old. `raw` must be the body exactly as received.
 */
export async function verifyWebhook({ raw, header, secret, now = Date.now(), toleranceSeconds = 300 }) {
  if (!secret || typeof raw !== 'string' || typeof header !== 'string') return null
  let t = null
  const sigs = []
  for (const part of header.split(',')) {
    const [k, ...rest] = part.trim().split('=')
    const v = rest.join('=')
    if (k === 't') t = v
    else if (k === 'v1' && v) sigs.push(v)
  }
  const stamp = Number(t)
  if (!Number.isFinite(stamp) || !sigs.length) return null
  if (Math.abs(now / 1000 - stamp) > toleranceSeconds) return null
  const expected = await hmacHex('SHA-256', secret, `${t}.${raw}`)
  if (!sigs.some(s => safeEqual(s, expected))) return null
  try { return JSON.parse(raw) } catch { return null }
}
