// What the server knows about payments, read from its environment (docs/PAYMENTS.md). Pure: pass `process.env`.
//
// Payments are OFF unless the owner says yes: UNLOCK_ENABLED is "true", there is a provider key, AND there is the Supabase
// service key (which is how a payment is recorded on the student's account). Saving a key on its own never switches payments on,
// so a key can wait in the settings until the owner decides. With any one of the three missing, the app behaves as if this
// feature did not exist.

export const DEFAULT_PRICE = 1
export const DEFAULT_CURRENCY = 'USD'
const MAX_PRICE = 10000

// Currencies Stripe and Paystack count in whole units, not in hundredths (a price of 500 is 500, not 50000).
// (Flutterwave always counts in whole units, so it uses `price.amount` and never `price.minor`.)
const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'])

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/
// Flutterwave's secret key has a dash right after the prefix. Its separate "encryption key" starts the same way (FLWSECK_TEST...) but
// has no dash, which is how pasting that one by mistake is caught.
const FLUTTERWAVE_KEY = /^FLWSECK(_TEST)?-[A-Za-z0-9-]{8,}$/
export const PROVIDERS = ['stripe', 'paystack', 'flutterwave']
const KEYS = {
  stripe: { env: 'STRIPE_SECRET_KEY', label: 'Stripe', shape: SECRET_KEY, starts: 'sk_live_ or sk_test_', test: /^(sk|rk)_test_/ },
  paystack: { env: 'PAYSTACK_SECRET_KEY', label: 'Paystack', shape: SECRET_KEY, starts: 'sk_live_ or sk_test_', test: /^(sk|rk)_test_/ },
  flutterwave: { env: 'FLUTTERWAVE_SECRET_KEY', label: 'Flutterwave', shape: FLUTTERWAVE_KEY, starts: 'FLWSECK- or FLWSECK_TEST-', test: /^FLWSECK_TEST-/ },
}
const clean = v => String(v ?? '').trim()

/** The price from UNLOCK_PRICE and UNLOCK_CURRENCY. A bad value falls back to the default and is listed in `problems`. */
export function priceFrom(env = {}) {
  const problems = []
  const rawCurrency = clean(env.UNLOCK_CURRENCY)
  let currency = DEFAULT_CURRENCY
  if (rawCurrency) {
    if (/^[A-Za-z]{3}$/.test(rawCurrency)) currency = rawCurrency.toUpperCase()
    else problems.push(`UNLOCK_CURRENCY "${rawCurrency.slice(0, 12)}" is not a three-letter currency code, so ${DEFAULT_CURRENCY} is used.`)
  }
  const zero = ZERO_DECIMAL.has(currency)
  let amount = DEFAULT_PRICE
  const rawPrice = clean(env.UNLOCK_PRICE)
  if (rawPrice) {
    const n = Number(rawPrice)
    const rounded = zero ? Math.round(n) : Math.round(n * 100) / 100
    if (Number.isFinite(n) && rounded > 0 && rounded <= MAX_PRICE) amount = rounded
    else problems.push(`UNLOCK_PRICE "${rawPrice.slice(0, 12)}" is not a usable price, so ${DEFAULT_PRICE} is used.`)
  }
  return { amount, currency, minor: zero ? amount : Math.round(amount * 100), zeroDecimal: zero, problems }
}

/** A price in the provider's smallest unit, back to the unit a student reads (100 cents, 1 dollar). */
export const toMajor = (minor, currency) => (ZERO_DECIMAL.has(String(currency || '').toUpperCase()) ? Number(minor) : Number(minor) / 100)

/**
 * {
 *   enabled     payments are on: UNLOCK_ENABLED is "true", and a provider key AND the service key are set
 *   ready       a provider key AND the service key are set, so the only thing missing may be UNLOCK_ENABLED = true
 *   provider    'stripe' | 'paystack' | 'flutterwave' | null   which one a new checkout uses
 *   keys        { stripe, paystack, flutterwave }   the keys that look right (an old payment can still be checked with another one)
 *   key         the key of `provider`
 *   price       { amount, currency, minor }
 *   test        the key is a test key: no real money moves
 *   webhookSecret  STRIPE_WEBHOOK_SECRET ('' when not set)
 *   secretHash  FLUTTERWAVE_SECRET_HASH, the word Flutterwave repeats on every notification ('' when not set)
 *   problems    plain-language things to fix, for the mentor's setup screen
 * }
 */
export function paymentConfig(env = {}) {
  const problems = []
  const keys = {}
  for (const name of PROVIDERS) {
    const { env: envName, label, shape, starts } = KEYS[name]
    const raw = clean(env[envName])
    keys[name] = ''
    if (!raw) continue
    if (!shape.test(raw)) { problems.push(`${envName} does not look like a ${label} secret key (it starts with ${starts}), so it is ignored.`); continue }
    keys[name] = raw
  }

  const want = clean(env.PAYMENT_PROVIDER).toLowerCase()
  if (want && !PROVIDERS.includes(want)) problems.push('PAYMENT_PROVIDER must be stripe, paystack or flutterwave.')
  const provider = (PROVIDERS.includes(want) && keys[want]) ? want : (PROVIDERS.find(name => keys[name]) || null)
  if (PROVIDERS.includes(want) && !keys[want] && provider) problems.push(`PAYMENT_PROVIDER is ${want} but its key is missing, so ${provider} is used.`)

  const rawSwitch = clean(env.UNLOCK_ENABLED)
  const on = /^(true|1|on|yes)$/i.test(rawSwitch)
  if (rawSwitch && !on && !/^(false|0|off|no)$/i.test(rawSwitch)) problems.push(`UNLOCK_ENABLED "${rawSwitch.slice(0, 12)}" is not true or false, so payments stay off.`)
  const service = !!clean(env.SUPABASE_SERVICE_ROLE_KEY)
  if (provider && !service) problems.push('Payments also need SUPABASE_SERVICE_ROLE_KEY, which is how a payment is recorded on the student\'s account. Until it is set, payments stay off.')

  const price = priceFrom(env)
  problems.push(...price.problems)
  const key = provider ? keys[provider] : ''
  return {
    enabled: !!provider && service && on,
    ready: !!provider && service,
    provider,
    keys,
    key,
    price: { amount: price.amount, currency: price.currency, minor: price.minor },
    test: !!provider && KEYS[provider].test.test(key),
    webhookSecret: clean(env.STRIPE_WEBHOOK_SECRET),
    secretHash: clean(env.FLUTTERWAVE_SECRET_HASH),
    switchedOn: on,
    problems,
  }
}
