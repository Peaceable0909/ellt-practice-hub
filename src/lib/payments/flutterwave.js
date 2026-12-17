// Flutterwave (v3 API), through its plain HTTPS API. Same shape as paystack.js: the student pays on Flutterwave's own page, and we
// only believe what Flutterwave itself tells us when we ask with our secret key. Flutterwave needs the student's email address to
// start a payment, and it counts money in whole units (500 is five hundred naira, not five hundred kobo).
//
// Two things differ from the other providers, and the code below is built around them:
//   * A payment link is not a transaction. Flutterwave creates the transaction when the student first tries to pay, so "we have no
//     record of that reference yet" simply means "not paid yet".
//   * The reference is ours (tx_ref) and carries the student's account id, so we know whose payment it is even if Flutterwave does
//     not hand our own notes back. A reference only matters if Flutterwave itself says it was paid, so a made-up one opens nothing.

import { randomHex, safeEqual } from './crypto.js'

const API = 'https://api.flutterwave.com/v3'
const REF = /^ellf_([0-9a-f]{32})_[0-9a-f]{16}$/
const TX_ID = /^[0-9]{1,18}$/
const TITLE = 'ELLTPulse: the full course'
const NOTE = 'One payment, no subscription. Opens every unit, including the ones added later.'

export const isFlutterwaveRef = ref => REF.test(String(ref || ''))
/** Our own reference for a payment, made before the student is sent to Flutterwave. Empty when the id is not an account id. */
export function newReference(userId) {
  const id = String(userId || '').replace(/-/g, '').toLowerCase()
  return /^[0-9a-f]{32}$/.test(id) ? `ellf_${id}_${randomHex(8)}` : ''
}
/** The account a reference was made for (as a dashed id), or '' when it is not one of ours. */
export function ownerOf(ref) {
  const m = REF.exec(String(ref || ''))
  if (!m) return ''
  const h = m[1]
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
/** A transaction number as Flutterwave gives it (digits), or null. */
export const cleanTransactionId = v => ((typeof v === 'string' || typeof v === 'number') && TX_ID.test(String(v)) ? String(v) : null)

const auth = key => ({ Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' })      // Flutterwave's reference lists Content-Type on its read calls too
const hostOk = url => { try { const u = new URL(url); return u.protocol === 'https:' && (u.hostname === 'flutterwave.com' || u.hostname.endsWith('.flutterwave.com')) } catch { return false } }

/** Flutterwave hands our own notes back as an object, as text, or as a list of { metaname, metavalue }. All three become one object. */
export function metaOf(v) {
  if (typeof v === 'string') { try { v = JSON.parse(v) } catch { return {} } }
  if (Array.isArray(v)) return Object.fromEntries(v.filter(p => p && typeof p.metaname === 'string').map(p => [p.metaname, p.metavalue]))
  return v && typeof v === 'object' ? v : {}
}

/** Starts a payment. Returns { ok: true, url, ref } or { ok: false, status }. `reference` comes from newReference(userId). */
export async function createCheckout({ key, price, userId, email, reference, redirectUrl, fetchImpl = globalThis.fetch }) {
  const uid = String(userId || '').toLowerCase()
  if (!isFlutterwaveRef(reference) || ownerOf(reference) !== uid) return { ok: false, status: 0 }
  let res
  try {
    res = await fetchImpl(`${API}/payments`, {
      method: 'POST',
      headers: auth(key),
      body: JSON.stringify({
        tx_ref: reference,
        amount: price.amount,
        currency: price.currency,
        redirect_url: redirectUrl,
        customer: { email },
        customizations: { title: TITLE, description: NOTE },
        // What we asked for, written on the payment itself: confirming later compares what was paid with this, not with today's setting
        meta: { user_id: uid, amount: price.amount, currency: price.currency },
      }),
    })
  } catch { return { ok: false, status: 0 } }
  const body = await res.json().catch(() => null)
  const link = body?.data?.link
  if (!res.ok || body?.status !== 'success' || typeof link !== 'string' || !hostOk(link)) return { ok: false, status: res.status }
  return { ok: true, url: link, ref: reference }
}

// One look at one transaction (by our reference, or by Flutterwave's own number for it), judged against this reference.
async function look(path, { key, ref, owner, price, fetchImpl }) {
  let res
  try { res = await fetchImpl(`${API}${path}`, { headers: auth(key) }) }
  catch { return { state: 'error' } }
  const body = await res.json().catch(() => null)
  // "No transaction was found": nothing has been tried on that payment page yet, so as far as anyone can tell it is not paid
  if (res.status === 404 || (res.status < 500 && body?.status === 'error' && /no transaction|not found/i.test(String(body.message || '')))) return { state: 'unpaid' }
  if (!res.ok) return { state: 'error' }
  const d = body?.data
  if (body?.status !== 'success' || !d || typeof d !== 'object' || Array.isArray(d)) return { state: 'error' }
  if (d.tx_ref !== ref) return { state: 'mismatch' }                 // somebody else's transaction, or not the one we asked about

  const meta = metaOf(d.meta)
  if (typeof meta.user_id === 'string' && meta.user_id.toLowerCase() !== owner) return { state: 'mismatch' }
  if (d.status !== 'successful') return { state: ['pending', 'new', 'processing', 'queued'].includes(d.status) ? 'pending' : 'unpaid' }

  const asked = Number(meta.amount)
  const expected = Number.isFinite(asked) && asked > 0 ? asked : price.amount
  const expectedCurrency = String(meta.currency || price.currency).toUpperCase()
  const paid = Number(d.amount)
  if (String(d.currency || '').toUpperCase() !== expectedCurrency || !Number.isFinite(paid) || paid < expected) return { state: 'mismatch' }
  return { state: 'paid', userId: owner, grant: { provider: 'flutterwave', ref, amount: Math.round(paid * 100) / 100, currency: expectedCurrency } }
}

/**
 * Asks Flutterwave about a payment. Same answers as stripe.js verifyPayment. `userId` null means "whoever the reference names" (the
 * webhook has no signed-in student). `transactionId` (the number Flutterwave puts in the address it sends the student back to, and
 * in its notifications) is optional: it is only used when asking by reference does not say "paid", for the case where a student
 * paid after an earlier try failed. Whatever it finds must still carry OUR reference, so it cannot be used to claim anyone else's payment.
 */
export async function verifyPayment({ key, ref, userId = null, price, transactionId = null, fetchImpl = globalThis.fetch }) {
  const owner = ownerOf(ref)
  if (!owner) return { state: 'not_found' }
  if (userId && owner !== String(userId).toLowerCase()) return { state: 'mismatch' }
  const ctx = { key, ref, owner, price, fetchImpl }
  const byRef = await look(`/transactions/verify_by_reference?tx_ref=${encodeURIComponent(ref)}`, ctx)
  const id = cleanTransactionId(transactionId)
  if (byRef.state === 'paid' || !id) return byRef
  const byId = await look(`/transactions/${id}/verify`, ctx)
  return byId.state === 'paid' ? byId : byRef
}

/**
 * Flutterwave does not sign a notification: it repeats the "secret hash" you typed in its dashboard in a header called verif-hash.
 * Returns the event, or null when the header is missing or does not match. A notification is never believed on this alone: the
 * handler asks Flutterwave about the payment again before anything is recorded.
 */
export function verifyWebhook({ raw, hash, secret }) {
  if (!secret || typeof raw !== 'string' || typeof hash !== 'string') return null
  if (!safeEqual(hash.trim(), secret)) return null
  try { return JSON.parse(raw) } catch { return null }
}
