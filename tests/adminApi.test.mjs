import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/admin.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { checkToken } from '../src/lib/email/unsubscribe.js'

// ── people ───────────────────────────────────────────────────────────────────
const OWNER  = { id: '00000000-0000-4000-8000-000000000001', email: 'owner@example.com', email_confirmed_at: '2026-01-01', created_at: iso(200), user_metadata: { full_name: 'Olu Owner' } }
const COACH  = { id: '00000000-0000-4000-8000-000000000002', email: 'coach@example.com', email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: 'Coach Ada' } }
const AMINA  = { id: '00000000-0000-4000-8000-0000000000a1', email: 'amina@example.com', email_confirmed_at: '2026-01-01', created_at: iso(40), last_sign_in_at: iso(0), user_metadata: { full_name: 'Amina Yusuf' },
  app_metadata: { unlocks: { learn: { at: iso(30), provider: 'stripe', ref: 'ch_1', amount: 15, currency: 'USD' } } } }
const KOFI   = { id: '00000000-0000-4000-8000-0000000000b2', email: 'kofi@example.com', email_confirmed_at: '2026-01-01', created_at: iso(12), user_metadata: { full_name: 'Kofi <b>Mensah</b>' }, app_metadata: {} }
const NEWBIE = { id: '00000000-0000-4000-8000-0000000000c3', email: 'newbie@example.com', email_confirmed_at: '2026-01-01', created_at: iso(6), user_metadata: {}, app_metadata: {} }
const FRESH  = { id: '00000000-0000-4000-8000-0000000000d4', email: 'fresh@example.com', email_confirmed_at: '2026-01-01', created_at: iso(0, 0), user_metadata: { full_name: 'Fresh Face' }, app_metadata: {} }
const GHOST  = { id: '00000000-0000-4000-8000-0000000000e5', email: 'ghost@example.com', email_confirmed_at: null, created_at: iso(5), user_metadata: {}, app_metadata: {} }
const ROSA   = { id: '00000000-0000-4000-8000-0000000000f6', email: 'rosa@example.com', email_confirmed_at: '2026-01-01', created_at: iso(3), last_sign_in_at: iso(1), user_metadata: { full_name: 'Rosa Diaz' }, app_metadata: { email_off: '2026-12-26' } }
const TUNDE  = { id: '00000000-0000-4000-8000-0000000000a7', email: 'tunde@example.com', email_confirmed_at: '2026-01-01', created_at: iso(70), banned_until: '2099-01-01T00:00:00Z', user_metadata: { full_name: 'Tunde B' }, app_metadata: {} }
const everyone = [OWNER, COACH, AMINA, KOFI, NEWBIE, FRESH, GHOST, ROSA, TUNDE]
const tokens = {
  'tok-owner': OWNER, 'tok-coach': COACH, 'tok-amina': AMINA, 'tok-kofi': KOFI,
  'tok-unconfirmed': { ...OWNER, email_confirmed_at: null },
}

const row = (u, days, skill = 'listening', extra = {}) => ({ user_id: u.id, skill, test_id: `T-${skill}-${days}-${Math.random()}`, test_title: 'A test', completed_at: iso(days), ...extra })
const makeResults = () => [
  row(AMINA, 0, 'listening', { score: 8, total: 10 }),
  row(AMINA, 1, 'reading', { test_id: 'game:learn:u1:l2', test_title: 'Unit 1 lesson 2', score: 4, total: 5 }),
  row(AMINA, 2, 'reading', { test_id: 'game:daily5:2026-12-26', score: 5, total: 5 }),
  row(AMINA, 3, 'reading', { test_id: 'det:rc:s1', score: 7, total: 10 }),
  row(KOFI, 9, 'reading', { score: 6, total: 10 }),
  row(ROSA, 1, 'writing', { band_score: 6, essay_text: 'My essay about cities. '.repeat(10), feedback: 'Good start, watch your tenses.' }),
  row(COACH, 0, 'speaking'),
]
const makeSchedules = () => [{ user_id: AMINA.id, user_email: AMINA.email, period: '1_month', start_date: iso(5).slice(0, 10), completed_sessions: {}, email_reminders: true }]

let backend, realFetch, logRows
const saved = {}
function setEnv(over = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ADMIN_EMAILS: 'owner@example.com', MENTOR_EMAILS: 'coach@example.com',
    APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz', SITE_URL: 'https://elltpulse.com', EMAIL_REPLY_TO: undefined, EMAIL_LINK_SECRET: undefined, CRON_ENABLED: undefined, CRON_SECRET: undefined, GEMINI_API_KEY: undefined, LIFECYCLE_EMAILS: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(over)]) { if (!(k in saved)) saved[k] = process.env[k] }   // every key a test touches is put back afterwards
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
function boot(over = {}, data = {}) {
  setEnv(over)
  logRows = 'adminLog' in data ? data.adminLog : []
  backend = makeBackend({ tokens, users: everyone, schedules: makeSchedules(), results: makeResults(), profiles: [], adminLog: logRows, ...data })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const call = (action, extra = {}, token = 'tok-owner', method = 'POST') => handler(new Request('https://app.test/api/admin', {
  method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: method === 'POST' ? JSON.stringify({ action, tz: 0, ...extra }) : undefined,
}))
const read = async res => ({ status: res.status, body: await res.json() })
const ok = async (action, extra, token) => { const r = await read(await call(action, extra, token)); assert.equal(r.status, 200, `${action}: ${JSON.stringify(r.body)}`); return r.body }

// ── who may come in ──────────────────────────────────────────────────────────

test('only POST is accepted, and a missing or false sign-in is turned away', async () => {
  boot()
  assert.equal((await call('overview', {}, 'tok-owner', 'GET')).status, 405)
  assert.equal((await call('whoami', {}, null)).status, 401)
  assert.equal((await call('whoami', {}, 'tok-nonsense')).status, 401)
})

test('a student asking whoami gets a quiet "no", and nothing else is open to them', async () => {
  boot()
  assert.deepEqual(await read(await call('whoami', {}, 'tok-amina')), { status: 200, body: { ok: true, admin: false } })
  for (const action of ['overview', 'users', 'export', 'user', 'activity', 'system', 'history', 'visits', 'email_audiences', 'email_ids', 'email_history', 'email_test', 'email_send', 'schedule_list', 'schedule_create', 'schedule_cancel', 'digest_get', 'digest_set', 'digest_now', 'league', 'league_act', 'league_dismiss', 'chat', 'chat_dismiss', 'chat_ban', 'block', 'unblock', 'confirm', 'delete', 'gift', 'revoke', 'note', 'nonsense']) {
    const r = await read(await call(action, { userId: KOFI.id, userIds: [KOFI.id], subject: 's', message: 'm', campaign: 'abcdefgh' }, 'tok-amina'))
    assert.equal(r.status, 403, action)
    assert.equal(r.body.error, 'forbidden')
    assert.ok(!JSON.stringify(r.body).includes('kofi@example.com'))
  }
  assert.ok(!backend.calls.some(c => c.isService), 'the service key was never used for a student')
  assert.equal(backend.mail.length, 0)
})

test('an unconfirmed address is not an admin, and a mentor who is not listed is not one either once ADMIN_EMAILS is set', async () => {
  boot()
  assert.deepEqual((await read(await call('whoami', {}, 'tok-unconfirmed'))).body, { ok: true, admin: false })
  assert.equal((await call('overview', {}, 'tok-unconfirmed')).status, 403)
  assert.deepEqual((await read(await call('whoami', {}, 'tok-coach'))).body, { ok: true, admin: false })
  assert.equal((await call('overview', {}, 'tok-coach')).status, 403)
})

test('the owner is told what level they have and what is switched on', async () => {
  boot()
  const w = await ok('whoami')
  assert.deepEqual([w.admin, w.level, w.service, w.mailer, w.canSend, w.source], [true, 'owner', true, true, true, 'ADMIN_EMAILS'])
  boot({ APPS_SCRIPT_URL: undefined })
  const w2 = await ok('whoami')
  assert.deepEqual([w2.mailer, w2.canSend], [false, false])
})

test('until ADMIN_EMAILS is set a mentor can look around but only send a test to themself', async () => {
  boot({ ADMIN_EMAILS: undefined })
  const w = await ok('whoami', {}, 'tok-coach')
  assert.deepEqual([w.level, w.source, w.canSend], ['viewer', 'the mentor list', false])
  const o = await ok('overview', {}, 'tok-coach')
  assert.equal(o.kpi.learners, 8, 'with ADMIN_EMAILS unset the owner is not on any staff list yet, so they are counted like anyone')
  for (const action of ['email_send', 'schedule_create', 'schedule_cancel', 'digest_set', 'block', 'unblock', 'confirm', 'delete', 'gift', 'revoke', 'note']) {
    const r = await read(await call(action, { userId: KOFI.id, userIds: [KOFI.id], subject: 's', message: 'm', campaign: 'abcdefgh', confirm: KOFI.email, text: 'x', audience: 'all', sendAt: new Date(Date.now() + 86400000).toISOString(), id: '11111111-1111-4111-8111-111111111111', on: true }, 'tok-coach'))
    assert.equal(r.status, 403, action)
    assert.equal(r.body.error, 'view_only', action)
  }
  assert.equal(backend.mail.length, 0)
  assert.equal(backend.state.users.length, everyone.length, 'nobody was changed')
  const t = await ok('email_test', { subject: 'Hello', message: 'Hi {name}' }, 'tok-coach')
  assert.equal(t.sent, 1)
  assert.deepEqual(backend.mail.map(m => m.to), [['coach@example.com']])
})

test('without the service key the area says what is missing instead of showing nothing', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  assert.equal((await ok('whoami')).service, false)
  const r = await read(await call('overview'))
  assert.equal(r.status, 409)
  assert.equal(r.body.error, 'needs_service_key')
})

test('a service key Supabase refuses is reported as that, not as a vague failure', async () => {
  boot({ SUPABASE_SERVICE_ROLE_KEY: 'a-wrong-service-key' })
  const r = await read(await call('overview'))
  assert.equal(r.status, 502)
  assert.equal(r.body.error, 'bad_service_key')
})

test('missing Supabase settings is a server error, not a crash; an unknown action is a plain 400', async () => {
  boot({ VITE_SUPABASE_URL: undefined })
  assert.equal((await read(await call('whoami'))).body.error, 'not_configured')
  boot()
  const r = await read(await call('nonsense'))
  assert.deepEqual([r.status, r.body.error], [400, 'bad_request'])
})

test('answers are never cached and never contain a secret', async () => {
  boot({}, { adminLog: [] })
  for (const [action, extra] of [['whoami'], ['overview'], ['users'], ['user', { userId: ROSA.id }], ['activity'], ['system'], ['email_audiences'], ['history']]) {
    const res = await call(action, extra)
    assert.equal(res.headers.get('cache-control'), 'no-store', action)
    const body = await res.text()
    assert.ok(!body.includes(SERVICE) && !body.includes('gas-secret-xyz') && !body.includes(ANON), `${action} leaked a key`)
  }
})

// ── overview, users, one person, activity ────────────────────────────────────

test('the overview counts the learners and leaves staff out', async () => {
  boot()
  const o = await ok('overview')
  const k = o.kpi
  assert.deepEqual([k.accounts, k.learners, k.staff, k.confirmed, k.unconfirmed, k.blocked], [9, 7, 2, 6, 1, 1])
  assert.deepEqual(k.new, { today: 1, week: 4, month: 5 })
  assert.deepEqual(k.active, { today: 1, week: 2, month: 3 })
  assert.deepEqual(k.attempts, { today: 1, week: 5, month: 6 })
  assert.deepEqual([k.notStarted, k.quiet, k.activation, k.emailOff], [1, 2, 40, 1])
  assert.deepEqual(k.course, { paid: 1, gift: 0 })
  assert.equal(o.series.length, 30)
  assert.deepEqual(o.kinds.map(x => x.kind), ['learn', 'game', 'listening', 'reading', 'writing', 'det'])
  assert.equal(o.meta.truncated, false)
  assert.ok(!JSON.stringify(o).includes('coach@example.com'), 'staff are not listed among the newest people')
})

test('the Users list filters, searches, sorts and pages on the server', async () => {
  boot()
  const fresh = await ok('users', { filter: 'new7' })
  assert.deepEqual(fresh.rows.map(r => r.name), ['Fresh Face', 'Rosa Diaz', 'ghost', 'newbie'])
  assert.equal(fresh.total, 4)
  assert.equal(fresh.counts.all, 9)
  assert.deepEqual((await ok('users', { filter: 'quiet' })).rows.map(r => r.name).sort(), ['Kofi <b>Mensah</b>', 'Tunde B'], 'names come back as plain text, for the screen to escape')
  assert.deepEqual((await ok('users', { q: 'AMINA' })).rows.map(r => r.email), ['amina@example.com'])
  assert.deepEqual((await ok('users', { filter: 'staff' })).rows.map(r => r.email).sort(), ['coach@example.com', 'owner@example.com'])
  assert.equal((await ok('users', { filter: 'nonsense' })).total, 9)
  const page2 = await ok('users', { sort: 'name', page: 2 })
  assert.deepEqual([page2.page, page2.pages, page2.rows.length], [1, 1, 9], 'a short list is one page')
  const row = (await ok('users', { q: 'rosa' })).rows[0]
  assert.deepEqual([row.emailOff, row.confirmed, row.blocked, row.course], [true, true, false, null])
})

test('the export has every account, newest first', async () => {
  boot()
  const x = await ok('export')
  assert.equal(x.rows.length, 9)
  assert.equal(x.rows[0].email, 'fresh@example.com')
  assert.ok(x.rows.every(r => 'email' in r && 'joinedAt' in r && 'confirmed' in r))
})

test('one person: details, practice history, writing work and what the admins did about them', async () => {
  boot({}, { adminLog: [{ id: 1, at: iso(2), admin: 'owner@example.com', kind: 'note', target: ROSA.id, detail: { text: 'Asked for a refund' } }, { id: 2, at: iso(1), admin: 'owner@example.com', kind: 'note', target: KOFI.id, detail: { text: 'not hers' } }] })
  const u = await ok('user', { userId: ROSA.id })
  assert.equal(u.account.email, 'rosa@example.com')
  assert.equal(u.account.emailOff, true)
  assert.equal(u.student.name, 'Rosa Diaz')
  assert.equal(u.history.length, 1)
  assert.equal(u.history[0].what, 'a Writing test')
  assert.ok(u.work[0].text.startsWith('My essay about cities.'))
  assert.equal(u.work[0].feedback, 'Good start, watch your tenses.')
  assert.equal(u.details.emailOffAt, '2026-12-26')
  assert.deepEqual([u.isSelf, u.isStaff, u.level], [false, false, 'owner'])
  assert.deepEqual(u.log.rows.map(r => r.detail.text), ['Asked for a refund'], 'only notes about this person')
  assert.equal(u.log.ready, true)
  assert.equal((await ok('user', { userId: OWNER.id })).isSelf, true)
  assert.equal((await ok('user', { userId: COACH.id })).isStaff, true)
  assert.equal((await read(await call('user', { userId: '00000000-0000-4000-8000-0000000000ff' }))).status, 404)
  assert.equal((await read(await call('user', { userId: 'nonsense' }))).status, 400)
})

test('the paid course shows on a person', async () => {
  boot()
  const u = await ok('user', { userId: AMINA.id })
  assert.equal(u.account.course, 'paid')
  assert.equal(u.details.unlock.provider, 'stripe')
})

test('the activity feed is newest first, staff left out, and pages back with "before"', async () => {
  boot()
  const a = await ok('activity')
  assert.ok(a.events.length > 8)
  assert.ok(a.events.every((e, i, all) => i === 0 || all[i - 1].at >= e.at))
  assert.ok(!a.events.some(e => e.name === 'Coach Ada'))
  assert.ok(a.events.some(e => e.type === 'practice' && e.what === 'a Learn lesson' && e.name === 'Amina Yusuf'))
  assert.ok(a.events.some(e => e.type === 'signup' && e.name === 'Fresh Face'))
  assert.ok(a.events.some(e => e.type === 'signin' && e.name === 'Rosa Diaz'))
  assert.equal((await ok('activity', { includeStaff: true })).events.some(e => e.name === 'Coach Ada'), true)
  const older = await ok('activity', { before: iso(2) })
  assert.ok(older.events.length > 0 && older.events.every(e => e.at < iso(2)))
  assert.equal((await ok('activity', { before: 'not a date' })).events.length, a.events.length, 'a bad "before" is ignored')
})

// ── system ───────────────────────────────────────────────────────────────────

test('the system screen says what is on and healthy with yes and no, never with a key', async () => {
  boot({ CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret-value', GEMINI_API_KEY: 'gem-key-value', EMAIL_REPLY_TO: 'help@example.org' }, { adminLog: null })
  const r = await read(await call('system'))
  const s = r.body
  assert.equal(r.status, 200)
  assert.deepEqual([s.database.serviceKey, s.database.tables.results, s.database.tables.schedules, s.database.tables.profiles, s.database.tables.adminLog], ['ok', 'ok', 'ok', 'ok', 'missing'])
  assert.deepEqual([s.email.configured, s.email.replyTo, s.email.siteSet, s.email.linkSecret, s.email.ownLinkSecret], [true, true, true, true, false])
  assert.deepEqual(s.cron, { enabled: true, secret: true })
  assert.deepEqual([s.ai.key, s.ai.dailyLimit], [true, 40])
  assert.deepEqual([s.access.level, s.access.source, s.access.admins], ['owner', 'ADMIN_EMAILS', 1])
  const text = JSON.stringify(s)
  for (const secret of [SERVICE, 'gas-secret-xyz', 'cron-secret-value', 'gem-key-value', ANON, 'help@example.org']) assert.ok(!text.includes(secret), `leaked ${secret}`)
  boot({}, { adminLog: [] })
  assert.equal((await ok('system')).database.tables.adminLog, 'ok')
})

// ── email ────────────────────────────────────────────────────────────────────

test('each group says how many people it holds and how many of them can be written to', async () => {
  boot()
  const r = await ok('email_audiences')
  assert.deepEqual(r.audiences.map(a => [a.key, a.total, a.count]), [
    ['all', 9, 6], ['new7', 4, 2], ['notstarted', 1, 1], ['active7', 2, 1], ['quiet', 2, 1], ['regulars', 0, 0], ['learn', 1, 1], ['ai', 1, 0],
    ['exam7', 0, 0], ['exam30', 0, 0], ['examdone', 0, 0], ['noexam', 6, 4], ['hasplan', 1, 1], ['noplan', 5, 3], ['course', 1, 1],
  ])
  assert.ok(r.audiences.every(a => a.set && a.label && a.hint), 'each group says which kind it is, so the screen can list them under headings')
  assert.equal(r.mail.configured, true)
  assert.equal(r.mail.batch, 25)
})

const EXAMER = { id: '00000000-0000-4000-8000-0000000000aa', email: 'examer@example.com', email_confirmed_at: '2026-01-01', created_at: iso(20), user_metadata: { full_name: 'Exam Er', exam: { type: 'IELTS', date: new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10), target: '7.0' } }, app_metadata: {} }

test('the exam and plan groups come from what the app already stores, for the list, the email screen and the send', async () => {
  boot({}, { users: [...everyone, EXAMER], schedules: [...makeSchedules(), { user_id: EXAMER.id, user_email: EXAMER.email, period: '1_month', start_date: iso(1).slice(0, 10), completed_sessions: {}, email_reminders: false }] })
  const list = await ok('users', { filter: 'exam7' })
  assert.deepEqual(list.rows.map(r => r.name), ['Exam Er'])
  assert.deepEqual([list.counts.exam7, list.counts.exam30, list.counts.examdone, list.counts.hasplan], [1, 1, 0, 2])
  assert.equal(list.rows[0].examDate, EXAMER.user_metadata.exam.date, 'the row carries the date, so the CSV can show it')
  assert.equal((await ok('overview')).kpi.examWeek, 1, 'the Overview tile and the list agree')
  const aud = (await ok('email_audiences')).audiences
  assert.deepEqual(aud.filter(a => ['exam7', 'hasplan'].includes(a.key)).map(a => [a.key, a.count]), [['exam7', 1], ['hasplan', 2]])
  assert.deepEqual((await ok('email_ids', { audience: 'exam7' })).ids, [EXAMER.id])
  assert.deepEqual((await ok('users', { filter: 'noplan' })).rows.map(r => r.name).sort(), ['Fresh Face', 'Kofi <b>Mensah</b>', 'Rosa Diaz', 'Tunde B', 'newbie'].sort())
})

test('when the plans cannot be read nobody is called "without a plan"', async () => {
  boot()
  const inner = globalThis.fetch
  globalThis.fetch = (input, init) => (String(input?.url || input).includes('/rest/v1/student_schedules') ? Promise.resolve(new Response('boom', { status: 500 })) : inner(input, init))
  const r = await ok('users', { filter: 'noplan' })
  assert.deepEqual([r.total, r.counts.hasplan, r.counts.noplan], [0, 0, 0])
  assert.ok((await ok('overview')).kpi.learners > 0, 'everything else still works')
})

test('a group is turned into the people who can really be written to', async () => {
  boot()
  const ids = (await ok('email_ids', { audience: 'new7' })).ids
  assert.deepEqual(ids.sort(), [FRESH.id, NEWBIE.id].sort(), 'not the unconfirmed person, and not the one who unsubscribed')
  const all = await ok('email_ids', { audience: 'all' })
  assert.equal(all.count, 6)
  assert.equal(all.total, 9)
  assert.equal((await read(await call('email_ids', { audience: 'staff' }))).status, 400)
  assert.equal((await read(await call('email_ids', { audience: 'nonsense' }))).status, 400)
})

const send = (ids, extra = {}, token = 'tok-owner') => call('email_send', { userIds: ids, subject: 'Unit 8 is open', message: 'Hi {name}, there is a new unit.', campaign: 'camp0001', audience: 'new7', ...extra }, token)

test('an email goes to the people who can receive it, each with their own name and a signed unsubscribe link', async () => {
  boot()
  const r = await read(await send([AMINA.id, KOFI.id, ROSA.id, GHOST.id, TUNDE.id, '00000000-0000-4000-8000-0000000000ff']))
  assert.equal(r.status, 200)
  assert.equal(r.body.sent, 2)
  assert.deepEqual(r.body.skipped, { missing: 1, unconfirmed: 1, blocked: 1, unsubscribed: 1, noEmail: 0 })
  assert.equal(r.body.skippedTotal, 4)
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['amina@example.com', 'kofi@example.com'])
  const amina = backend.mail.find(m => m.to[0] === 'amina@example.com')
  assert.equal(amina.subject, 'Unit 8 is open')
  assert.equal(amina.name, 'ELLTPulse')
  assert.ok(amina.text.includes('Hi Amina, there is a new unit.'))
  assert.ok(amina.html.includes('Hi Amina, there is a new unit.'))
  const link = /a=off&u=([0-9a-f-]{36})&t=([A-Za-z0-9_-]{32})/.exec(amina.text)
  assert.ok(link, 'the small print has the unsubscribe link')
  assert.equal(link[1], AMINA.id)
  assert.equal(await checkToken(SERVICE, link[1], link[2]), true, 'the link is signed for exactly this person')
  assert.ok(!backend.mail.some(m => /rosa|ghost|tunde/.test(m.to[0])))
  assert.ok(backend.mail.every(m => m.key === `adm:camp0001:${m.html.match(/u=([0-9a-f-]{36})/)[1]}`))
})

test('what a person wrote in a name cannot turn into markup in the email', async () => {
  boot()
  await send([KOFI.id])
  assert.ok(!backend.mail[0].html.includes('<b>Mensah'))
})

test('sending the same email again does not email anyone twice', async () => {
  boot()
  const first = await ok('email_send', { userIds: [AMINA.id, KOFI.id], subject: 'Hello', message: 'Hi {name}', campaign: 'camp0002' })
  assert.equal(first.sent, 2)
  const again = await ok('email_send', { userIds: [AMINA.id, KOFI.id], subject: 'Hello', message: 'Hi {name}', campaign: 'camp0002' })
  assert.equal(again.duplicates, 2)
  assert.equal(backend.mail.length, 2, 'the mailer remembered')
  const other = await ok('email_send', { userIds: [AMINA.id], subject: 'Hello again', message: 'Different words', campaign: 'camp0003' })
  assert.equal(other.sent, 1)
  assert.equal(backend.mail.length, 3, 'a different email goes out')
})

test('a person the mailer could not reach is named, so the owner can try again', async () => {
  boot({}, { gasFails: ['kofi@example.com'] })
  const r = await ok('email_send', { userIds: [AMINA.id, KOFI.id], subject: 'Hello', message: 'Hi', campaign: 'camp0004' })
  assert.equal(r.sent, 1)
  assert.deepEqual(r.failed, [KOFI.id])
})

test('a wrong mailer secret is explained in words', async () => {
  boot({ APPS_SCRIPT_SECRET: 'not-the-secret' })
  const r = await ok('email_send', { userIds: [AMINA.id], subject: 'Hello', message: 'Hi', campaign: 'camp0005' })
  assert.equal(r.sent, 0)
  assert.equal(r.problem, 'unauthorized')
  assert.match(r.problemMessage, /did not accept the secret/)
})

test('an email needs a subject, a message, a campaign, some people (at most 25) and a button that stays on the site', async () => {
  boot()
  const bad = async (extra, status, error) => { const r = await read(await send([AMINA.id], extra)); assert.deepEqual([r.status, r.body.error], [status, error], JSON.stringify(extra)) }
  await bad({ subject: '' }, 400, 'bad_request')
  await bad({ message: '   ' }, 400, 'bad_request')
  await bad({ campaign: '' }, 400, 'bad_request')
  await bad({ campaign: 'has spaces!' }, 400, 'bad_request')
  await bad({ button: { label: 'Go', path: 'https://evil.example' } }, 400, 'bad_request')
  await bad({ button: { label: '', path: '/learn' } }, 400, 'bad_request')
  assert.equal((await read(await send([]))).status, 400)
  assert.equal((await read(await send(['not-an-id']))).status, 400)
  const many = Array.from({ length: 26 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`)
  assert.equal((await read(await send(many))).status, 413)
  assert.equal(backend.mail.length, 0)
  const good = await ok('email_send', { userIds: [AMINA.id], subject: 'Hello', message: 'Hi', campaign: 'camp0006', button: { label: 'Open Learn', path: '/learn' } })
  assert.equal(good.sent, 1)
  assert.ok(backend.mail[0].html.includes('https://elltpulse.com/learn'))
})

test('email that is not set up says so', async () => {
  boot({ APPS_SCRIPT_URL: undefined })
  const r = await read(await send([AMINA.id]))
  assert.deepEqual([r.status, r.body.error], [409, 'needs_email'])
  assert.equal((await read(await call('email_test', { subject: 's', message: 'm' }))).status, 409)
})

test('a test email goes only to the person asking, marked as a test', async () => {
  boot()
  const t = await ok('email_test', { subject: 'Preview me', message: 'Hi {name}', userIds: [KOFI.id], to: 'kofi@example.com' })
  assert.equal(t.to, 'owner@example.com')
  assert.deepEqual(backend.mail.map(m => m.to), [['owner@example.com']])
  assert.equal(backend.mail[0].subject, '[Test] Preview me')
  assert.ok(backend.mail[0].text.includes('Hi Olu'))
  assert.equal((await read(await call('email_test', { subject: '', message: 'x' }))).status, 400)
})

test('every batch is written to the admin history, and the history shows one line per campaign', async () => {
  boot()
  await ok('email_send', { userIds: [AMINA.id, KOFI.id], subject: 'Big news', message: 'Hi', campaign: 'camp0007', audience: 'all' })
  await ok('email_send', { userIds: [NEWBIE.id], subject: 'Big news', message: 'Hi', campaign: 'camp0007', audience: 'all' })
  assert.equal(logRows.length, 2)
  assert.deepEqual([logRows[0].kind, logRows[0].admin, logRows[0].detail.sent, logRows[0].detail.audience], ['email', 'owner@example.com', 2, 'all'])
  const h = await ok('email_history')
  assert.equal(h.ready, true)
  assert.deepEqual(h.campaigns.map(c => [c.campaign, c.subject, c.sent]), [['camp0007', 'Big news', 3]])
})

test('without the history table everything still works, and the screen is told why history is empty', async () => {
  boot({}, { adminLog: null })
  const r = await ok('email_send', { userIds: [AMINA.id], subject: 'Hello', message: 'Hi', campaign: 'camp0008' })
  assert.equal(r.sent, 1)
  assert.equal(r.logged, false)
  const h = await ok('email_history')
  assert.deepEqual([h.ready, h.missing, h.campaigns], [false, true, []])
  assert.equal((await ok('history')).missing, true)
})

// ── doing things to one person ───────────────────────────────────────────────

test('a person can be blocked and unblocked, and it is written down', async () => {
  boot()
  assert.equal((await ok('block', { userId: KOFI.id })).blocked, true)
  assert.ok(Date.parse(backend.state.users.find(u => u.id === KOFI.id).banned_until) > Date.now())
  const list = await ok('users', { filter: 'blocked' })
  assert.deepEqual(list.rows.map(r => r.email).sort(), ['kofi@example.com', 'tunde@example.com'])
  assert.equal((await ok('unblock', { userId: KOFI.id })).blocked, false)
  assert.equal(backend.state.users.find(u => u.id === KOFI.id).banned_until, null)
  assert.deepEqual(logRows.map(r => [r.kind, r.target, r.admin]), [['block', KOFI.id, 'owner@example.com'], ['unblock', KOFI.id, 'owner@example.com']])
})

test('an owner or a mentor on the staff list cannot be blocked, deleted or given anything, and neither can yourself', async () => {
  boot()
  for (const action of ['block', 'unblock', 'confirm', 'delete', 'gift', 'revoke']) {
    const own = await read(await call(action, { userId: OWNER.id, confirm: OWNER.email }))
    assert.deepEqual([own.status, own.body.error], [400, 'self'], action)
    const staff = await read(await call(action, { userId: COACH.id, confirm: COACH.email }))
    assert.deepEqual([staff.status, staff.body.error], [400, 'staff'], action)
  }
  assert.equal(backend.state.users.length, everyone.length)
  assert.equal(logRows.length, 0)
  assert.equal((await read(await call('block', { userId: '00000000-0000-4000-8000-0000000000ff' }))).status, 404)
  assert.equal((await read(await call('block', { userId: 'nonsense' }))).status, 400)
})

test('a failed save is reported and not written down as done', async () => {
  boot({}, { adminWriteFails: true })
  const r = await read(await call('block', { userId: KOFI.id }))
  assert.deepEqual([r.status, r.body.error], [502, 'upstream'])
  assert.equal(logRows.length, 0)
})

test('a person who never got the confirmation email can be confirmed by hand', async () => {
  boot()
  assert.equal((await ok('confirm', { userId: GHOST.id })).confirmed, true)
  assert.ok(backend.state.users.find(u => u.id === GHOST.id).email_confirmed_at)
  assert.equal(logRows[0].kind, 'confirm')
})

test('the full course can be given as a gift and taken back, but a payment is never touched', async () => {
  boot()
  const g = await ok('gift', { userId: NEWBIE.id })
  assert.equal(g.unlock.provider, 'mentor')
  assert.equal(backend.state.users.find(u => u.id === NEWBIE.id).app_metadata.unlocks.learn.by, OWNER.id)
  assert.equal((await ok('users', { q: 'newbie' })).rows[0].course, 'gift')
  assert.equal((await ok('revoke', { userId: NEWBIE.id })).unlock, null)
  assert.equal(backend.state.users.find(u => u.id === NEWBIE.id).app_metadata.unlocks, undefined)
  const paid = await read(await call('revoke', { userId: AMINA.id }))
  assert.deepEqual([paid.status, paid.body.error], [409, 'paid'])
  assert.equal(backend.state.users.find(u => u.id === AMINA.id).app_metadata.unlocks.learn.provider, 'stripe')
  assert.deepEqual(logRows.map(r => r.kind), ['gift', 'revoke'])
})

test('a private note is kept in the admin history and shows on the person, and needs that table', async () => {
  boot()
  const n = await ok('note', { userId: ROSA.id, text: '  Asked us to switch her emails back on.  ' })
  assert.equal(n.note.detail.text, 'Asked us to switch her emails back on.')
  const u = await ok('user', { userId: ROSA.id })
  assert.deepEqual(u.log.rows.map(r => [r.kind, r.detail.text]), [['note', 'Asked us to switch her emails back on.']])
  assert.equal((await read(await call('note', { userId: ROSA.id, text: '   ' }))).status, 400)
  boot({}, { adminLog: null })
  const r = await read(await call('note', { userId: ROSA.id, text: 'x' }))
  assert.deepEqual([r.status, r.body.error], [409, 'needs_log'])
  assert.equal((await ok('user', { userId: ROSA.id })).log.missing, true)
})

test('deleting an account needs the address typed, removes the rows first and the account last, and keeps no address in the history', async () => {
  boot()
  const wrong = await read(await call('delete', { userId: KOFI.id, confirm: 'someone@else.com' }))
  assert.deepEqual([wrong.status, wrong.body.error], [400, 'confirm_mismatch'])
  assert.equal((await read(await call('delete', { userId: KOFI.id }))).status, 400)
  assert.equal(backend.state.users.some(u => u.id === KOFI.id), true)

  const gone = await ok('delete', { userId: KOFI.id, confirm: ' Kofi@Example.com ' })
  assert.equal(gone.deleted, true)
  assert.equal(backend.state.users.some(u => u.id === KOFI.id), false)
  const deletes = backend.calls.filter(c => c.method === 'DELETE')
  assert.deepEqual(deletes.map(c => c.path.split('/').slice(-1)[0]).slice(0, 4), ['admin_log', 'ellt_test_results', 'student_schedules', 'profiles'], 'what the history says about them, then their rows')
  assert.ok(deletes.at(-1).path.startsWith('/auth/v1/admin/users/'), 'the sign-in account goes last')
  assert.ok(deletes.every(c => c.url.includes(KOFI.id)))
  assert.deepEqual([logRows.at(-1).kind, logRows.at(-1).target], ['delete', KOFI.id])
  assert.ok(!JSON.stringify(logRows).includes('kofi@example.com'), 'the deleted address is not kept')
  assert.equal((await ok('overview')).kpi.accounts, 8)
})

test('deleting someone also clears what the history said about them, including their address and any private note', async () => {
  boot()
  await ok('block', { userId: KOFI.id })
  await ok('note', { userId: KOFI.id, text: 'Asked us to remove his data' })
  await ok('block', { userId: ROSA.id })
  assert.equal(logRows.filter(r => r.target === KOFI.id).length, 2)
  await ok('delete', { userId: KOFI.id, confirm: KOFI.email })
  assert.deepEqual(logRows.map(r => [r.kind, r.target]), [['block', ROSA.id], ['delete', KOFI.id]], 'only the deletion itself is left, and the other person\'s line is untouched')
  assert.ok(!JSON.stringify(logRows).includes('kofi@'), 'no address is left for the deleted person')
})

test('if deleting fails half-way the account is still there to try again', async () => {
  boot({}, { deleteFails: true })
  const r = await read(await call('delete', { userId: KOFI.id, confirm: KOFI.email }))
  assert.deepEqual([r.status, r.body.error], [502, 'delete_failed'])
  assert.equal(backend.state.users.some(u => u.id === KOFI.id), true)
  assert.equal(logRows.length, 0)
})

// ── how the browser reads an answer ──────────────────────────────────────────────────────────────────────────────

test('a hosting error page (Cloudflare\'s "ran out of time") becomes a plain sentence that names the way out', async () => {
  const { readAdminReply } = await import('../src/lib/adminReply.js')
  const busy = readAdminReply(503, null)
  assert.equal(busy.ok, false)
  assert.equal(busy.error, 'server_busy')
  assert.match(busy.message, /free Cloudflare plan/)
  assert.match(busy.message, /\$5 plan/)
  const odd = readAdminReply(200, null)
  assert.deepEqual([odd.ok, odd.error], [false, 'bad_response'])
  // A real answer is passed through untouched, with the status added.
  assert.deepEqual(readAdminReply(403, { ok: false, error: 'view_only', message: 'x' }), { ok: false, error: 'view_only', message: 'x', status: 403 })
  assert.deepEqual(readAdminReply(200, { ok: true, n: 1 }), { ok: true, n: 1, status: 200 })
})
