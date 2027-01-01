// Edge function: payment notifications from Stripe, Paystack and Flutterwave (docs/PAYMENTS.md). Optional, but worth setting up: without it, a student
// who pays and then closes the tab before the site loads again is only unlocked the next time they open the unlock page
// on the same device.
//
// A notification is never trusted on its own. Its signature is checked, and then the payment is fetched from the provider again
// with our secret key; the unlock is recorded only if that second look says "paid, in full". The student it is for is the one
// named on the payment itself (we wrote it there when the checkout started).
//
// Point every provider at the same address: https://<your site>/api/unlock-webhook
//   Stripe: send checkout.session.completed and checkout.session.async_payment_succeeded; put the signing secret in STRIPE_WEBHOOK_SECRET.
//   Paystack: it signs with your secret key, so there is nothing more to set. Send charge.success.
//   Flutterwave: it does not sign anything. You choose a "secret hash" in its dashboard, it repeats that word in a header called verif-hash,
//     and the same word goes in FLUTTERWAVE_SECRET_HASH. It sends charge.completed (for failed tries as well, which are looked up and let go).
//
// Answers: 200 when the notification was understood (even if it needed no action), 400 when the signature is wrong,
// 503 when this provider is not set up here, 500 when recording failed (the provider then tries again later).

import { paymentConfig } from '../src/lib/payments/config.js'
import * as stripe from '../src/lib/payments/stripe.js'
import * as paystack from '../src/lib/payments/paystack.js'
import * as flutterwave from '../src/lib/payments/flutterwave.js'
import { grantUnlock } from '../src/lib/payments/grant.js'
import { readText } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 1024 * 1024    // the provider's events are a few kilobytes; nothing bigger is read before its signature has been checked

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})

const STRIPE_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded'])
const validId = v => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v)

async function record(e, result) {
  if (result.state !== 'paid') return json(200, { ok: true, recorded: false, state: result.state })
  if (!validId(result.userId)) return json(200, { ok: true, recorded: false, state: 'unknown_user' })
  const granted = await grantUnlock(e, result.userId, result.grant)
  if (granted.ok) return json(200, { ok: true, recorded: !granted.already })
  if (granted.error === 'no_user') return json(200, { ok: true, recorded: false, state: 'no_user' })   // the account was deleted: nothing to retry
  return json(500, { ok: false, error: 'upstream' })
}

export default async function handler(req) {
  if (req.method !== 'POST') return json(405, { ok: false, error: 'method_not_allowed' })
  const e = { url: process.env.VITE_SUPABASE_URL, service: process.env.SUPABASE_SERVICE_ROLE_KEY || '' }
  const cfg = paymentConfig(process.env)
  if (!e.url || !e.service) return json(503, { ok: false, error: 'not_configured' })

  const read = await readText(req, MAX_BODY)   // exactly as sent: the signature is over these bytes
  if (!read.ok) return json(read.reason === 'too_big' ? 413 : 400, { ok: false, error: read.reason === 'too_big' ? 'too_big' : 'bad_request' })
  const raw = read.text
  const stripeHeader = req.headers.get('stripe-signature')
  const paystackSig = req.headers.get('x-paystack-signature')
  const flutterwaveHash = req.headers.get('verif-hash')

  try {
    if (stripeHeader) {
      if (!cfg.keys.stripe || !cfg.webhookSecret) return json(503, { ok: false, error: 'not_configured' })
      const event = await stripe.verifyWebhook({ raw, header: stripeHeader, secret: cfg.webhookSecret })
      if (!event) return json(400, { ok: false, error: 'bad_signature' })
      if (!STRIPE_EVENTS.has(event.type)) return json(200, { ok: true, ignored: event.type })
      const ref = event.data?.object?.id
      return await record(e, await stripe.verifyPayment({ key: cfg.keys.stripe, ref, price: cfg.price }))
    }
    if (paystackSig) {
      if (!cfg.keys.paystack) return json(503, { ok: false, error: 'not_configured' })
      const event = await paystack.verifyWebhook({ raw, signature: paystackSig, key: cfg.keys.paystack })
      if (!event) return json(400, { ok: false, error: 'bad_signature' })
      if (event.event !== 'charge.success') return json(200, { ok: true, ignored: event.event })
      const ref = event.data?.reference
      return await record(e, await paystack.verifyPayment({ key: cfg.keys.paystack, ref, price: cfg.price }))
    }
    if (flutterwaveHash) {
      if (!cfg.keys.flutterwave || !cfg.secretHash) return json(503, { ok: false, error: 'not_configured' })
      const event = flutterwave.verifyWebhook({ raw, hash: flutterwaveHash, secret: cfg.secretHash })
      if (!event) return json(400, { ok: false, error: 'bad_signature' })
      if (event.event !== 'charge.completed') return json(200, { ok: true, ignored: event.event })
      // Only the reference and the number are taken from the notice; what was paid, by whom and how much comes from asking Flutterwave
      return await record(e, await flutterwave.verifyPayment({ key: cfg.keys.flutterwave, ref: event.data?.tx_ref, transactionId: event.data?.id, price: cfg.price }))
    }
  } catch (err) {
    console.error('unlock webhook: failed', String(err?.message || err).slice(0, 120))
    return json(500, { ok: false, error: 'upstream' })
  }
  return json(400, { ok: false, error: 'no_signature' })
}
