// api/send-lifecycle.js: the morning job for come-back notes and Monday summaries, run against the in-memory Supabase + mail script.
// The clock is fixed to Monday 21 December 2026, 06:30 UTC.
import test, { beforeEach, afterEach, mock } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/send-lifecycle.js'
import { makeBackend, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { checkToken } from '../src/lib/email/unsubscribe.js'
import { allowanceHint } from '../src/lib/mailer.js'

const MON = Date.UTC(2026, 11, 21, 6, 30)
const DAY = 86400000
const at = (daysAgo, hour = 12) => new Date(Date.UTC(2026, 11, 21 - daysAgo, hour)).toISOString()
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`

const P3 = id(1), P7 = id(2), P14 = id(3), NEVER3 = id(4), STEADY = id(5), QUIET = id(6), UNSUB = id(7), UNCONF = id(8), COACH = id(9), REMINDED = id(10), PLANOFF = id(11)
const acct = (uid, over = {}) => ({ id: uid, email: `s${uid.slice(-2)}@example.com`, email_confirmed_at: at(90), created_at: at(60), user_metadata: { full_name: `Student ${uid.slice(-2)}` }, app_metadata: {}, ...over })
const users = [
  acct(P3, { user_metadata: { full_name: 'Amina Yusuf' } }), acct(P7), acct(P14), acct(NEVER3, { created_at: at(3) }), acct(STEADY), acct(QUIET),
  acct(UNSUB, { app_metadata: { email_off: '2026-12-01' } }), acct(UNCONF, { email_confirmed_at: null }), acct(COACH, { email: 'coach@example.com' }),
  acct(REMINDED), acct(PLANOFF),
]
const row = (uid, daysAgo, test_id = `T${daysAgo}`, over = {}) => ({ user_id: uid, skill: 'reading', test_id, score: 6, total: 10, completed_at: at(daysAgo), ...over })
const results = [
  row(P3, 3), row(P3, 9), row(P7, 7), row(P14, 14), row(STEADY, 1, 'A'), row(STEADY, 2, 'B'), row(STEADY, 2, 'C', { skill: 'listening' }),
  ...[UNSUB, UNCONF, COACH, REMINDED, PLANOFF].map(u => row(u, 3)),
]
const day = n => at(n).slice(0, 10)
const schedules = [
  { user_id: REMINDED, user_email: acct(REMINDED).email, period: '1_month', start_date: day(5), email_reminders: true, completed_sessions: {} },
  { user_id: PLANOFF, user_email: acct(PLANOFF).email, period: '1_month', start_date: day(5), email_reminders: false, completed_sessions: {} },
]

let backend, realFetch
const saved = {}
function boot(over = {}, data = {}) {
  const base = {
    CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE,
    APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz', SITE_URL: 'https://learn.example.org', MENTOR_EMAILS: 'coach@example.com',
    EMAIL_REPLY_TO: undefined, EMAIL_LINK_SECRET: undefined, LIFECYCLE_EMAILS: undefined,
  }
  for (const k of [...Object.keys(base), ...Object.keys(over)]) if (!(k in saved)) saved[k] = process.env[k]
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  backend = makeBackend({ users, schedules, results, ...data })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch; allowanceHint.forget(); mock.timers.enable({ apis: ['Date'], now: MON }) })
afterEach(() => { mock.timers.reset(); globalThis.fetch = realFetch; for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })

const run = (secret = 'cron-secret', query = '') => handler(new Request(`https://app.test/api/send-lifecycle${query}`, { headers: secret ? { authorization: `Bearer ${secret}` } : {} }))
const read = async res => { const t = await res.text(); try { return { status: res.status, body: JSON.parse(t) } } catch { return { status: res.status, body: t } } }
const mailTo = uid => backend.mail.find(m => m.to[0] === acct(uid).email)

// ── who gets what ────────────────────────────────────────────────────────────

test('a dry run says how many emails would go out, sends none, and names nobody', async () => {
  boot()
  const { status, body } = await read(await run('cron-secret', '?dry=1'))
  assert.deepEqual([status, body], [200, { dry: true, nudges: 4, nudgeStages: { 1: 2, 2: 1, 3: 1 }, weekly: 1 }])
  assert.equal(backend.mail.length, 0)
  assert.equal(backend.gasCalls.length, 0)
  assert.ok(!/@/.test(JSON.stringify(body)), 'no addresses')
})

test('on Monday morning: three come-back notes, one for a student who never started, and one summary', async () => {
  boot()
  const { status, body } = await read(await run())
  assert.equal(status, 200)
  assert.deepEqual([body.sent, body.nudges, body.weekly, body.errors, body.skipped, body.repeats], [5, 4, 1, 0, 0, 0])
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), [P3, P7, P14, NEVER3, STEADY].map(u => acct(u).email).sort(), 'exactly the right people')
  assert.equal(new Set(backend.mail.map(m => m.to[0])).size, backend.mail.length, 'nobody twice')
  assert.equal(mailTo(P3).subject, 'A short session today keeps your progress going')
  assert.equal(mailTo(P7).subject, 'Ready to pick up where you left off?')
  assert.equal(mailTo(P14).subject, 'Your ELLTPulse progress is saved')
  assert.equal(mailTo(NEVER3).subject, 'Your first ELLTPulse session takes only a few minutes')
  assert.equal(mailTo(STEADY).subject, 'Your week on ELLTPulse: 2 days of practice')
  assert.ok(backend.mail.every(m => m.name === 'ELLTPulse'))
})

test('a note says what the student last did and greets them by first name', async () => {
  boot()
  await run()
  const m = mailTo(P3)
  assert.match(m.text, /Hi Amina, it has been three days/)
  assert.match(m.text, /Your last session was Reading practice on Friday 18 December\./)
  assert.ok(m.html.includes('href="https://learn.example.org/today"'))
  assert.match(mailTo(STEADY).text, /Days practised: 2 +Lessons and tests: 3/)
  assert.match(mailTo(NEVER3).text, /You joined ELLTPulse three days ago and have not started yet/)
})

test('nobody is emailed who has unsubscribed, not confirmed, is a mentor, gets the daily reminder, or switched plan emails off', async () => {
  boot()
  await run()
  for (const [name, u] of [['unsubscribed', UNSUB], ['unconfirmed', UNCONF], ['mentor', COACH], ['daily reminder', REMINDED], ['plan emails off', PLANOFF], ['paused for months', QUIET]]) assert.equal(mailTo(u), undefined, name)
})

test('every email carries a working unsubscribe link made for its own recipient', async () => {
  boot()
  await run()
  for (const m of backend.mail) {
    const owner = users.find(u => u.email === m.to[0])
    const href = /href="([^"]*\/api\/email\?[^"]*)"/.exec(m.html)?.[1].replace(/&amp;/g, '&')
    assert.ok(href, `${m.to[0]} has a link`)
    const u = new URL(href)
    assert.equal(u.origin, 'https://learn.example.org')
    assert.equal(u.searchParams.get('u'), owner.id)
    assert.equal(await checkToken(SERVICE, owner.id, u.searchParams.get('t')), true)
    assert.equal(await checkToken(SERVICE, users.find(x => x.id !== owner.id).id, u.searchParams.get('t')), false, 'and it is no use for anyone else')
    assert.ok(m.text.includes(href))
  }
})

test('the response and the logs hold ids and counts, never an address', async () => {
  boot({}, { gasFails: [acct(P7).email] })
  const { body } = await read(await run())
  assert.equal(body.errors, 1)
  assert.deepEqual(body.errorDetails, [{ userId: P7, kind: 'nudge' }])
  assert.ok(!/@/.test(JSON.stringify(body)))
  assert.equal(body.sent, 4)
})

// ── the days ─────────────────────────────────────────────────────────────────

test('on a Tuesday there are no summaries, and each student is picked on one exact day only', async () => {
  boot()
  mock.timers.reset(); mock.timers.enable({ apis: ['Date'], now: MON + DAY })
  const { body } = await read(await run('cron-secret', '?dry=1'))
  assert.equal(body.weekly, 0)
  assert.equal(body.nudges, 0, 'the day after a note, the same student is not written to again')
})

test('running the job twice in a day sends nothing the second time (the script remembers each email)', async () => {
  boot()
  await run()
  const first = backend.mail.length
  const again = await read(await run())
  assert.equal(backend.mail.length, first, 'no new emails')
  assert.deepEqual([again.body.sent, again.body.repeats], [first, first], 'all recognised as already sent')
})

// ── switches and safety ──────────────────────────────────────────────────────

test('LIFECYCLE_EMAILS picks the kinds: only come-back notes, only summaries, or none', async () => {
  boot({ LIFECYCLE_EMAILS: 'nudge' })
  assert.deepEqual((await read(await run('cron-secret', '?dry=1'))).body, { dry: true, nudges: 4, nudgeStages: { 1: 2, 2: 1, 3: 1 }, weekly: 0 })
  boot({ LIFECYCLE_EMAILS: 'weekly' })
  const w = (await read(await run('cron-secret', '?dry=1'))).body
  assert.deepEqual([w.nudges, w.weekly], [0, 3], 'the two students who practised earlier in the week and paused get the summary too')
  boot({ LIFECYCLE_EMAILS: 'welcome' })
  assert.deepEqual((await read(await run())).body, { sent: 0, reason: 'switched off' })
  boot({ LIFECYCLE_EMAILS: 'off' })
  assert.deepEqual((await read(await run())).body, { sent: 0, reason: 'switched off' })
  assert.equal(backend.calls.length, 0, 'it does not even read the database')
})

test('only the right secret opens the job', async () => {
  boot()
  assert.equal((await run('')).status, 401)
  assert.equal((await run('wrong')).status, 401)
  assert.equal((await run('cron-secre')).status, 401)
  boot({ CRON_SECRET: undefined })
  assert.equal((await run()).status, 500)
  assert.equal(backend.calls.length, 0)
  assert.equal(backend.mail.length, 0)
})

test('missing settings are named, nothing is read, and a dry run needs no mail script', async () => {
  boot({ APPS_SCRIPT_URL: undefined })
  const out = await read(await run())
  assert.equal(out.status, 500); assert.match(out.body, /APPS_SCRIPT_URL/)
  assert.equal((await read(await run('cron-secret', '?dry=1'))).status, 200)
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.match((await read(await run())).body, /SUPABASE_SERVICE_ROLE_KEY/)
  boot({ SUPABASE_SERVICE_ROLE_KEY: 'too-short' })
  const noSecret = await read(await run())
  assert.equal(noSecret.status, 500); assert.match(noSecret.body, /EMAIL_LINK_SECRET/)
  assert.equal(backend.mail.length, 0)
})

test('without SITE_URL the links point at the real site', async () => {
  boot({ SITE_URL: undefined })
  await run()
  assert.ok(mailTo(P3).html.includes('href="https://elltpulse.com/today"'))
  assert.ok(mailTo(P3).html.includes('https://elltpulse.com/api/email?a=off'))
})

test('a reply address is used when one is set', async () => {
  boot({ EMAIL_REPLY_TO: 'help@example.org' })
  await run()
  assert.ok(backend.mail.every(m => m.replyTo === 'help@example.org'))
  assert.match(mailTo(P3).text, /Just reply to this email/)
})

// ── the day's email allowance ────────────────────────────────────────────────

test('it stops before using up the allowance, and says what it left alone (the reminders and welcomes keep their room)', async () => {
  boot({}, { gasQuota: 27 })       // 27 left, 25 kept in reserve: only two may go
  const { status, body } = await read(await run())
  assert.equal(status, 200)
  assert.deepEqual([body.sent, body.skipped, body.remaining], [2, 3, 25])
  assert.equal(backend.mail.length, 2)
  assert.ok(backend.mail.every(m => m.subject !== 'Your week on ELLTPulse: 2 days of practice'), 'come-back notes go before the summary')
})

test('a mail script that says no stops the job after one try, and the problem is explained', async () => {
  boot({ APPS_SCRIPT_SECRET: 'wrong-secret' })
  const { status, body } = await read(await run())
  assert.equal(status, 502)
  assert.equal(body.problem, 'unauthorized')
  assert.match(body.message, /APPS_SCRIPT_SECRET/)
  assert.equal(body.sent, 0)
  assert.equal(backend.gasCalls.length, 1, 'no point hammering a script that says no')
})

test('too many recent results to read in one go: it sends nothing rather than write from half the facts', async () => {
  const many = Array.from({ length: 12000 }, (_, i) => row(QUIET, 1 + (i % 10), `filler-${i}`))
  boot({}, { results: [...results, ...many] })
  const { status, body } = await read(await run())
  assert.equal(status, 200)
  assert.equal(body.sent, 0); assert.equal(body.reason, 'too much data')
  assert.equal(backend.mail.length, 0)
})

test('the job reads only what it needs from the database', async () => {
  boot()
  await run()
  const reads = backend.calls.map(c => c.url)
  const resultsRead = reads.find(u => u.includes('/rest/v1/ellt_test_results'))
  const sel = new URL(resultsRead).searchParams
  assert.equal(sel.get('select'), 'user_id,skill,test_id,score,total,is_mock,mock_test_id,completed_at', 'no essays or feedback')
  assert.equal(sel.get('completed_at'), `gte.${new Date(MON - 15 * DAY).toISOString()}`, 'the last 15 days')
  assert.ok(backend.calls.filter(c => c.url.startsWith(URL_BASE)).every(c => c.isService), 'with the service key')
  assert.ok(!reads.some(u => u.includes('/rest/v1/profiles')), 'names come from the accounts, so no separate lookup')
})

test('nothing due means nothing sent and no mail calls', async () => {
  boot({}, { results: [], users: [acct(QUIET)] })
  const { body } = await read(await run())
  assert.deepEqual(body, { sent: 0, reason: 'nobody is due today' })
  assert.equal(backend.gasCalls.length, 0)
})
