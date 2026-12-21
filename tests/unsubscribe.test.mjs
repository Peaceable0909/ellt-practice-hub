import test from 'node:test'
import assert from 'node:assert/strict'
import { signingSecret, makeToken, checkToken, unsubscribeUrl, validUserId, validToken, confirmPage, donePage, badLinkPage, errorPage, TOKEN_LENGTH } from '../src/lib/email/unsubscribe.js'

const ID = '5f3c0c3e-0a52-4e0d-9b8e-2b5ab2f7a111'
const OTHER = '6a4d1d4f-1b63-4f1e-8c9f-3c6bc3a8b222'
const SECRET = 'a-long-secret-for-signing-links'
const ORIGIN = 'https://elltpulse.com'
const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u2190-\u21FF\u2600-\u27BF]/u

// ── the secret ───────────────────────────────────────────────────────────────

test('links are signed with EMAIL_LINK_SECRET, else the service key; short secrets are not trusted', () => {
  assert.equal(signingSecret({ EMAIL_LINK_SECRET: SECRET, SUPABASE_SERVICE_ROLE_KEY: 'service-key-secret' }), SECRET)
  assert.equal(signingSecret({ SUPABASE_SERVICE_ROLE_KEY: 'service-key-secret' }), 'service-key-secret')
  assert.equal(signingSecret({ EMAIL_LINK_SECRET: 'short', SUPABASE_SERVICE_ROLE_KEY: 'service-key-secret' }), 'service-key-secret', 'a short own secret is ignored')
  assert.equal(signingSecret({ EMAIL_LINK_SECRET: 'short' }), '')
  assert.equal(signingSecret({ SUPABASE_SERVICE_ROLE_KEY: 'tiny' }), '')
  assert.equal(signingSecret({}), ''); assert.equal(signingSecret(), '')
  assert.equal(signingSecret({ EMAIL_LINK_SECRET: `  ${SECRET}  ` }), SECRET, 'spaces around a pasted value are dropped')
})

// ── tokens ───────────────────────────────────────────────────────────────────

test('a token is short, URL-safe, repeatable, and different for every student and every secret', async () => {
  const t = await makeToken(SECRET, ID)
  assert.equal(t.length, TOKEN_LENGTH)
  assert.match(t, /^[A-Za-z0-9_-]+$/)
  assert.equal(await makeToken(SECRET, ID), t)
  assert.notEqual(await makeToken(SECRET, OTHER), t)
  assert.notEqual(await makeToken(`${SECRET}x`, ID), t)
  assert.equal(await makeToken(SECRET, ID.toUpperCase()), t, 'letter case of the id does not matter')
  assert.ok(validToken(t))
})

test('a token only opens the door for the student it was made for', async () => {
  const t = await makeToken(SECRET, ID)
  assert.equal(await checkToken(SECRET, ID, t), true)
  assert.equal(await checkToken(SECRET, OTHER, t), false, "another student's id")
  assert.equal(await checkToken('another-long-secret-value', ID, t), false, 'another secret')
  const flipped = `${t.slice(0, -1)}${t.endsWith('A') ? 'B' : 'A'}`
  assert.equal(await checkToken(SECRET, ID, flipped), false, 'one character changed')
  for (const bad of ['', 'short', t.slice(1), `${t}x`, null, undefined, 42, `${t.slice(0, 31)}!`]) assert.equal(await checkToken(SECRET, ID, bad), false, String(bad))
  assert.equal(await checkToken('', ID, t), false, 'no secret means nothing is valid')
  assert.equal(await checkToken(SECRET, 'not-an-id', t), false)
  assert.equal(await checkToken(SECRET, null, t), false)
})

test('ids and tokens are checked for shape before anything else', () => {
  assert.ok(validUserId(ID) && !validUserId('') && !validUserId(`${ID}x`) && !validUserId(null) && !validUserId('../../etc/passwd-not-an-id-1234567890'))
  assert.ok(!validToken('x'.repeat(31)) && validToken('x'.repeat(32)) && !validToken('x'.repeat(33)) && !validToken(`${'x'.repeat(31)}=`))
})

// ── the link ─────────────────────────────────────────────────────────────────

test('the link has the action, the student and the token, on the site address', async () => {
  const url = await unsubscribeUrl({ EMAIL_LINK_SECRET: SECRET }, ORIGIN, ID)
  const u = new URL(url)
  assert.equal(u.origin, ORIGIN); assert.equal(u.pathname, '/api/email')
  assert.equal(u.searchParams.get('a'), 'off'); assert.equal(u.searchParams.get('u'), ID)
  assert.equal(u.searchParams.get('t'), await makeToken(SECRET, ID))
  assert.equal([...u.searchParams.keys()].join(), 'a,u,t')
  assert.match(await unsubscribeUrl({ EMAIL_LINK_SECRET: SECRET }, ORIGIN, ID, 'on'), /[?&]a=on&/)
})

test('no link is made when it cannot be signed or would point nowhere safe', async () => {
  const env = { EMAIL_LINK_SECRET: SECRET }
  assert.equal(await unsubscribeUrl({}, ORIGIN, ID), '', 'no secret')
  assert.equal(await unsubscribeUrl(env, '', ID), '', 'no site address')
  assert.equal(await unsubscribeUrl(env, 'http://elltpulse.com', ID), '', 'only https')
  assert.equal(await unsubscribeUrl(env, 'https://evil.test/path?x=1', ID), '', 'only a plain address')
  assert.equal(await unsubscribeUrl(env, ORIGIN, 'nope'), '')
  assert.equal(await unsubscribeUrl(env, ORIGIN, ID, 'delete'), '', 'only off and on')
})

// ── the pages ────────────────────────────────────────────────────────────────

const T = 'a'.repeat(32)
const pages = () => [
  ['confirm off', confirmPage({ action: 'off', userId: ID, token: T, origin: ORIGIN })],
  ['confirm on', confirmPage({ action: 'on', userId: ID, token: T, origin: ORIGIN })],
  ['done off', donePage({ action: 'off', userId: ID, token: T, origin: ORIGIN })],
  ['done on', donePage({ action: 'on', userId: ID, token: T, origin: ORIGIN })],
  ['bad link', badLinkPage({ origin: ORIGIN })],
  ['error', errorPage({ origin: ORIGIN })],
]

test('every page is a complete, self-contained page that search engines and referrers leave alone', () => {
  for (const [label, html] of pages()) {
    assert.match(html, /^<!DOCTYPE html>/, label)
    assert.ok(html.includes('<meta name="robots" content="noindex,nofollow">'), `${label}: noindex`)
    assert.ok(html.includes('no-referrer'), `${label}: no referrer`)
    assert.ok(html.includes('name="viewport"'), `${label}: works on a phone`)
    assert.ok(!/<script|<link|<img|<iframe|https?:\/\/[^"'\s)]*\.(js|css|png|jpg|woff2?)/i.test(html), `${label}: nothing is loaded from elsewhere`)
    assert.ok(!EMOJI.test(html), `${label}: no emojis`)
    assert.ok(!/!/.test(html.replace(/<!DOCTYPE/, '')), `${label}: calm wording`)
    assert.ok(!/undefined|null|NaN/.test(html), label)
  }
})

test('the unsubscribe page asks first: the change is a button that posts, never a link that acts', () => {
  const html = confirmPage({ action: 'off', userId: ID, token: T, origin: ORIGIN })
  assert.match(html, /<h1>Unsubscribe from progress emails\?<\/h1>/)
  assert.match(html, /<form method="post" action="\/api\/email">/)
  for (const [k, v] of [['a', 'off'], ['u', ID], ['t', T]]) assert.ok(html.includes(`<input type="hidden" name="${k}" value="${v}">`), k)
  assert.ok(html.includes('>Unsubscribe</button>'))
  assert.ok(html.includes('Keep my emails') && html.includes(`href="${ORIGIN}/today"`))
  assert.ok(html.includes('Daily plan reminders are separate') && html.includes(`href="${ORIGIN}/today/plan/edit"`), 'says what stays on, and where to change it')
  assert.ok(html.includes('sign-in and password emails'))
  assert.ok(!/href="[^"]*a=off/.test(html), 'no link on the page performs the change')
})

test('turning them back on works the same way, and after unsubscribing there is an undo', () => {
  const on = confirmPage({ action: 'on', userId: ID, token: T, origin: ORIGIN })
  assert.match(on, /<h1>Turn progress emails back on\?<\/h1>/); assert.ok(on.includes('name="a" value="on"'))
  const done = donePage({ action: 'off', userId: ID, token: T, origin: ORIGIN })
  assert.match(done, /<h1>You are unsubscribed<\/h1>/)
  assert.ok(done.includes('name="a" value="on"') && done.includes('Turn progress emails back on'), 'one tap to undo')
  const back = donePage({ action: 'on', userId: ID, token: T, origin: ORIGIN })
  assert.match(back, /<h1>Progress emails are back on<\/h1>/)
  assert.ok(!back.includes('<form'), 'nothing more to do')
})

test('values put into a page are escaped, and links appear only for a plain https site address', () => {
  const evil = confirmPage({ action: 'off', userId: '"><script>alert(1)</script>', token: '"onfocus="x', origin: 'javascript:alert(1)' })
  assert.ok(!evil.includes('<script>alert') && !evil.includes('"onfocus="x"') && !evil.includes('javascript:'))
  const none = confirmPage({ action: 'off', userId: ID, token: T })
  assert.ok(!/<a href/.test(none), 'no site address, no links')
  assert.ok(none.includes('Edit my plan'), 'the words stay')
  assert.ok(!badLinkPage().includes('<a href') && !errorPage().includes('<a href'))
})

test('a bad link says it does not work and nothing else', () => {
  const html = badLinkPage({ origin: ORIGIN })
  assert.match(html, /<h1>This link does not work<\/h1>/)
  assert.ok(!/token|signature|secret|expired at|invalid user/i.test(html), 'no hint about how links are checked')
  assert.ok(!html.includes('<form'))
})
