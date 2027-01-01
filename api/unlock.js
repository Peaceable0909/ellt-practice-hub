// Edge function: the one-time unlock of the full Learn course (docs/PAYMENTS.md). Runs unchanged on Vercel and on a Cloudflare Worker.
//
// Unit 1 is free; a student pays once to open every other unit. The payment happens on Stripe's, Paystack's or Flutterwave's own
// page, so card details never reach this app. What this endpoint does:
//   1. checks who is asking (Supabase access token in the Authorization header),
//   2. starts a checkout for that student, and
//   3. when the student comes back, asks the provider (with our secret key) whether it was paid, by this student, in full,
//      and only then records the unlock on their account (app_metadata, which students cannot write).
// Nothing the browser says about a payment is believed. The optional webhook (api/unlock-webhook.js) does step 3 as well, for
// students who close the page before coming back; it checks with the provider in the same way.
//
// Actions (POST JSON { action, ... }):
//   status    { ok, enabled, unlocked, exempt, price, provider, test, ads? }   everything the screens need (answers 200 for everyone).
//             `ads` is the short ad shown before a new unit, present only while the owner has ads on (src/lib/learn/ads.js, docs/ADS.md)
//   checkout  starts a payment: { ok, url, ref }   send the student to `url`
//   confirm   { ref, transactionId? } after coming back: { ok, unlocked, pending? }   (transactionId: Flutterwave's number for the try)
//
// Payments are OFF until the owner switches them on: UNLOCK_ENABLED must be "true", and a provider key and the Supabase service
// key must be set (src/lib/payments/config.js). A key saved on its own changes nothing. Mentors are never charged, and a mentor
// can open the course for a student (api/mentor.js, action `unlock`).
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
//      STRIPE_SECRET_KEY, PAYSTACK_SECRET_KEY or FLUTTERWAVE_SECRET_KEY (PAYMENT_PROVIDER picks one when more than one is set),
//      UNLOCK_PRICE (default 1), UNLOCK_CURRENCY (default USD), UNLOCK_ENABLED (set to true to switch payments on),
//      MENTOR_EMAILS, SITE_URL (where the student is sent back to),
//      ADS_ENABLED and AD_IMAGE_URL, AD_VIDEO_URL, AD_TITLE, AD_TEXT, AD_LINK_URL, AD_SPONSOR, AD_ALT, AD_SECONDS (the ad before a new unit).

import { paymentConfig } from '../src/lib/payments/config.js'
import * as stripe from '../src/lib/payments/stripe.js'
import * as paystack from '../src/lib/payments/paystack.js'
import * as flutterwave from '../src/lib/payments/flutterwave.js'
import { grantUnlock } from '../src/lib/payments/grant.js'
import { readUnlock, formatPrice } from '../src/lib/learn/access.js'
import { adConfig } from '../src/lib/learn/ads.js'
import { isMentorUser } from '../src/lib/mentorList.js'
import { siteOrigin } from '../src/lib/email/brand.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 8 * 1024             // { action, ref, transactionId }: a few short words

const MAX_CHECKOUTS_PER_HOUR = 10      // per student, per server instance: a brake, not a ledger
const MAX_CONFIRMS_PER_HOUR = 40
const HOUR = 3600000
const brakes = new Map()               // `${kind}:${userId}` -> [timestamps]

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})
const fail = (status, error, message) => json(status, { ok: false, error, message })

function overBrake(kind, userId, max, now = Date.now()) {
  const key = `${kind}:${userId}`
  const recent = (brakes.get(key) || []).filter(t => now - t < HOUR)
  if (recent.length >= max) { brakes.set(key, recent); return true }
  recent.push(now)
  brakes.set(key, recent)
  if (brakes.size > 5000) for (const [k, v] of brakes) if (!v.some(t => now - t < HOUR)) brakes.delete(k)
  return false
}

const env = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
})

async function caller(req, e) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !e.url || !e.anon) return null
  try {
    const res = await fetch(`${e.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: e.anon } })
    if (!res.ok) return null
    const u = await res.json()
    if (!u?.id) return null
    return {
      id: u.id,
      email: String(u.email || '').toLowerCase(),
      confirmed: !!(u.email_confirmed_at || u.confirmed_at),
      unlock: readUnlock(u.app_metadata?.unlocks?.learn),
    }
  } catch {
    return null // cannot verify, so deny
  }
}

const validEmail = v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>"',;:\\()]+@[^\s@<>"',;:\\()]+\.[^\s@<>"',;:\\()]+$/.test(v)
const priceOf = cfg => ({ amount: cfg.price.amount, currency: cfg.price.currency, label: formatPrice(cfg.price) })

// ── actions ──────────────────────────────────────────────────────────────────

function status(cfg, who) {
  const exempt = isMentorUser(who, process.env)
  const body = { ok: true, enabled: cfg.enabled, unlocked: !!who.unlock, exempt, gift: who.unlock?.provider === 'mentor' }
  if (cfg.enabled) Object.assign(body, { price: priceOf(cfg), provider: cfg.provider, test: cfg.test })
  const ads = adConfig(process.env)
  if (ads.enabled && ads.ad) body.ads = ads.ad            // everyone gets it, mentors included, so a mentor can preview it; the screens never show it to them
  return json(200, body)
}

async function checkout(cfg, who, req) {
  if (!cfg.enabled) return fail(409, 'not_enabled', 'Payments are not switched on.')
  if (who.unlock || isMentorUser(who, process.env)) return json(200, { ok: true, unlocked: true })
  if (overBrake('checkout', who.id, MAX_CHECKOUTS_PER_HOUR)) return fail(429, 'slow_down', 'Too many tries. Please wait a little and try again.')

  const origin = siteOrigin(process.env, req.url)
  const back = `${origin}/learn/unlock`
  let out
  if (cfg.provider === 'stripe') {
    // Stripe replaces {CHECKOUT_SESSION_ID} itself; the page uses it to ask us whether the payment went through
    out = await stripe.createCheckout({ key: cfg.key, price: cfg.price, userId: who.id, successUrl: `${back}?paid=stripe&session_id={CHECKOUT_SESSION_ID}`, cancelUrl: `${back}?cancelled=1` })
  } else {
    if (!validEmail(who.email)) return fail(400, 'no_email', 'This account has no email address to send a receipt to.')
    if (cfg.provider === 'flutterwave') {
      // No "?..." on this address: Flutterwave adds its own answer (status, tx_ref, transaction_id) to the end of whatever it is given
      out = await flutterwave.createCheckout({ key: cfg.key, price: cfg.price, userId: who.id, email: who.email, reference: flutterwave.newReference(who.id), redirectUrl: back })
    } else {
      out = await paystack.createCheckout({ key: cfg.key, price: cfg.price, userId: who.id, email: who.email, reference: paystack.newReference(), callbackUrl: `${back}?paid=paystack` })
    }
  }
  if (!out.ok) {
    console.error('unlock: could not start a checkout', cfg.provider, out.status, out.code || '')   // the provider's message can echo a key fragment, so only its status goes in the log
    return fail(502, 'provider_error', 'We could not start the payment. Please try again in a minute.')
  }
  return json(200, { ok: true, url: out.url, ref: out.ref, provider: cfg.provider })
}

async function confirm(cfg, e, who, body) {
  if (who.unlock) return json(200, { ok: true, unlocked: true })
  if (isMentorUser(who, process.env)) return json(200, { ok: true, unlocked: true })
  if (!cfg.enabled) return fail(409, 'not_enabled', 'Payments are not switched on.')
  const ref = typeof body.ref === 'string' ? body.ref.trim() : ''
  // Flutterwave's references are checked first: they are also valid Paystack references, but only Flutterwave's own start with ellf_
  const provider = flutterwave.isFlutterwaveRef(ref) ? 'flutterwave' : stripe.isStripeRef(ref) ? 'stripe' : paystack.isPaystackRef(ref) ? 'paystack' : null
  if (!provider) return fail(400, 'bad_ref', 'That payment reference is not valid.')
  const key = cfg.keys[provider]
  if (!key) return fail(409, 'not_enabled', 'That kind of payment is not switched on.')
  if (overBrake('confirm', who.id, MAX_CONFIRMS_PER_HOUR)) return fail(429, 'slow_down', 'Too many checks. Please wait a little and try again.')

  const check = { stripe: stripe.verifyPayment, paystack: paystack.verifyPayment, flutterwave: flutterwave.verifyPayment }[provider]
  const extra = provider === 'flutterwave' ? { transactionId: flutterwave.cleanTransactionId(body.transactionId) } : {}
  const result = await check({ key, ref, userId: who.id, price: cfg.price, ...extra })
  switch (result.state) {
    case 'paid': {
      let granted
      try { granted = await grantUnlock(e, who.id, result.grant) } catch { granted = { ok: false } }
      if (!granted.ok) return fail(502, 'upstream', 'Your payment went through, but we could not record it yet. Please try again in a minute, and tell your mentor if it keeps happening.')
      return json(200, { ok: true, unlocked: true })
    }
    case 'pending': return json(200, { ok: true, unlocked: false, pending: true })
    case 'unpaid': return json(200, { ok: true, unlocked: false, pending: false, reason: 'unpaid' })
    case 'mismatch': return fail(403, 'not_yours', 'That payment is not for this account.')
    case 'not_found': return fail(404, 'not_found', 'We could not find that payment.')
    default: return fail(502, 'provider_error', 'We could not check the payment just now. Please try again in a minute.')
  }
}

// ── entry point ──────────────────────────────────────────────────────────────

export default async function handler(req) {
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Method not allowed.')
  if (crossSite(req, siteHosts(process.env))) return fail(403, 'cross_site', CROSS_SITE_MESSAGE)
  const e = env()
  if (!e.url || !e.anon) return fail(500, 'not_configured', 'The server is missing its Supabase settings.')

  const who = await caller(req, e)
  if (!who) return fail(401, 'unauthorized', 'Please sign in.')

  const read = await readJson(req, MAX_BODY)
  if (!read.ok) return read.reason === 'too_big' ? fail(413, 'too_big', TOO_BIG_MESSAGE) : fail(400, 'bad_json', 'Invalid request.')
  const body = read.body
  const cfg = paymentConfig(process.env)

  try {
    if (body?.action === 'status') return status(cfg, who)
    if (body?.action === 'checkout') return await checkout(cfg, who, req)
    if (body?.action === 'confirm') return await confirm(cfg, e, who, body)
    return fail(400, 'bad_request', 'Unknown action.')
  } catch (err) {
    console.error('unlock: unexpected failure', String(err?.message || err).slice(0, 120))
    return fail(502, 'upstream', 'Something went wrong. Please try again in a minute.')
  }
}
