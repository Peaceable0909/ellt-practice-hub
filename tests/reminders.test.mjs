import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/send-reminder.js'
import { buildPlan } from '../src/data/timetable.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'

const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const day = n => iso(n).slice(0, 10)       // the calendar day n days ago, in UTC
const at = n => iso(n, 12)

const AMINA = id(1), KOFI = id(2), LATE = id(3), OPTED = id(4), NOMAIL = id(5), SOON = id(6)
const sched = (uid, over = {}) => ({ user_id: uid, user_email: `${uid.slice(-1)}@example.com`, period: '1_month', start_date: day(5), morning_time: '09:00:00', evening_time: '19:00:00', email_reminders: true, completed_sessions: {}, ...over })
const schedules = [
  sched(AMINA, { user_email: 'amina@example.com', completed_sessions: { day_1_morning: at(5), day_2_morning: at(4), day_3_evening: at(3), day_4_morning: at(2), day_5_morning: at(1) } }),
  sched(KOFI, { user_email: 'kofi@example.com', period: '1_week', start_date: day(2) }),
  sched(LATE, { start_date: day(40) }),                 // plan finished
  sched(OPTED, { email_reminders: false }),             // switched reminders off
  sched(NOMAIL, { user_email: null }),
  sched(SOON, { start_date: day(-1) }),                 // starts tomorrow
]
const profiles = [{ id: AMINA, full_name: 'Amina Yusuf' }, { id: KOFI, full_name: 'Kofi <b>Mensah</b>' }]
const row = (uid, daysAgo, test_id = 'T1') => ({ user_id: uid, skill: 'listening', test_id, completed_at: at(daysAgo), score: 5, total: 10 })
const results = [
  ...[1, 2, 3, 4, 5].map(d => row(AMINA, d)),           // five days in a row, ending yesterday
  row(AMINA, 0, 'daily_challenge'),                     // practice that stays on the device and must not count
  row(KOFI, 1), row(KOFI, 3),                           // a gap two days ago
  row(OPTED, 1),
]

let backend, realFetch
const saved = {}
function boot(over = {}, data = {}) {
  const base = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz', SITE_URL: 'https://learn.example.org', EMAIL_REPLY_TO: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(over)]) if (!(k in saved)) saved[k] = process.env[k]   // everything a test touches is put back
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  backend = makeBackend({ schedules, results, profiles, ...data })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => { globalThis.fetch = realFetch; for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v } })

const run = (secret = 'cron-secret') => handler(new Request('https://app.test/api/send-reminder', { headers: secret ? { authorization: `Bearer ${secret}` } : {} }))
const read = async res => ({ status: res.status, body: JSON.parse(await res.text()) })

test('only emails people who are inside their plan today and have reminders on, in one go', async () => {
  boot()
  const { status, body } = await read(await run())
  assert.deepEqual([status, body.sent, body.errors], [200, 2, 0])
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['amina@example.com', 'kofi@example.com'])
  assert.equal(backend.gasCalls.length, 1, 'both emails travel in a single call to the script')
})

test('the email shows the real sessions and times from the student\'s plan', async () => {
  boot()
  await run()
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com')
  const plan = buildPlan('1_month', day(5))[5]
  assert.equal(amina.subject, 'Day 6 of 30: your sessions are at 09:00 and 19:00')
  assert.ok(amina.html.includes(plan.morning.label.replace('&', '&amp;')), `morning "${plan.morning.label}"`)
  assert.ok(amina.html.includes(plan.evening.label.replace('&', '&amp;')), `evening "${plan.evening.label}"`)
  assert.match(amina.text, /Hi Amina, day 6 is ready|Day 6 of 30/)
  assert.match(amina.text, /Morning 09:00/)
  // a one-week plan has an afternoon session too, and the email says so
  const kofi = backend.mail.find(m => m.to[0] === 'kofi@example.com')
  assert.match(kofi.subject, /^Day 3 of 7: your sessions are at 09:00, 13:00 and 19:00$/)
  assert.match(kofi.text, /Afternoon 13:00/)
})

test('the streak is real: consecutive days of practice, ignoring practice that is only on the device', async () => {
  boot()
  await run()
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com').text
  const kofi = backend.mail.find(m => m.to[0] === 'kofi@example.com').text
  assert.match(amina, /Day streak: 5 /, 'five days in a row ending yesterday')
  assert.match(amina, /Days practised: 5 /)
  assert.match(amina, /Sessions done: 5$/m)
  assert.match(kofi, /Day streak: 1 /, 'a gap breaks it')
})

test('XP in the last 7 days is worked out from the same rows: each test counts once, only the seven days before today', async () => {
  boot()
  await run()
  // Amina took the same test five days running and Kofi twice: a retake replaces the earlier attempt, so each counts once (10 + 2 x 5 = 20)
  assert.match(backend.mail.find(m => m.to[0] === 'amina@example.com').text, /^XP: 20 XP in the last 7 days\.$/m)
  assert.match(backend.mail.find(m => m.to[0] === 'kofi@example.com').text, /^XP: 20 XP in the last 7 days\.$/m)
  // Different tests add up; a row older than a week, a mock bonus and browser-only practice are handled by the shared rules
  boot({}, { results: [
    { ...row(AMINA, 1, 'A') }, { ...row(AMINA, 2, 'B') }, { ...row(AMINA, 7, 'C') }, { ...row(AMINA, 8, 'D') }, { ...row(AMINA, 0, 'E'), score: 10, total: 10 },
    { ...row(AMINA, 3, 'M'), is_mock: true, mock_test_id: 'm1', score: 8, total: 10 },
    row(AMINA, 1, 'daily_challenge'),
    { user_id: AMINA, skill: 'reading', test_id: `game:daily5:${day(2)}`, completed_at: at(2), score: 5, total: 5 },
  ] })
  await run()
  // A 20, B 20, C 20 (7 days ago is inside), D is 8 days ago (outside), E is today (30, but not yet counted), mock 10 + 16 + 10 = 36, Daily 5 perfect 10 + 10 + 10 = 30
  assert.match(backend.mail.find(m => m.to[0] === 'amina@example.com').text, /^XP: 126 XP in the last 7 days\.$/m)
})

test('names are first names only and are escaped; links use SITE_URL', async () => {
  boot()
  await run()
  const kofi = backend.mail.find(m => m.to[0] === 'kofi@example.com')
  assert.ok(!kofi.html.includes('<b>'), 'markup in a name never reaches the email')
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com')
  assert.match(amina.html, /Hi Amina,/)
  assert.match(amina.html, /href="https:\/\/learn\.example\.org\/today"/)
  assert.match(amina.html, /href="https:\/\/learn\.example\.org\/today\/plan\/edit"/)
  assert.match(amina.html, /src="https:\/\/learn\.example\.org\/brand\/mascot-email\.png"/)
  assert.equal(amina.replyTo, undefined)
  boot({ EMAIL_REPLY_TO: 'hello@example.org' }); await run()
  assert.equal(backend.mail[0].replyTo, 'hello@example.org')
})

test('without SITE_URL the morning job links to the real address (elltpulse.com), not to wherever it was called from or to an unconnected domain', async () => {
  boot({ SITE_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: 'www.parked.example' })
  await run()   // the request says app.test
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com')
  assert.match(amina.html, /src="https:\/\/elltpulse\.com\/brand\/mascot-email\.png"/)
  assert.match(amina.html, /href="https:\/\/elltpulse\.com\/today"/)
  assert.ok(!amina.html.includes('vercel.app'), 'nothing in the email points at the old preview address')
  assert.ok(!amina.html.includes('parked.example') && !amina.html.includes('app.test'))
})

test('database requests are scoped to the people being emailed, not the whole table', async () => {
  boot()
  await run()
  const reads = backend.calls.filter(c => c.path.startsWith('/rest/v1/'))
  const tables = reads.map(c => c.path.split('/')[3])
  assert.deepEqual([...new Set(tables)].sort(), ['ellt_test_results', 'profiles', 'student_schedules'])
  for (const c of reads.filter(c => c.path.endsWith('ellt_test_results'))) {
    const q = new URL(c.url).searchParams
    assert.ok(q.get('user_id').startsWith('in.('), 'results are asked for by student')
    assert.ok(q.get('completed_at').startsWith('gte.'), 'and only recent ones')
    assert.ok(!q.get('user_id').includes(LATE) && !q.get('user_id').includes(OPTED), 'not for people who are not being emailed')
  }
  for (const c of reads.filter(c => c.path.endsWith('profiles'))) assert.ok(new URL(c.url).searchParams.get('id').startsWith('in.('))
})

test('if recent practice cannot be read, the email still goes out and simply leaves the streak out', async () => {
  boot()
  const inner = backend.fetch
  globalThis.fetch = async (u, init) => (String(u).includes('/rest/v1/ellt_test_results') ? new Response('{}', { status: 500 }) : inner(u, init))
  const { body } = await read(await run())
  assert.equal(body.sent, 2)
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com')
  assert.ok(!/Day streak/.test(amina.text) && !/Day streak/i.test(amina.html), 'no guess is printed')
  assert.ok(!/XP/.test(amina.text), 'and no XP figure either')
})

test('the results are asked for with the columns the XP rules need', async () => {
  boot()
  await run()
  const select = backend.calls.filter(c => c.path.endsWith('ellt_test_results')).map(c => new URL(c.url).searchParams.get('select').split(','))
  assert.ok(select.length > 0)
  for (const cols of select) for (const need of ['user_id', 'skill', 'test_id', 'score', 'total', 'is_mock', 'mock_test_id', 'completed_at']) assert.ok(cols.includes(need), `missing ${need}`)
})

test('the response says how it went without listing anyone\'s email address', async () => {
  boot({}, { gasFails: ['kofi@example.com'] })
  const { status, body } = await read(await run())
  assert.deepEqual([status, body.sent, body.errors], [200, 1, 1])
  assert.deepEqual(body.errorDetails, [{ userId: KOFI }])
  assert.ok(!JSON.stringify(body).includes('@'))
})

test('if nothing could be sent the job reports a failure and says what to fix', async () => {
  boot({ APPS_SCRIPT_SECRET: 'wrong' })
  const { status, body } = await read(await run())
  assert.equal(status, 502)
  assert.equal(body.sent, 0)
  assert.equal(body.problem, 'unauthorized')
  assert.match(body.message, /APPS_SCRIPT_SECRET/)
})

test('it works with the original (version 1) Apps Script too', async () => {
  boot({}, { gasVersion: 1 })
  const { body } = await read(await run())
  assert.equal(body.sent, 2)
})

test('the guards from before are unchanged: secret required, settings required', async () => {
  boot()
  assert.equal((await run('wrong')).status, 401)
  assert.equal((await run(null)).status, 401)
  boot({ CRON_SECRET: undefined }); assert.equal((await run('x')).status, 500)
  boot({ APPS_SCRIPT_URL: undefined }); assert.equal((await run()).status, 500)
  boot({ VITE_SUPABASE_URL: undefined }); assert.equal((await run()).status, 500)
  assert.equal(backend.mail.length, 0)
})

test('no schedules, or nobody due, sends nothing and says so', async () => {
  boot({}, { schedules: [] })
  assert.deepEqual((await read(await run())).body, { sent: 0, reason: 'no active schedules' })
  boot({}, { schedules: [sched(LATE, { start_date: day(40) })] })
  assert.deepEqual((await read(await run())).body, { sent: 0, reason: 'nobody is due today' })
  assert.equal(backend.mail.length, 0)
})

test('forty students cost a handful of outgoing calls, not forty or more', async () => {
  const many = Array.from({ length: 40 }, (_, i) => sched(id(100 + i), { user_email: `student${i}@example.com` }))
  boot({}, { schedules: many, results: [], profiles: [] })
  const { body } = await read(await run())
  assert.equal(body.sent, 40)
  assert.equal(backend.gasCalls.length, 4, 'ten emails per call to the script')
  assert.ok(backend.calls.length <= 10, `made ${backend.calls.length} outgoing calls`)
})

test('an unknown plan length does not crash the job', async () => {
  boot({}, { schedules: [sched(AMINA, { user_email: 'amina@example.com', period: 'mystery' })] })
  const { body } = await read(await run())
  assert.equal(body.sent, 1)
  assert.match(backend.mail[0].subject, /^Day 6 of 30$/)
})
