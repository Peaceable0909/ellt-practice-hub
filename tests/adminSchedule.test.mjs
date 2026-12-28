// Emails written ahead of time ("Send later") and the owner's morning summary: the rules, the Admin actions, and the timed jobs
// (api/admin-jobs.js) that do the sending. Everything runs against the in-memory Supabase and mail script in tests/helpers.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import admin from '../api/admin.js'
import jobs from '../api/admin-jobs.js'
import emailApi from '../api/email.js'
import { makeBackend, iso, URL_BASE, GAS_URL, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { MISSED_NOTES, SCHEDULE, dueDecision, newCampaignId, scheduleItem, scheduleTime } from '../src/lib/adminSchedule.js'
import { checkToken, makeToken, signingSecret } from '../src/lib/email/unsubscribe.js'

// ── people ───────────────────────────────────────────────────────────────────
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const OWNER = { id: id(1), email: 'owner@example.com', email_confirmed_at: '2026-01-01', created_at: iso(200), user_metadata: { full_name: 'Olu Owner' }, app_metadata: {} }
const OWNER2 = { id: id(2), email: 'second@example.com', email_confirmed_at: '2026-01-01', created_at: iso(150), user_metadata: { full_name: 'Sade Second' }, app_metadata: {} }
const OWNER3 = { id: id(3), email: 'third@example.com', email_confirmed_at: null, created_at: iso(100), user_metadata: { full_name: 'Third Unconfirmed' }, app_metadata: {} }
const COACH = { id: id(4), email: 'coach@example.com', email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: 'Coach Ada' }, app_metadata: {} }
const learner = (n, over = {}) => ({ id: id(1000 + n), email: `learner${n}@example.com`, email_confirmed_at: '2026-01-01', created_at: iso(10 + (n % 5)), user_metadata: { full_name: `Learner${n} Surname` }, app_metadata: {}, ...over })
const tokens = { 'tok-owner': OWNER, 'tok-second': OWNER2, 'tok-coach': COACH, 'tok-student': learner(0) }
const ADMINS = [OWNER, OWNER2, OWNER3, COACH]

const inDays = n => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const NEW1 = { id: id(2001), email: 'newone@example.com', email_confirmed_at: '2026-01-01', created_at: iso(1, 8), user_metadata: { full_name: 'Nadia Newone' }, app_metadata: {} }
const NEW2 = { id: id(2002), email: 'newtwo@example.com', email_confirmed_at: '2026-01-01', created_at: iso(1, 9), user_metadata: { full_name: 'Bayo Newtwo' }, app_metadata: {} }
const OLD = { id: id(2003), email: 'old@example.com', email_confirmed_at: '2026-01-01', created_at: iso(60), user_metadata: { full_name: 'Ola Old' }, app_metadata: {} }
const GHOST = { id: id(2004), email: 'ghost@example.com', email_confirmed_at: null, created_at: iso(3), user_metadata: { full_name: 'Gina Ghost' }, app_metadata: {} }
const EXAM = { id: id(2005), email: 'exam@example.com', email_confirmed_at: '2026-01-01', created_at: iso(30), user_metadata: { full_name: 'Eze Exam', exam: { type: 'IELTS', date: inDays(3), target: '7.0' } }, app_metadata: {} }
const row = (u, days, hour, extra = {}) => ({ user_id: u.id, skill: 'reading', test_id: `T-${days}-${Math.random()}`, test_title: 'A test', completed_at: iso(days, hour), score: 7, total: 10, ...extra })
const digestPeople = [OWNER, OWNER2, OWNER3, COACH, NEW1, NEW2, OLD, GHOST, EXAM]
const digestResults = () => [row(NEW2, 1, 9), row(EXAM, 1, 11), row(OLD, 20, 10)]

// ── set-up ───────────────────────────────────────────────────────────────────
let backend, realFetch, table, adminLog
const saved = {}
function setEnv(over = {}) {
  const base = {
    VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ADMIN_EMAILS: 'owner@example.com, second@example.com, third@example.com, nobody-has-this@example.com',
    MENTOR_EMAILS: 'coach@example.com', APPS_SCRIPT_URL: GAS_URL, APPS_SCRIPT_SECRET: 'gas-secret-xyz', SITE_URL: 'https://elltpulse.com', EMAIL_REPLY_TO: undefined,
    EMAIL_LINK_SECRET: 'a-long-enough-link-secret-for-the-tests', CRON_ENABLED: undefined, CRON_SECRET: 'cron-secret', LIFECYCLE_EMAILS: undefined,
  }
  for (const k of [...Object.keys(base), ...Object.keys(over)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
/** `data.users` replaces the people, `data.scheduled: null` leaves the table out (it was never created). */
function boot(over = {}, data = {}) {
  setEnv(over)
  table = 'scheduled' in data ? data.scheduled : []
  adminLog = 'adminLog' in data ? data.adminLog : []
  const { users = [...ADMINS, ...Array.from({ length: 30 }, (_, n) => learner(n))], ...rest } = data
  backend = makeBackend({ tokens, users, schedules: [], results: [], profiles: [], adminLog, scheduled: table, ...rest, ...('scheduled' in data ? { scheduled: data.scheduled } : {}) })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const call = (action, extra = {}, token = 'tok-owner') => admin(new Request('https://app.test/api/admin', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ action, tz: 0, ...extra }),
}))
const read = async res => ({ status: res.status, body: await res.json() })
const ok = async (action, extra, token) => { const r = await read(await call(action, extra, token)); assert.equal(r.status, 200, `${action}: ${JSON.stringify(r.body)}`); return r.body }
const run = (job, { dry = false, secret = 'cron-secret' } = {}) => jobs(new Request(`https://cron.invalid/api/admin-jobs?job=${job}${dry ? '&dry=1' : ''}`, { headers: { authorization: `Bearer ${secret}` } }))
const runOk = async (job, opts) => { const r = await read(await run(job, opts)); assert.ok([200, 409].includes(r.status), `${job}: ${r.status} ${JSON.stringify(r.body)}`); return r.body }

const hoursAhead = h => new Date(Date.now() + h * 3600000).toISOString()
const DRAFT = { subject: 'Unit 8 is here', message: 'Hi {name}, a new unit is open.', button: { label: 'Open Learn', path: '/learn' } }

/** Writes an email through the screen's action and returns the item. */
async function schedule(over = {}, token) {
  const r = await ok('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2), ...over }, token)
  return r.item
}
/** Moves an email's time into the past, as if the time had come (the rows are the fake table's own). */
function makeDue(item, hoursAgo = 0, patch = {}) {
  const r = table.find(x => x.id === item.id)
  r.send_at = new Date(Date.now() - hoursAgo * 3600000 - 90000).toISOString()
  Object.assign(r, patch)
  return r
}
const tableRow = item => table.find(x => x.id === item.id)

// ── the rules (pure) ─────────────────────────────────────────────────────────

test('a time is rounded up to the next ten-minute mark, and must be neither too soon nor too far away', () => {
  const now = Date.UTC(2026, 11, 28, 10, 3)
  assert.deepEqual(scheduleTime(Date.UTC(2026, 11, 28, 18, 0), now), { ok: true, at: '2026-12-28T18:00:00.000Z' })
  assert.deepEqual(scheduleTime('2026-12-28T18:01:00Z', now), { ok: true, at: '2026-12-28T18:10:00.000Z' }, 'rounded UP, never down: it must not go out before the time asked for')
  assert.deepEqual(scheduleTime('2026-12-28T18:10:00Z', now), { ok: true, at: '2026-12-28T18:10:00.000Z' })
  assert.deepEqual(scheduleTime('2026-12-28T10:10:00Z', now), { ok: false, reason: 'soon' })
  assert.deepEqual(scheduleTime('2026-12-28T10:19:00Z', now), { ok: true, at: '2026-12-28T10:20:00.000Z' }, 'rounds to 10:20, which is 17 minutes away: allowed')
  assert.equal(scheduleTime('2026-12-28T10:30:00Z', now).ok, true)
  assert.deepEqual(scheduleTime(Date.UTC(2027, 2, 1), now), { ok: false, reason: 'far' })
  for (const bad of [undefined, null, '', 'tomorrow', {}, [], NaN]) assert.deepEqual(scheduleTime(bad, now), { ok: false, reason: 'bad' }, String(bad))
})

test('what the job does with an email depends on its time and how far it got', () => {
  const now = Date.UTC(2026, 11, 28, 12, 0)
  const at = h => new Date(now + h * 3600000).toISOString()
  assert.equal(dueDecision({ status: 'pending', send_at: at(1) }, now), 'wait')
  assert.equal(dueDecision({ status: 'pending', send_at: at(0.5 / 60) }, now), 'send', 'a timer that fires half a minute early still counts')
  assert.equal(dueDecision({ status: 'pending', send_at: at(0) }, now), 'send')
  assert.equal(dueDecision({ status: 'pending', send_at: at(-11) }, now), 'send', 'a few hours late is fine')
  assert.equal(dueDecision({ status: 'pending', send_at: at(-13) }, now), 'late', 'an email that never started and is 13 hours late is dropped')
  assert.equal(dueDecision({ status: 'sending', send_at: at(-30), last_run: at(-1) }, now), 'send', 'one that is making progress carries on however long it takes')
  assert.equal(dueDecision({ status: 'sending', send_at: at(-60), last_run: at(-49) }, now), 'stale')
  assert.equal(dueDecision({ status: 'sending', send_at: at(-60), last_run: null }, now), 'stale')
  assert.equal(dueDecision({ status: 'pending', send_at: 'nonsense' }, now), 'late')
  assert.ok(MISSED_NOTES.late && MISSED_NOTES.stale)
})

test('the screens only ever see the plain facts of a waiting email: never the message, never the people', () => {
  const item = scheduleItem({ id: 'x', send_at: '2026-12-28T18:00:00.000Z', status: 'sending', subject: 'S', audience: 'all', message: 'SECRET TEXT', ids: ['a', 'b'], total: 40, next: 25, sent: 24, skipped: 1, failed: 0, created_by: 'owner@example.com', note: null })
  assert.deepEqual(item, { id: 'x', at: '2026-12-28T18:00:00.000Z', status: 'sending', subject: 'S', audience: 'all', people: 40, done: 25, sent: 24, skipped: 1, failed: 0, note: '' })
  assert.ok(!JSON.stringify(item).includes('SECRET'))
  assert.equal(scheduleItem({ status: 'weird' }).status, 'pending')
  assert.equal(scheduleItem({ total: -4, sent: 'x' }).people, 0)
})

test('campaign ids are the short random kind the mail script expects, and differ every time', () => {
  const ids = new Set(Array.from({ length: 50 }, () => newCampaignId()))
  assert.equal(ids.size, 50)
  for (const c of ids) assert.match(c, /^[a-z0-9]{8,32}$/)
})

// ── writing one ahead of time ────────────────────────────────────────────────

test('only the owner can write an email ahead of time or cancel one; a mentor who is only looking can see the list', async () => {
  boot()
  for (const action of ['schedule_create', 'schedule_cancel', 'digest_set']) {
    const r = await read(await call(action, { ...DRAFT, audience: 'all', sendAt: hoursAhead(2), id: id(9), on: false }, 'tok-coach'))
    assert.equal(r.status, 403, action)
  }
  for (const action of ['schedule_list', 'schedule_create', 'schedule_cancel', 'digest_get', 'digest_set', 'digest_now']) {
    assert.equal((await call(action, { ...DRAFT, audience: 'all', sendAt: hoursAhead(2), id: id(9) }, 'tok-student')).status, 403, `${action} is closed to a student`)
  }
  boot({ ADMIN_EMAILS: undefined })
  const viewer = await read(await call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2) }, 'tok-coach'))
  assert.equal(viewer.body.error, 'view_only')
  assert.equal((await ok('schedule_list', {}, 'tok-coach')).ready, true)
  assert.equal(table.length, 0)
  assert.equal(backend.mail.length, 0)
})

test('writing an email ahead of time fixes who gets it, keeps the message on the server, and logs it', async () => {
  boot()
  const r = await ok('schedule_create', { ...DRAFT, audience: 'all', sendAt: new Date(Date.now() + 3 * 3600000 + 60000).toISOString() })
  const item = r.item
  assert.equal(item.status, 'pending')
  assert.equal(item.subject, 'Unit 8 is here')
  assert.equal(item.people, 33, 'everyone who can be written to: 30 learners, the two confirmed admins and the mentor, but not the unconfirmed address')
  assert.match(item.at, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:00\.000Z$/)
  assert.equal(new Date(item.at).getUTCMinutes() % 10, 0)
  assert.ok(Date.parse(item.at) >= Date.now() + 3 * 3600000, 'never earlier than asked for')
  assert.ok(!JSON.stringify(r).includes('a new unit is open'), 'the answer does not carry the message back')

  const saved = tableRow(item)
  assert.equal(saved.ids.length, 33)
  assert.ok(saved.ids.every(x => /^[0-9a-f-]{36}$/.test(x)), 'ids, never addresses')
  assert.ok(!JSON.stringify(saved).includes('@example.com') || saved.created_by === 'owner@example.com')
  assert.equal(saved.created_by, 'owner@example.com')
  assert.match(saved.campaign, /^[a-z0-9]{8,32}$/)
  assert.deepEqual([saved.button_label, saved.button_path, saved.next, saved.sent], ['Open Learn', '/learn', 0, 0])
  assert.equal(backend.mail.length, 0, 'nothing is sent when it is written')
  assert.equal(adminLog.at(-1).kind, 'schedule')
  assert.equal(adminLog.at(-1).target, item.id)
  assert.deepEqual(Object.keys(adminLog.at(-1).detail).sort(), ['at', 'audience', 'campaign', 'people', 'subject'])

  const list = await ok('schedule_list')
  assert.deepEqual([list.ready, list.missing, list.items.length, list.items[0].id], [true, false, 1, item.id])
  assert.ok(!JSON.stringify(list).includes('a new unit is open'))
  assert.ok(!JSON.stringify(list).includes('learner1@example.com'))
})

test('a group is chosen by its name, and only people who can really be written to are in it', async () => {
  boot({}, { users: [...ADMINS, learner(1), learner(2, { app_metadata: { email_off: '2026-12-01' } }), learner(3, { email_confirmed_at: null }), learner(4, { banned_until: '2099-01-01T00:00:00Z' })] })
  const item = await schedule({ audience: 'all' })
  assert.equal(item.people, 4, 'three admins and one learner: the unsubscribed, unconfirmed and blocked are left out')
  assert.deepEqual(tableRow(item).ids.sort(), [OWNER.id, OWNER2.id, COACH.id, learner(1).id].sort())
})

test('a bad request is refused with words that say what to fix', async () => {
  boot()
  const call2 = over => call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2), ...over })
  const send = async over => read(await call2(over))
  assert.equal((await send({ subject: '' })).status, 400)
  assert.equal((await send({ message: '   ' })).status, 400)
  assert.equal((await send({ button: { label: 'x', path: 'https://evil.example' } })).status, 400)
  assert.equal((await send({ audience: 'everybody-at-once' })).body.error, 'bad_request')
  assert.equal((await send({ audience: undefined })).status, 400)
  const soon = await send({ sendAt: hoursAhead(0.05) })
  assert.deepEqual([soon.status, soon.body.error], [400, 'bad_time'])
  assert.match(soon.body.message, /at least 15 minutes/)
  assert.match((await send({ sendAt: hoursAhead(24 * 90) })).body.message, /within the next 60 days/)
  assert.match((await send({ sendAt: 'someday' })).body.message, /Choose a date and a time/)
  const nobody = await send({ audience: 'exam7' })
  assert.deepEqual([nobody.status, nobody.body.error], [400, 'nobody'])
  assert.equal(table.length, 0, 'nothing was saved')
  boot({ APPS_SCRIPT_URL: undefined })
  assert.equal((await send({})).body.error, 'needs_email')
})

test('without the table the Email screen is told to run the setup once, and a list says the table is missing', async () => {
  boot({}, { scheduled: null })
  const r = await read(await call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2) }))
  assert.deepEqual([r.status, r.body.error], [409, 'needs_scheduled'])
  assert.match(r.body.message, /docs\/sql\/admin\.sql/)
  const list = await ok('schedule_list')
  assert.deepEqual([list.ready, list.missing, list.items], [false, true, []])
  const cancel = await read(await call('schedule_cancel', { id: id(9) }))
  assert.equal(cancel.body.error, 'needs_scheduled')
})

test('only so many emails may wait at once', async () => {
  boot()
  for (let n = 0; n < SCHEDULE.maxPending; n++) await schedule({ subject: `Email ${n}`, audience: 'new7' }).catch(() => null)
  // the "new7" group is empty in this fixture, so fill the table directly to test the brake
  for (let n = 0; n < SCHEDULE.maxPending; n++) table.push({ id: id(8000 + n), status: n % 2 ? 'sending' : 'pending', send_at: hoursAhead(5), subject: 's', ids: [], total: 0 })
  const r = await read(await call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2) }))
  assert.deepEqual([r.status, r.body.error], [409, 'too_many_waiting'])
  table.length = 0
  for (let n = 0; n < SCHEDULE.maxPending; n++) table.push({ id: id(8000 + n), status: n === 0 ? 'pending' : 'done', send_at: hoursAhead(5), subject: 's', ids: [], total: 0 })
  assert.equal((await read(await call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2) }))).status, 200, 'finished ones do not count')
})

test('an email that is waiting can be cancelled, once, and cancelling clears the people from it', async () => {
  boot()
  const item = await schedule()
  const bad = await read(await call('schedule_cancel', { id: 'not-an-id' }))
  assert.equal(bad.status, 400)
  const r = await ok('schedule_cancel', { id: item.id })
  assert.deepEqual([r.item.status, r.item.note], ['cancelled', 'Cancelled.'])
  assert.deepEqual(tableRow(item).ids, [], 'the list of people is cleared')
  assert.equal(adminLog.at(-1).kind, 'unschedule')
  const again = await read(await call('schedule_cancel', { id: item.id }))
  assert.deepEqual([again.status, again.body.error], [404, 'not_waiting'])
  makeDue(item)
  assert.equal((await runOk('send')).reason, 'nothing is due', 'a cancelled email is never sent')
  assert.equal(backend.mail.length, 0)
})

// ── the timed job: sending ───────────────────────────────────────────────────

test('the job answers only to the cron secret, and says plainly when the secret is not set', async () => {
  boot()
  assert.equal((await run('send', { secret: 'wrong' })).status, 401)
  assert.equal((await jobs(new Request('https://cron.invalid/api/admin-jobs?job=send'))).status, 401)
  assert.equal((await read(await run('nonsense'))).status, 400)
  boot({ CRON_SECRET: undefined })
  assert.equal((await run('send')).status, 500)
  assert.equal(backend.mail.length, 0)
  assert.equal(backend.calls.length, 0, 'it reads nothing before it knows who is asking')
})

test('an email whose time has not come is left alone', async () => {
  boot()
  await schedule()
  const r = await runOk('send')
  assert.deepEqual([r.sent, r.reason], [0, 'nothing is due'])
  assert.equal(backend.mail.length, 0)
})

test('when the table was never created the job quietly does nothing', async () => {
  boot({}, { scheduled: null })
  assert.match((await runOk('send')).reason, /has not been created/)
})

test('a due email goes out 25 people at a time, each with their own name and unsubscribe link, and each person once', async () => {
  boot()
  const item = await schedule({ message: 'Hi {name}, a new unit is open.\n\nSee you inside.' })
  const row0 = makeDue(item)
  const first = await runOk('send')
  assert.deepEqual([first.sent, first.status, first.remaining], [25, 'sending', 8])
  assert.deepEqual([row0.next, row0.sent, row0.status], [25, 25, 'sending'])
  assert.ok(row0.last_run)
  assert.equal(backend.mail.length, 25)
  const second = await runOk('send')
  assert.deepEqual([second.sent, second.status, second.remaining], [8, 'done', 0])
  assert.deepEqual([row0.next, row0.sent, row0.status, row0.ids, row0.note], [33, 33, 'done', [], null], 'finished: the list of people is cleared')
  assert.equal(backend.mail.length, 33)
  assert.equal(new Set(backend.mail.map(m => m.to[0])).size, 33, 'nobody got it twice')
  assert.ok(!backend.mail.some(m => m.to[0] === 'third@example.com'), 'the unconfirmed address was never written to')
  const sample = backend.mail.find(m => m.to[0] === 'learner5@example.com')
  assert.equal(sample.subject, 'Unit 8 is here')
  assert.ok(sample.text.includes('Hi Learner, a new unit is open.'), 'the first name goes where {name} was typed (digits are not part of a name)')
  assert.match(sample.html, /href="https:\/\/elltpulse\.com\/learn"/)
  const link = /https:\/\/elltpulse\.com\/api\/email\?a=off&amp;u=([0-9a-f-]{36})&amp;t=([A-Za-z0-9_-]{32})/.exec(sample.html)
  assert.ok(link, 'a signed unsubscribe link')
  assert.equal(await checkToken(signingSecret(process.env), link[1], link[2]), true)
  assert.equal(sample.key, `adm:${row0.campaign}:${learner(5).id}`)
  assert.equal((await runOk('send')).reason, 'nothing is due', 'a finished email is not looked at again')
  assert.equal(backend.mail.length, 33)
})

test('every batch is written into the history as one campaign, the same line the Send button makes', async () => {
  boot()
  const item = await schedule()
  makeDue(item)
  await runOk('send')
  await runOk('send')
  const lines = adminLog.filter(l => l.kind === 'email')
  assert.equal(lines.length, 2)
  assert.ok(lines.every(l => l.admin === 'owner@example.com' && l.detail.scheduled === true && l.detail.campaign === tableRow(item).campaign))
  assert.deepEqual(lines.map(l => l.detail.sent), [25, 8])
  const h = await ok('email_history')
  assert.deepEqual(h.campaigns.map(c => [c.subject, c.sent, c.failed, c.skipped]), [['Unit 8 is here', 33, 0, 0]])
})

test('people who went away after it was written are skipped, and counted', async () => {
  boot({}, { users: [...ADMINS, learner(1), learner(2), learner(3), learner(4), learner(5)] })
  const item = await schedule()
  makeDue(item)
  const users = backend.state.users
  users.find(u => u.id === learner(2).id).app_metadata.email_off = '2026-12-27'            // unsubscribed
  users.find(u => u.id === learner(3).id).banned_until = '2099-01-01T00:00:00Z'            // blocked
  backend.state.users = users.filter(u => u.id !== learner(4).id)                          // deleted their account
  const r = await runOk('send')
  assert.deepEqual([r.sent, r.status, r.skipped], [5, 'done', 3])
  assert.deepEqual(tableRow(item).skipped, 3)
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['coach@example.com', 'learner1@example.com', 'learner5@example.com', 'owner@example.com', 'second@example.com'])
})

test('when the day\'s email allowance runs out it waits, changes nothing it cannot repeat, and never writes to anyone twice', async () => {
  boot({}, { gasQuota: 10 })
  const item = await schedule()
  const row0 = makeDue(item)
  const first = await runOk('send')
  assert.equal(first.problem, 'quota')
  assert.equal(first.sent, 10)
  assert.deepEqual([row0.status, row0.next, row0.sent], ['sending', 0, 10], 'the batch is not marked done: the same one is tried again')
  assert.match(row0.note, /daily email limit/)
  const again = await runOk('send')
  assert.equal(again.sent, 0)
  assert.equal(again.problem, 'quota')
  assert.equal(backend.mail.length, 10, 'the ten who were written to are not written to again')
  assert.equal(row0.sent, 10, 'and not counted twice')
})

test('a nothing-sent run does not start an email that has not started', async () => {
  boot({}, { gasQuota: 0 })
  const item = await schedule()
  const row0 = makeDue(item)
  const r = await runOk('send')
  assert.equal(r.problem, 'quota')
  assert.deepEqual([row0.status, row0.sent, row0.next], ['pending', 0, 0])
})

test('an address that keeps failing is tried three times, then counted as failed, and the email moves on', async () => {
  boot({ }, { users: [...ADMINS, learner(1), learner(2), learner(3)], gasFails: ['learner2@example.com'] })
  const item = await schedule()
  const row0 = makeDue(item)
  const one = await runOk('send')
  assert.deepEqual([one.sent, one.failed, row0.tries, row0.next, row0.status], [5, 1, 1, 0, 'sending'])
  assert.match(row0.note, /Trying again/)
  const two = await runOk('send')
  assert.deepEqual([two.sent, two.failed, row0.tries, row0.next], [0, 1, 2, 0])
  const three = await runOk('send')
  assert.deepEqual([three.status, row0.tries, row0.next, row0.failed, row0.sent, row0.status, row0.ids], ['done', 0, 6, 1, 5, 'done', []])
  assert.equal(backend.mail.length, 5)
  const lines = adminLog.filter(l => l.kind === 'email')
  assert.deepEqual(lines.map(l => [l.detail.sent, l.detail.failed]), [[5, 0], [0, 1]], 'the failure is written down once, when it is given up on')
})

test('an email that is far too late is dropped, not sent, and says why; one that cannot finish for two days is stopped', async () => {
  boot()
  const late = await schedule({ subject: 'Late one' })
  const stale = await schedule({ subject: 'Stale one' })
  makeDue(late, 13)
  makeDue(stale, 70, { status: 'sending', next: 25, sent: 25, last_run: new Date(Date.now() - 50 * 3600000).toISOString() })
  const r = await runOk('send')
  assert.equal(r.stopped, 2)
  assert.equal(backend.mail.length, 0)
  assert.deepEqual([tableRow(late).status, tableRow(late).note, tableRow(late).ids], ['missed', MISSED_NOTES.late, []])
  assert.deepEqual([tableRow(stale).status, tableRow(stale).note], ['missed', MISSED_NOTES.stale])
  const list = (await ok('schedule_list')).items
  assert.deepEqual(list.map(i => i.status).sort(), ['missed', 'missed'])
})

test('the oldest waiting email goes first, and one that is not yet due does not hold it up', async () => {
  boot({}, { users: [...ADMINS, learner(1)] })
  const early = await schedule({ subject: 'First in line' })
  const later = await schedule({ subject: 'Second in line' })
  const future = await schedule({ subject: 'Tomorrow' })
  makeDue(early, 3)
  makeDue(later, 1)
  await runOk('send')
  assert.ok(backend.mail.every(m => m.subject === 'First in line'))
  assert.equal(tableRow(early).status, 'done')
  assert.equal(tableRow(later).status, 'pending')
  await runOk('send')
  assert.ok(backend.mail.some(m => m.subject === 'Second in line'))
  assert.equal(tableRow(future).status, 'pending')
  assert.ok(!backend.mail.some(m => m.subject === 'Tomorrow'))
})

test('if the email changed while a run was sending (cancelled, or another run got there first), the run does not overwrite it', async () => {
  boot({}, { users: [...ADMINS, learner(1)] })
  const item = await schedule()
  const row0 = makeDue(item)
  const inner = globalThis.fetch
  let cancelled = false
  globalThis.fetch = async (input, init) => {
    if (init?.method === 'PATCH' && !cancelled) { cancelled = true; Object.assign(row0, { status: 'cancelled', ids: [], note: 'Cancelled.' }) }   // the owner pressed Cancel just now
    return inner(input, init)
  }
  const r = await read(await run('send'))
  assert.equal(r.status, 409)
  assert.equal(r.body.status, 'changed')
  assert.equal(row0.status, 'cancelled', 'the cancel stands')
  assert.equal(row0.sent, 0)
})

test('a dry run says what would happen with counts only, and sends and changes nothing', async () => {
  boot()
  const item = await schedule()
  makeDue(item)
  const r = await runOk('send', { dry: true })
  assert.deepEqual([r.dry, r.due, r.remaining], [true, 1, 33])
  assert.equal(backend.mail.length, 0)
  assert.deepEqual([tableRow(item).status, tableRow(item).next], ['pending', 0])
  assert.ok(!JSON.stringify(r).includes('@'))
})

test('nothing is sent when email is not set up, and the email waits', async () => {
  boot({ APPS_SCRIPT_URL: undefined })
  const r = await read(await call('schedule_create', { ...DRAFT, audience: 'all', sendAt: hoursAhead(2) }))
  assert.equal(r.body.error, 'needs_email')
  boot()
  const item = await schedule()
  makeDue(item)
  process.env.APPS_SCRIPT_URL = ''
  const out = await runOk('send')
  assert.equal(out.reason, 'email is not set up')
  assert.equal(tableRow(item).status, 'pending')
})

// ── the morning summary ──────────────────────────────────────────────────────

const digestBoot = (over = {}, data = {}) => boot(over, { users: digestPeople, results: digestResults(), ...data })

test('the morning summary goes to each confirmed person on the admin list, with yesterday\'s numbers and nobody\'s address', async () => {
  digestBoot()
  const r = await runOk('digest')
  assert.deepEqual([r.sent, r.errors], [2, 0])
  assert.deepEqual(backend.mail.map(m => m.to[0]).sort(), ['owner@example.com', 'second@example.com'], 'not the unconfirmed address, not the mentor, not an address nobody has')
  const m = backend.mail.find(x => x.to[0] === 'owner@example.com')
  assert.equal(m.subject, 'ELLTPulse this morning: 2 new people, 2 practised')
  const seen = m.html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&zwnj;/g, ' ').replace(/\s+/g, ' ')
  for (const s of ['Good morning, Olu', 'New people', 'People practised', 'Lessons and tests', 'Nadia joined yesterday and has not started yet', 'Bayo joined yesterday and has already practised',
    '1 person signed up but has not started', '1 person has gone quiet', '1 person has not confirmed their email address', 'Exams this week', 'Eze (in 3 days)', 'Times in this email are UTC']) assert.ok(seen.includes(s), s)
  assert.ok(!/@(?!elltpulse)/.test(m.html + m.text.replace(/\S+@elltpulse\S*/g, '')) || !/[a-z]+@example\.com/.test(m.html + m.text), 'no address of any person is in it')
  assert.ok(!seen.includes('Olu Owner') && !seen.includes('Surname'), 'first names only')
  assert.match(m.html, /href="https:\/\/elltpulse\.com\/admin\/users\?filter=notstarted"/)
  assert.match(m.html, /href="https:\/\/elltpulse\.com\/admin\/email\?audience=exam7"/)
  assert.ok(m.text.includes('Open the Admin area: https://elltpulse.com/admin'))
  assert.equal(m.key.startsWith(`digest:${OWNER.id}:`), true)
})

test('the morning summary has a signed link that stops it, good for that person and nothing else', async () => {
  digestBoot()
  await runOk('digest')
  const m = backend.mail.find(x => x.to[0] === 'owner@example.com')
  const link = /https:\/\/elltpulse\.com\/api\/email\?a=digestoff&amp;u=([0-9a-f-]{36})&amp;t=([A-Za-z0-9_-]{32})/.exec(m.html)
  assert.ok(link, 'a signed link to stop it')
  const secret = signingSecret(process.env)
  assert.equal(link[1], OWNER.id)
  assert.equal(await checkToken(secret, link[1], link[2], 'digest'), true)
  assert.equal(await checkToken(secret, link[1], link[2]), false, 'it is not an unsubscribe link for progress emails')
  assert.equal(await checkToken(secret, OWNER2.id, link[2], 'digest'), false, 'and not for anyone else')
  assert.ok(m.text.includes('Stop the morning summary: https://elltpulse.com/api/email?a=digestoff'))
})

test('the morning summary is sent once a day: running the job again writes to nobody twice', async () => {
  digestBoot()
  await runOk('digest')
  const again = await runOk('digest')
  assert.deepEqual([again.sent, again.repeats], [0, 2])
  assert.equal(backend.mail.length, 2)
})

test('a person who stopped their morning summary does not get it, and nothing goes out without an admin list', async () => {
  digestBoot()
  backend.state.users.find(u => u.id === OWNER2.id).app_metadata.digest_off = '2026-12-20'
  const r = await runOk('digest')
  assert.equal(r.sent, 1)
  assert.deepEqual(backend.mail.map(m => m.to[0]), ['owner@example.com'])
  digestBoot({ ADMIN_EMAILS: undefined })
  assert.deepEqual(await runOk('digest'), { sent: 0, reason: 'ADMIN_EMAILS is not set' })
  assert.equal(backend.mail.length, 0)
  digestBoot({ ADMIN_EMAILS: 'nobody-has-this@example.com' })
  assert.equal((await runOk('digest')).reason, 'nobody to send it to')
})

test('a dry run of the morning summary counts the readers and sends nothing', async () => {
  digestBoot()
  const r = await runOk('digest', { dry: true })
  assert.deepEqual([r.dry, r.to, r.newPeople, r.practised], [true, 2, 2, 2])
  assert.equal(backend.mail.length, 0)
})

test('the emails written ahead of time that matter today are in the summary', async () => {
  digestBoot({}, { results: digestResults() })
  const item = await schedule({ subject: 'Good luck this week', audience: 'all' })
  const soon = tableRow(item)
  soon.send_at = new Date(Date.now() + 5 * 3600000).toISOString()
  table.push({ id: id(7000), status: 'done', send_at: new Date(Date.now() - 6 * 3600000).toISOString(), subject: 'Went out already', total: 12, sent: 11, ids: [] })
  table.push({ id: id(7001), status: 'missed', send_at: new Date(Date.now() - 3 * 3600000).toISOString(), subject: 'Did not make it', total: 5, sent: 0, note: 'It was too late to send it by the time the job ran, so nothing was sent.', ids: [] })
  table.push({ id: id(7002), status: 'cancelled', send_at: new Date(Date.now() + 3 * 3600000).toISOString(), subject: 'Cancelled one', total: 5, sent: 0, ids: [] })
  table.push({ id: id(7003), status: 'pending', send_at: new Date(Date.now() + 50 * 3600000).toISOString(), subject: 'Next week', total: 5, sent: 0, ids: [] })
  await runOk('digest')
  const m = backend.mail.find(x => x.to[0] === 'owner@example.com')
  const seen = m.html.replace(/<[^>]+>/g, ' ').replace(/&quot;/g, '"').replace(/\s+/g, ' ')
  assert.ok(seen.includes('"Good luck this week" goes out at'), seen)
  assert.ok(seen.includes('"Went out already" went out to 11 people.'))
  assert.ok(seen.includes('"Did not make it" did not go out'))
  assert.ok(!seen.includes('Cancelled one') && !seen.includes('Next week'))
})

test('a quiet day still gets a short, truthful summary', async () => {
  boot({}, { users: [OWNER, COACH, OLD], results: [row(OLD, 25, 10)] })
  await runOk('digest')
  const m = backend.mail[0]
  assert.equal(m.subject, 'ELLTPulse this morning: 0 new people, 0 practised')
  assert.ok(m.text.includes('Nobody new joined yesterday.'))
  assert.ok(m.text.includes('1 person has gone quiet'))
})

// ── the morning summary: on the screen ───────────────────────────────────────

test('a person can see whether their morning summary is on, turn it off and on again, and ask for one now', async () => {
  digestBoot({ CRON_ENABLED: 'true' })
  assert.deepEqual(await ok('digest_get'), { ok: true, on: true, receives: true, jobs: true, canSend: true, hour: 5 })
  assert.deepEqual(await ok('digest_set', { on: false }), { ok: true, on: false })
  assert.equal(backend.state.users.find(u => u.id === OWNER.id).app_metadata.digest_off, new Date().toISOString().slice(0, 10))
  assert.equal((await ok('digest_get')).on, false)
  assert.equal((await ok('digest_get', {}, 'tok-second')).on, true, 'each person decides for themself')
  assert.equal((await runOk('digest')).sent, 1, 'the job honours it')
  assert.deepEqual(await ok('digest_set', { on: true }), { ok: true, on: true })
  assert.equal(backend.state.users.find(u => u.id === OWNER.id).app_metadata.digest_off, undefined)
  const off = await ok('digest_get')
  assert.equal(off.on, true)
  boot({ ADMIN_EMAILS: undefined, CRON_ENABLED: undefined })
  const viewer = await ok('digest_get', {}, 'tok-coach')
  assert.deepEqual([viewer.receives, viewer.jobs], [false, false], 'a mentor who is only looking is not on the list, and the timed job is off')
})

test('"send me one now" mails only the person asking, marks it, and can be repeated', async () => {
  digestBoot()
  const a = await ok('digest_now')
  assert.deepEqual([a.sent, a.to], [1, 'owner@example.com'])
  const b = await ok('digest_now')
  assert.equal(b.sent, 1, 'not held back by the once-a-day rule')
  assert.equal(backend.mail.length, 2)
  assert.ok(backend.mail.every(m => m.to[0] === 'owner@example.com' && m.subject.startsWith('[Test] ELLTPulse this morning')))
  assert.ok(!backend.mail.some(m => m.key), 'no key: it never uses up the real one')
  const real = await runOk('digest')
  assert.equal(real.sent, 2, 'the real morning summary still goes to both')
  boot({ ADMIN_EMAILS: undefined }, { users: digestPeople, results: digestResults() })
  const mentor = await ok('digest_now', {}, 'tok-coach')
  assert.equal(mentor.to, 'coach@example.com', 'a mentor who is only looking may ask for one for themself, like a test email')
})

test('without email set up, "send me one now" explains instead of failing quietly', async () => {
  digestBoot({ APPS_SCRIPT_URL: undefined })
  const r = await read(await call('digest_now'))
  assert.deepEqual([r.status, r.body.error], [409, 'needs_email'])
})

// ── the link in the small print ──────────────────────────────────────────────

const linkRequest = (method, params) => emailApi(new Request(`https://elltpulse.com/api/email${method === 'GET' ? `?${new URLSearchParams(params)}` : ''}`, {
  method, ...(method === 'POST' ? { headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(params).toString() } : {}),
}))

test('opening the stop link only asks; the button saves the choice; the same button undoes it', async () => {
  digestBoot()
  const secret = signingSecret(process.env)
  const t = await makeToken(secret, OWNER.id, 'digest')
  const q = { a: 'digestoff', u: OWNER.id, t }
  const page = await linkRequest('GET', q)
  assert.equal(page.status, 200)
  const html = await page.text()
  assert.match(html, /Stop the morning summary\?/)
  assert.equal(backend.state.users.find(u => u.id === OWNER.id).app_metadata.digest_off, undefined, 'opening the link changed nothing')
  const done = await linkRequest('POST', q)
  assert.equal(done.status, 200)
  assert.match(await done.text(), /The morning summary is off/)
  assert.ok(backend.state.users.find(u => u.id === OWNER.id).app_metadata.digest_off)
  assert.equal(backend.state.users.find(u => u.id === OWNER.id).app_metadata.email_off, undefined, 'progress emails are a separate choice')
  const back = await linkRequest('POST', { ...q, a: 'digeston' })
  assert.match(await back.text(), /The morning summary is back on|Turn the morning summary/)
  assert.equal(backend.state.users.find(u => u.id === OWNER.id).app_metadata.digest_off, undefined)
})

test('a link made for progress emails cannot switch the morning summary, and the other way round', async () => {
  digestBoot()
  const secret = signingSecret(process.env)
  const unsub = await makeToken(secret, OWNER.id)
  const digest = await makeToken(secret, OWNER.id, 'digest')
  assert.equal((await linkRequest('POST', { a: 'digestoff', u: OWNER.id, t: unsub })).status, 400)
  assert.equal((await linkRequest('POST', { a: 'off', u: OWNER.id, t: digest })).status, 400)
  assert.equal((await linkRequest('POST', { a: 'digestoff', u: OWNER2.id, t: digest })).status, 400, 'nor for another person')
  assert.deepEqual(backend.state.users.filter(u => u.app_metadata.digest_off || u.app_metadata.email_off), [])
})

// ── the date and time field, in the person's own time ────────────────────────

test('the date and time field is read and written in the person\'s own time, and the answer is a real moment', async () => {
  const { toLocalInput, fromLocalInput, suggestedTime, timeProblem } = await import('../src/lib/adminSchedule.js')
  const at = new Date(2026, 11, 30, 18, 5)             // 30 December 2026, 18:05 on this machine's clock
  assert.equal(toLocalInput(at.getTime()), '2026-12-30T18:05')
  assert.equal(fromLocalInput('2026-12-30T18:05'), at.getTime())
  assert.equal(fromLocalInput(toLocalInput(at.getTime())), at.getTime(), 'writing and reading give back the same moment')
  for (const bad of ['', 'tomorrow', '2026-13-45T10:00', null, undefined, 12, '2026-12-30']) assert.ok(Number.isNaN(fromLocalInput(bad)), String(bad))
  assert.equal(toLocalInput(NaN), '')
  assert.equal(toLocalInput('x'), '')
  const now = new Date(2026, 11, 28, 14, 30).getTime()
  assert.equal(toLocalInput(suggestedTime(now)), '2026-12-29T09:00', 'the first suggestion is tomorrow morning at nine')
  assert.equal(timeProblem(toLocalInput(suggestedTime(now)), now), 'ok')
  assert.equal(timeProblem('', now), 'bad')
  assert.equal(timeProblem('nonsense', now), 'bad')
  assert.equal(timeProblem(toLocalInput(now + 60_000), now), 'soon', 'a minute from now is too soon to be sure it goes out at that time')
  assert.equal(timeProblem(toLocalInput(now - 3_600_000), now), 'soon', 'a time in the past is too soon too')
  assert.equal(timeProblem(toLocalInput(now + 45 * 86_400_000), now), 'ok', '45 days ahead is allowed')
  assert.equal(timeProblem(toLocalInput(now + 75 * 86_400_000), now), 'far', 'but more than 60 days ahead is not')
})
