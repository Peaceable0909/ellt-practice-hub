import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/unlock.js'
import hook from '../api/unlock-webhook.js'
import { makeBackend, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { makeProviders, route, STRIPE_KEY, PAYSTACK_KEY, FLUTTERWAVE_KEY, FLUTTERWAVE_HASH, STRIPE_HOOK_SECRET, stripeSignature, paystackSignature } from './helpers/fakePayments.mjs'

// ── people (new ids for every test, so the per-student brakes of one test never reach another) ──
let seq = 0
const person = (name, extra = {}) => {
  const n = String(++seq).padStart(12, '0')
  return { id: `00000000-0000-4000-8000-${n}`, email: `${name.toLowerCase()}@example.com`, email_confirmed_at: '2026-01-01', created_at: '2026-01-02T00:00:00Z', user_metadata: { full_name: name }, app_metadata: {}, ...extra }
}

let ADA, KOFI, COACH, backend, providers, realFetch, realError
const saved = {}
const ENV_KEYS = ['VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'MENTOR_EMAILS', 'STRIPE_SECRET_KEY', 'PAYSTACK_SECRET_KEY', 'FLUTTERWAVE_SECRET_KEY', 'FLUTTERWAVE_SECRET_HASH', 'PAYMENT_PROVIDER', 'STRIPE_WEBHOOK_SECRET', 'UNLOCK_PRICE', 'UNLOCK_CURRENCY', 'UNLOCK_ENABLED', 'SITE_URL', 'ADS_ENABLED', 'AD_IMAGE_URL', 'AD_VIDEO_URL', 'AD_TITLE', 'AD_TEXT', 'AD_LINK_URL', 'AD_SPONSOR', 'AD_ALT', 'AD_SECONDS']
function setEnv(over = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, MENTOR_EMAILS: 'coach@example.com', STRIPE_SECRET_KEY: STRIPE_KEY, STRIPE_WEBHOOK_SECRET: STRIPE_HOOK_SECRET, UNLOCK_ENABLED: 'true', SITE_URL: 'https://learn.example.org' }
  for (const k of ENV_KEYS) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const k of ENV_KEYS) delete process.env[k]
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v !== undefined) process.env[k] = v }
}
function boot(over = {}, data = {}) {
  setEnv(over)
  ADA = person('Ada'); KOFI = person('Kofi'); COACH = person('Coach', { email: 'coach@example.com' })
  const users = [ADA, KOFI, COACH]
  const tokens = { 'tok-ada': ADA, 'tok-kofi': KOFI, 'tok-coach': COACH }
  backend = makeBackend({ tokens, users, schedules: [], results: [], profiles: [], ...data })
  providers = makeProviders()
  globalThis.fetch = route(backend, providers)
}
beforeEach(() => { realFetch = globalThis.fetch; realError = console.error; console.error = () => {} })
afterEach(() => {
  globalThis.fetch = realFetch
  console.error = realError
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const call = (action, extra = {}, token = 'tok-ada', method = 'POST', url = 'https://app.test/api/unlock') => handler(new Request(url, {
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: method === 'POST' ? JSON.stringify({ action, ...extra }) : undefined,
}))
const read = async res => ({ status: res.status, body: await res.json(), headers: res.headers })
const stored = who => backend.state.users.find(u => u.id === who.id).app_metadata
const adminWrites = () => backend.calls.filter(c => c.method === 'PUT' && c.path.startsWith('/auth/v1/admin/users/'))
const formOf = c => new URLSearchParams(c.body)

/** A student starts a Stripe checkout and pays it. Returns the session id. */
async function stripePaid(token = 'tok-ada') {
  const { body } = await read(await call('checkout', {}, token))
  providers.payStripe(body.ref)
  return body.ref
}
/** The same for Paystack (the environment must already be set for it). */
async function paystackPaid(token = 'tok-ada') {
  const { body } = await read(await call('checkout', {}, token))
  providers.payPaystack(body.ref)
  return body.ref
}
const PAYSTACK = { STRIPE_SECRET_KEY: undefined, PAYSTACK_SECRET_KEY: PAYSTACK_KEY, STRIPE_WEBHOOK_SECRET: undefined }
/** The same for Flutterwave: a checkout, then one successful try on its payment page. Returns the reference. */
async function flutterwavePaid(token = 'tok-ada', over = {}) {
  const { body } = await read(await call('checkout', {}, token))
  providers.payFlutterwave(body.ref, over)
  return body.ref
}
const FLUTTERWAVE = { STRIPE_SECRET_KEY: undefined, STRIPE_WEBHOOK_SECRET: undefined, FLUTTERWAVE_SECRET_KEY: FLUTTERWAVE_KEY, FLUTTERWAVE_SECRET_HASH: FLUTTERWAVE_HASH }
const hex32 = who => who.id.replace(/-/g, '')

// ── off by default ───────────────────────────────────────────────────────────

test('payments are off until the owner says yes (UNLOCK_ENABLED=true) AND a provider key AND the service key are set: then the app behaves as if this did not exist', async () => {
  for (const over of [
    { UNLOCK_ENABLED: undefined },                                      // a key is saved, but nobody has switched payments on
    { UNLOCK_ENABLED: 'maybe' },                                        // not a yes
    { STRIPE_SECRET_KEY: undefined },                                   // no provider
    { SUPABASE_SERVICE_ROLE_KEY: undefined },                           // nothing to record a payment with
    { STRIPE_SECRET_KEY: 'not-a-key' },                                 // a pasted mistake
    { STRIPE_SECRET_KEY: 'pk_test_publishable123456' },                 // the wrong kind of key
    { UNLOCK_ENABLED: 'false' },                                        // switched off on purpose
  ]) {
    boot(over)
    const { status, body } = await read(await call('status'))
    assert.equal(status, 200, JSON.stringify(over))
    assert.equal(body.enabled, false, JSON.stringify(over))
    assert.equal(body.price, undefined, 'a closed shop shows no price')
    assert.equal((await call('checkout')).status, 409, JSON.stringify(over))
    assert.equal(providers.calls.length, 0, 'no provider is called while payments are off')
  }
  boot()
  assert.equal((await read(await call('status'))).body.enabled, true)
})

test('status tells the screens everything they need, and never a secret', async () => {
  boot()
  const { status, body, headers } = await read(await call('status'))
  assert.equal(status, 200)
  assert.deepEqual(body, { ok: true, enabled: true, unlocked: false, exempt: false, gift: false, price: { amount: 1, currency: 'USD', label: '$1' }, provider: 'stripe', test: true })
  assert.equal(headers.get('cache-control'), 'no-store')
  assert.ok(!JSON.stringify(body).includes(STRIPE_KEY) && !JSON.stringify(body).includes(SERVICE))
  boot({ STRIPE_SECRET_KEY: 'sk_live_realkey1234567' })
  assert.equal((await read(await call('status'))).body.test, false, 'a live key is not marked as a test')
})

test('status carries the short ad only while the owner has ads on, and it is the same for payments on or off', async () => {
  const statusOf = async (over, token) => (await read(await call('status', {}, token))).body
  const IMAGE = 'https://cdn.example.org/unit-ad.jpg'

  // nothing about ads while they are off, even with a whole message saved and waiting
  boot()
  assert.equal('ads' in await statusOf(), false)
  boot({ AD_IMAGE_URL: IMAGE, AD_TITLE: 'Speak with confidence', AD_ALT: 'A student' })
  assert.equal('ads' in await statusOf(), false, 'saving a message does not switch ads on')
  boot({ ADS_ENABLED: 'false' })
  assert.equal('ads' in await statusOf(), false)

  // switched on with nothing else: the built-in message
  boot({ ADS_ENABLED: 'true' })
  const house = await statusOf()
  assert.equal(house.enabled, true, 'payments are a separate switch')
  assert.equal(house.ads.house, true)
  assert.equal(house.ads.seconds, 8)

  // ads without payments: the paywall stays off, the ad is on
  boot({ UNLOCK_ENABLED: undefined, ADS_ENABLED: 'true', AD_TEXT: 'Free first class for readers of ELLTPulse.', AD_LINK_URL: 'https://example.org/join', AD_SPONSOR: 'Acme Prep', AD_SECONDS: '12' })
  const alone = await statusOf()
  assert.equal(alone.enabled, false)
  assert.equal(alone.price, undefined)
  assert.deepEqual(alone.ads, { seconds: 12, sponsor: 'Acme Prep', title: '', text: 'Free first class for readers of ELLTPulse.', alt: '', image: null, video: null, link: 'https://example.org/join', house: false })

  // a mentor gets the ad too (so they can preview it) and is told they are exempt, which is why the screens never show it to them
  const mentor = await statusOf({}, 'tok-coach')
  assert.equal(mentor.exempt, true)
  assert.ok(mentor.ads)

  // an address that is not safe never reaches a student, and no key or secret is in the answer
  boot({ ADS_ENABLED: 'true', AD_IMAGE_URL: 'javascript:alert(1)', AD_TITLE: 'Hello', AD_LINK_URL: 'http://insecure.example.org' })
  const cleaned = (await statusOf()).ads
  assert.equal(cleaned.image, null)
  assert.equal(cleaned.link, null)
  assert.ok(!JSON.stringify(await statusOf()).includes(SERVICE) && !JSON.stringify(await statusOf()).includes(STRIPE_KEY))
})

test('the price and currency come from the settings, and a bad setting falls back to the default', async () => {
  boot({ UNLOCK_PRICE: '2.5', UNLOCK_CURRENCY: 'ngn' })
  const priced = (await read(await call('status'))).body.price
  assert.deepEqual({ ...priced, label: priced.label.replace(/\u00a0/g, ' ') }, { amount: 2.5, currency: 'NGN', label: 'NGN 2.50' })
  for (const [price, currency] of [['abc', 'usd'], ['-3', 'USD'], ['0', 'USD'], ['999999', 'USD'], ['1', 'dollars']]) {
    boot({ UNLOCK_PRICE: price, UNLOCK_CURRENCY: currency })
    const p = (await read(await call('status'))).body.price
    assert.ok(p.amount > 0 && p.amount <= 10000, `${price}/${currency}`)
    assert.match(p.currency, /^[A-Z]{3}$/)
  }
  boot({ UNLOCK_PRICE: 'abc' })
  assert.deepEqual((await read(await call('status'))).body.price, { amount: 1, currency: 'USD', label: '$1' })
})

// ── who may ask ──────────────────────────────────────────────────────────────

test('only POST, only signed-in people, only known actions', async () => {
  boot()
  assert.equal((await call('status', {}, 'tok-ada', 'GET')).status, 405)
  assert.equal((await call('status', {}, null)).status, 401)
  assert.equal((await call('status', {}, 'tok-nonsense')).status, 401)
  assert.equal((await call('teleport')).status, 400)
  assert.equal((await handler(new Request('https://app.test/api/unlock', { method: 'POST', headers: { Authorization: 'Bearer tok-ada' }, body: 'not json' }))).status, 400)
  assert.equal(providers.calls.length, 0)
  boot({ VITE_SUPABASE_URL: undefined })
  assert.equal((await call('status')).status, 500, 'missing Supabase settings is a clear server error, not a crash')
})

test('a mentor is never charged, and sees the course as open', async () => {
  boot()
  assert.equal((await read(await call('status', {}, 'tok-coach'))).body.exempt, true)
  const { body } = await read(await call('checkout', {}, 'tok-coach'))
  assert.deepEqual(body, { ok: true, unlocked: true })
  assert.equal(providers.calls.length, 0, 'no checkout is created for a mentor')
  boot()
  backend.state.users.find(u => u.id === COACH.id).email_confirmed_at = null
  const unconfirmed = { ...COACH, email_confirmed_at: null }
  backend = makeBackend({ tokens: { 'tok-coach': unconfirmed }, users: [unconfirmed] })
  globalThis.fetch = route(backend, providers)
  assert.equal((await read(await call('status', {}, 'tok-coach'))).body.exempt, false, 'a mentor address that is not confirmed is not a mentor')
})

test('an account that already has the course is told so, and nothing is created', async () => {
  boot({}, {})
  backend.state.users.find(u => u.id === ADA.id).app_metadata = { unlocks: { learn: { at: '2026-12-01T10:00:00Z', provider: 'stripe', ref: 'cs_test_x1y2z3a4b5' } } }
  assert.equal((await read(await call('status'))).body.unlocked, true)
  assert.deepEqual((await read(await call('checkout'))).body, { ok: true, unlocked: true })
  assert.deepEqual((await read(await call('confirm', { ref: 'cs_test_whatever1234' }))).body, { ok: true, unlocked: true })
  assert.equal(providers.calls.length, 0)
})

test('a record a student could have typed into their own profile never counts', async () => {
  boot()
  const me = backend.state.users.find(u => u.id === ADA.id)
  me.user_metadata.unlocks = { learn: { at: '2026-12-01T10:00:00Z', provider: 'stripe' } }       // user_metadata: the student can write this
  me.app_metadata = { unlocks: { learn: { at: 'whenever', provider: 'free' } } }                 // and a malformed record is not an unlock either
  assert.equal((await read(await call('status'))).body.unlocked, false)
  me.app_metadata = { unlocks: { learn: 'yes' } }
  assert.equal((await read(await call('status'))).body.unlocked, false)
})

// ── Stripe: starting a payment ───────────────────────────────────────────────

test('a Stripe checkout asks for the right amount, for this student, and sends them back to the site', async () => {
  boot()
  const { status, body } = await read(await call('checkout'))
  assert.equal(status, 200)
  assert.equal(body.ok, true)
  assert.equal(body.provider, 'stripe')
  assert.match(body.ref, /^cs_test_/)
  assert.equal(body.url, `https://checkout.stripe.com/c/pay/${body.ref}`)
  assert.ok(!JSON.stringify(body).includes(STRIPE_KEY), 'the secret key never leaves the server')

  const [c] = providers.stripeCalls()
  assert.equal(providers.stripeCalls().length, 1)
  assert.equal(c.method, 'POST')
  assert.equal(c.path, '/v1/checkout/sessions')
  assert.equal(c.bearer, STRIPE_KEY)
  assert.equal(c.headers['content-type'], 'application/x-www-form-urlencoded')
  const f = formOf(c)
  assert.equal(f.get('mode'), 'payment')
  assert.equal(f.get('client_reference_id'), ADA.id)
  assert.equal(f.get('line_items[0][quantity]'), '1')
  assert.equal(f.get('line_items[0][price_data][unit_amount]'), '100')
  assert.equal(f.get('line_items[0][price_data][currency]'), 'usd')
  assert.equal(f.get('metadata[user_id]'), ADA.id)
  assert.equal(f.get('metadata[amount]'), '100')
  assert.equal(f.get('success_url'), 'https://learn.example.org/learn/unlock?paid=stripe&session_id={CHECKOUT_SESSION_ID}')
  assert.equal(f.get('cancel_url'), 'https://learn.example.org/learn/unlock?cancelled=1')
  assert.ok(!f.has('customer_email'), 'the student\'s email address is not handed to Stripe by us')
})

test('the price is sent in the provider\'s smallest unit: cents, and whole units for currencies without cents', async () => {
  boot({ UNLOCK_PRICE: '2.5' })
  await call('checkout')
  assert.equal(formOf(providers.stripeCalls()[0]).get('line_items[0][price_data][unit_amount]'), '250')
  boot({ UNLOCK_PRICE: '500', UNLOCK_CURRENCY: 'JPY' })
  await call('checkout')
  const f = formOf(providers.stripeCalls()[0])
  assert.equal(f.get('line_items[0][price_data][unit_amount]'), '500', 'yen have no cents')
  assert.equal(f.get('line_items[0][price_data][currency]'), 'jpy')
})

test('without SITE_URL the student is sent back to the address they came from, never to a made-up one', async () => {
  boot({ SITE_URL: undefined })
  await call('checkout', {}, 'tok-ada', 'POST', 'https://my-site.example.net/api/unlock')
  assert.equal(formOf(providers.stripeCalls()[0]).get('cancel_url'), 'https://my-site.example.net/learn/unlock?cancelled=1')
  boot({ SITE_URL: 'javascript:alert(1)' })
  await call('checkout', {}, 'tok-ada', 'POST', 'https://my-site.example.net/api/unlock')
  assert.equal(formOf(providers.stripeCalls()[0]).get('cancel_url'), 'https://my-site.example.net/learn/unlock?cancelled=1', 'a bad SITE_URL is ignored')
})

test('when Stripe refuses or cannot be reached, the student gets a calm message with no detail from the provider', async () => {
  for (const arrange of [() => { providers.ctl.stripeStatus = 401 }, () => { providers.ctl.stripeStatus = 500 }, () => { providers.ctl.down = true }]) {
    boot()
    arrange()
    const { status, body } = await read(await call('checkout'))
    assert.equal(status, 502)
    assert.equal(body.error, 'provider_error')
    assert.ok(!/sk_test|Invalid API Key|stripe/i.test(body.message), body.message)
  }
})

test('starting payments over and over is stopped', async () => {
  boot()
  const codes = []
  for (let i = 0; i < 12; i++) codes.push((await call('checkout')).status)
  assert.deepEqual(codes.slice(0, 10), Array(10).fill(200))
  assert.deepEqual(codes.slice(10), [429, 429])
  assert.equal(providers.stripeCalls().length, 10, 'the provider is not called once the brake is on')
})

// ── Stripe: confirming ───────────────────────────────────────────────────────

test('a paid Stripe session unlocks the student, and the record says how', async () => {
  boot()
  const ref = await stripePaid()
  const { status, body } = await read(await call('confirm', { ref }))
  assert.equal(status, 200)
  assert.deepEqual(body, { ok: true, unlocked: true })
  const rec = stored(ADA).unlocks.learn
  assert.equal(rec.provider, 'stripe')
  assert.equal(rec.ref, ref)
  assert.equal(rec.amount, 1)
  assert.equal(rec.currency, 'USD')
  assert.ok(Number.isFinite(Date.parse(rec.at)))
  assert.equal(adminWrites().length, 1)
  assert.ok(adminWrites().every(c => c.isService), 'written with the service key, the only key that can write app_metadata')
  assert.equal((await read(await call('status'))).body.unlocked, true, 'and the next status says so')
})

test('confirming twice records once, and other things on the account are left alone', async () => {
  boot()
  const me = backend.state.users.find(u => u.id === ADA.id)
  me.app_metadata = { mentor: { focus: 'Listening', note: 'Hi', at: '2026-12-01T00:00:00Z' }, unlocks: { other: { at: '2026-01-01T00:00:00Z', provider: 'mentor' } } }
  const ref = await stripePaid()
  await call('confirm', { ref })
  const first = JSON.stringify(stored(ADA).unlocks.learn)
  assert.deepEqual((await read(await call('confirm', { ref }))).body, { ok: true, unlocked: true })
  assert.equal(adminWrites().length, 1, 'the second look finds it already done')
  assert.equal(JSON.stringify(stored(ADA).unlocks.learn), first)
  assert.equal(stored(ADA).mentor.focus, 'Listening', 'the mentor note is still there')
  assert.equal(stored(ADA).unlocks.other.provider, 'mentor', 'other unlocks are kept')
})

test('a session that was started but not paid changes nothing', async () => {
  boot()
  const { body } = await read(await call('checkout'))
  const res = await read(await call('confirm', { ref: body.ref }))
  assert.deepEqual(res.body, { ok: true, unlocked: false, pending: false, reason: 'unpaid' })
  assert.equal(adminWrites().length, 0)
  assert.deepEqual(stored(ADA), {})
})

test('a payment that is still on its way is reported as waiting, not as failed', async () => {
  boot()
  const { body } = await read(await call('checkout'))
  providers.payStripe(body.ref, { payment_status: 'unpaid' })          // the student finished; a bank payment has not arrived
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, { ok: true, unlocked: false, pending: true })
  assert.equal(adminWrites().length, 0)
  providers.payStripe(body.ref)                                        // now it has
  assert.equal((await read(await call('confirm', { ref: body.ref }))).body.unlocked, true)
})

test('someone else\'s payment cannot be claimed: a paid session belongs to the student who started it', async () => {
  boot()
  const ref = await stripePaid('tok-ada')
  const { status, body } = await read(await call('confirm', { ref }, 'tok-kofi'))
  assert.equal(status, 403)
  assert.equal(body.error, 'not_yours')
  assert.deepEqual(stored(KOFI), {})
  assert.deepEqual(stored(ADA), {}, 'and it did not unlock the owner either: they confirm for themselves')
  assert.equal((await read(await call('confirm', { ref }, 'tok-ada'))).body.unlocked, true)
})

test('a payment for less than was asked is not enough', async () => {
  boot()
  const { body } = await read(await call('checkout'))
  providers.payStripe(body.ref, { amount_total: 50 })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403)
  const other = await read(await call('checkout'))
  providers.payStripe(other.body.ref, { currency: 'eur' })
  assert.equal((await call('confirm', { ref: other.body.ref })).status, 403, 'nor in another currency')
  assert.deepEqual(stored(ADA), {})
})

test('a payment for more than was asked is fine, and a later price change does not strand an earlier payment', async () => {
  boot()
  const { body } = await read(await call('checkout'))
  providers.payStripe(body.ref, { amount_total: 300 })
  assert.equal((await read(await call('confirm', { ref: body.ref }))).body.unlocked, true)
  assert.equal(stored(ADA).unlocks.learn.amount, 3)

  boot()                                                               // $1 at checkout...
  const second = await read(await call('checkout', {}, 'tok-kofi'))
  providers.payStripe(second.body.ref)
  process.env.UNLOCK_PRICE = '5'                                       // ...and the price is raised before they come back
  assert.equal((await read(await call('confirm', { ref: second.body.ref }, 'tok-kofi'))).body.unlocked, true, 'what was asked at checkout is what counts')
})

test('references that are not real ones never reach the provider', async () => {
  boot()
  for (const ref of ['', ' ', 'abc', 'cs_a/../../v1/charges', '../../etc/passwd', 'cs_test_ab cd1234567', 'x'.repeat(300), 42, null, undefined, { a: 1 }, ['cs_test_abcdefghij']]) {
    const res = await read(await call('confirm', { ref }))
    assert.equal(res.status, 400, JSON.stringify(ref))
    assert.equal(res.body.error, 'bad_ref')
  }
  assert.equal((await call('confirm', { ref: 'cs_test_' })).status, 409, 'looks like a Paystack reference, and Paystack is not set up here')
  assert.equal(providers.calls.length, 0)
})

test('a session the provider has never heard of is "not found", and a provider outage is not a verdict', async () => {
  boot()
  assert.equal((await call('confirm', { ref: 'cs_test_doesnotexist12345' })).status, 404)
  providers.ctl.down = true
  const res = await read(await call('confirm', { ref: 'cs_test_doesnotexist12345' }))
  assert.equal(res.status, 502)
  assert.equal(adminWrites().length, 0)
})

test('if the payment is fine but recording it fails, the student is told it will work on retry, and nothing is half-written', async () => {
  boot({}, { adminWriteFails: true })
  const ref = await stripePaid()
  const res = await read(await call('confirm', { ref }))
  assert.equal(res.status, 502)
  assert.equal(res.body.error, 'upstream')
  assert.match(res.body.message, /payment went through/i)
  assert.deepEqual(stored(ADA), {})
})

// ── Paystack ─────────────────────────────────────────────────────────────────

test('the provider is the one that has a key, and PAYMENT_PROVIDER decides when both do', async () => {
  boot(PAYSTACK)
  assert.equal((await read(await call('status'))).body.provider, 'paystack')
  boot({ PAYSTACK_SECRET_KEY: PAYSTACK_KEY })
  assert.equal((await read(await call('status'))).body.provider, 'stripe', 'both set: Stripe unless told otherwise')
  boot({ PAYSTACK_SECRET_KEY: PAYSTACK_KEY, PAYMENT_PROVIDER: 'paystack' })
  assert.equal((await read(await call('status'))).body.provider, 'paystack')
  boot({ PAYMENT_PROVIDER: 'paystack' })                                // asked for, but there is no key for it
  assert.equal((await read(await call('status'))).body.provider, 'stripe')
})

test('a Paystack checkout carries the student\'s email (Paystack needs it), our own reference and the amount in kobo-style units', async () => {
  boot({ ...PAYSTACK, UNLOCK_PRICE: '500', UNLOCK_CURRENCY: 'NGN' })
  const { status, body } = await read(await call('checkout'))
  assert.equal(status, 200)
  assert.equal(body.provider, 'paystack')
  assert.match(body.ref, /^ell_[0-9a-f]{24}$/)
  assert.equal(body.url, `https://checkout.paystack.com/${body.ref}`)
  const [c] = providers.paystackCalls()
  assert.equal(c.path, '/transaction/initialize')
  assert.equal(c.bearer, PAYSTACK_KEY)
  const sent = JSON.parse(c.body)
  assert.equal(sent.email, 'ada@example.com')
  assert.equal(sent.amount, 50000)
  assert.equal(sent.currency, 'NGN')
  assert.equal(sent.reference, body.ref)
  assert.equal(sent.callback_url, 'https://learn.example.org/learn/unlock?paid=paystack')
  assert.deepEqual(sent.metadata, { user_id: ADA.id, amount: 50000, currency: 'NGN' })
  assert.ok(!JSON.stringify(body).includes(PAYSTACK_KEY))
})

test('Paystack: paid, once, for this student', async () => {
  boot(PAYSTACK)
  const ref = await paystackPaid()
  assert.deepEqual((await read(await call('confirm', { ref }))).body, { ok: true, unlocked: true })
  const rec = stored(ADA).unlocks.learn
  assert.equal(rec.provider, 'paystack')
  assert.equal(rec.ref, ref)
  assert.equal(rec.amount, 1)
  assert.equal(rec.currency, 'USD')
  assert.equal((await call('confirm', { ref })).status, 200)
  assert.equal(adminWrites().length, 1)
})

test('Paystack: not paid, still processing, someone else\'s, too little, and unknown', async () => {
  boot(PAYSTACK)
  const { body } = await read(await call('checkout'))
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, { ok: true, unlocked: false, pending: false, reason: 'unpaid' })
  providers.payPaystack(body.ref, { status: 'ongoing' })
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, { ok: true, unlocked: false, pending: true })
  providers.payPaystack(body.ref)
  assert.equal((await call('confirm', { ref: body.ref }, 'tok-kofi')).status, 403, 'a payment belongs to the student who started it')
  providers.payPaystack(body.ref, { amount: 10 })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'less than was asked')
  assert.equal((await call('confirm', { ref: 'ell_0000000000000000000000ff' })).status, 404)
  assert.deepEqual(stored(ADA), {})
  providers.payPaystack(body.ref, { amount: 100, metadata: JSON.stringify({ user_id: ADA.id, amount: 100, currency: 'USD' }) })    // metadata may arrive as text
  assert.equal((await read(await call('confirm', { ref: body.ref }))).body.unlocked, true)
})

test('a payment made with one provider can still be confirmed after switching to the other, while its key is kept', async () => {
  boot({ PAYSTACK_SECRET_KEY: PAYSTACK_KEY })                          // both keys, Stripe first
  const ref = await stripePaid()
  process.env.PAYMENT_PROVIDER = 'paystack'                            // the owner switches
  assert.equal((await read(await call('confirm', { ref }))).body.unlocked, true)
  boot({ PAYSTACK_SECRET_KEY: undefined })                             // a reference for a provider that has no key here
  assert.equal((await call('confirm', { ref: 'ell_0123456789abcdef01234567' })).status, 409)
})

// ── the webhook ──────────────────────────────────────────────────────────────

const stripeEvent = (id, type = 'checkout.session.completed') => JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: { id, object: 'checkout.session' } } })
const hookCall = (raw, headers = {}) => hook(new Request('https://app.test/api/unlock-webhook', { method: 'POST', headers, body: raw }))

test('Stripe webhook: a genuine notice for a paid session unlocks the student it names, even if they never came back', async () => {
  boot()
  const ref = await stripePaid()
  const raw = stripeEvent(ref)
  const res = await read(await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) }))
  assert.equal(res.status, 200)
  assert.equal(res.body.recorded, true)
  assert.equal(stored(ADA).unlocks.learn.ref, ref)
  assert.deepEqual(stored(KOFI), {}, 'only the student on the payment')
  const again = await read(await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) }))
  assert.equal(again.status, 200, 'a repeat delivery is fine')
  assert.equal(again.body.recorded, false)
  assert.equal(adminWrites().length, 1)
})

test('Stripe webhook: a wrong or missing signature, a stale one, or the wrong secret, grants nothing', async () => {
  boot()
  const ref = await stripePaid()
  const raw = stripeEvent(ref)
  const good = await stripeSignature(raw)
  const flipped = good.replace(/v1=(.)/, (_, c) => `v1=${c === '0' ? '1' : '0'}`)       // always a different first character (a fixed '0' was the real one 1 time in 16)
  for (const header of [undefined, '', 'garbage', flipped, await stripeSignature(raw, { secret: 'whsec_other' }), await stripeSignature(raw, { t: Math.floor(Date.now() / 1000) - 3600 }), await stripeSignature(raw + ' ')]) {
    const res = await hookCall(raw, header === undefined ? {} : { 'stripe-signature': header })
    assert.equal(res.status, 400, String(header))
  }
  assert.deepEqual(stored(ADA), {})
  assert.equal(providers.stripeCalls().filter(c => c.method === 'GET').length, 0, 'nothing is even looked up for an unsigned notice')
})

test('Stripe webhook: a signed notice is still checked with Stripe, so a notice for an unpaid session grants nothing', async () => {
  boot()
  const { body } = await read(await call('checkout'))                  // started, never paid
  const raw = stripeEvent(body.ref)
  const res = await read(await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) }))
  assert.equal(res.status, 200)
  assert.equal(res.body.recorded, false)
  assert.deepEqual(stored(ADA), {})
  const unknown = stripeEvent('cs_test_neverexisted12345')
  assert.equal((await hookCall(unknown, { 'stripe-signature': await stripeSignature(unknown) })).status, 200)
})

test('Stripe webhook: other event types are accepted and ignored; recording trouble asks Stripe to try again; a deleted account is let go', async () => {
  boot()
  const ref = await stripePaid()
  const other = stripeEvent(ref, 'customer.created')
  const r1 = await read(await hookCall(other, { 'stripe-signature': await stripeSignature(other) }))
  assert.equal(r1.status, 200)
  assert.equal(r1.body.ignored, 'customer.created')
  assert.deepEqual(stored(ADA), {})

  boot({}, { adminWriteFails: true })
  const ref2 = await stripePaid()
  const raw = stripeEvent(ref2)
  assert.equal((await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) })).status, 500)

  boot()
  const ref3 = await stripePaid()
  backend.state.users = backend.state.users.filter(u => u.id !== ADA.id)      // the account is gone
  const raw3 = stripeEvent(ref3)
  assert.equal((await hookCall(raw3, { 'stripe-signature': await stripeSignature(raw3) })).status, 200)
})

test('Stripe webhook: a payment that names something other than an account id is let go, and no account is looked up', async () => {
  boot()
  const { body } = await read(await call('checkout'))
  providers.payStripe(body.ref, { client_reference_id: '../../not-an-account' })
  const raw = stripeEvent(body.ref)
  const res = await read(await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) }))
  assert.equal(res.status, 200)
  assert.equal(res.body.recorded, false)
  assert.equal(res.body.state, 'unknown_user')
  assert.equal(backend.calls.filter(c => c.path.startsWith('/auth/v1/admin/users/')).length, 0)
  assert.deepEqual(stored(ADA), {})
})

test('Stripe webhook: not set up here means 503, and a payment from the other provider is not mistaken for it', async () => {
  boot({ STRIPE_WEBHOOK_SECRET: undefined })
  const raw = stripeEvent('cs_test_whatever1234567')
  assert.equal((await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) })).status, 503)
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await hookCall(raw, { 'stripe-signature': 't=1,v1=2' })).status, 503)
  boot()
  assert.equal((await hook(new Request('https://app.test/api/unlock-webhook', { method: 'GET' }))).status, 405)
  assert.equal((await hookCall('{}')).status, 400, 'no signature at all')
  boot(PAYSTACK)
  assert.equal((await hookCall(raw, { 'stripe-signature': await stripeSignature(raw) })).status, 503, 'a notice from a provider that is not set up here')
})

test('Paystack webhook: a genuine charge.success unlocks the student on the payment; a forged one does not', async () => {
  boot(PAYSTACK)
  const ref = await paystackPaid()
  const raw = JSON.stringify({ event: 'charge.success', data: { reference: ref } })
  const res = await read(await hookCall(raw, { 'x-paystack-signature': await paystackSignature(raw) }))
  assert.equal(res.status, 200)
  assert.equal(res.body.recorded, true)
  assert.equal(stored(ADA).unlocks.learn.provider, 'paystack')

  boot(PAYSTACK)
  const paid = await paystackPaid()
  const forged = JSON.stringify({ event: 'charge.success', data: { reference: paid } })
  for (const sig of ['', 'abc', await paystackSignature(forged, 'sk_test_someoneelseskey1'), (await paystackSignature(forged)).toUpperCase().slice(0, -1) + 'x']) {
    assert.equal((await hookCall(forged, { 'x-paystack-signature': sig })).status, 400, sig)
  }
  assert.deepEqual(stored(ADA), {})
  const unpaid = (await read(await call('checkout'))).body.ref
  const raw2 = JSON.stringify({ event: 'charge.success', data: { reference: unpaid } })
  assert.equal((await read(await hookCall(raw2, { 'x-paystack-signature': await paystackSignature(raw2) }))).body.recorded, false, 'signed, but Paystack says it was not paid')
  const ignored = JSON.stringify({ event: 'transfer.success', data: {} })
  assert.equal((await read(await hookCall(ignored, { 'x-paystack-signature': await paystackSignature(ignored) }))).body.ignored, 'transfer.success')
})

// ── Flutterwave ──────────────────────────────────────────────────────────────

test('Flutterwave is used when it is the only key or is asked for, and a key of the wrong kind is refused', async () => {
  boot(FLUTTERWAVE)
  const only = (await read(await call('status'))).body
  assert.equal(only.provider, 'flutterwave')
  assert.equal(only.test, true)
  boot({ FLUTTERWAVE_SECRET_KEY: FLUTTERWAVE_KEY })                     // Stripe has a key too: Stripe unless told otherwise
  assert.equal((await read(await call('status'))).body.provider, 'stripe')
  boot({ FLUTTERWAVE_SECRET_KEY: FLUTTERWAVE_KEY, PAYMENT_PROVIDER: 'flutterwave' })
  assert.equal((await read(await call('status'))).body.provider, 'flutterwave')
  boot({ ...FLUTTERWAVE, FLUTTERWAVE_SECRET_KEY: 'FLWSECK-livekey1234567890abcdef-X' })
  const live = (await read(await call('status'))).body
  assert.deepEqual([live.enabled, live.test], [true, false], 'a live key is not marked as a test')
  for (const wrong of ['FLWSECK_TEST7a5f3e9c2b1d', 'FLWPUBK_TEST-abcdefgh1234567890-X', 'sk_test_abcdefgh12345678', 'not-a-key']) {
    boot({ ...FLUTTERWAVE, FLUTTERWAVE_SECRET_KEY: wrong })              // the encryption key, the public key, another provider's key, a typo
    assert.equal((await read(await call('status'))).body.enabled, false, wrong)
  }
})

test('a Flutterwave checkout carries the email, a reference that names the account, and the price in whole units', async () => {
  boot({ ...FLUTTERWAVE, UNLOCK_PRICE: '500', UNLOCK_CURRENCY: 'NGN' })
  const { status, body } = await read(await call('checkout'))
  assert.equal(status, 200)
  assert.equal(body.provider, 'flutterwave')
  assert.match(body.ref, /^ellf_[0-9a-f]{32}_[0-9a-f]{16}$/)
  assert.ok(body.ref.startsWith(`ellf_${hex32(ADA)}_`), 'the reference says whose payment it is')
  assert.match(body.url, /^https:\/\/checkout\.flutterwave\.com\/v3\/hosted\/pay\/flwlnk-/)
  assert.equal(providers.flutterwaveCalls().length, 1)
  const [c] = providers.flutterwaveCalls()
  assert.deepEqual([c.method, c.path, c.bearer, c.headers['content-type']], ['POST', '/v3/payments', FLUTTERWAVE_KEY, 'application/json'])
  const sent = JSON.parse(c.body)
  assert.equal(sent.tx_ref, body.ref)
  assert.equal(sent.amount, 500, 'whole naira: Flutterwave does not count in kobo')
  assert.equal(sent.currency, 'NGN')
  assert.deepEqual(sent.customer, { email: 'ada@example.com' }, 'the email and nothing else about the student')
  assert.equal(sent.redirect_url, 'https://learn.example.org/learn/unlock', 'no query string: Flutterwave adds its own answer to the end')
  assert.deepEqual(sent.meta, { user_id: ADA.id })
  assert.ok(!JSON.stringify(body).includes(FLUTTERWAVE_KEY))
  const second = await read(await call('checkout'))
  assert.notEqual(second.body.ref, body.ref, 'every checkout has its own reference')

  boot({ ...FLUTTERWAVE, UNLOCK_PRICE: '2.5' })
  await call('checkout')
  assert.equal(JSON.parse(providers.flutterwaveCalls()[0].body).amount, 2.5, 'dollars and cents stay as written, not multiplied by 100')
})

test('Flutterwave: paid, once, for this student, whichever way Flutterwave hands our notes back', async () => {
  boot(FLUTTERWAVE)
  const ref = await flutterwavePaid()
  assert.deepEqual((await read(await call('confirm', { ref }))).body, { ok: true, unlocked: true })
  const rec = stored(ADA).unlocks.learn
  assert.deepEqual({ provider: rec.provider, ref: rec.ref, amount: rec.amount, currency: rec.currency }, { provider: 'flutterwave', ref, amount: 1, currency: 'USD' })
  assert.equal((await call('confirm', { ref })).status, 200)
  assert.equal(adminWrites().length, 1)
  const asked = providers.flutterwaveCalls().find(c => c.method === 'GET')
  assert.deepEqual([asked.path, asked.query, asked.bearer], ['/v3/transactions/verify_by_reference', `?tx_ref=${ref}`, FLUTTERWAVE_KEY])

  // the notes may come back as text, as a list of pairs, as nothing useful, or not at all: the reference itself names the student
  const notes = [
    me => JSON.stringify({ user_id: me.id }),
    me => [{ metaname: 'user_id', metavalue: me.id }, { metaname: 'extra', metavalue: 'x' }],
    () => ({}),
    () => [],
    () => undefined,
  ]
  for (const make of notes) {
    boot(FLUTTERWAVE)
    const r = (await read(await call('checkout'))).body.ref
    providers.payFlutterwave(r, { meta: make(ADA) })
    assert.equal((await read(await call('confirm', { ref: r }))).body.unlocked, true, String(make))
  }
})

test('Flutterwave: notes on a payment are never believed over the price set now, or over the reference', async () => {
  boot(FLUTTERWAVE)
  const { body } = await read(await call('checkout'))
  providers.payFlutterwave(body.ref, { meta: { user_id: KOFI.id } })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'notes that name a different student than the reference')
  providers.payFlutterwave(body.ref, { amount: 0.01, meta: { user_id: ADA.id, amount: 0.01, currency: 'USD' } })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'notes that claim a lower price than the price now')
  providers.payFlutterwave(body.ref, { amount: 1, currency: 'JPY', meta: { user_id: ADA.id, amount: 1, currency: 'JPY' } })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'notes that claim a cheaper currency')
  assert.deepEqual(stored(ADA), {})
  providers.payFlutterwave(body.ref)
  assert.equal((await read(await call('confirm', { ref: body.ref }))).body.unlocked, true)

  boot(FLUTTERWAVE)                                                     // a payment of more than the price is fine; one made before the price went up is not enough
  const first = (await read(await call('checkout'))).body.ref
  providers.payFlutterwave(first, { amount: 3 })
  assert.equal((await read(await call('confirm', { ref: first }))).body.unlocked, true)
  assert.equal(stored(ADA).unlocks.learn.amount, 3)
  boot(FLUTTERWAVE)
  const second = (await read(await call('checkout'))).body.ref
  providers.payFlutterwave(second)
  process.env.UNLOCK_PRICE = '5'
  assert.equal((await call('confirm', { ref: second })).status, 403)
})

test('Flutterwave: not tried yet, failed, still processing, too little, another currency, someone else\'s', async () => {
  boot(FLUTTERWAVE)
  const { body } = await read(await call('checkout'))
  const unpaid = { ok: true, unlocked: false, pending: false, reason: 'unpaid' }
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, unpaid, 'a payment page nobody has tried yet is a payment that has not happened')
  providers.payFlutterwave(body.ref, { status: 'failed' })
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, unpaid)
  providers.payFlutterwave(body.ref, { status: 'pending' })
  assert.deepEqual((await read(await call('confirm', { ref: body.ref }))).body, { ok: true, unlocked: false, pending: true })
  providers.payFlutterwave(body.ref, { amount: 0.5 })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'less than was asked')
  providers.payFlutterwave(body.ref, { currency: 'NGN' })
  assert.equal((await call('confirm', { ref: body.ref })).status, 403, 'another currency')
  assert.deepEqual(stored(ADA), {})

  providers.payFlutterwave(body.ref)
  const before = providers.flutterwaveCalls().length
  assert.equal((await call('confirm', { ref: body.ref }, 'tok-kofi')).status, 403, 'a payment belongs to the student who started it')
  assert.equal(providers.flutterwaveCalls().length, before, 'and that is known from the reference alone, without asking Flutterwave')
  assert.equal((await read(await call('confirm', { ref: body.ref }))).body.unlocked, true)
})

test('Flutterwave: a reference we did not make never reaches Flutterwave, and a made-up one for yourself is just "not paid"', async () => {
  boot(FLUTTERWAVE)
  for (const ref of ['ellf_', 'ellf_xyz', `ellf_${hex32(ADA)}`, `ELLF_${hex32(ADA)}_0123456789abcdef`, `ellf_${hex32(ADA)}_0123456789abcdeg`, `ellf_${hex32(ADA)}_0123456789abcdef0`, `ellf_${hex32(ADA)}_../x`, `ellf_${hex32(ADA)}_0123456789abcdef?x=1`]) {
    assert.ok([400, 409].includes((await call('confirm', { ref })).status), ref)
  }
  assert.equal(providers.calls.length, 0)
  assert.deepEqual((await read(await call('confirm', { ref: `ellf_${hex32(ADA)}_0000000000000000` }))).body, { ok: true, unlocked: false, pending: false, reason: 'unpaid' })
  assert.equal((await call('confirm', { ref: `ellf_${hex32(KOFI)}_0000000000000000` })).status, 403, 'a reference that names another student')
  assert.deepEqual(stored(ADA), {})
})

test('Flutterwave: a later failed try does not hide an earlier payment, and a transaction number cannot claim someone else\'s payment', async () => {
  boot(FLUTTERWAVE)
  const ref = (await read(await call('checkout'))).body.ref
  const paid = providers.payFlutterwave(ref)
  providers.payFlutterwave(ref, { status: 'failed' })                   // a later try on the same page failed: asking by reference now finds that one
  assert.equal((await read(await call('confirm', { ref }))).body.unlocked, false)
  assert.equal((await read(await call('confirm', { ref, transactionId: String(paid.id) }))).body.unlocked, true, 'the number in the return address finds the try that was paid')

  boot(FLUTTERWAVE)
  await flutterwavePaid('tok-kofi')
  const theirs = providers.flutterwaveTries().at(-1)
  const mine = (await read(await call('checkout'))).body.ref
  const claim = await read(await call('confirm', { ref: mine, transactionId: String(theirs.id) }))
  assert.equal(claim.body.unlocked, false, 'a transaction that carries another reference is not mine')
  assert.deepEqual(stored(ADA), {})

  const seen = providers.flutterwaveCalls().length
  for (const transactionId of ['abc', '../x', '12 34', '-5', '1.5', 1.5, {}, [1], 'x'.repeat(40), '9'.repeat(19)]) await call('confirm', { ref: mine, transactionId })
  const asked = providers.flutterwaveCalls().slice(seen)
  assert.equal(asked.length, 10)
  assert.ok(asked.every(c => c.path === '/v3/transactions/verify_by_reference'), 'something that is not a number is never sent to Flutterwave')
})

test('references are told apart by how they start: Flutterwave\'s own are never mistaken for Paystack\'s', async () => {
  boot({ ...FLUTTERWAVE, PAYSTACK_SECRET_KEY: PAYSTACK_KEY, PAYMENT_PROVIDER: 'flutterwave' })      // both keys are here: a Flutterwave reference still goes to Flutterwave
  const ref = await flutterwavePaid()
  assert.equal((await read(await call('confirm', { ref }))).body.unlocked, true)
  assert.equal(providers.paystackCalls().length, 0)

  boot({ PAYSTACK_SECRET_KEY: PAYSTACK_KEY })                           // a Flutterwave reference on a site that has no Flutterwave key
  assert.equal((await call('confirm', { ref: `ellf_${hex32(ADA)}_0123456789abcdef` })).status, 409)
  assert.equal(providers.calls.length, 0)

  boot(FLUTTERWAVE)                                                     // paid with Flutterwave, then the owner switches to Stripe: the payment still counts
  const earlier = await flutterwavePaid()
  process.env.STRIPE_SECRET_KEY = STRIPE_KEY
  assert.equal((await read(await call('status'))).body.provider, 'stripe')
  assert.equal((await read(await call('confirm', { ref: earlier }))).body.unlocked, true)
})

test('Flutterwave: an outage, a refused key or too many questions is not a verdict, and a checkout that cannot start says so calmly', async () => {
  boot(FLUTTERWAVE)
  const ref = await flutterwavePaid()
  for (const status of [401, 429, 500, 503]) {
    providers.ctl.flutterwaveStatus = status
    assert.equal((await call('confirm', { ref })).status, 502, String(status))
  }
  providers.ctl.flutterwaveStatus = null
  providers.ctl.down = true
  assert.equal((await call('confirm', { ref })).status, 502)
  providers.ctl.down = false
  assert.deepEqual(stored(ADA), {})

  providers.ctl.flutterwaveStatus = 401
  const refused = await read(await call('checkout'))
  assert.equal(refused.status, 502)
  assert.equal(refused.body.error, 'provider_error')
  assert.ok(!/authori|key/i.test(refused.body.message), 'nothing from the provider reaches the student')
  providers.ctl.flutterwaveStatus = null
  providers.ctl.down = true
  assert.equal((await call('checkout')).status, 502)
})

test('a provider that needs an email address says so when the account has none, and is asked nothing', async () => {
  for (const env of [FLUTTERWAVE, PAYSTACK]) {
    boot(env)
    const bare = { ...ADA, email: undefined }
    backend = makeBackend({ tokens: { 'tok-ada': bare }, users: [bare] })
    globalThis.fetch = route(backend, providers)
    const res = await read(await call('checkout'))
    assert.equal(res.status, 400)
    assert.equal(res.body.error, 'no_email')
    assert.equal(providers.calls.length, 0)
  }
})

const flwEvent = (ref, data = {}, event = 'charge.completed') => JSON.stringify({ event, data: { id: 1, tx_ref: ref, status: 'successful', amount: 1, currency: 'USD', ...data } })
const flwHook = (raw, hash) => hookCall(raw, hash === undefined ? {} : { 'verif-hash': hash })

test('Flutterwave webhook: a notice with our secret hash for a paid payment unlocks the student it names, even if they never came back', async () => {
  boot(FLUTTERWAVE)
  const ref = await flutterwavePaid()
  const raw = flwEvent(ref, { id: providers.flutterwaveTries().at(-1).id })
  const res = await read(await flwHook(raw, FLUTTERWAVE_HASH))
  assert.equal(res.status, 200)
  assert.equal(res.body.recorded, true)
  assert.equal(stored(ADA).unlocks.learn.provider, 'flutterwave')
  assert.equal(stored(ADA).unlocks.learn.ref, ref)
  assert.deepEqual(stored(KOFI), {}, 'only the student on the payment')
  const again = await read(await flwHook(raw, FLUTTERWAVE_HASH))
  assert.equal(again.status, 200, 'a repeat delivery is fine')
  assert.equal(again.body.recorded, false)
  assert.equal(adminWrites().length, 1)

  boot(FLUTTERWAVE)                                                     // the number in the notice finds the try that was paid, even after a later failed one
  const r2 = (await read(await call('checkout'))).body.ref
  const paid = providers.payFlutterwave(r2)
  providers.payFlutterwave(r2, { status: 'failed' })
  assert.equal((await read(await flwHook(flwEvent(r2, { id: paid.id }), FLUTTERWAVE_HASH))).body.recorded, true)
})

test('Flutterwave webhook: a missing or wrong secret hash grants nothing, and nothing is looked up for it', async () => {
  boot(FLUTTERWAVE)
  const ref = await flutterwavePaid()
  const raw = flwEvent(ref)
  for (const hash of [undefined, '', 'wrong', FLUTTERWAVE_HASH + 'x', FLUTTERWAVE_HASH.slice(1), FLUTTERWAVE_HASH.toUpperCase(), `Bearer ${FLUTTERWAVE_HASH}`]) {
    assert.equal((await flwHook(raw, hash)).status, 400, String(hash))
  }
  assert.deepEqual(stored(ADA), {})
  assert.equal(providers.flutterwaveCalls().filter(c => c.method === 'GET').length, 0)
})

test('Flutterwave webhook: a genuine notice is still checked with Flutterwave, so one that claims a payment that did not happen grants nothing', async () => {
  boot(FLUTTERWAVE)
  const ref = (await read(await call('checkout'))).body.ref            // never tried
  let res = await read(await flwHook(flwEvent(ref), FLUTTERWAVE_HASH))
  assert.deepEqual([res.status, res.body.recorded, res.body.state], [200, false, 'unpaid'])
  const failed = providers.payFlutterwave(ref, { status: 'failed' })
  res = await read(await flwHook(flwEvent(ref, { id: failed.id, status: 'failed' }), FLUTTERWAVE_HASH))
  assert.deepEqual([res.status, res.body.recorded, res.body.state], [200, false, 'unpaid'])
  providers.payFlutterwave(ref, { amount: 0.5 })
  res = await read(await flwHook(flwEvent(ref, { amount: 100 }), FLUTTERWAVE_HASH))      // the notice says 100: what Flutterwave says (0.5) is what counts
  assert.deepEqual([res.status, res.body.recorded, res.body.state], [200, false, 'mismatch'])
  assert.deepEqual(stored(ADA), {})
  const other = JSON.stringify({ event: 'transfer.completed', data: {} })
  assert.equal((await read(await flwHook(other, FLUTTERWAVE_HASH))).body.ignored, 'transfer.completed')
})

test('Flutterwave webhook: not set up here means 503; recording trouble asks Flutterwave to try again; a deleted account or a stranger\'s reference is let go', async () => {
  boot({ ...FLUTTERWAVE, FLUTTERWAVE_SECRET_HASH: undefined })
  assert.equal((await flwHook(flwEvent('ellf_x'), 'anything')).status, 503, 'no secret hash is set here')
  boot({ ...FLUTTERWAVE, SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await flwHook(flwEvent('ellf_x'), FLUTTERWAVE_HASH)).status, 503)
  boot()                                                                // Stripe only
  assert.equal((await flwHook(flwEvent('ellf_x'), FLUTTERWAVE_HASH)).status, 503, 'a notice from a provider that is not set up here')

  boot(FLUTTERWAVE, { adminWriteFails: true })
  const ref = await flutterwavePaid()
  assert.equal((await flwHook(flwEvent(ref), FLUTTERWAVE_HASH)).status, 500)

  boot(FLUTTERWAVE)
  const gone = await flutterwavePaid()
  backend.state.users = backend.state.users.filter(u => u.id !== ADA.id)      // the account is gone
  assert.equal((await flwHook(flwEvent(gone), FLUTTERWAVE_HASH)).status, 200)

  boot(FLUTTERWAVE)
  const res = await read(await flwHook(flwEvent('not-a-reference'), FLUTTERWAVE_HASH))
  assert.deepEqual([res.status, res.body.recorded, res.body.state], [200, false, 'not_found'])
  assert.equal(providers.flutterwaveCalls().length, 0)
})

// ── nothing leaks ────────────────────────────────────────────────────────────

test('no answer from any action contains a secret key, and every one is marked not to be cached', async () => {
  boot({ PAYSTACK_SECRET_KEY: PAYSTACK_KEY, FLUTTERWAVE_SECRET_KEY: FLUTTERWAVE_KEY, FLUTTERWAVE_SECRET_HASH: FLUTTERWAVE_HASH })
  const answers = []
  const ref = await stripePaid()
  for (const [action, extra] of [['status'], ['checkout'], ['confirm', { ref }], ['confirm', { ref: 'cs_test_missing123456' }], ['confirm', { ref: `ellf_${hex32(ADA)}_0123456789abcdef` }], ['confirm', { ref: '!' }], ['nope']]) {
    answers.push(await call(action, extra || {}))
  }
  answers.push(await call('status', {}, null))
  for (const r of answers) {
    assert.equal(r.headers.get('cache-control'), 'no-store')
    const text = await r.text()
    for (const secret of [STRIPE_KEY, PAYSTACK_KEY, FLUTTERWAVE_KEY, FLUTTERWAVE_HASH, SERVICE, STRIPE_HOOK_SECRET]) assert.ok(!text.includes(secret), `${r.status} leaked a secret`)
  }
})
