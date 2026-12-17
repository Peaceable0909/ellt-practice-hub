// Stand-ins for Stripe, Paystack and Flutterwave, good enough to exercise api/unlock.js end to end without a real account. They keep
// the rules that matter here: a call needs the right secret key, a session or transaction is only "paid" when a test says so,
// and what we wrote on it at checkout (user id, amount, currency) comes back unchanged.
//
// Flutterwave differs in two ways the fake keeps: a payment link is NOT a transaction (nothing exists to verify until a test calls
// payFlutterwave, as nothing does until a student tries to pay), and one reference can have several tries, each with its own number.
//
// These are written from the providers' documentation, not recorded from them. The first real test-mode payment
// (docs/PAYMENTS.md, "Before you charge anyone") is what proves the real thing agrees.

export const STRIPE_KEY = 'sk_test_stripekey123456'
export const PAYSTACK_KEY = 'sk_test_paystackkey123456'
export const FLUTTERWAVE_KEY = 'FLWSECK_TEST-flutterwavekey1234567890abcdef-X'
export const FLUTTERWAVE_HASH = 'flw-secret-hash-for-tests-9f8e7d6c5b4a'
export const STRIPE_HOOK_SECRET = 'whsec_testsecret123456'

const enc = new TextEncoder()
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
async function hmac(hash, secret, message) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash }, false, ['sign'])
  return hex(await crypto.subtle.sign('HMAC', key, enc.encode(message)))
}

/** The Stripe-Signature header for a webhook body, as Stripe builds it. */
export async function stripeSignature(raw, { secret = STRIPE_HOOK_SECRET, t = Math.floor(Date.now() / 1000) } = {}) {
  return `t=${t},v1=${await hmac('SHA-256', secret, `${t}.${raw}`)}`
}
/** The x-paystack-signature header for a webhook body. */
export const paystackSignature = (raw, key = PAYSTACK_KEY) => hmac('SHA-512', key, raw)

export function makeProviders({ stripeKey = STRIPE_KEY, paystackKey = PAYSTACK_KEY, flutterwaveKey = FLUTTERWAVE_KEY } = {}) {
  const calls = []
  const stripe = new Map()       // session id -> session
  const paystack = new Map()     // reference -> transaction
  const flutterwave = new Map()  // tx_ref -> the payment link that was asked for
  const flwTxs = []              // every try that was made, oldest first
  const ctl = { down: false, stripeStatus: null, paystackStatus: null, flutterwaveStatus: null }
  let n = 0
  let txId = 4000000

  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  async function fetchImpl(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url)
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]))
    const bearer = String(headers.authorization || '').replace(/^Bearer\s+/i, '')
    const method = init.method || 'GET'
    calls.push({ host: url.host, method, path: url.pathname, query: url.search, bearer, body: init.body, headers })
    if (ctl.down) throw new TypeError('network down')

    if (url.host === 'api.stripe.com') {
      if (ctl.stripeStatus) return reply(ctl.stripeStatus, { error: { message: 'Invalid API Key provided: sk_test_****3456', code: 'api_key_invalid' } })
      if (bearer !== stripeKey) return reply(401, { error: { message: 'Invalid API Key provided', code: 'api_key_invalid' } })
      if (method === 'POST' && url.pathname === '/v1/checkout/sessions') {
        const f = new URLSearchParams(init.body)
        const id = `cs_test_a1B2c3D4e5F6g7H8${String(++n).padStart(4, '0')}`
        const session = {
          id, object: 'checkout.session', mode: f.get('mode'), status: 'open', payment_status: 'unpaid',
          client_reference_id: f.get('client_reference_id'),
          amount_total: Number(f.get('line_items[0][price_data][unit_amount]')), currency: f.get('line_items[0][price_data][currency]'),
          metadata: { user_id: f.get('metadata[user_id]'), amount: f.get('metadata[amount]'), currency: f.get('metadata[currency]') },
          success_url: f.get('success_url'), cancel_url: f.get('cancel_url'),
          url: `https://checkout.stripe.com/c/pay/${id}`,
        }
        stripe.set(id, session)
        return reply(200, session)
      }
      const m = /^\/v1\/checkout\/sessions\/([^/]+)$/.exec(url.pathname)
      if (method === 'GET' && m) {
        const s = stripe.get(decodeURIComponent(m[1]))
        return s ? reply(200, s) : reply(404, { error: { code: 'resource_missing', message: 'No such checkout.session' } })
      }
      return reply(404, { error: { message: 'unknown' } })
    }

    if (url.host === 'api.paystack.co') {
      if (ctl.paystackStatus) return reply(ctl.paystackStatus, { status: false, message: 'Invalid key' })
      if (bearer !== paystackKey) return reply(401, { status: false, message: 'Invalid key' })
      if (method === 'POST' && url.pathname === '/transaction/initialize') {
        const b = JSON.parse(init.body)
        const tx = { reference: b.reference, amount: b.amount, currency: b.currency, status: 'abandoned', metadata: b.metadata, customer: { email: b.email }, callback_url: b.callback_url }
        paystack.set(b.reference, tx)
        return reply(200, { status: true, message: 'Authorization URL created', data: { authorization_url: `https://checkout.paystack.com/${b.reference}`, access_code: 'ac_123', reference: b.reference } })
      }
      const m = /^\/transaction\/verify\/([^/]+)$/.exec(url.pathname)
      if (method === 'GET' && m) {
        const tx = paystack.get(decodeURIComponent(m[1]))
        return tx ? reply(200, { status: true, message: 'Verification successful', data: tx }) : reply(404, { status: false, message: 'Transaction reference not found' })
      }
      return reply(404, { status: false, message: 'unknown' })
    }
    if (url.host === 'api.flutterwave.com') {
      const err = (status, message) => reply(status, { status: 'error', message, data: null })
      if (ctl.flutterwaveStatus) return ctl.flutterwaveStatus === 429 ? err(429, 'Too many requests') : err(ctl.flutterwaveStatus, 'Something went wrong')
      if (bearer !== flutterwaveKey) return err(401, 'Authorization required')
      if (method === 'POST' && url.pathname === '/v3/payments') {
        const b = JSON.parse(init.body)
        for (const [field, ok] of [['tx_ref', b.tx_ref], ['amount', b.amount], ['currency', b.currency], ['redirect_url', b.redirect_url], ['customer.email', b.customer?.email]]) {
          if (!ok) return err(400, `${field} is required`)
        }
        if (flutterwave.has(b.tx_ref)) return err(400, 'Transaction reference has already been used')
        flutterwave.set(b.tx_ref, b)
        return reply(200, { status: 'success', message: 'Hosted Link', data: { link: `https://checkout.flutterwave.com/v3/hosted/pay/flwlnk-${String(++n).padStart(6, '0')}` } })
      }
      const none = () => err(400, 'No transaction was found for this id')
      if (method === 'GET' && url.pathname === '/v3/transactions/verify_by_reference') {
        const tries = flwTxs.filter(t => t.tx_ref === url.searchParams.get('tx_ref'))
        return tries.length ? reply(200, { status: 'success', message: 'Transaction fetched successfully', data: tries[tries.length - 1] }) : none()   // the latest try
      }
      const m = /^\/v3\/transactions\/([^/]+)\/verify$/.exec(url.pathname)
      if (method === 'GET' && m) {
        const t = flwTxs.find(x => String(x.id) === decodeURIComponent(m[1]))
        return t ? reply(200, { status: 'success', message: 'Transaction fetched successfully', data: t }) : none()
      }
      return err(404, 'unknown')
    }
    return reply(404, { message: 'unknown host' })
  }

  return {
    fetch: fetchImpl, calls, ctl, stripe, paystack, flutterwave,
    /** Marks a Stripe session as paid (what Stripe does when the student's card is accepted). */
    payStripe: (id, over = {}) => Object.assign(stripe.get(id), { status: 'complete', payment_status: 'paid' }, over),
    payPaystack: (ref, over = {}) => Object.assign(paystack.get(ref), { status: 'success' }, over),
    /**
     * One try on a Flutterwave payment page (successful unless `over` says otherwise). Flutterwave writes our own notes back as
     * `meta`; pass `{ meta: undefined }` to leave them out, or a different shape to see how the code copes.
     */
    payFlutterwave: (ref, over = {}) => {
      const link = flutterwave.get(ref)
      const tx = {
        id: ++txId, tx_ref: ref, flw_ref: `FLW-MOCK-${txId}`, amount: link.amount, currency: link.currency, charged_amount: link.amount,
        status: 'successful', payment_type: 'card', created_at: '2026-12-01T10:00:00.000Z', meta: { ...link.meta },
        customer: { id: 1, name: 'Anonymous customer', email: link.customer.email, created_at: '2026-12-01T10:00:00.000Z' },
        ...over,
      }
      if (tx.meta === undefined) delete tx.meta
      flwTxs.push(tx)
      return tx
    },
    flutterwaveTries: () => flwTxs,
    stripeCalls: () => calls.filter(c => c.host === 'api.stripe.com'),
    paystackCalls: () => calls.filter(c => c.host === 'api.paystack.co'),
    flutterwaveCalls: () => calls.filter(c => c.host === 'api.flutterwave.com'),
  }
}

/** One fetch for the whole world: Supabase and the Apps Script go to `backend`, the payment providers to `providers`. */
export const route = (backend, providers) => (input, init) => {
  const host = new URL(typeof input === 'string' ? input : input.url).host
  return host === 'api.stripe.com' || host === 'api.paystack.co' || host === 'api.flutterwave.com' ? providers.fetch(input, init) : backend.fetch(input, init)
}
