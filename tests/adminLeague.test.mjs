// The owner's side of the weekly league, through /api/admin: who is in it, the names that were reported, and what can be done about a name.
// What students see and do is in leagueApi.test.mjs; the screen is in adminScreens.test.mjs.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/admin.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { forgetLeague } from '../src/lib/leagueServer.js'
import { cleanNickname, weekKey } from '../src/lib/league.js'
import { DEFAULT_AVATAR } from '../src/lib/avatar.js'

const person = (n, email, name) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: name }, app_metadata: {} })
const OWNER = person(1, 'owner@example.com', 'The Owner')
const COACH = person(2, 'coach@example.com', 'Coach Ada')
const ADA = person(3, 'ada@example.com', 'Adaeze Okonkwo')
const KOFI = person(4, 'kofi@example.com', 'Kofi Mensah')
const ZARA = person(5, 'zara@example.com', 'Zara Bello')
const TUNDE = person(6, 'tunde@example.com', 'Tunde Bakare')
const OLD = person(7, 'old@example.com', 'Old Timer')
const everyone = [OWNER, COACH, ADA, KOFI, ZARA, TUNDE, OLD]
const TOKENS = { 'tok-owner': OWNER, 'tok-coach': COACH, 'tok-ada': ADA }

const NOW = Date.now()
const THIS_WEEK = weekKey(NOW)
const row = (who, nick, extra = {}) => ({
  user_id: who.id, pid: `pid${String(who.id.slice(-2))}xxx`.replace(/[^a-z2-9]/g, 'x').slice(0, 8), nickname: nick, nick_key: nick.toLowerCase().replace(/\W/g, ''),
  avatar: { ...DEFAULT_AVATAR, buddy: 'husky' }, tier: 1, grp: 1, week: THIS_WEEK, week_xp: 40, xp_at: iso(1), synced_at: null, idle: 0, last_week: null, hidden: false, name_changed_at: null, joined_at: iso(10), ...extra,
})
const report = (reporter, target, nickname, reason, extra = {}) => ({ id: Math.floor(Math.random() * 1e9), created_at: iso(1), status: 'open', reporter: reporter.id, target: target.id, nickname, reason, ...extra })

const saved = {}
let backend, realFetch, lg, logRows, fr
/** `friends`: true (the friends tables exist and are empty), false (the friends step has not been run), or the rows to start with. */
function boot({ env = {}, members, reports, state = 'now', open = 1, tables = true, adminLog = [], friends = true } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ADMIN_EMAILS: 'owner@example.com', MENTOR_EMAILS: 'coach@example.com', LEAGUE: undefined, APPS_SCRIPT_URL: undefined, APPS_SCRIPT_SECRET: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  forgetLeague()
  const mem = members || [
    row(ADA, 'Ada Obi', { pid: 'adaadaad', joined_at: iso(5) }),
    row(KOFI, 'Kofi M', { pid: 'kemkemke', joined_at: iso(4), week_xp: 120 }),
    row(ZARA, 'Zara B', { pid: 'zarazara', joined_at: iso(3) }),
    row(TUNDE, 'Tunde B', { pid: 'tundetun', joined_at: iso(2), hidden: true, grp: 1 }),
  ]
  const rep = reports || [
    report(ADA, KOFI, 'Kofi M', 'rude', { created_at: iso(2) }),
    report(ZARA, KOFI, 'Kofi M', 'other', { created_at: iso(1) }),
    report(KOFI, ZARA, 'Zara B', 'personal'),
  ]
  lg = tables ? { members: mem, reports: rep, state: [{ id: 1, week: state === 'now' ? THIS_WEEK : state, open }] } : null
  logRows = adminLog
  fr = !friends ? null : friends === true ? { links: [], requests: [], blocks: [], prefs: [] } : friends
  backend = makeBackend({ tokens: TOKENS, users: everyone, league: lg, adminLog: logRows, ...(fr ? { friends: fr } : {}) })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const call = (action, extra = {}, token = 'tok-owner') => handler(new Request('https://app.test/api/admin', {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: JSON.stringify({ action, tz: 0, ...extra }),
}))
const read = async res => ({ status: res.status, body: await res.json() })
const ok = async (action, extra, token) => { const r = await read(await call(action, extra, token)); assert.equal(r.status, 200, `${action}: ${JSON.stringify(r.body)}`); return r.body }
const rowFor = who => lg.members.find(m => m.user_id === who.id)

// ── reading ──────────────────────────────────────────────────────────────────────────────────────────────────

test('the owner sees everyone in the league, newest first, and the reported names grouped with their reasons', async () => {
  boot()
  const d = await ok('league')
  assert.equal(d.ready, true)
  assert.equal(d.missing, false)
  assert.equal(d.on, true)
  assert.equal(d.week.key, THIS_WEEK)
  assert.deepEqual(d.members.map(m => m.nickname), ['Tunde B', 'Zara B', 'Kofi M', 'Ada Obi'], 'newest first')
  assert.equal(d.members.find(m => m.nickname === 'Kofi M').xp, 120)
  const tunde = d.members.find(m => m.nickname === 'Tunde B')
  assert.equal(tunde.removed, true)
  assert.equal(tunde.resting, false)
  assert.deepEqual(d.reports.map(r => [r.nickname, r.count]), [['Kofi M', 2], ['Zara B', 1]], 'the most reported name first')
  const kofi = d.reports[0]
  assert.deepEqual(kofi.reasons.map(r => [r.id, r.label, r.count]), [['rude', 'Rude or offensive', 1], ['other', 'Something else', 1]])
  assert.equal(kofi.userId, KOFI.id, 'the owner can open the account behind the name')
  assert.ok(Date.parse(kofi.firstAt) < Date.parse(kofi.lastAt))
  assert.deepEqual(d.totals, { members: 4, removed: 1, resting: 0, reports: 3, reported: 2 })
  assert.equal(d.more, false)
})

test('the owner\'s list never holds an address, a real name, or who sent a report', async () => {
  boot()
  const text = JSON.stringify(await ok('league'))
  assert.ok(!/@example\.com|Okonkwo|Mensah|Bello|Bakare|Adaeze/.test(text), 'no real name or address')
  assert.ok(!/"reporter"|"nick_key"|"xp_at"|"synced_at"/.test(text), 'no private column')
})

test('a member who is resting is marked, and last week\'s XP is not shown as this week\'s', async () => {
  boot({ members: [row(ADA, 'Ada Obi', { pid: 'adaadaad', grp: null, week_xp: 90, week: '2026-01-05' }), row(KOFI, 'Kofi M', { pid: 'kemkemke' })], reports: [] })
  const d = await ok('league')
  const ada = d.members.find(m => m.nickname === 'Ada Obi')
  assert.equal(ada.resting, true)
  assert.equal(ada.xp, 0, 'the XP is from an old week')
  assert.equal(d.totals.resting, 1)
})

test('a mentor who is only looking can read the league but cannot change anything, and a student can do neither', async () => {
  boot({ env: { ADMIN_EMAILS: undefined } })       // no ADMIN_EMAILS yet: mentors may look
  const d = await ok('league', {}, 'tok-coach')
  assert.equal(d.ready, true)
  for (const action of ['league_act', 'league_dismiss']) {
    const r = await read(await call(action, { op: 'remove', pid: 'kemkemke' }, 'tok-coach'))
    assert.equal(r.status, 403, action)
    assert.equal(r.body.error, 'view_only')
  }
  assert.equal(rowFor(KOFI).hidden, false)
  assert.equal(lg.reports.every(r => r.status === 'open'), true)
  boot()
  for (const action of ['league', 'league_act', 'league_dismiss']) {
    const r = await read(await call(action, { op: 'remove', pid: 'kemkemke' }, 'tok-ada'))
    assert.equal(r.status, 403, action)
    assert.equal(r.body.error, 'forbidden')
    assert.ok(!JSON.stringify(r.body).includes('Kofi'))
  }
  assert.equal((await call('league', {}, null)).status, 401)
})

test('a name that was reported is always on the list, however long ago that student joined', async () => {
  const many = Array.from({ length: 305 }, (_, i) => row({ id: `00000000-0000-4000-8000-${String(2000 + i).padStart(12, '0')}` }, `New ${i}`, { pid: `n${String(i).padStart(7, '2')}`.replace(/[^a-z2-9]/g, '2').slice(0, 8), joined_at: iso(1, i % 20) }))
  const veteran = row(OLD, 'Old Timer', { pid: 'eldtemer', joined_at: iso(300) })
  boot({ members: [...many, veteran], reports: [report(ADA, OLD, 'Old Timer', 'rude')] })
  const d = await ok('league')
  assert.equal(d.more, true, 'the owner is told the list is the newest part of a longer one')
  assert.ok(d.members.length <= 301 + 1)
  assert.ok(d.members.some(m => m.nickname === 'Old Timer'))
  assert.deepEqual(d.reports.map(r => r.nickname), ['Old Timer'])
})

test('a report about someone who is no longer in the league is not listed', async () => {
  boot({ reports: [report(ADA, OLD, 'Old Timer', 'rude'), report(ADA, KOFI, 'Kofi M', 'other')] })     // OLD has no row
  const d = await ok('league')
  assert.deepEqual(d.reports.map(r => r.nickname), ['Kofi M'])
  assert.equal(d.totals.reports, 1)
})

test('before the tables exist the league screen is told so, and nothing can be changed', async () => {
  boot({ tables: false })
  assert.deepEqual(await ok('league'), { ok: true, ready: false, missing: true, on: true })
  const r = await read(await call('league_act', { op: 'remove', pid: 'kemkemke' }))
  assert.equal(r.status, 409)
  assert.equal(r.body.error, 'needs_league')
  assert.match(r.body.message, /league\.sql/)
  const d = await read(await call('league_dismiss', { pid: 'kemkemke' }))
  assert.equal(d.status, 409)
})

test('with LEAGUE set to off the owner can still look, and is told it is off', async () => {
  boot({ env: { LEAGUE: 'off' } })
  const d = await ok('league')
  assert.equal(d.on, false)
  assert.equal(d.members.length, 4)
})

// ── acting ───────────────────────────────────────────────────────────────────────────────────────────────────

test('resetting a name gives a plain name that passes the rules, closes the reports, and is written in the history', async () => {
  boot()
  const out = await ok('league_act', { op: 'reset_name', pid: 'kemkemke' })
  assert.equal(out.op, 'reset_name')
  assert.match(out.nickname, /^Learner \d{4}$/)
  assert.equal(out.logged, true)
  assert.equal(rowFor(KOFI).nickname, out.nickname)
  assert.ok(cleanNickname(out.nickname).ok)
  assert.ok(Date.parse(rowFor(KOFI).name_changed_at) > NOW - 5000, 'he cannot rename himself straight back')
  assert.ok(lg.reports.filter(r => r.target === KOFI.id).every(r => r.status === 'done'))
  assert.ok(lg.reports.filter(r => r.target === ZARA.id).every(r => r.status === 'open'), 'other names are not touched')
  const entry = logRows.find(r => r.kind === 'league_reset_name')
  assert.deepEqual({ admin: entry.admin, target: entry.target, nickname: entry.detail.nickname, newName: entry.detail.newName }, { admin: 'owner@example.com', target: KOFI.id, nickname: 'Kofi M', newName: out.nickname })
  assert.ok(!JSON.stringify(entry).includes('kofi@example.com'), 'no address in the history')
})

test('removing a name takes it off every board, restoring brings it back, and both are written down', async () => {
  boot()
  const gone = await ok('league_act', { op: 'remove', pid: 'zarazara' })
  assert.equal(gone.nickname, 'Zara B')
  assert.equal(rowFor(ZARA).hidden, true)
  assert.ok(lg.reports.filter(r => r.target === ZARA.id).every(r => r.status === 'done'), 'removing it deals with the reports')
  const d1 = await ok('league')
  assert.equal(d1.members.find(m => m.nickname === 'Zara B').removed, true)
  assert.ok(!d1.reports.some(r => r.nickname === 'Zara B'))
  const back = await ok('league_act', { op: 'restore', pid: 'zarazara' })
  assert.equal(back.op, 'restore')
  assert.equal(rowFor(ZARA).hidden, false)
  assert.deepEqual(logRows.map(r => r.kind), ['league_remove', 'league_restore'])
  assert.ok(logRows.every(r => r.target === ZARA.id && r.detail.nickname === 'Zara B'))
})

test('dismissing the reports closes them and leaves the name alone', async () => {
  boot()
  const out = await ok('league_dismiss', { pid: 'kemkemke' })
  assert.equal(out.pid, 'kemkemke')
  assert.equal(rowFor(KOFI).nickname, 'Kofi M')
  assert.equal(rowFor(KOFI).hidden, false)
  assert.ok(lg.reports.filter(r => r.target === KOFI.id).every(r => r.status === 'done'))
  assert.equal(logRows[0].kind, 'league_dismiss')
  assert.equal(logRows[0].target, KOFI.id)
  assert.deepEqual((await ok('league')).reports.map(r => r.nickname), ['Zara B'])
})

test('the owner\'s actions refuse nonsense, and say when the student has gone', async () => {
  boot()
  assert.equal((await read(await call('league_act', { op: 'explode', pid: 'kemkemke' }))).status, 400)
  assert.equal((await read(await call('league_act', { op: 'remove', pid: 'nope' }))).status, 400)
  assert.equal((await read(await call('league_act', { op: 'remove', pid: undefined }))).status, 400)
  assert.equal((await read(await call('league_act', { op: 'remove', pid: 'zzzzzzzz' }))).status, 404)
  assert.equal((await read(await call('league_dismiss', { pid: 'zzzzzzzz' }))).status, 404)
  assert.equal((await read(await call('league_dismiss', { pid: 'bad' }))).status, 400)
  assert.equal(lg.members.filter(m => m.hidden).length, 1, 'only the one who was already removed')
  assert.deepEqual(logRows, [], 'nothing was written down for any of those')
})

test('without the history table the action still happens, and the screen is told it was not written down', async () => {
  boot({ adminLog: null })
  const out = await ok('league_act', { op: 'remove', pid: 'kemkemke' })
  assert.equal(out.logged, false)
  assert.equal(rowFor(KOFI).hidden, true)
})

test('the System screen reports the league tables and whether the league is switched on', async () => {
  boot()
  let s = await ok('system')
  assert.equal(s.database.tables.league, 'ok')
  assert.deepEqual(s.league, { enabled: true })
  boot({ tables: false, env: { LEAGUE: 'off' } })
  s = await ok('system')
  assert.equal(s.database.tables.league, 'missing')
  assert.deepEqual(s.league, { enabled: false })
  assert.ok(!JSON.stringify(s).includes(SERVICE), 'never a key')
})

test('the System screen reports the friends tables too, and only calls them missing when they are', async () => {
  boot()
  assert.equal((await ok('system')).database.tables.friends, 'ok')
  boot({ friends: false })
  assert.equal((await ok('system')).database.tables.friends, 'missing')
  boot({ tables: false, friends: false })
  const s = await ok('system')
  assert.deepEqual([s.database.tables.league, s.database.tables.friends], ['missing', 'missing'])
  assert.ok(!JSON.stringify(s).includes(SERVICE), 'never a key')
})

test('removing a student takes their waiting friend requests off other students\' lists but keeps their friendships, for when they are restored', async () => {
  const [lo, hi] = [ADA.id, KOFI.id].sort()
  boot({ friends: {
    links: [{ a: lo, b: hi, created_at: iso(3) }],
    requests: [
      { from_user: KOFI.id, to_user: ZARA.id, created_at: iso(2) },     // Kofi asked Zara: gone when Kofi is removed
      { from_user: ZARA.id, to_user: KOFI.id, created_at: iso(2) },     // Zara asked Kofi: stays, it is Zara's
    ],
    blocks: [{ blocker: ZARA.id, blocked: KOFI.id, created_at: iso(1) }],
    prefs: [],
  } })
  const out = await ok('league_act', { op: 'remove', pid: 'kemkemke' })
  assert.equal(rowFor(KOFI).hidden, true)
  assert.deepEqual(fr.requests.map(r => [r.from_user, r.to_user]), [[ZARA.id, KOFI.id]])
  assert.equal(fr.links.length, 1, 'the friendship stays')
  assert.equal(fr.blocks.length, 1, 'a block someone placed stays')
  assert.ok(!JSON.stringify(out).includes(KOFI.id), 'no account number in the answer')
  await ok('league_act', { op: 'restore', pid: 'kemkemke' })
  assert.equal(rowFor(KOFI).hidden, false)
  assert.equal(fr.links.length, 1)
})

test('removing a student works exactly as before when the friends step has not been run', async () => {
  boot({ friends: false })
  const out = await ok('league_act', { op: 'remove', pid: 'kemkemke' })
  assert.equal(out.ok, true)
  assert.equal(rowFor(KOFI).hidden, true)
})

test('the weekly league only runs through the service key for an admin', async () => {
  boot()
  await ok('league')
  await ok('league_act', { op: 'remove', pid: 'kemkemke' })
  const leagueCalls = backend.calls.filter(c => /league_/.test(c.url))
  assert.ok(leagueCalls.length > 0)
  assert.ok(leagueCalls.every(c => c.isService), 'every league table call used the service key')
})
