import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/mentor.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { checkToken } from '../src/lib/email/unsubscribe.js'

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
  for (const k of [...Object.keys(base), ...Object.keys(over)]) { if (!(k in saved)) saved[k] = process.env[k] }   // every key a test touches is put back afterwards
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

test('whoami tells the page how emails are signed and where replies go, so the preview matches', async () => {
  boot()
  const named = (await read(await call('whoami'))).body
  assert.equal(named.signName, '', 'emails are signed by the team, even when the mentor has a profile name')
  assert.equal(named.replyTo, '', 'the mentor\'s own address is never offered as the reply address')
  boot({ EMAIL_REPLY_TO: 'hello@example.org' })
  assert.equal((await read(await call('whoami'))).body.replyTo, 'hello@example.org')
})

test('whoami tells a mentor whether they may also open the Admin area, and an admin is always a mentor', async () => {
  boot({ ADMIN_EMAILS: 'boss@example.com' })
  assert.equal((await read(await call('whoami'))).body.admin, false, 'a mentor who is not an admin')
  boot({ MENTOR_EMAILS: 'second@example.com', ADMIN_EMAILS: 'coach@example.com' })
  const w = (await read(await call('whoami'))).body
  assert.deepEqual([w.mentor, w.admin], [true, 'owner'], 'listed only as an admin, and still a mentor')
  boot({ MENTOR_EMAILS: 'coach@example.com', ADMIN_EMAILS: undefined })
  assert.equal((await read(await call('whoami'))).body.admin, 'viewer', 'until ADMIN_EMAILS is set, a mentor can look')
  assert.deepEqual((await read(await call('whoami', {}, 'tok-amina'))).body, { ok: true, mentor: false }, 'a student learns nothing')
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

test('the roster and a student\'s page carry the buddy each student chose, cleaned, and null for those who did not', async () => {
  const chosen = { v: 1, buddy: 'bear', fur: 'coral', face: 'happy', gear: 'headphones', bg: 'mint' }
  const amina = { ...AMINA, user_metadata: { ...AMINA.user_metadata, avatar: chosen } }
  const kofi = { ...KOFI, user_metadata: { ...KOFI.user_metadata, avatar: { v: 1, buddy: '<script>alert(1)</script>', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime', note: 'x'.repeat(5000) } } }
  boot({}, { users: [MENTOR, amina, kofi, NEWBIE] })
  const { body } = await read(await call('roster'))
  const by = id => body.students.find(s => s.id === id)
  assert.deepEqual(by(AMINA.id).avatar, chosen)
  assert.deepEqual(by(KOFI.id).avatar, { v: 1, buddy: 'husky', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime' })   // the script text never leaves the server
  assert.equal(by(NEWBIE.id).avatar, null)
  assert.ok(!JSON.stringify(body).includes('<script>'))
  const one = (await read(await call('student', { userId: AMINA.id }))).body.student
  assert.deepEqual(one.avatar, chosen)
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

test('student history tags each row, so a lesson or a game is not read as a reading test', async () => {
  const mine = (testId, days, extra = {}) => ({ user_id: KOFI.id, skill: 'reading', test_id: testId, test_title: testId, completed_at: iso(days), score: 4, total: 5, ...extra })
  boot({}, { results: [
    mine('T-reading-1', 1),
    mine('det:rc:s1', 2),
    mine('game:daily5:2026-01-02', 3),
    mine('game:learn:f1-l1', 4),
    mine('game:learn:f1-c', 5),
    mine('game:learn:rev:f1-l1:1', 6),
    mine('game:learn:fix:sv-agreement:2026-01-08', 7),
    mine(null, 8),
  ] })
  const { status, body } = await read(await call('student', { userId: KOFI.id }))
  assert.equal(status, 200)
  const kinds = Object.fromEntries(body.history.map(h => [h.testId, h.kind]))
  assert.deepEqual(kinds, {
    'T-reading-1': 'ellt', 'det:rc:s1': 'det', 'game:daily5:2026-01-02': 'game',
    'game:learn:f1-l1': 'learn', 'game:learn:f1-c': 'learn', 'game:learn:rev:f1-l1:1': 'learn', 'game:learn:fix:sv-agreement:2026-01-08': 'learn',
    null: 'ellt',
  })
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

test('a mentor can open the full course for a student as a gift, and take the gift back', async () => {
  boot()
  const stored = id => backend.state.users.find(u => u.id === id).app_metadata
  const put = (await read(await call('unlock', { userId: KOFI.id, on: true })))
  assert.equal(put.status, 200)
  assert.equal(put.body.unlock.provider, 'mentor')
  assert.equal(stored(KOFI.id).unlocks.learn.provider, 'mentor')
  assert.equal(stored(KOFI.id).unlocks.learn.by, MENTOR.id, 'who gave it is kept, for the record')
  assert.ok(backend.calls.filter(c => c.method === 'PUT').every(c => c.isService))

  const roster = (await read(await call('roster'))).body.students
  assert.equal(roster.find(s => s.id === KOFI.id).unlock.provider, 'mentor', 'the roster shows who has the full course')
  assert.equal(roster.find(s => s.id === AMINA.id).unlock, null)
  assert.ok(!JSON.stringify(roster).includes(MENTOR.id), 'and not who gave it')

  const again = await read(await call('unlock', { userId: KOFI.id, on: true }))
  assert.equal(again.body.unlock.at, put.body.unlock.at, 'giving twice keeps the first gift')

  const off = await read(await call('unlock', { userId: KOFI.id, on: false }))
  assert.deepEqual(off.body, { ok: true, unlock: null })
  assert.equal(stored(KOFI.id).unlocks, undefined, 'taken back, and nothing else left behind')
  assert.equal((await read(await call('unlock', { userId: KOFI.id, on: false }))).status, 200, 'taking back twice is fine')
})

test('a gift never replaces a payment, and a payment is not taken away from a screen', async () => {
  const paid = { at: '2026-12-01T10:00:00Z', provider: 'stripe', ref: 'cs_test_a1b2c3d4e5', amount: 1, currency: 'USD' }
  boot({}, { users: [MENTOR, { ...AMINA, app_metadata: { unlocks: { learn: paid }, mentor: { focus: 'x', note: '', at: '2026-12-01T00:00:00Z' } } }, KOFI, NEWBIE] })
  const stored = () => backend.state.users.find(u => u.id === AMINA.id).app_metadata
  const gift = await read(await call('unlock', { userId: AMINA.id, on: true }))
  assert.equal(gift.body.unlock.provider, 'stripe', 'she paid, and that stays the record')
  const off = await read(await call('unlock', { userId: AMINA.id, on: false }))
  assert.equal(off.status, 409)
  assert.equal(off.body.error, 'paid')
  assert.equal(stored().unlocks.learn.provider, 'stripe')
  assert.equal(stored().mentor.focus, 'x', 'other things on the account are untouched')
})

test('giving access is for mentors, with the service key, for a real student, and says clearly what it wants', async () => {
  boot()
  assert.equal((await call('unlock', { userId: KOFI.id, on: true }, 'tok-kofi')).status, 403)
  assert.equal((await call('unlock', { userId: KOFI.id, on: true }, null)).status, 401)
  assert.equal((await call('unlock', { userId: 'nope', on: true })).status, 400)
  assert.equal((await call('unlock', { userId: KOFI.id })).status, 400)
  assert.equal((await call('unlock', { userId: KOFI.id, on: 'yes' })).status, 400)
  assert.equal((await call('unlock', { userId: '00000000-0000-4000-8000-0000000000ff', on: true })).status, 404)
  assert.equal((await call('unlock', { userId: MENTOR.id, on: true })).status, 400, 'a mentor already has everything')
  assert.equal(backend.calls.filter(c => c.method === 'PUT').length, 0)
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  const res = await read(await call('unlock', { userId: KOFI.id, on: true }))
  assert.equal(res.status, 409)
  assert.equal(res.body.error, 'needs_service_key')
})

test('whoami says whether payments are on, without a key, and lists what to fix', async () => {
  boot()
  const off = (await read(await call('whoami'))).body.payments
  assert.deepEqual(off, { enabled: false, ready: false, provider: null, test: false, price: null, webhook: false, problems: [] })

  boot({ STRIPE_SECRET_KEY: 'sk_test_abcdefgh12345678', UNLOCK_PRICE: '2', UNLOCK_ENABLED: 'true' })
  const on = (await read(await call('whoami'))).body
  assert.equal(on.payments.enabled, true)
  assert.equal(on.payments.provider, 'stripe')
  assert.equal(on.payments.test, true)
  assert.deepEqual(on.payments.price, { amount: 2, currency: 'USD', label: '$2' })
  assert.equal(on.payments.webhook, false, 'no signing secret yet')
  assert.ok(!JSON.stringify(on).includes('sk_test_abcdefgh12345678'), 'the key itself is never sent')

  boot({ STRIPE_SECRET_KEY: 'sk_test_abcdefgh12345678', UNLOCK_ENABLED: undefined })        // a key is saved, nobody has said yes
  const waiting = (await read(await call('whoami'))).body.payments
  assert.deepEqual([waiting.enabled, waiting.ready, waiting.provider], [false, true, 'stripe'], 'a saved key is ready, but not on')
  boot({ STRIPE_SECRET_KEY: 'sk_test_abcdefgh12345678', UNLOCK_ENABLED: 'maybe' })
  assert.ok((await read(await call('whoami'))).body.payments.problems.some(p => /UNLOCK_ENABLED/.test(p)), 'a switch that is not true or false is named')

  boot({ STRIPE_SECRET_KEY: 'sk_live_abcdefgh12345678', SUPABASE_SERVICE_ROLE_KEY: undefined, UNLOCK_ENABLED: 'true' })
  const stuck = (await read(await call('whoami'))).body.payments
  assert.equal(stuck.enabled, false)
  assert.ok(stuck.problems.some(p => /SUPABASE_SERVICE_ROLE_KEY/.test(p)))
  boot({ STRIPE_SECRET_KEY: 'oops', UNLOCK_PRICE: 'lots', UNLOCK_ENABLED: 'true' })
  const typos = (await read(await call('whoami'))).body.payments
  assert.ok(typos.problems.some(p => /STRIPE_SECRET_KEY/.test(p)) && typos.problems.some(p => /UNLOCK_PRICE/.test(p)))
})

test('whoami says whether the short ad before each unit is on, and what is wrong with the settings, without sending anything private', async () => {
  const ADS_KEYS = { ADS_ENABLED: undefined, AD_IMAGE_URL: undefined, AD_VIDEO_URL: undefined, AD_TITLE: undefined, AD_TEXT: undefined, AD_LINK_URL: undefined, AD_SPONSOR: undefined, AD_ALT: undefined, AD_SECONDS: undefined }
  boot(ADS_KEYS)
  const off = (await read(await call('whoami'))).body.ads
  assert.deepEqual(off, { enabled: false, custom: false, seconds: 8, sponsor: '', media: 'words', link: false, problems: [] })

  boot({ ...ADS_KEYS, ADS_ENABLED: 'true' })
  const house = (await read(await call('whoami'))).body.ads
  assert.deepEqual(house, { enabled: true, custom: false, seconds: 8, sponsor: '', media: 'words', link: false, problems: [] })

  boot({ ...ADS_KEYS, ADS_ENABLED: 'true', AD_IMAGE_URL: 'https://cdn.example.org/a.jpg', AD_ALT: 'A student', AD_LINK_URL: 'https://example.org/join', AD_SPONSOR: 'Acme Prep', AD_SECONDS: '12' })
  const own = (await read(await call('whoami'))).body.ads
  assert.deepEqual(own, { enabled: true, custom: true, seconds: 12, sponsor: 'Acme Prep', media: 'picture', link: true, problems: [] })

  boot({ ...ADS_KEYS, ADS_ENABLED: 'maybe', AD_IMAGE_URL: 'http://cdn.example.org/a.jpg', AD_TITLE: 'Hi' })
  const typos = (await read(await call('whoami'))).body.ads
  assert.equal(typos.enabled, false)
  assert.ok(typos.problems.some(p => /ADS_ENABLED "maybe"/.test(p)), 'a switch that is not true or false is named')
  assert.ok(typos.problems.some(p => /AD_IMAGE_URL/.test(p)), 'an address that cannot be used is named')

  // the roster carries the same summary, so the setup screen stays current without a second request
  boot({ ...ADS_KEYS, ADS_ENABLED: 'true' })
  assert.deepEqual((await read(await call('roster'))).body.meta.ads, (await read(await call('whoami'))).body.ads)
})

test('the roster carries the same payments summary, so the setup screen stays current without a second request', async () => {
  boot({ PAYSTACK_SECRET_KEY: 'sk_test_abcdefgh12345678', UNLOCK_PRICE: '500', UNLOCK_CURRENCY: 'ngn', UNLOCK_ENABLED: 'true' })
  const body = (await read(await call('roster'))).body
  assert.equal(body.meta.payments.enabled, true)
  assert.equal(body.meta.payments.provider, 'paystack')
  assert.equal(body.meta.payments.price.currency, 'NGN')
  assert.deepEqual(body.meta.payments, (await read(await call('whoami'))).body.payments)
  assert.ok(!JSON.stringify(body).includes('sk_test_abcdefgh12345678'), 'the key itself is never sent')
})

test('the payments summary names Flutterwave, says its notifications still need the secret hash until it is set, and flags a key of the wrong kind', async () => {
  const key = 'FLWSECK_TEST-abcdefgh12345678abcdefgh-X', hash = 'a-long-random-secret-hash-123'
  boot({ FLUTTERWAVE_SECRET_KEY: key, UNLOCK_PRICE: '500', UNLOCK_CURRENCY: 'ngn', UNLOCK_ENABLED: 'true' })
  const first = (await read(await call('whoami'))).body.payments
  assert.deepEqual([first.enabled, first.provider, first.test, first.webhook], [true, 'flutterwave', true, false])
  assert.equal(first.price.currency, 'NGN')
  boot({ FLUTTERWAVE_SECRET_KEY: key, FLUTTERWAVE_SECRET_HASH: hash, UNLOCK_ENABLED: 'true' })
  const second = (await read(await call('whoami'))).body
  assert.equal(second.payments.webhook, true)
  assert.ok(!JSON.stringify(second).includes(key) && !JSON.stringify(second).includes(hash), 'neither the key nor the secret hash is ever sent')
  boot({ FLUTTERWAVE_SECRET_KEY: 'FLWSECK_TEST7a5f3e9c2b1d', FLUTTERWAVE_SECRET_HASH: undefined, UNLOCK_ENABLED: 'true' })      // the encryption key, pasted by mistake
  const wrong = (await read(await call('whoami'))).body.payments
  assert.equal(wrong.enabled, false)
  assert.ok(wrong.problems.some(p => /FLUTTERWAVE_SECRET_KEY/.test(p)))
})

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
  assert.equal(backend.gasCalls.length, 3, 'emails go to the script in groups of 10')
  assert.equal(backend.mail.length, 25)
  assert.ok(backend.calls.length <= 8, `made ${backend.calls.length} outgoing calls`)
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

// ── email details: who it is from, replies, problems ─────────────────────────

test('a mentor\'s email comes from ELLTPulse and never shows the mentor\'s name or address', async () => {
  boot()
  await call('broadcast', { userIds: [AMINA.id], subject: 'Well done', message: 'Hi {name}' })
  const m = backend.mail[0]
  assert.equal(m.name, 'ELLTPulse')
  assert.equal(m.replyTo, undefined)
  assert.equal(m.subject, 'Well done')
  assert.match(m.text, /Hi Amina/)
  assert.match(m.html, /From ELLTPulse/)
  assert.match(m.html, /The ELLTPulse team/)
  assert.match(m.text, /The ELLTPulse team/)
  for (const part of [m.name, m.subject, m.html, m.text, String(m.replyTo)]) assert.ok(!/Coach|Ada|coach@example\.com/.test(part), 'the mentor\'s name or address leaked')
})

test('EMAIL_REPLY_TO sends replies to one shared address, and a bad value is ignored', async () => {
  boot({ EMAIL_REPLY_TO: 'hello@example.org' })
  await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' })
  assert.equal(backend.mail[0].replyTo, 'hello@example.org')
  boot({ EMAIL_REPLY_TO: 'not an address\r\nBcc: x@y.z' })
  await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' })
  assert.equal(backend.mail[0].replyTo, undefined, 'a bad value is dropped; the mentor\'s address is not the fallback')
})

test('a mentor with no name still gets a sensible sender and greeting', async () => {
  boot({}, { tokens: { 'tok-mentor': { ...MENTOR, user_metadata: {} } } })
  await call('broadcast', { userIds: [NEWBIE.id], subject: 's', message: 'Hello {name}' })
  assert.equal(backend.mail[0].name, 'ELLTPulse')
  assert.match(backend.mail[0].text, /Hello there/, 'a student with no name is greeted as "there", not by their email address')
})

test('the logo and button point at SITE_URL when it is set', async () => {
  boot({ SITE_URL: 'https://learn.example.org/' })
  await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' })
  assert.match(backend.mail[0].html, /src="https:\/\/learn\.example\.org\/brand\/mascot-email\.png"/)
  assert.match(backend.mail[0].html, /href="https:\/\/learn\.example\.org\/today"/)
})

test('without SITE_URL a mentor email links to the address the mentor is on, and an unconnected Vercel domain is ignored', async () => {
  boot({ SITE_URL: undefined, VERCEL_PROJECT_PRODUCTION_URL: 'www.parked.example' })
  await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' })
  assert.match(backend.mail[0].html, /src="https:\/\/app\.test\/brand\/mascot-email\.png"/)
  assert.ok(!backend.mail[0].html.includes('parked.example'))
  assert.equal((await read(await call('whoami'))).body.siteSet, false, 'a Vercel domain alone does not count as setting the address')
  boot({ SITE_URL: 'https://learn.example.org' })
  assert.equal((await read(await call('whoami'))).body.siteSet, true)
})

test('a wrong script secret is explained, nothing counts against the daily limit, and everyone is listed as not sent', async () => {
  boot({ APPS_SCRIPT_SECRET: 'wrong-secret' })
  const r = (await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 's', message: 'm' }))).body
  assert.deepEqual([r.ok, r.sent, r.failed.length, r.problem], [true, 0, 2, 'unauthorized'])
  assert.match(r.problemMessage, /APPS_SCRIPT_SECRET/)
  assert.ok(!JSON.stringify(r).includes('wrong-secret'))
  assert.equal(backend.mail.length, 0)
})

test('hitting Google\'s daily limit sends what fits and says why the rest did not go', async () => {
  boot({}, { gasQuota: 1 })
  const r = (await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 's', message: 'm' }))).body
  assert.deepEqual([r.sent, r.failed.length, r.problem], [1, 1, 'quota'])
  assert.equal(r.remaining, 0)
})

test('the broadcast reply tells the mentor how many emails Google will still allow today', async () => {
  boot({}, { gasQuota: 100 })
  const r = (await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 's', message: 'm' }))).body
  assert.equal(r.remaining, 98)
})

test('an original (version 1) Apps Script keeps working until it is replaced', async () => {
  boot({}, { gasVersion: 1 })
  const r = (await read(await call('broadcast', { userIds: [AMINA.id, KOFI.id], subject: 's', message: 'Hi {name}' }))).body
  assert.deepEqual([r.sent, r.failed.length, r.problem], [2, 0, undefined])
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['amina@example.com', 'kofi@example.com'])
  assert.match(backend.mail[0].html, /<!DOCTYPE html>/)
})

// ── test emails ──────────────────────────────────────────────────────────────

test('test_email goes only to the signed-in mentor, whatever the browser asks for', async () => {
  boot()
  const r = await read(await call('test_email', { subject: 'Tips', message: 'Hello {name}', to: ['attacker@evil.test'], userIds: [AMINA.id] }))
  assert.deepEqual([r.status, r.body.ok, r.body.sent, r.body.to], [200, true, 1, 'coach@example.com'])
  assert.deepEqual(backend.mail.map(m => m.to[0]), ['coach@example.com'])
  assert.equal(backend.mail[0].subject, '[Test] Tips')
  assert.match(backend.mail[0].html, /Test email/)
  assert.match(backend.mail[0].text, /Hello Coach/, 'the mentor sees their own first name where {name} was typed')
})

test('test_email can send a sample daily reminder, and needs a message only for the other kind', async () => {
  boot()
  const ok = await read(await call('test_email', { kind: 'reminder' }))
  assert.equal(ok.body.sent, 1)
  assert.match(backend.mail[0].subject, /^\[Sample\] Day 6 of 30/)
  assert.match(backend.mail[0].html, /Sample email/)
  assert.equal((await call('test_email', { subject: '', message: '' })).status, 400)
})

test('test_email can send a sample of each automatic email: welcome, come-back note and weekly summary', async () => {
  boot()
  const subjects = {}
  for (const [name, body] of Object.entries({
    welcome: { kind: 'welcome' },
    nudge: { kind: 'nudge' },
    nudgeStart3: { kind: 'nudge', variant: 'start', stage: 3 },
    nudgeReturn2: { kind: 'nudge', variant: 'return', stage: 2 },
    weekly: { kind: 'weekly' },
  })) {
    const r = await read(await call('test_email', body))
    assert.deepEqual([r.status, r.body.ok, r.body.sent, r.body.to], [200, true, 1, 'coach@example.com'], name)
    subjects[name] = backend.mail.at(-1).subject
  }
  assert.deepEqual(subjects, {
    welcome: '[Sample] Welcome to ELLTPulse, Coach',
    nudge: '[Sample] A short session today keeps your progress going',
    nudgeStart3: '[Sample] Your ELLTPulse account is ready when you are',
    nudgeReturn2: '[Sample] Ready to pick up where you left off?',
    weekly: '[Sample] Your week on ELLTPulse: 4 days of practice',
  })
  assert.deepEqual([...new Set(backend.mail.map(m => m.to[0]))], ['coach@example.com'], 'only ever the mentor')
  assert.ok(backend.mail.every(m => m.name === 'ELLTPulse' && /Sample email/.test(m.html)))
})

test('a sample of an automatic email is sent as students get it: from ELLTPulse, with a working unsubscribe link for the mentor\'s own account, and replies only where EMAIL_REPLY_TO says', async () => {
  boot()
  await call('test_email', { kind: 'weekly' })
  const m = backend.mail[0]
  assert.equal(m.replyTo, undefined, 'no reply address is invented from the mentor\'s own email')
  const href = /href="([^"]*\/api\/email\?[^"]*)"/.exec(m.html)[1].replace(/&amp;/g, '&')
  const u = new URL(href)
  assert.equal(u.searchParams.get('u'), MENTOR.id)
  assert.equal(await checkToken(SERVICE, MENTOR.id, u.searchParams.get('t')), true)
  assert.ok(!/reply to this email/i.test(m.text))
  boot({ EMAIL_REPLY_TO: 'help@example.org' })
  await call('test_email', { kind: 'welcome' })
  assert.equal(backend.mail[0].replyTo, 'help@example.org')
  assert.match(backend.mail[0].text, /Just reply to this email/)
})

test('a sample email ignores a made-up stage or variant and cannot be aimed at a student', async () => {
  boot()
  await call('test_email', { kind: 'nudge', variant: 'bogus', stage: 99, to: ['x@evil.test'], userIds: [AMINA.id] })
  assert.equal(backend.mail[0].subject, '[Sample] A short session today keeps your progress going')
  assert.deepEqual(backend.mail.map(m => m.to[0]), ['coach@example.com'])
  assert.equal((await call('test_email', { kind: 'nonsense' })).status, 400, 'an unknown kind needs a subject and message like any custom test')
})

test('test_email is for mentors only, needs email set up, and counts toward the daily limit', async () => {
  boot()
  assert.equal((await call('test_email', { kind: 'reminder' }, 'tok-amina')).status, 403)
  boot({ APPS_SCRIPT_SECRET: undefined })
  assert.equal((await read(await call('test_email', { kind: 'reminder' }))).body.error, 'needs_email')
  // The daily count is kept per mentor, so use a mentor no earlier test has used.
  const fresh = { id: '00000000-0000-4000-8000-0000000000d4', email: 'second@example.com', email_confirmed_at: '2026-01-01', user_metadata: { full_name: 'Second Mentor' } }
  boot({}, { tokens: { ...tokens, 'tok-fresh': fresh } })
  for (let i = 0; i < 150; i++) { const r = await read(await call('test_email', { kind: 'reminder' }, 'tok-fresh')); assert.equal(r.body.sent, 1, `email ${i + 1}`) }
  assert.equal((await call('test_email', { kind: 'reminder' }, 'tok-fresh')).status, 429)
  assert.equal((await call('broadcast', { userIds: [AMINA.id], subject: 's', message: 'm' }, 'tok-fresh')).status, 429, 'the limit is shared with broadcasts')
})
