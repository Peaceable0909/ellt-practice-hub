// Stage D of the security work (docs/SECURITY.md, "API requests"): what every handler in api/ does before it looks at a request's words.
//   1. a body is read only up to a limit, whatever is sent (and never before the caller has signed in, where a sign-in is needed);
//   2. a request made by a page of another website is refused, for the handlers a browser calls;
//   3. the two daily jobs do not put error text in their answer;
//   4. the AI feedback handler has a short-term brake as well as a daily one.
// The pieces themselves are tested in requestGuard.test.mjs; this file goes through the real handlers, one by one.
import test, { afterEach, beforeEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import account from '../api/account.js'
import admin from '../api/admin.js'
import chat from '../api/chat.js'
import email from '../api/email.js'
import feedback from '../api/feedback.js'
import league from '../api/league.js'
import library from '../api/library.js'
import mentor from '../api/mentor.js'
import sendLifecycle from '../api/send-lifecycle.js'
import sendReminder from '../api/send-reminder.js'
import unlock from '../api/unlock.js'
import unlockWebhook from '../api/unlock-webhook.js'
import visit from '../api/visit.js'

const root = new URL('../', import.meta.url)
const text = p => readFileSync(new URL(p, root), 'utf8')
const code = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')

// ── a stand-in for the sign-in service, and the settings every handler reads ──────────────────────────────────────
const SB = 'https://sb.test'
const USERS = Object.fromEntries(['ada', 'f1', 'f2', 'f3', 'f4', 'f5'].map(n => [`tok-${n}`, { id: `u-${n}`, email: `${n}@example.com`, email_confirmed_at: '2026-01-01T00:00:00Z' }]))
const SETTINGS = {
  VITE_SUPABASE_URL: SB, VITE_SUPABASE_ANON_KEY: 'anon-key', SUPABASE_SERVICE_ROLE_KEY: undefined, GEMINI_API_KEY: 'gemini-test-key', FEEDBACK_DAILY_LIMIT: undefined,
  SITE_URL: 'https://app.test', ADMIN_EMAILS: undefined, MENTOR_EMAILS: undefined, VISITS: undefined, CRON_SECRET: undefined, APPS_SCRIPT_URL: undefined,
  APPS_SCRIPT_SECRET: undefined, EMAIL_LINK_SECRET: undefined, LIFECYCLE_EMAILS: undefined, UNLOCK_ENABLED: undefined,
}
let saved, realFetch, calls

function setup(over = {}) {
  for (const k of Object.keys({ ...SETTINGS, ...over })) if (!(k in saved)) saved[k] = process.env[k]
  for (const [k, v] of Object.entries({ ...SETTINGS, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
beforeEach(() => {
  saved = {}; calls = []; realFetch = globalThis.fetch
  globalThis.fetch = async (input, init = {}) => {
    const url = String(input?.url ?? input)
    calls.push(url)
    if (url === `${SB}/auth/v1/user`) {
      const token = String(new Headers(init.headers).get('authorization') || '').replace(/^Bearer\s+/i, '')
      return USERS[token] ? Response.json(USERS[token]) : new Response('{}', { status: 401 })
    }
    return new Response('{}', { status: 404 })
  }
  setup()
})
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  mock.restoreAll()
})

const ask = (handler, path, { body = '{"action":"nope"}', token = 'tok-ada', headers = {}, method = 'POST' } = {}) => handler(new Request(`https://app.test${path}`, {
  method, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers }, ...(method === 'GET' ? {} : { body }),
}))
const read = async res => { const t = await res.text(); let json = null; try { json = JSON.parse(t) } catch { /* not JSON */ } return { status: res.status, json, text: t, headers: res.headers } }

/** A body that never ends (1 KiB of "x" per chunk) that counts how often it was asked and whether the reader gave up on it. */
function endless() {
  const state = { pulled: 0, cancelled: false }
  const body = new ReadableStream({ pull(c) { state.pulled++; c.enqueue(new Uint8Array(1024).fill(120)) }, cancel() { state.cancelled = true } })
  return { state, body }
}
const askEndless = (handler, path, { token = 'tok-ada', headers = {} } = {}) => {
  const { state, body } = endless()
  const res = handler(new Request(`https://app.test${path}`, {
    method: 'POST', duplex: 'half', body, headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  }))
  return { state, res }
}

// What each handler reads, and the most it reads. The numbers are written out here on purpose: raising one should be a decision.
const SIZED = [
  { name: 'account', handler: account, path: '/api/account', cap: 2048, status: 413, error: 'too_big' },
  { name: 'admin', handler: admin, path: '/api/admin', cap: 64 * 1024, status: 413, error: 'too_big' },
  { name: 'mentor', handler: mentor, path: '/api/mentor', cap: 64 * 1024, status: 413, error: 'too_big' },
  { name: 'unlock', handler: unlock, path: '/api/unlock', cap: 8 * 1024, status: 413, error: 'too_big' },
  { name: 'library', handler: library, path: '/api/library', cap: 256 * 1024, status: 413, error: 'too_big' },
  { name: 'email (JSON)', handler: email, path: '/api/email', cap: 2048, status: 413, error: 'too_big' },
  { name: 'chat', handler: chat, path: '/api/chat', cap: 4096, status: 400, error: 'bad_request' },      // the answer it always gave for a body that is too big
  { name: 'league', handler: league, path: '/api/league', cap: 4096, status: 400, error: 'bad_request' },
]
const big = cap => JSON.stringify({ action: 'nope', pad: 'x'.repeat(cap) })

// ── 1. a body is read up to a limit, and no more ────────────────────────────────────────────────────────

for (const h of SIZED) {
  test(`${h.name}: a body over ${h.cap} bytes is refused (${h.status} ${h.error}), a small one is not`, async () => {
    const tooBig = await read(await ask(h.handler, h.path, { body: big(h.cap) }))
    assert.equal(tooBig.status, h.status, tooBig.text)
    assert.equal(tooBig.json?.error, h.error)
    assert.equal(tooBig.json?.ok, false)
    assert.equal(tooBig.headers.get('cache-control'), 'no-store')
    if (h.status === 413) {
      const small = await read(await ask(h.handler, h.path))
      assert.notEqual(small.status, 413, 'an ordinary request gets through to the handler\'s own answer')
      assert.notEqual(small.json?.error, 'too_big')
    }
  })

  test(`${h.name}: a body that says it is too big, or never ends, is refused without being read to the end`, async () => {
    const declared = await read(await ask(h.handler, h.path, { headers: { 'content-length': String(h.cap + 1) } }))
    assert.equal(declared.status, h.status, declared.text)
    assert.equal(declared.json?.error, h.error)

    const { state, res } = askEndless(h.handler, h.path)
    const endlessAnswer = await read(await res)
    assert.equal(endlessAnswer.status, h.status, endlessAnswer.text)
    assert.equal(state.cancelled, true, 'the sender was told to stop')
    assert.ok(state.pulled * 1024 <= h.cap + 32 * 1024, `about ${h.cap / 1024} KiB were taken, not an endless number of chunks (${state.pulled})`)
  })
}

for (const h of SIZED.filter(h => ['account', 'admin', 'mentor', 'unlock', 'library'].includes(h.name))) {
  test(`${h.name}: someone who is not signed in gets "please sign in" and no body is read`, async () => {
    const { state, res } = askEndless(h.handler, h.path, { token: null })
    const answer = await read(await res)
    assert.equal(answer.status, 401, answer.text)
    assert.ok(state.pulled <= 2, `the body was left alone (${state.pulled} chunks)`)
    assert.equal((await read(await ask(h.handler, h.path, { body: big(h.cap), token: 'tok-unknown' }))).status, 401, 'a made-up token is no better')
  })
}

test('visit: the public counter reads at most 2 KiB and answers quietly, as before', async () => {
  setup({ SUPABASE_SERVICE_ROLE_KEY: 'service-key' })
  const tooBig = await ask(visit, '/api/visit', { body: JSON.stringify({ p: '/today', pad: 'x'.repeat(2048) }), token: null })
  assert.deepEqual([tooBig.status, tooBig.headers.get('x-visits')], [204, 'bad'])
  const { state, res } = askEndless(visit, '/api/visit', { token: null })
  const endlessAnswer = await res
  assert.deepEqual([endlessAnswer.status, endlessAnswer.headers.get('x-visits')], [204, 'bad'])
  assert.equal(state.cancelled, true)
  assert.ok(state.pulled <= 6, `about 2 KiB were taken (${state.pulled})`)
})

test('the payment provider\'s webhook reads at most 1 MiB, exactly as sent, and answers before anything is checked', async () => {
  setup({ SUPABASE_SERVICE_ROLE_KEY: 'service-key' })
  const declared = await read(await ask(unlockWebhook, '/api/unlock-webhook', { token: null, headers: { 'content-length': String(1024 * 1024 + 1) } }))
  assert.deepEqual([declared.status, declared.json], [413, { ok: false, error: 'too_big' }])
  const { state, res } = askEndless(unlockWebhook, '/api/unlock-webhook', { token: null })
  const endlessAnswer = await read(await res)
  assert.equal(endlessAnswer.status, 413)
  assert.equal(state.cancelled, true)
  assert.ok(state.pulled <= 1024 + 32, `about 1 MiB were taken (${state.pulled} KiB)`)
  const small = await read(await ask(unlockWebhook, '/api/unlock-webhook', { token: null, body: '{"type":"x"}' }))
  assert.notEqual(small.status, 413, 'an ordinary event gets to the signature check')
})

test('the email page\'s own form still answers 413 when it is too big, and is read up to 2,000 bytes only', async () => {
  const form = { 'content-type': 'application/x-www-form-urlencoded' }
  const tooBig = await ask(email, '/api/email', { token: null, headers: form, body: `a=off&u=x&t=${'y'.repeat(2000)}` })
  assert.equal(tooBig.status, 413)
  assert.match(await tooBig.text(), /<html/i, 'the same friendly page as before')
  const { state, res } = askEndless(email, '/api/email', { token: null, headers: form })
  assert.equal((await res).status, 413)
  assert.equal(state.cancelled, true)
})

// ── 2. a page of another website cannot call the handlers a browser calls ─────────────────────────────────────

const BROWSER = [
  { name: 'account', handler: account, path: '/api/account' },
  { name: 'admin', handler: admin, path: '/api/admin' },
  { name: 'mentor', handler: mentor, path: '/api/mentor' },
  { name: 'unlock', handler: unlock, path: '/api/unlock' },
  { name: 'library (changing it)', handler: library, path: '/api/library' },
  { name: 'email (welcome)', handler: email, path: '/api/email' },
  { name: 'chat', handler: chat, path: '/api/chat' },
  { name: 'league', handler: league, path: '/api/league' },
]

for (const h of BROWSER) {
  test(`${h.name}: a request from another website is refused before the sign-in service is even asked`, async () => {
    for (const headers of [{ 'sec-fetch-site': 'cross-site' }, { 'sec-fetch-site': 'same-site' }, { origin: 'https://evil.example' }, { origin: 'null' }]) {
      calls.length = 0
      const answer = await read(await ask(h.handler, h.path, { headers }))
      assert.equal(answer.status, 403, JSON.stringify(headers))
      assert.equal(answer.json?.error, 'cross_site')
      assert.match(answer.json?.message, /site itself/)
      assert.equal(answer.headers.get('cache-control'), 'no-store')
      assert.deepEqual(calls, [], 'nothing was looked up, nothing was read')
    }
  })

  test(`${h.name}: the site's own pages, and callers that are not web pages, are let through`, async () => {
    for (const headers of [{ 'sec-fetch-site': 'same-origin' }, { 'sec-fetch-site': 'none' }, { origin: 'https://app.test' }, { origin: 'https://app.test', 'sec-fetch-site': 'same-origin' }, {}]) {
      const answer = await read(await ask(h.handler, h.path, { headers }))
      assert.notEqual(answer.json?.error, 'cross_site', JSON.stringify(headers))   // (an ordinary student may still get "forbidden" from the admin and mentor areas)
      assert.ok(answer.status > 0 && answer.json !== null, 'it got as far as the handler\'s own answer')
    }
  })
}

test('SITE_URL names another address that counts as the site (a staging copy, for one)', async () => {
  setup({ SITE_URL: 'https://staging.example.org' })
  assert.notEqual((await ask(account, '/api/account', { headers: { origin: 'https://staging.example.org' } })).status, 403)
  assert.equal((await ask(account, '/api/account', { headers: { origin: 'https://evil.example' } })).status, 403)
})

test('feedback: the AI proxy refuses another website too, before it checks anything', async () => {
  const answer = await read(await ask(feedback, '/api/feedback', { headers: { 'sec-fetch-site': 'cross-site' } }))
  assert.equal(answer.status, 403)
  assert.equal(answer.json.error, 'cross_site')
  assert.match(answer.json.content[0].text, /site itself/)
  assert.deepEqual(calls, [])
})

test('visit: the counter does not count visits sent by another website, and says so quietly', async () => {
  setup({ SUPABASE_SERVICE_ROLE_KEY: 'service-key' })
  const foreign = await ask(visit, '/api/visit', { token: null, headers: { 'sec-fetch-site': 'cross-site' }, body: JSON.stringify({ p: '/today' }) })
  assert.deepEqual([foreign.status, foreign.headers.get('x-visits')], [204, 'cross-site'])
  assert.deepEqual(calls, [], 'nothing was sent to the database')
  const own = await ask(visit, '/api/visit', { token: null, headers: { 'sec-fetch-site': 'same-origin' }, body: JSON.stringify({ p: '/today' }) })
  assert.notEqual(own.headers.get('x-visits'), 'cross-site')
})

test('what has its own password is not held back by where it comes from: the unsubscribe form, the webhook, the daily jobs, reading the library', async () => {
  const foreign = { 'sec-fetch-site': 'cross-site', origin: 'https://evil.example' }
  setup({ SUPABASE_SERVICE_ROLE_KEY: 'service-key' })
  // The form on the unsubscribe page and the one-click unsubscribe of mail programs: the signed link is what allows it
  const form = await ask(email, '/api/email', { token: null, headers: { ...foreign, 'content-type': 'application/x-www-form-urlencoded' }, body: 'a=off&u=x&t=y' })
  assert.notEqual(form.status, 403)
  // A payment provider's server
  assert.notEqual((await ask(unlockWebhook, '/api/unlock-webhook', { token: null, headers: foreign, body: '{}' })).status, 403)
  // The two daily jobs: they answer to their own secret
  assert.equal((await ask(sendReminder, '/api/send-reminder', { token: null, headers: foreign, method: 'GET' })).status, 500, 'CRON_SECRET is not set here, and that is what it says')
  assert.notEqual((await ask(sendLifecycle, '/api/send-lifecycle', { token: null, headers: foreign, method: 'GET' })).status, 403)
  // Reading the public library is not a change
  assert.notEqual((await ask(library, '/api/library', { token: null, headers: foreign, method: 'GET' })).status, 403)
})

// ── 3. the daily jobs keep error text out of their answers ────────────────────────────────────────────

test('when a daily job breaks unexpectedly, the answer says only "server_error" and the details go to the log', async () => {
  const secret = 'cron-secret-for-tests'
  setup({ CRON_SECRET: secret, APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'script-secret', SUPABASE_SERVICE_ROLE_KEY: 'service-key', EMAIL_LINK_SECRET: 'link-secret-for-tests-0123456789' })
  globalThis.fetch = async () => { throw new Error('connect failed at https://sb.test with SECRET-DETAIL') }
  for (const [name, handler, path] of [['send-reminder', sendReminder, '/api/send-reminder'], ['send-lifecycle', sendLifecycle, '/api/send-lifecycle']]) {
    const log = mock.method(console, 'error', () => {})
    const answer = await read(await ask(handler, path, { token: secret, method: 'GET' }))
    assert.equal(answer.status, 500, `${name}: ${answer.text}`)
    assert.deepEqual(answer.json, { error: 'server_error' })
    assert.ok(!/SECRET-DETAIL|connect failed|sb\.test/.test(answer.text), `${name}: no error text in the answer`)
    assert.equal(log.mock.callCount(), 1, `${name}: the reason was logged`)
    assert.match(String(log.mock.calls[0].arguments.join(' ')), new RegExp(`${name}.*SECRET-DETAIL`), `${name}: with the detail, for the person who reads the log`)
    log.mock.restore()
  }
})

// ── 4. the AI feedback handler: a short-term brake, a daily one, and a size limit ──────────────────────────────

test('feedback: more than 8 requests in a minute from one student are slowed down, with a time to wait', async () => {
  const codes = []
  let last
  for (let i = 0; i < 9; i++) { last = await read(await ask(feedback, '/api/feedback', { token: 'tok-f1', body: '{}' })); codes.push(last.status) }
  assert.deepEqual(codes, [400, 400, 400, 400, 400, 400, 400, 400, 429], 'eight reached the handler\'s own checks (nothing to grade), the ninth was slowed down')
  assert.equal(last.json.error, 'slow_down')
  assert.ok(Number(last.headers.get('retry-after')) >= 1 && Number(last.headers.get('retry-after')) <= 60)
  assert.equal(last.headers.get('cache-control'), 'no-store')
  const other = await read(await ask(feedback, '/api/feedback', { token: 'tok-f2', body: '{}' }))
  assert.equal(other.status, 400, 'another student is not held up')
})

test('feedback: the daily limit still holds, and is the one that answers once it is reached', async () => {
  setup({ FEEDBACK_DAILY_LIMIT: '2' })
  const codes = []
  let last
  for (let i = 0; i < 3; i++) { last = await read(await ask(feedback, '/api/feedback', { token: 'tok-f3', body: '{}' })); codes.push(last.status) }
  assert.deepEqual(codes, [400, 400, 429])
  assert.equal(last.json.error, 'rate_limited')
})

test('feedback: the request is read up to what its own limits allow (3 images of 5,000,000 letters and a 12,000-character prompt), and no more', async () => {
  const over = 3 * 5_000_000 + 12_000 * 4 + 64 * 1024 + 1
  const declared = await read(await ask(feedback, '/api/feedback', { token: 'tok-f4', headers: { 'content-length': String(over) } }))
  assert.equal(declared.status, 413)
  assert.equal(declared.json.error, 'too_big')
  assert.match(declared.json.content[0].text, /too big/)
  const unsigned = await read(await ask(feedback, '/api/feedback', { token: null, headers: { 'content-length': String(over) } }))
  assert.equal(unsigned.status, 401, 'signing in comes first')
  const { state, res } = askEndless(feedback, '/api/feedback', { token: 'tok-f5' })
  const endlessAnswer = await read(await res)
  assert.equal(endlessAnswer.status, 413)
  assert.equal(state.cancelled, true)
  assert.ok(state.pulled * 1024 <= over + 32 * 1024, 'it stopped reading at the limit')
}, { timeout: 60_000 })

// ── the rules, written so that the next handler cannot forget them ────────────────────────────────────────

const HANDLERS = readdirSync(new URL('api/', root)).filter(f => f.endsWith('.js')).sort()
// Handlers that a browser page does not call, each with the reason it is not given the "another website" check
const NOT_FOR_BROWSER_PAGES = {
  'admin-jobs.js': 'the ten-minute job: answers to CRON_SECRET, reads no body',
  'send-lifecycle.js': 'a daily job: answers to CRON_SECRET, reads no body',
  'send-reminder.js': 'a daily job: answers to CRON_SECRET, reads no body',
  'unlock-webhook.js': 'the payment provider\'s server: answers to the signature on what it sends',
}

test('no handler reads a whole body with req.json() or req.text(): the bounded reader is the only way in', () => {
  assert.ok(HANDLERS.length >= 14, `${HANDLERS.length} handlers found`)
  for (const file of HANDLERS) {
    const src = code(text(`api/${file}`))
    assert.ok(!/\breq\.(json|text|formData|arrayBuffer|blob)\s*\(/.test(src), `${file} reads a body without a limit`)
    assert.ok(!/\brequest\.(json|text|formData|arrayBuffer|blob)\s*\(/.test(src), `${file} reads a body without a limit`)
  }
})

test('every handler that a browser page calls refuses another website, and the others say why they do not', () => {
  for (const file of HANDLERS) {
    const src = code(text(`api/${file}`))
    const guarded = /\bcrossSite\(/.test(src)
    if (NOT_FOR_BROWSER_PAGES[file]) assert.ok(!guarded, `${file}: ${NOT_FOR_BROWSER_PAGES[file]} (so it needs no check, and should not have one)`)
    else assert.ok(guarded, `${file} does not call crossSite(): guard it, or add it to NOT_FOR_BROWSER_PAGES with the reason`)
  }
  for (const file of Object.keys(NOT_FOR_BROWSER_PAGES)) assert.ok(HANDLERS.includes(file), `${file} is listed but does not exist`)
})

test('every handler that reads a body imports the reader from one place, src/lib/requestGuard.js', () => {
  for (const file of HANDLERS) {
    const src = code(text(`api/${file}`))
    if (/\b(readJson|readText)\(/.test(src)) assert.match(src, /from '\.\.\/src\/lib\/requestGuard\.js'/, file)
  }
  const reading = HANDLERS.filter(f => /\b(readJson|readText)\(/.test(code(text(`api/${f}`))))
  assert.deepEqual(reading, ['account.js', 'admin.js', 'chat.js', 'email.js', 'feedback.js', 'league.js', 'library.js', 'mentor.js', 'unlock-webhook.js', 'unlock.js', 'visit.js'])
})

test('docs/SECURITY.md lists each limit, the list of handlers that are not for browser pages, and what the tests were run against', () => {
  const doc = text('docs/SECURITY.md')
  for (const word of ['src/lib/requestGuard.js', 'src/lib/rateLimit.js', 'Sec-Fetch-Site', 'Origin', '413', 'cross_site', 'server_error', 'safeHref', 'NOT_FOR_BROWSER_PAGES', 'Retry-After', 'FEEDBACK_DAILY_LIMIT', 'per running copy']) {
    assert.ok(doc.includes(word), `docs/SECURITY.md should mention ${word}`)
  }
  const size = bytes => (bytes >= 1024 * 1024 ? `${bytes / 1024 / 1024} MiB` : `${bytes / 1024} KiB`)
  for (const h of SIZED) assert.ok(doc.includes(size(h.cap)), `docs/SECURITY.md should list ${size(h.cap)} for ${h.name}`)
  assert.ok(doc.includes('1 MiB'), 'the payment webhook\'s limit')
  for (const file of Object.keys(NOT_FOR_BROWSER_PAGES)) {
    const what = { 'unlock-webhook.js': 'payment webhook', 'send-reminder.js': 'daily jobs', 'send-lifecycle.js': 'daily jobs', 'admin-jobs.js': 'daily jobs' }[file]
    assert.ok(doc.includes(what), `docs/SECURITY.md should say why ${file} is not checked`)
  }
})
