// What the server knows about payments, read from its environment (docs/PAYMENTS.md). Pure: pass `process.env`.
//
// Payments are OFF unless there is a provider key AND the Supabase service key (which is how a payment is recorded on the
// student's account). With neither, the app behaves as if this feature did not exist.

export const DEFAULT_PRICE = 1
export const DEFAULT_CURRENCY = 'USD'
const MAX_PRICE = 10000

// Currencies Stripe and Paystack count in whole units, not in hundredths (a price of 500 is 500, not 50000)
const ZERO_DECIMAL = new Set(['BIF', 'CLP', 'DJF', 'GNF', 'JPY', 'KMF', 'KRW', 'MGA', 'PYG', 'RWF', 'UGX', 'VND', 'VUV', 'XAF', 'XOF', 'XPF'])

const SECRET_KEY = /^(sk|rk)_(test|live)_[A-Za-z0-9]{8,}$/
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
 *   enabled     payments are on: a provider key AND the service key are set, and UNLOCK_ENABLED is not "false"
 *   provider    'stripe' | 'paystack' | null   which one a new checkout uses
 *   keys        { stripe, paystack }           the keys that look right (an old payment can still be checked with the other one)
 *   key         the key of `provider`
 *   price       { amount, currency, minor }
 *   test        the key is a test key: no real money moves
 *   webhookSecret  STRIPE_WEBHOOK_SECRET ('' when not set)
 *   problems    plain-language things to fix, for the mentor's setup screen
 * }
 */
export function paymentConfig(env = {}) {
  const problems = []
  const pick = (name, label) => {
    const raw = clean(env[name])
    if (!raw) return ''
    if (!SECRET_KEY.test(raw)) { problems.push(`${name} does not look like a ${label} secret key (it starts with sk_live_ or sk_test_), so it is ignored.`); return '' }
    return raw
  }
  const keys = { stripe: pick('STRIPE_SECRET_KEY', 'Stripe'), paystack: pick('PAYSTACK_SECRET_KEY', 'Paystack') }

  const want = clean(env.PAYMENT_PROVIDER).toLowerCase()
  if (want && want !== 'stripe' && want !== 'paystack') problems.push('PAYMENT_PROVIDER must be stripe or paystack.')
  const provider = (want === 'paystack' && keys.paystack) ? 'paystack'
    : (want === 'stripe' && keys.stripe) ? 'stripe'
      : keys.stripe ? 'stripe' : keys.paystack ? 'paystack' : null
  if (want && (want === 'stripe' || want === 'paystack') && !keys[want] && provider) problems.push(`PAYMENT_PROVIDER is ${want} but its key is missing, so ${provider} is used.`)

  const off = /^(false|0|off|no)$/i.test(clean(env.UNLOCK_ENABLED))
  const service = !!clean(env.SUPABASE_SERVICE_ROLE_KEY)
  if (provider && !service) problems.push('Payments also need SUPABASE_SERVICE_ROLE_KEY, which is how a payment is recorded on the student\'s account. Until it is set, payments stay off.')

  const price = priceFrom(env)
  problems.push(...price.problems)
  const key = provider ? keys[provider] : ''
  return {
    enabled: !!provider && service && !off,
    provider,
    keys,
    key,
    price: { amount: price.amount, currency: price.currency, minor: price.minor },
    test: /^(sk|rk)_test_/.test(key),
    webhookSecret: clean(env.STRIPE_WEBHOOK_SECRET),
    switchedOff: off,
    problems,
  }
}
