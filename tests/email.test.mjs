// api/email.js: the welcome email (sent on demand, once) and the unsubscribe page. Run against the in-memory Supabase + mail script.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/email.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { checkToken, makeToken } from '../src/lib/email/unsubscribe.js'
import { allowanceHint } from '../src/lib/mailer.js'

let counter = 100
const newId = () => `00000000-0000-4000-8000-${String(++counter).padStart(12, '0')}`   // a different student for every test, because the endpoint remembers who it looked at recently
const TODAY = new Date().toISOString().slice(0, 10)

function account(over = {}) {
  const id = over.id || newId()
  return { id, email: `${id.slice(-4)}@example.com`, email_confirmed_at: iso(1), created_at: iso(1), user_metadata: { full_name: 'Amina Yusuf' }, app_metadata: {}, ...over }
}

let backend, realFetch
const saved = {}
function boot(accounts, over = {}, data = {}) {
  const base = {
    VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz', SITE_URL: 'https://learn.example.org',
    MENTOR_EMAILS: 'coach@example.com', EMAIL_REPLY_TO: undefined, EMAIL_LINK_SECRET: undefined, LIFECYCLE_EMAILS: undefined,
  }
  for (const k of [...Object.keys(base), ...Object.keys(over)]) if (!(k in saved)) saved[k] = process.env[k]
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  const list = Array.isArray(accounts) ? accounts : [accounts]
  const tokens = Object.fromEntries(list.map(a => [`tok-${a.id}`, a]))
  backend = makeBackend({ tokens, users: list, ...data })
  globalThis.fetch = backend.fetch
  return list
}
beforeEach(() => { realFetch = globalThis.fetch; allowanceHint.forget() })
afterEach(() => { globalThis.fetch = realFetch; for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })

const post = (token, body = { action: 'welcome' }) => handler(new Request('https://app.test/api/email', {
  method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body),
}))
const asStudent = a => post(`tok-${a.id}`)
const read = async res => ({ status: res.status, body: await res.json() })
const admin = () => backend.calls.filter(c => c.path.startsWith('/auth/v1/admin/users/') && c.method === 'PUT')
const flags = a => backend.state.users.find(u => u.id === a.id).app_metadata

// ── the welcome ──────────────────────────────────────────────────────────────

test('a new student gets their welcome once, at their own address, with the right wording', async () => {
  const [a] = boot(account())
  const { status, body } = await read(await asStudent(a))
  assert.deepEqual([status, body], [200, { ok: true, sent: true }])
  assert.equal(backend.mail.length, 1)
  const m = backend.mail[0]
  assert.deepEqual(m.to, [a.email])
  assert.equal(m.subject, 'Welcome to ELLTPulse, Amina')
  assert.equal(m.name, 'ELLTPulse')
  assert.match(m.text, /^Welcome, Amina\n/)
  assert.ok(m.html.includes('href="https://learn.example.org/today"'), 'links use SITE_URL')
  assert.equal(backend.gasCalls[0].messages[0].key, `welcome:${a.id}`, 'the script is told this is the welcome for this student')
  assert.equal(flags(a).welcomed, TODAY, 'the day is remembered on the account')
  assert.equal(admin().length, 1)
})

test('asking again sends nothing more, however often the page asks', async () => {
  const [a] = boot(account())
  await asStudent(a)
  for (let i = 0; i < 3; i++) assert.deepEqual((await read(await asStudent(a))).body, { ok: true, sent: false, reason: 'already' })
  assert.equal(backend.mail.length, 1)
})

test('two tabs asking at the same moment still send one welcome', async () => {
  const [a] = boot(account())
  const [x, y] = await Promise.all([asStudent(a), asStudent(a)])
  const bodies = [(await x.json()), (await y.json())]
  assert.equal(bodies.filter(b => b.sent).length, 1)
  assert.equal(backend.mail.length, 1)
})

test('if the script has already sent this welcome (its own memory), no second email goes out and the account is marked', async () => {
  const [a] = boot(account())
  backend.keys.add(`welcome:${a.id}`)
  const { body } = await read(await asStudent(a))
  assert.equal(body.sent, true)
  assert.equal(backend.mail.length, 0)
  assert.equal(flags(a).welcomed, TODAY)
})

test('the address comes from the sign-in, never from the request', async () => {
  const [a] = boot(account())
  await post(`tok-${a.id}`, { action: 'welcome', to: 'victim@example.com', email: 'victim@example.com', name: 'Eve', userId: newId() })
  assert.deepEqual(backend.mail.map(m => m.to), [[a.email]])
})

test('only a signed-in student can ask', async () => {
  boot(account())
  for (const token of [null, '', 'nonsense', 'tok-not-a-user']) assert.equal((await post(token)).status, 401, String(token))
  assert.equal(backend.mail.length, 0)
  assert.equal(admin().length, 0)
})

test('quiet no for everyone who should not get one: nothing is sent and nothing on the account changes', async () => {
  const cases = {
    unconfirmed: account({ email_confirmed_at: null, confirmed_at: null }),
    mentor: account({ email: 'coach@example.com' }),
    not_new: account({ created_at: iso(30) }),
    opted_out: account({ app_metadata: { email_off: '2026-12-01' } }),
    already: account({ app_metadata: { welcomed: '2026-12-01' } }),
  }
  const all = boot(Object.values(cases))
  for (const [reason, a] of Object.entries(cases)) {
    assert.deepEqual((await read(await asStudent(all.find(x => x.id === a.id)))).body, { ok: true, sent: false, reason }, reason)
  }
  assert.equal(backend.mail.length, 0)
  assert.equal(admin().length, 0)
})

test('a student who has already practised is not welcomed, and the account is left alone', async () => {
  const a = account()
  boot(a, {}, { results: [{ user_id: a.id, skill: 'reading', test_id: 'R1', score: 3, total: 5, completed_at: iso(0, 1) }] })
  assert.deepEqual((await read(await asStudent(a))).body, { ok: true, sent: false, reason: 'started' })
  assert.equal(backend.mail.length, 0)
  assert.deepEqual(flags(a), {})
})

test('the switches: LIFECYCLE_EMAILS can turn the welcome off, and without mail or the service key nothing is touched', async () => {
  for (const [over, reason] of [[{ LIFECYCLE_EMAILS: 'off' }, 'off'], [{ LIFECYCLE_EMAILS: 'nudge,weekly' }, 'off'], [{ APPS_SCRIPT_URL: undefined }, 'not_configured'], [{ APPS_SCRIPT_SECRET: undefined }, 'not_configured'], [{ SUPABASE_SERVICE_ROLE_KEY: undefined }, 'not_configured']]) {
    const [a] = boot(account(), over)
    assert.deepEqual((await read(await asStudent(a))).body, { ok: true, sent: false, reason }, JSON.stringify(over))
    assert.equal(backend.mail.length, 0); assert.equal(admin().length, 0)
  }
  const [b] = boot(account(), { LIFECYCLE_EMAILS: 'welcome' })
  assert.equal((await read(await asStudent(b))).body.sent, true)
})

test('when the email cannot be sent the student is left as they were, so a later visit can try again', async () => {
  const a = account({ email: 'bounce@example.com' })
  boot(a, {}, { gasFails: ['bounce@example.com'] })
  const { status, body } = await read(await asStudent(a))
  assert.deepEqual([status, body.sent, body.reason], [200, false, 'send_failed'])
  assert.deepEqual(flags(a), {}, 'the claim was given back')
  assert.equal(admin().length, 2, 'claimed, then released')

  const q = account()
  boot(q, {}, { gasQuota: 0 })
  const out = await read(await asStudent(q))
  assert.deepEqual([out.body.sent, out.body.reason, out.body.problem], [false, 'send_failed', 'quota'])
  assert.deepEqual(flags(q), {})
})

test('if the claim cannot be saved nothing is sent: no claim, no email', async () => {
  const [a] = boot(account(), {}, { adminWriteFails: true })
  assert.deepEqual((await read(await asStudent(a))).body, { ok: true, sent: false, reason: 'busy' })
  assert.equal(backend.mail.length, 0)
})

test('welcomes wait when the mail script said the day\'s allowance is nearly used up', async () => {
  const a = account(), b = account()
  boot([a, b], {}, { gasQuota: 26 })           // after one welcome the script reports 25 left
  assert.equal((await read(await asStudent(a))).body.sent, true)
  assert.deepEqual((await read(await asStudent(b))).body, { ok: true, sent: false, reason: 'later' })
  assert.equal(backend.mail.length, 1)
})

test('a reply address is used when one is set, and offered in the email', async () => {
  const [a] = boot(account(), { EMAIL_REPLY_TO: 'help@example.org' })
  await asStudent(a)
  assert.equal(backend.mail[0].replyTo, 'help@example.org')
  assert.match(backend.mail[0].text, /Just reply to this email/)
  const [b] = boot(account())
  await asStudent(b)
  assert.equal(backend.mail[0].replyTo, undefined)
  assert.ok(!/reply to this email/i.test(backend.mail[0].text))
})

test('other kinds of request get plain answers', async () => {
  const [a] = boot(account())
  assert.equal((await post(`tok-${a.id}`, { action: 'nope' })).status, 400)
  assert.equal((await handler(new Request('https://app.test/api/email', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer tok-${a.id}` }, body: 'not json' }))).status, 400)
  const put = await handler(new Request('https://app.test/api/email', { method: 'PUT' }))
  assert.equal(put.status, 405)
  assert.match(put.headers.get('allow'), /POST/)
  delete process.env.VITE_SUPABASE_URL
  assert.equal((await post(`tok-${a.id}`)).status, 500)
})

// ── the unsubscribe link ─────────────────────────────────────────────────────

const linkFor = async (a, action = 'off', secret = SERVICE) => `https://app.test/api/email?a=${action}&u=${a.id}&t=${await makeToken(secret, a.id)}`
const open = (url, method = 'GET') => handler(new Request(url, { method }))
const press = (params, bodyOverride) => handler(new Request('https://app.test/api/email', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: bodyOverride ?? new URLSearchParams(params).toString() }))
const pressFor = async (a, action = 'off', secret = SERVICE) => press({ a: action, u: a.id, t: await makeToken(secret, a.id) })

test('opening the link only shows a page with a button, and changes nothing', async () => {
  const [a] = boot(account())
  const res = await open(await linkFor(a))
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /Unsubscribe from progress emails\?/)
  assert.ok(html.includes('<form method="post" action="/api/email">'))
  assert.equal(admin().length, 0, 'no write happened')
  assert.equal(backend.calls.length, 0, 'not even a read: a link scanner costs nothing')
  assert.deepEqual(flags(a), {})
})

test('the page is not cached, not indexed, sends no referrer and loads nothing from elsewhere', async () => {
  const [a] = boot(account())
  const res = await open(await linkFor(a))
  assert.match(res.headers.get('content-type'), /^text\/html; charset=utf-8/)
  assert.equal(res.headers.get('cache-control'), 'no-store')
  assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow')
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
  assert.match(res.headers.get('content-security-policy'), /default-src 'none'/)
  assert.match(res.headers.get('content-security-policy'), /form-action 'self'/)
  assert.equal((await open(await linkFor(a), 'HEAD')).status, 200)
})

test('pressing the button turns progress emails off for that student, and the page says so with a way back', async () => {
  const [a, b] = boot([account(), account()])
  const res = await pressFor(a)
  assert.equal(res.status, 200)
  const html = await res.text()
  assert.match(html, /You are unsubscribed/)
  assert.ok(html.includes('name="a" value="on"'), 'one tap to undo')
  assert.equal(flags(a).email_off, TODAY)
  assert.deepEqual(flags(b), {}, 'nobody else is touched')
  assert.deepEqual(admin().map(c => c.path), [`/auth/v1/admin/users/${a.id}`])
})

test('and the undo turns them back on', async () => {
  const [a] = boot(account({ app_metadata: { email_off: '2026-12-01', mentor: { focus: 'Writing' } } }))
  const res = await pressFor(a, 'on')
  assert.match(await res.text(), /Progress emails are back on/)
  assert.equal('email_off' in flags(a), false)
  assert.deepEqual(flags(a).mentor, { focus: 'Writing' }, 'the mentor note and other settings stay')
})

test('doing it twice is fine', async () => {
  const [a] = boot(account())
  assert.equal((await pressFor(a)).status, 200)
  assert.equal((await pressFor(a)).status, 200)
  assert.equal(flags(a).email_off, TODAY)
})

test('a link that is altered, made for someone else, or for another action does nothing', async () => {
  const [a, b] = boot([account(), account()])
  const good = await makeToken(SERVICE, a.id)
  const bad = [
    `a=off&u=${a.id}&t=${good.slice(0, -1)}${good.endsWith('A') ? 'B' : 'A'}`,
    `a=off&u=${b.id}&t=${good}`,                        // a's token on b's account
    `a=off&u=${a.id}`, `a=off&t=${good}`, `u=${a.id}&t=${good}`, '',
    `a=delete&u=${a.id}&t=${good}`,
    `a=off&u=${a.id}&t=${'x'.repeat(32)}`,
    `a=off&u=../../x&t=${good}`,
  ]
  for (const q of bad) {
    const get = await open(`https://app.test/api/email?${q}`)
    assert.equal(get.status, 400, `GET ${q}`)
    assert.match(await get.text(), /This link does not work/)
    const form = await press(null, q)
    assert.equal(form.status, 400, `POST ${q}`)
  }
  assert.equal(admin().length, 0)
  assert.deepEqual([flags(a), flags(b)], [{}, {}])
})

test('a link signed with the wrong secret does not work, and links survive a change of service key when EMAIL_LINK_SECRET is set', async () => {
  const [a] = boot(account(), { EMAIL_LINK_SECRET: 'my-own-long-link-secret' })
  assert.equal((await open(await linkFor(a, 'off', SERVICE))).status, 400, 'the service key no longer signs links once EMAIL_LINK_SECRET is set')
  assert.equal((await open(await linkFor(a, 'off', 'my-own-long-link-secret'))).status, 200)
  const [b] = boot(account(), { EMAIL_LINK_SECRET: 'my-own-long-link-secret', SUPABASE_SERVICE_ROLE_KEY: 'a-brand-new-service-key-value' })
  assert.equal((await open(await linkFor(b, 'off', 'my-own-long-link-secret'))).status, 200, 'rotating the key does not break old emails')
})

test('with no secret at all no link is valid', async () => {
  const [a] = boot(account(), { SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await open(await linkFor(a))).status, 400)
})

test('failures to save are shown plainly, and the same link can be tried again', async () => {
  const [a] = boot(account(), {}, { adminWriteFails: true })
  const res = await pressFor(a)
  assert.equal(res.status, 502)
  assert.match(await res.text(), /Something went wrong/)
  const gone = boot(account())[0]
  const missing = await press({ a: 'off', u: '00000000-0000-4000-8000-999999999999', t: await makeToken(SERVICE, '00000000-0000-4000-8000-999999999999') })
  assert.equal(missing.status, 404, 'an account that no longer exists')
  assert.deepEqual(flags(gone), {})
  delete process.env.SUPABASE_SERVICE_ROLE_KEY
  process.env.EMAIL_LINK_SECRET = 'my-own-long-link-secret'
  const noKey = await press({ a: 'off', u: gone.id, t: await makeToken('my-own-long-link-secret', gone.id) })
  assert.equal(noKey.status, 503, 'the link is fine but the server cannot save')
})

test('an enormous form is turned away before anything is read from it', async () => {
  boot(account())
  const res = await press(null, `a=off&u=x&t=${'y'.repeat(5000)}`)
  assert.equal(res.status, 413)
})

test('the link inside the welcome email really works, end to end', async () => {
  const [a] = boot(account())
  await asStudent(a)
  const html = backend.mail[0].html
  const href = /href="([^"]*\/api\/email\?[^"]*)"/.exec(html)[1].replace(/&amp;/g, '&')
  const u = new URL(href)
  assert.equal(u.origin, 'https://learn.example.org')
  assert.equal(await checkToken(SERVICE, u.searchParams.get('u'), u.searchParams.get('t')), true)
  assert.equal(u.searchParams.get('u'), a.id)
  const page = await open(href.replace('https://learn.example.org', 'https://app.test'))
  assert.equal(page.status, 200)
  const pressed = await press({ a: u.searchParams.get('a'), u: u.searchParams.get('u'), t: u.searchParams.get('t') })
  assert.match(await pressed.text(), /You are unsubscribed/)
  assert.equal(flags(a).email_off, TODAY)
  assert.ok(backend.mail[0].text.includes(href), 'the plain-text version carries the same link')
})

test('someone who unsubscribed is not welcomed afterwards', async () => {
  const [a] = boot(account({ app_metadata: { email_off: '2026-12-15' } }))
  assert.equal((await read(await asStudent(a))).body.reason, 'opted_out')
})
