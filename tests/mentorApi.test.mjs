import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/mentor.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'

// ── people ───────────────────────────────────────────────────────────────────
const MENTOR = { id: '00000000-0000-4000-8000-000000000001', email: 'coach@example.com', email_confirmed_at: '2026-01-01', user_metadata: { full_name: 'Coach Ada' } }
const AMINA  = { id: '00000000-0000-4000-8000-0000000000a1', email: 'amina@example.com', email_confirmed_at: '2026-01-01', created_at: iso(40), user_metadata: { full_name: 'Amina Yusuf', exam: { type: 'IELTS', date: '2099-01-01', target: 'Band 7' } }, app_metadata: {} }
const KOFI   = { id: '00000000-0000-4000-8000-0000000000b2', email: 'kofi@example.com', email_confirmed_at: '2026-01-01', created_at: iso(20), user_metadata: { full_name: 'Kofi <b>Mensah</b>' }, app_metadata: {} }
const NEWBIE = { id: '00000000-0000-4000-8000-0000000000c3', email: 'newbie@example.com', email_confirmed_at: '2026-01-01', created_at: iso(6), user_metadata: {}, app_metadata: {} }
const tokens = {
  'tok-mentor': MENTOR, 'tok-amina': AMINA, 'tok-kofi': KOFI,
  'tok-unconfirmed': { ...MENTOR, email_confirmed_at: null },
}

const row = (u, days, skill = 'listening', extra = {}) => ({ user_id: u.id, skill, test_id: `T-${skill}-${days}-${Math.random()}`, test_title: 'A test', completed_at: iso(days), ...extra })
const results = [
  ...[0, 1, 2, 3, 4, 5, 6].map(d => row(AMINA, d, 'listening', { score: 8, total: 10 })),       // a 7-day streak
  row(KOFI, 9, 'reading', { score: 6, total: 10 }),                                              // quiet for 9 days
  row(KOFI, 10, 'writing', { band_score: 5.5, essay_text: 'My essay '.repeat(10), feedback: 'Good start' }),
  { user_id: AMINA.id, skill: 'reading', test_id: 'det:rc:s1', completed_at: iso(0), score: 7, total: 10, answers: null },
  { user_id: AMINA.id, skill: 'writing', test_id: 'det:wap:s2', completed_at: iso(1), answers: { det: true, type: 'wap', detScore: 115 } },
]
const schedules = [{ user_id: AMINA.id, user_email: AMINA.email, period: '1_month', start_date: iso(5).slice(0, 10), completed_sessions: { day_1_morning: iso(5), day_2_morning: iso(4) }, email_reminders: true }]

let backend, realFetch
const saved = {}
function setEnv(over = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, MENTOR_EMAILS: 'coach@example.com, second@example.com', APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz' }
  for (const k of Object.keys(base)) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
function boot(over = {}, data = {}) {
  setEnv(over)
  backend = makeBackend({ tokens, users: [MENTOR, AMINA, KOFI, NEWBIE], schedules, results, profiles: [], ...data })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const call = (action, extra = {}, token = 'tok-mentor', method = 'POST') => handler(new Request('https://app.test/api/mentor', {
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: method === 'POST' ? JSON.stringify({ action, tz: 0, ...extra }) : undefined,
}))
const read = async res => ({ status: res.status, body: await res.json() })

// ── access control ───────────────────────────────────────────────────────────

test('only POST is accepted', async () => { boot(); assert.equal((await call('roster', {}, 'tok-mentor', 'GET')).status, 405) })

test('no token and a bad token are both unauthorised', async () => {
  boot()
  assert.equal((await call('whoami', {}, null)).status, 401)
  assert.equal((await call('whoami', {}, 'tok-nonsense')).status, 401)
})

test('a student asking whoami gets a quiet "no", and nothing else is open to them', async () => {
  boot()
  const who = await read(await call('whoami', {}, 'tok-amina'))
  assert.deepEqual(who, { status: 200, body: { ok: true, mentor: false } })
  for (const action of ['roster', 'student', 'note', 'broadcast', 'nonsense']) {
    const r = await read(await call(action, { userId: KOFI.id, userIds: [KOFI.id], subject: 's', message: 'm' }, 'tok-amina'))
    assert.equal(r.status, 403, action)
    assert.equal(r.body.error, 'forbidden')
    assert.ok(!JSON.stringify(r.body).includes('kofi@example.com'))
  }
  // the student's request must not have reached the database with the service key
  assert.ok(!backend.calls.some(c => c.isService), 'service key used for a non-mentor')
})

test('a mentor email that is not confirmed is not a mentor', async () => {
  boot()
  assert.deepEqual((await read(await call('whoami', {}, 'tok-unconfirmed'))).body, { ok: true, mentor: false })
  assert.equal((await call('roster', {}, 'tok-unconfirmed')).status, 403)
})

test('MENTOR_EMAILS is case-insensitive and the old admin address is the default', async () => {
  boot({ MENTOR_EMAILS: 'COACH@Example.com' })
  assert.equal((await read(await call('whoami'))).body.mentor, true)
  boot({ MENTOR_EMAILS: undefined }, { tokens: { ...tokens, 'tok-old': { id: 'x'.repeat(36), email: 'myinterviewhub@gmail.com', email_confirmed_at: '2026-01-01' } } })
  assert.equal((await read(await call('whoami', {}, 'tok-old'))).body.mentor, true)
  assert.equal((await read(await call('whoami', {}, 'tok-mentor'))).body.mentor, false)
})

test('whoami reports what is switched on', async () => {
  boot()
  const full = (await read(await call('whoami'))).body
  assert.deepEqual([full.mode, full.canNote, full.canBroadcast], ['full', true, true])
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined, APPS_SCRIPT_URL: undefined })
  const lim = (await read(await call('whoami'))).body
  assert.deepEqual([lim.mode, lim.canNote, lim.canBroadcast], ['limited', false, false])
})

test('missing Supabase settings is a server error, not a crash', async () => {
  boot({ VITE_SUPABASE_URL: undefined })
  const r = await read(await call('whoami'))
  assert.equal(r.status, 500)
  assert.equal(r.body.error, 'not_configured')
})

test('responses are never cached and never contain a secret', async () => {
  boot()
  for (const action of ['whoami', 'roster']) {
    const res = await call(action)
    assert.equal(res.headers.get('cache-control'), 'no-store')
    const text = await res.text()
    assert.ok(!text.includes(SERVICE) && !text.includes('gas-secret-xyz'))
  }
})

// ── roster ───────────────────────────────────────────────────────────────────

test('roster (full mode) lists every student, not the mentor, most urgent first', async () => {
  boot()
  const { status, body } = await read(await call('roster'))
  assert.equal(status, 200)
  assert.equal(body.meta.mode, 'full')
  assert.deepEqual(body.students.map(s => s.name).sort(), ['Amina Yusuf', 'Kofi <b>Mensah</b>', 'newbie'])
  assert.equal(body.students[0].name, 'Kofi <b>Mensah</b>')            // 9 days quiet outranks everyone
  const amina = body.students.find(s => s.id === AMINA.id)
  assert.equal(amina.streak, 7)
  assert.equal(amina.skills.listening.n, 7)
  assert.equal(amina.skills.reading.n, 0)                               // the DET row is not an ELLT attempt
  assert.equal(amina.det.sessions, 2)
  assert.ok(amina.flags.some(f => f.key === 'streak'))
  assert.equal(amina.exam.target, 'Band 7')
  assert.ok(backend.calls.filter(c => c.path.startsWith('/rest/')).every(c => c.isService))
  assert.equal(body.cohort.activity.length, 14)
  assert.equal(body.cohort.activity[13].students, 1)                    // only Amina practised today
})

test('roster reads every page of results, not just the first thousand', async () => {
  const many = Array.from({ length: 2300 }, (_, i) => row(AMINA, i % 60 === 0 ? 0 : 1 + (i % 50), 'listening', { score: 5, total: 10 }))
  boot({}, { results: many })
  const { body } = await read(await call('roster'))
  const amina = body.students.find(s => s.id === AMINA.id)
  assert.equal(amina.attemptsTotal, 2300)
  assert.equal(body.meta.truncated, false)
})

test('roster (limited mode) uses the caller token, so it only shows what database rules allow', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  const { body } = await read(await call('roster'))
  assert.equal(body.meta.mode, 'limited')
  assert.equal(body.meta.warning, 'limited_view')                       // the mentor can only see their own rows
  assert.deepEqual(body.students, [])
  assert.ok(backend.calls.filter(c => c.path.startsWith('/rest/')).every(c => c.bearer === 'tok-mentor' && c.apikey === ANON))
})

test('roster (limited mode) shows everyone when a database policy allows the mentor to read all rows', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined }, { adminPolicy: MENTOR.id })
  const { body } = await read(await call('roster'))
  assert.equal(body.meta.warning, null)
  assert.ok(body.students.some(s => s.id === AMINA.id))
  assert.equal(body.students.find(s => s.id === AMINA.id).email, AMINA.email)   // from the plan row
})

test('a rejected service key gets a clear message', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: 'wrong-key' })
  const r = await read(await call('roster'))
  assert.equal(r.status, 502)
  assert.equal(r.body.error, 'bad_service_key')
})

// ── student detail ───────────────────────────────────────────────────────────

test('student detail returns history, the latest written work and DET estimates', async () => {
  boot()
  const { status, body } = await read(await call('student', { userId: KOFI.id }))
  assert.equal(status, 200)
  assert.equal(body.student.name, 'Kofi <b>Mensah</b>')
  assert.equal(body.history.length, 2)
  assert.equal(body.work[0].skill, 'writing')
  assert.match(body.work[0].text, /My essay/)
  const det = (await read(await call('student', { userId: AMINA.id }))).body.det
  assert.equal(det.sessions, 2)
  assert.deepEqual(det.types.find(t => t.type === 'wap'), { type: 'wap', n: 1, avgPct: null, avgDet: 115 })
})

test('student detail rejects malformed and unknown ids', async () => {
  boot()
  assert.equal((await call('student', { userId: '../../etc/passwd' })).status, 400)
  assert.equal((await call('student', {})).status, 400)
  assert.equal((await call('student', { userId: '00000000-0000-4000-8000-0000000000ff' })).status, 404)
})

// ── notes ────────────────────────────────────────────────────────────────────

test('a mentor note is saved on the student and trimmed to size', async () => {
  boot()
  const r = await read(await call('note', { userId: AMINA.id, focus: '  Writing task 2  ', note: 'Great streak. '.repeat(60) }))
  assert.equal(r.status, 200)
  const saved = backend.state.users.find(u => u.id === AMINA.id).app_metadata.mentor
  assert.equal(saved.focus, 'Writing task 2')
  assert.equal(saved.note.length, 400)
  assert.ok(saved.at)
})

test('earlier notes move into a short history, capped at three', async () => {
  boot()
  for (const n of ['one', 'two', 'three', 'four', 'five']) await call('note', { userId: AMINA.id, focus: 'f', note: n })
  const m = backend.state.users.find(u => u.id === AMINA.id).app_metadata.mentor
  assert.equal(m.note, 'five')
  assert.deepEqual(m.history.map(h => h.note), ['four', 'three', 'two'])
  assert.ok(JSON.stringify(m).length < 1500, 'note object must stay small: it travels in the sign-in token')
})

test('clearing both fields removes the note; other metadata is untouched', async () => {
  boot()
  backend.state.users.find(u => u.id === AMINA.id).app_metadata.provider = 'email'
  await call('note', { userId: AMINA.id, focus: 'x', note: 'y' })
  await call('note', { userId: AMINA.id, focus: '', note: '' })
  const meta = backend.state.users.find(u => u.id === AMINA.id).app_metadata
  assert.equal(meta.mentor, undefined)
  assert.equal(meta.provider, 'email')
})

test('notes need the service key, and cannot target a mentor account', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await read(await call('note', { userId: AMINA.id, note: 'hi' }))).body.error, 'needs_service_key')
  boot()
  assert.equal((await call('note', { userId: MENTOR.id, note: 'hi' })).status, 400)
  assert.equal((await call('note', { userId: 'bad', note: 'hi' })).status, 400)
})

// ── broadcast ────────────────────────────────────────────────────────────────

test('broadcast resolves addresses on the server, personalises, and escapes HTML', async () => {
  boot()
  const r = await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 'Hi <script>', message: 'Hello {name}, <b>go</b>!', to: ['attacker@evil.test'], secret: 'client-secret' }))
  assert.deepEqual([r.status, r.body.sent, r.body.failed.length], [200, 2, 0])
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['amina@example.com', 'kofi@example.com'])
  assert.ok(backend.mail.every(m => m.secret === 'gas-secret-xyz'), 'the Apps Script secret comes from the server environment')
  const amina = backend.mail.find(m => m.to[0] === AMINA.email)
  assert.match(amina.html, /Hello Amina,/)
  assert.ok(!amina.html.includes('<script>') && !amina.html.includes('<b>go</b>'))
  assert.match(amina.html, /&lt;b&gt;go&lt;\/b&gt;/)
  assert.match(amina.html, /https:\/\/app\.test/)
})

test('a full batch of 25 stays inside a free Cloudflare Worker\'s limit of 50 outgoing calls', async () => {
  const many = Array.from({ length: 25 }, (_, i) => ({ id: `00000000-0000-4000-8000-${String(1000 + i).padStart(12, '0')}`, email: `student${i}@example.com`, email_confirmed_at: '2026-01-01', created_at: iso(10), user_metadata: { full_name: `Student ${i}` }, app_metadata: {} }))
  boot({}, { users: [MENTOR, ...many] })
  const r = await read(await call('broadcast', { userIds: many.map(u => u.id), subject: 's', message: 'Hi {name}' }))
  assert.deepEqual([r.status, r.body.sent, r.body.failed.length], [200, 25, 0])
  const lookups = backend.calls.filter(c => c.path.startsWith('/auth/v1/admin/users'))
  assert.equal(lookups.length, 1, 'one list call, not one call per recipient')
  assert.equal(lookups[0].path, '/auth/v1/admin/users')
  assert.ok(backend.calls.length <= 40, `made ${backend.calls.length} outgoing calls`)
})

test('broadcast refuses unknown ids, mentors, empty messages and big batches', async () => {
  boot()
  const unknown = await read(await call('broadcast', { userIds: ['00000000-0000-4000-8000-0000000000ff', MENTOR.id], subject: 's', message: 'm' }))
  assert.deepEqual([unknown.body.sent, unknown.body.skipped], [0, 2])
  assert.equal(backend.mail.length, 0)
  assert.equal((await call('broadcast', { userIds: [AMINA.id], subject: '', message: 'm' })).status, 400)
  assert.equal((await call('broadcast', { userIds: [], subject: 's', message: 'm' })).status, 400)
  const ids = Array.from({ length: 26 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
  assert.equal((await call('broadcast', { userIds: ids, subject: 's', message: 'm' })).status, 413)
})

test('broadcast reports failures and needs Apps Script to be configured', async () => {
  boot({}, { gasFails: [KOFI.email] })
  const r = (await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 's', message: 'm' }))).body
  assert.deepEqual([r.sent, r.failed], [1, [KOFI.id]])
  boot({ APPS_SCRIPT_URL: undefined })
  assert.equal((await read(await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' }))).body.error, 'needs_email')
})

test('unknown actions are rejected for mentors', async () => {
  boot()
  assert.equal((await call('delete_everything')).status, 400)
})
