// Stand-ins for Stripe and Paystack, good enough to exercise api/unlock.js end to end without a real account. They keep the
// rules that matter here: a call needs the right secret key, a session or transaction is only "paid" when a test says so,
// and what we wrote on it at checkout (user id, amount, currency) comes back unchanged.
//
// These are written from the providers' documentation, not recorded from them. The first real test-mode payment
// (docs/PAYMENTS.md, "Before you charge anyone") is what proves the real thing agrees.

export const STRIPE_KEY = 'sk_test_stripekey123456'
export const PAYSTACK_KEY = 'sk_test_paystackkey123456'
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

export function makeProviders({ stripeKey = STRIPE_KEY, paystackKey = PAYSTACK_KEY } = {}) {
  const calls = []
  const stripe = new Map()       // session id -> session
  const paystack = new Map()     // reference -> transaction
  const ctl = { down: false, stripeStatus: null, paystackStatus: null }
  let n = 0

  const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

  async function fetchImpl(input, init = {}) {
    const url = new URL(typeof input === 'string' ? input : input.url)
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]))
    const bearer = String(headers.authorization || '').replace(/^Bearer\s+/i, '')
    const method = init.method || 'GET'
    calls.push({ host: url.host, method, path: url.pathname, bearer, body: init.body, headers })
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
    return reply(404, { message: 'unknown host' })
  }

  return {
    fetch: fetchImpl, calls, ctl, stripe, paystack,
    /** Marks a Stripe session as paid (what Stripe does when the student's card is accepted). */
    payStripe: (id, over = {}) => Object.assign(stripe.get(id), { status: 'complete', payment_status: 'paid' }, over),
    payPaystack: (ref, over = {}) => Object.assign(paystack.get(ref), { status: 'success' }, over),
    stripeCalls: () => calls.filter(c => c.host === 'api.stripe.com'),
    paystackCalls: () => calls.filter(c => c.host === 'api.paystack.co'),
  }
}

/** One fetch for the whole world: Supabase and the Apps Script go to `backend`, the payment providers to `providers`. */
export const route = (backend, providers) => (input, init) => {
  const host = new URL(typeof input === 'string' ? input : input.url).host
  return host === 'api.stripe.com' || host === 'api.paystack.co' ? providers.fetch(input, init) : backend.fetch(input, init)
}
