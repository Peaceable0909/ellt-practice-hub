// The weekly league on the server: /api/league (a student asking) and the owner's moderation, run against a stand-in for Supabase.
// The rules themselves (weeks, XP, ranks, names) are tested in league.test.mjs; this file is about what the server does with them:
// who may ask, what is written, what other students can see, how a week is closed, and how few calls it all takes.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import league from '../api/league.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import {
  LeagueError, adminAct, adminDismiss, adminLeague, ensureWeek, forgetBrake, forgetLeague, leagueEnv, leagueTables, standing, syncMember, getMember, validPid,
} from '../src/lib/leagueServer.js'
import { LEAGUE, cleanNickname, shiftWeek, weekKey, weekStart } from '../src/lib/league.js'
import { DEFAULT_AVATAR } from '../src/lib/avatar.js'

const saved = {}
let backend, realFetch, lg

const person = (n, email, name) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: name }, app_metadata: {} })
const ADA = person(1, 'ada@example.com', 'Adaeze Okonkwo'), KOFI = person(2, 'kofi@example.com', 'Kofi Mensah'), ZARA = person(3, 'zara@example.com', 'Zara Bello'), OWNER = person(4, 'owner@example.com', 'The Owner')
const TOKENS = { 'tok-ada': ADA, 'tok-kofi': KOFI, 'tok-zara': ZARA, 'tok-owner': OWNER }
const NOW = Date.now()
const THIS_WEEK = weekKey(NOW)

/** `n` finished tests worth 20 XP each (10 for finishing and 2 for each of five right answers), done a minute ago. */
const practice = (who, n, tag = 'p') => Array.from({ length: n }, (_, i) => ({ user_id: who.id, skill: 'reading', test_id: `${tag}-${who.id.slice(-2)}-${i}`, score: 5, total: 5, is_mock: false, completed_at: new Date(NOW - 60000 - i * 1000).toISOString() }))

function boot({ env = {}, members = [], reports = [], results = [], state = 'now', open = 1, tables = true, users = [ADA, KOFI, ZARA, OWNER] } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, LEAGUE: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  forgetLeague()
  lg = tables ? { members, reports, state: state === null ? [] : [{ id: 1, week: state === 'now' ? THIS_WEEK : state, open }] } : null
  backend = makeBackend({ tokens: TOKENS, users, results, league: lg })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

async function ask(token, body, { method = 'POST', raw = null, brake = false } = {}) {
  if (!brake) forgetBrake()
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const res = await league(new Request('https://elltpulse.com/api/league', { method, headers, ...(method === 'POST' ? { body: raw ?? JSON.stringify(body) } : {}) }))
  return { status: res.status, body: await res.json().catch(() => null), res }
}
const join = (token, nickname, extra = {}) => ask(token, { action: 'join', nickname, ...extra })
const board = (token, extra = {}) => ask(token, { action: 'board', ...extra })
const rowFor = who => lg.members.find(m => m.user_id === who.id)
const callsTo = pattern => backend.calls.filter(c => pattern.test(c.url))
const everyone = () => [[ADA, 'tok-ada', 'Ada Obi'], [KOFI, 'tok-kofi', 'Kofi M'], [ZARA, 'tok-zara', 'Zara B']]

/** A member row as the database holds it, for tests that start with a league already running. */
const member = (n, extra = {}) => ({
  user_id: `00000000-0000-4000-8000-${String(1000 + n).padStart(12, '0')}`, pid: `pid${String(n).padStart(5, 'x')}`.slice(0, 8).replace(/[^a-z2-9]/g, 'x'), nickname: `Student ${n}`, nick_key: `student${n}`,
  avatar: { ...DEFAULT_AVATAR }, tier: 1, grp: 1, week: THIS_WEEK, week_xp: 0, xp_at: new Date(NOW - 3600000).toISOString(), synced_at: null, idle: 0, last_week: null, hidden: false, name_changed_at: null, joined_at: iso(10), ...extra,
})
const crowd = (count, extra = () => ({})) => Array.from({ length: count }, (_, i) => member(i + 1, { pid: String(10000000 + i).replace(/0/g, 'a').replace(/1/g, 'b'), ...extra(i) }))

// ── who may ask ───────────────────────────────────────────────────────────────────────────────────────────────

test('only a signed-in student asking with POST gets anything', async () => {
  boot()
  const get = await ask('tok-ada', null, { method: 'GET' })
  assert.equal(get.status, 405)
  assert.equal(get.res.headers.get('allow'), 'POST')
  assert.equal((await ask(null, { action: 'board' })).status, 401)
  assert.equal((await ask('tok-nobody', { action: 'board' })).status, 401)
  assert.equal((await ask('tok-ada', null, { raw: 'not json' })).status, 400)
  assert.equal((await ask('tok-ada', null, { raw: '[1,2]' })).status, 400)
  assert.equal((await ask('tok-ada', null, { raw: JSON.stringify({ action: 'board', pad: 'x'.repeat(5000) }) })).status, 400)
  const unknown = await ask('tok-ada', { action: 'hack' })
  assert.equal(unknown.status, 400)
  assert.equal(unknown.body.error, 'bad_request')
  assert.deepEqual(lg.members, [], 'nothing was written by any of those')
})

test('when the league is off or its tables are missing, a signed-in student gets a quiet "not ready" and nothing breaks', async () => {
  boot({ env: { LEAGUE: 'off' } })
  assert.deepEqual((await board('tok-ada')).body, { ok: true, ready: false, why: 'off' })
  boot({ env: { SUPABASE_SERVICE_ROLE_KEY: undefined } })
  assert.deepEqual((await board('tok-ada')).body, { ok: true, ready: false, why: 'not_set_up' })
  boot({ tables: false })
  for (const body of [{ action: 'board' }, { action: 'join', nickname: 'Ada Obi' }, { action: 'sync' }]) {
    const out = await ask('tok-ada', body)
    assert.equal(out.status, 200)
    assert.deepEqual(out.body, { ok: true, ready: false, why: 'not_set_up' }, body.action)
  }
  boot({ env: { LEAGUE: 'ON ' } })
  assert.equal((await board('tok-ada')).body.ready, true, 'anything but "off" leaves it on')
})

test('asking again and again from one student is slowed down', async () => {
  boot()
  assert.equal((await board('tok-ada', {}, undefined)).status, 200)
  const second = await ask('tok-ada', { action: 'board' }, { brake: true })
  assert.equal(second.status, 429)
  assert.equal(second.body.error, 'slow_down')
  assert.equal((await ask('tok-kofi', { action: 'board' }, { brake: true })).status, 200, 'another student is not held up')
})

// ── joining ───────────────────────────────────────────────────────────────────────────────────────────────────

test('someone who has not joined is told so, and looking costs nothing in the database', async () => {
  boot()
  const out = await board('tok-ada')
  assert.deepEqual(out.body, { ok: true, ready: true, member: null, open: 1 })
  assert.deepEqual(lg.members, [])
  assert.deepEqual(backend.calls.filter(c => c.method !== 'GET' && !/auth/.test(c.url)), [], 'only reads')
})

test('a nickname that is not allowed is refused with the reason, and nothing is written', async () => {
  boot()
  for (const [name, reason] of [['ab', 'short'], ['Fuck you', 'blocked'], ['Admin Ada', 'blocked'], ['0803 555 1212', 'digits'], ['Ada!', 'chars'], ['', 'short'], [null, 'short'], [{ x: 1 }, 'short']]) {
    const out = await join('tok-ada', name)
    assert.equal(out.status, 400, String(name))
    assert.equal(out.body.error, 'bad_name')
    assert.equal(out.body.reason, reason, String(name))
    assert.ok(out.body.message.length > 5)
  }
  assert.deepEqual(lg.members, [])
})

test('joining makes one row with a public id, this week\'s XP so far, and nothing about who the person is', async () => {
  boot({ results: [...practice(ADA, 3), { ...practice(ADA, 1, 'old')[0], completed_at: new Date(weekStart(THIS_WEEK) - 3600000).toISOString() }] })
  const out = await join('tok-ada', '  Ada   Obi 7 ', { avatar: { v: 1, buddy: 'cat', fur: 'coral', face: 'grin', gear: 'crown', bg: 'sky', evil: '<script>' } })
  assert.equal(out.status, 200)
  assert.equal(out.body.ok, true)
  assert.equal(out.body.joined, true)
  assert.equal(out.body.me.nickname, 'Ada Obi 7')
  assert.equal(out.body.me.xp, 60, 'three tests this week; last week\'s does not count')
  assert.equal(out.body.me.tierName, 'Bronze')
  assert.equal(out.body.me.rank, 1)
  assert.equal(out.body.me.of, 1)
  assert.equal(lg.members.length, 1)
  const row = rowFor(ADA)
  assert.ok(validPid(row.pid), row.pid)
  assert.equal(row.nick_key, 'adaobi7')
  assert.equal(row.tier, 1)
  assert.equal(row.grp, 1)
  assert.equal(row.week, THIS_WEEK)
  assert.equal(row.week_xp, 60)
  assert.deepEqual(row.avatar, { v: 1, buddy: 'cat', fur: 'coral', face: 'grin', gear: 'crown', bg: 'sky' }, 'only ids from the fixed lists are kept')
  const stored = JSON.stringify(row)
  for (const secret of [ADA.email, 'Ada Obi"', 'evil', 'script']) assert.ok(!stored.includes(secret), `the row must not hold ${secret}`)
})

test('the XP comes from the student\'s own saved results; a number sent in the request is never used', async () => {
  boot({ results: practice(ADA, 2) })
  const out = await join('tok-ada', 'Ada Obi', { xp: 99999, week_xp: 99999, tier: 7, grp: 9, pid: 'hackhack', hidden: false })
  assert.equal(out.body.me.xp, 40)
  const row = rowFor(ADA)
  assert.equal(row.week_xp, 40)
  assert.equal(row.tier, 1)
  assert.equal(row.grp, 1)
  assert.notEqual(row.pid, 'hackhack')
})

test('one day cannot add more than the cap, so a made-up row does not win the board', async () => {
  const noon = weekStart(THIS_WEEK) + 2 * 86400000 + 12 * 3600000      // a Wednesday, whatever day the test runs on
  const huge = Array.from({ length: 6 }, (_, i) => ({ user_id: ADA.id, skill: 'reading', test_id: `big-${i}`, score: 200, total: 0, is_mock: false, completed_at: new Date(noon + i * 1000).toISOString() }))
  boot({ results: huge })
  const out = await join('tok-ada', 'Ada Obi')
  assert.equal(out.body.me.xp, LEAGUE.dailyCap, 'six huge rows on one day still count as one day\'s most')
})

test('two names that look the same to a person cannot both be taken', async () => {
  boot()
  assert.equal((await join('tok-ada', 'Amina K')).status, 200)
  const second = await join('tok-kofi', 'amina_k')
  assert.equal(second.status, 409)
  assert.equal(second.body.error, 'name_taken')
  assert.equal(lg.members.length, 1)
  assert.equal((await join('tok-kofi', 'Amina L')).status, 200)
})

test('someone already in the league cannot join twice, and someone the owner removed cannot come back by joining', async () => {
  boot()
  assert.equal((await join('tok-ada', 'Ada Obi')).status, 200)
  const again = await join('tok-ada', 'Ada Two')
  assert.equal(again.status, 409)
  assert.equal(again.body.error, 'already_member')
  assert.equal(lg.members.length, 1)
  rowFor(ADA).hidden = true
  const blocked = await join('tok-ada', 'Ada Three')
  assert.equal(blocked.status, 403)
  assert.equal(blocked.body.error, 'removed')
})

test('new students fill a board up to 30 and then start the next one', async () => {
  boot({ members: crowd(30) })
  const first = await join('tok-ada', 'Ada Obi')
  assert.equal(rowFor(ADA).grp, 2, 'board 1 is full')
  assert.equal(first.body.me.of, 1)
  boot({ members: crowd(12) })
  await join('tok-ada', 'Ada Obi')
  assert.equal(rowFor(ADA).grp, 1, 'a board with room is filled first')
})

// ── the board ─────────────────────────────────────────────────────────────────────────────────────────────────

test('the board shows each student by rank, nickname, buddy and XP, and nothing that says who they are', async () => {
  boot({ results: [...practice(ADA, 5), ...practice(KOFI, 2), ...practice(ZARA, 8)] })
  for (const [who, token, name] of everyone()) assert.equal((await join(token, name)).status, 200)
  const out = await board('tok-ada')
  assert.deepEqual(out.body.board.map(r => [r.rank, r.nickname, r.xp]), [[1, 'Zara B', 160], [2, 'Ada Obi', 100], [3, 'Kofi M', 40]])
  assert.deepEqual(out.body.board.map(r => r.you), [false, true, false])
  assert.equal(out.body.me.rank, 2)
  assert.equal(out.body.me.of, 3)
  assert.ok(out.body.board.every(r => Object.keys(r).sort().join() === 'avatar,move,nickname,pid,rank,xp,you'))
  const text = JSON.stringify(out.body)
  for (const secret of [ADA.id, KOFI.id, ZARA.id, ADA.email, KOFI.email, ZARA.email, 'user_id', 'nick_key', 'Okonkwo', 'Mensah', 'Bello', 'hidden', 'synced_at', 'reporter']) assert.ok(!text.includes(secret), `the board must not show ${secret}`)
  assert.equal(out.body.week.key, THIS_WEEK)
  assert.ok(out.body.week.endsAt > out.body.week.now)
  assert.equal(out.body.rules.size, 30)
})

test('a student who practises climbs the board', async () => {
  const results = [...practice(ADA, 2), ...practice(KOFI, 2)]
  boot({ results })
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M')
  // Two joins can land in the same millisecond, and then a tie would be settled by the random public id: say who got there first.
  rowFor(ADA).xp_at = new Date(NOW - 5000).toISOString(); rowFor(KOFI).xp_at = new Date(NOW - 4000).toISOString()
  assert.equal((await board('tok-ada')).body.me.rank, 1, 'level on XP: Ada got there first')
  results.push(...practice(KOFI, 4, 'more'))
  const out = await ask('tok-kofi', { action: 'sync' })
  assert.deepEqual([out.body.ok, out.body.member, out.body.xp], [true, true, 120])
  const after = await board('tok-ada')
  assert.deepEqual(after.body.board.map(r => [r.rank, r.nickname, r.xp]), [[1, 'Kofi M', 120], [2, 'Ada Obi', 40]])
  assert.equal(rowFor(KOFI).week_xp, 120)
})

test('looking at the board does not work out the XP again and again, but finishing practice does', async () => {
  const results = practice(ADA, 1)
  boot({ results })
  await join('tok-ada', 'Ada Obi')
  const reads = () => callsTo(/ellt_test_results/).length
  const before = reads()
  await board('tok-ada'); await board('tok-ada'); await board('tok-ada')
  assert.equal(reads(), before, 'the XP was worked out a moment ago, so the board only reads the league')
  results.push(...practice(ADA, 2, 'new'))
  await ask('tok-ada', { action: 'sync' })
  assert.equal(reads(), before + 1)
  assert.equal(rowFor(ADA).week_xp, 60)
})

test('a board takes only a few calls, however many students are on it', async () => {
  boot({ members: crowd(29, i => ({ week_xp: i * 10 })), results: practice(ADA, 1) })
  await join('tok-ada', 'Ada Obi')
  backend.calls.length = 0
  rowFor(ADA).synced_at = null
  const out = await board('tok-ada')
  assert.equal(out.body.board.length, 30, 'thirty people on the board')
  assert.ok(backend.calls.length <= 8, `a board took ${backend.calls.length} calls`)
})

test('the compact answer (for the Today card) leaves the list of other students out', async () => {
  boot({ results: practice(ADA, 1) })
  await join('tok-ada', 'Ada Obi')
  const out = await board('tok-ada', { compact: true })
  assert.deepEqual(out.body.board, [])
  assert.equal(out.body.me.nickname, 'Ada Obi')
  assert.equal(out.body.me.xp, 20)
})

test('the buddy picture follows the student, but only from the fixed list', async () => {
  boot()
  await join('tok-ada', 'Ada Obi', { avatar: { ...DEFAULT_AVATAR } })
  await board('tok-ada', { avatar: { v: 1, buddy: 'bear', fur: 'teal', face: 'happy', gear: 'cap', bg: 'mint' } })
  assert.equal(rowFor(ADA).avatar.buddy, 'bear')
  await board('tok-ada', { avatar: { v: 1, buddy: 'dragon', fur: 'red', face: 'x', gear: '<img>', bg: 5 } })
  assert.deepEqual(rowFor(ADA).avatar, { v: 1, buddy: 'husky', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime' }, 'unknown parts fall back to the default ones')
  await board('tok-ada', { avatar: 'a string' })
  assert.equal(rowFor(ADA).avatar.buddy, 'husky', 'something that is not a buddy at all changes nothing')
})

test('someone resting (no XP for a while) is on no board and is put back on one when they practise', async () => {
  const results = []
  boot({ members: [member(1, { user_id: ADA.id, pid: 'adapid22', nickname: 'Ada Obi', nick_key: 'adaobi', grp: null, idle: 3 })], results })
  const rest = await board('tok-ada')
  assert.equal(rest.body.me.resting, true)
  assert.deepEqual(rest.body.board, [])
  assert.equal(rest.body.me.rank, null)
  results.push(...practice(ADA, 2))
  await ask('tok-ada', { action: 'sync' })
  const back = await board('tok-ada')
  assert.equal(rowFor(ADA).grp, 1)
  assert.equal(back.body.me.resting, false)
  assert.equal(back.body.me.rank, 1)
})

// ── renaming, leaving, reporting ──────────────────────────────────────────────────────────────────────────────

test('a nickname can be changed once a week; a change of capitals or spaces is always fine', async () => {
  boot()
  await join('tok-ada', 'Ada Obi')
  await join('tok-kofi', 'Kofi M')
  const named = await ask('tok-ada', { action: 'rename', nickname: 'Ada Star' })
  assert.equal(named.status, 200)
  assert.equal(named.body.me.nickname, 'Ada Star')
  assert.equal(rowFor(ADA).nick_key, 'adastar')
  assert.ok(Date.parse(rowFor(ADA).name_changed_at) > NOW - 5000)
  const soon = await ask('tok-ada', { action: 'rename', nickname: 'Ada Moon' })
  assert.equal(soon.status, 429)
  assert.equal(soon.body.error, 'too_soon')
  assert.ok(soon.body.renameAt > Date.now() + 6 * 86400000, 'it says when')
  assert.equal(rowFor(ADA).nickname, 'Ada Star')
  assert.equal((await ask('tok-ada', { action: 'rename', nickname: 'ada_star' })).status, 200, 'only the look changed')
  assert.equal(rowFor(ADA).nickname, 'ada_star')
  rowFor(ADA).name_changed_at = new Date(NOW - 8 * 86400000).toISOString()
  assert.equal((await ask('tok-ada', { action: 'rename', nickname: 'Ada Moon' })).status, 200, 'a week later')
  const taken = await ask('tok-kofi', { action: 'rename', nickname: 'ADA moon' })
  assert.equal(taken.status, 409)
  assert.equal(taken.body.error, 'name_taken')
  assert.equal((await ask('tok-kofi', { action: 'rename', nickname: 'fuck' })).status, 400)
  assert.equal(rowFor(KOFI).nickname, 'Kofi M', 'a refused name changes nothing')
})

test('only a member can rename, leave or report', async () => {
  boot()
  for (const body of [{ action: 'rename', nickname: 'Ada Obi' }, { action: 'leave' }, { action: 'report', pid: 'abcdefgh', reason: 'rude' }]) {
    const out = await ask('tok-ada', body)
    assert.equal(out.status, 403, body.action)
    assert.equal(out.body.error, 'not_member')
  }
})

test('leaving deletes the student\'s row and nothing else; they can join again with a new name', async () => {
  boot({ results: practice(ADA, 2) })
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M')
  const out = await ask('tok-ada', { action: 'leave' })
  assert.deepEqual(out.body, { ok: true, ready: true, member: null })
  assert.deepEqual(lg.members.map(m => m.nickname), ['Kofi M'])
  assert.equal((await board('tok-ada')).body.member, null)
  assert.equal((await join('tok-ada', 'Ada Again')).status, 200)
  assert.equal(backend.calls.filter(c => c.method === 'DELETE').every(c => /league_members\?user_id=eq\.|league_reports\?target=eq\./.test(c.url)), true, 'only this student\'s row and the reports about their name')
})

test('leaving also deletes the reports about that name, so the owner\'s list only holds names that are still there', async () => {
  boot()
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M'); await join('tok-zara', 'Zara B')
  await ask('tok-ada', { action: 'report', pid: rowFor(KOFI).pid, reason: 'rude' })
  await ask('tok-ada', { action: 'report', pid: rowFor(ZARA).pid, reason: 'other' })
  await ask('tok-kofi', { action: 'leave' })
  const e = leagueEnv()
  const open = await adminLeague(e)
  assert.deepEqual(open.reports.map(r => r.nickname), ['Zara B'], 'only the name that is still on the board is waiting')
  assert.ok(!lg.reports.some(r => r.target === KOFI.id), 'what was said about the name goes with it')
  assert.equal(lg.reports.length, 1, 'reports about other names are not touched')
})

test('someone the owner removed cannot make the removal go away by leaving', async () => {
  boot()
  await join('tok-ada', 'Ada Obi')
  rowFor(ADA).hidden = true
  const out = await ask('tok-ada', { action: 'leave' })
  assert.equal(out.status, 403)
  assert.equal(out.body.error, 'removed')
  assert.equal(lg.members.length, 1)
  const look = await board('tok-ada')
  assert.deepEqual([look.body.member, look.body.removed], [null, true])
  assert.equal((await ask('tok-ada', { action: 'rename', nickname: 'New Name' })).status, 403)
})

test('reporting a name writes one report with the name as it was, and the person who sent it is not shown to anyone', async () => {
  boot()
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M')
  const pid = rowFor(KOFI).pid
  const out = await ask('tok-ada', { action: 'report', pid, reason: 'rude' })
  assert.deepEqual(out.body, { ok: true, ready: true, already: false })
  assert.equal(lg.reports.length, 1)
  assert.deepEqual({ ...lg.reports[0], id: 0, created_at: 0 }, { id: 0, created_at: 0, reporter: ADA.id, target: KOFI.id, nickname: 'Kofi M', reason: 'rude', status: 'open' })
  assert.equal((await ask('tok-ada', { action: 'report', pid, reason: 'other' })).body.already, true, 'the same report twice is one report')
  assert.equal(lg.reports.length, 1)
  const seen = JSON.stringify((await board('tok-kofi')).body)
  assert.ok(!/reporter|report|rude|Okonkwo|ada@/i.test(seen), 'Kofi is not told that he was reported, or by whom')
})

test('a report has to be about someone real, for a reason from the list, and not about yourself', async () => {
  boot()
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M')
  const pid = rowFor(KOFI).pid
  const cases = [
    [{ pid: rowFor(ADA).pid, reason: 'rude' }, 400, 'bad_request'],
    [{ pid, reason: 'because' }, 400, 'bad_request'],
    [{ pid, reason: undefined }, 400, 'bad_request'],
    [{ pid: 'short', reason: 'rude' }, 400, 'bad_request'],
    [{ pid: ADA.id, reason: 'rude' }, 400, 'bad_request'],
    [{ pid: 'zzzzzzzz', reason: 'rude' }, 404, 'not_found'],
  ]
  for (const [body, status, error] of cases) {
    const out = await ask('tok-ada', { action: 'report', ...body })
    assert.deepEqual([out.status, out.body.error], [status, error], JSON.stringify(body))
  }
  assert.equal(lg.reports.length, 0)
})

test('one student cannot flood the owner with reports', async () => {
  boot({ members: crowd(25) })
  await join('tok-ada', 'Ada Obi')
  for (let i = 0; i < 20; i++) assert.equal((await ask('tok-ada', { action: 'report', pid: lg.members[i].pid, reason: 'rude' })).status, 200)
  const out = await ask('tok-ada', { action: 'report', pid: lg.members[21].pid, reason: 'rude' })
  assert.equal(out.status, 429)
  assert.equal(out.body.error, 'too_many')
  assert.equal(lg.reports.length, 20)
})

// ── closing a week ────────────────────────────────────────────────────────────────────────────────────────────

const NEXT_MONDAY = weekStart(THIS_WEEK) + 7 * 86400000 + 3600000   // one hour into next week

test('the first request of a new week closes the old one: everyone is ranked, told, and starts again at zero', async () => {
  const members = crowd(12, i => ({ week_xp: (12 - i) * 40, tier: 1, grp: 1 }))
  boot({ members, state: THIS_WEEK, open: 1 })
  const before = backend.calls.length
  const state = await ensureWeek(leagueEnv(), NEXT_MONDAY)
  const next = shiftWeek(THIS_WEEK, 1)
  assert.deepEqual(state, { week: next, open: 1 })
  assert.equal(lg.state[0].week, next)
  assert.ok(lg.members.every(m => m.week === next && m.week_xp === 0))
  const first = lg.members[0]
  assert.deepEqual(first.last_week, { week: THIS_WEEK, rank: 1, of: 12, xp: 480, from: 1, to: 1, move: 'stay' })
  assert.equal(lg.members[11].last_week.rank, 12)
  assert.ok(backend.calls.length - before <= 5, `closing a week took ${backend.calls.length - before} calls`)
  // the same week asked again, even by a fresh server, does nothing more
  forgetLeague()
  const calls = backend.calls.length
  await ensureWeek(leagueEnv(), NEXT_MONDAY + 1000)
  assert.equal(backend.calls.length - calls, 1, 'one read of the week, and no second close')
  assert.deepEqual(lg.members[0].last_week.week, THIS_WEEK)
})

test('with a second league open the top of the board moves up, once, even if two requests close the week at the same moment', async () => {
  boot({ members: crowd(30, i => ({ week_xp: 600 - i * 10 })), state: THIS_WEEK, open: 2 })
  const e = leagueEnv()
  const [a, b] = await Promise.all([ensureWeek(e, NEXT_MONDAY), (async () => { forgetLeague(); return ensureWeek(e, NEXT_MONDAY) })()])
  assert.equal(a.week, b.week)
  const up = lg.members.filter(m => m.tier === 2)
  assert.equal(up.length, 10, 'the top ten moved up once')
  assert.ok(up.every(m => m.last_week.move === 'up' && m.last_week.to === 2))
  assert.ok(lg.members.every(m => m.tier <= 2), 'and nobody was moved a second time')
})

test('a brand-new league starts in the current week without closing anything', async () => {
  boot({ state: null, members: [] })
  const out = await ensureWeek(leagueEnv(), NOW)
  assert.deepEqual(out, { week: THIS_WEEK, open: 1 })
  assert.deepEqual(lg.state, [{ id: 1, week: THIS_WEEK, open: 1 }])
})

test('a student coming back in the new week sees what last week did, and this week counts only this week', async () => {
  const old = Array.from({ length: 2 }, (_, i) => ({ user_id: ADA.id, skill: 'reading', test_id: `last-${i}`, score: 5, total: 5, completed_at: new Date(weekStart(THIS_WEEK) + 86400000 + i * 1000).toISOString() }))
  boot({ state: THIS_WEEK, results: old, members: [member(1, { user_id: ADA.id, pid: 'adapid22', nickname: 'Ada Obi', nick_key: 'adaobi', week_xp: 40 }), ...crowd(5, i => ({ week_xp: 100 + i }))] })
  const e = leagueEnv()
  const out = await standing(e, ADA.id, { now: NEXT_MONDAY })
  assert.equal(out.me.xp, 0, 'nothing done yet in the new week: last week\'s two tests are not counted again')
  assert.equal(out.me.lastWeek.of, 6)
  assert.equal(out.me.lastWeek.rank, 6)
  assert.match(out.me.lastWeek.text, /^Last week you finished 6th of 6 in Bronze\.$/)
  assert.equal(out.week.key, shiftWeek(THIS_WEEK, 1))
})

test('closing a week for 600 students is a handful of calls', async () => {
  boot({ members: crowd(600, i => ({ week_xp: (i * 37) % 500, tier: 1 + (i % 3), grp: 1 + (i % 4) })), state: THIS_WEEK, open: 4 })
  const before = backend.calls.length
  const started = performance.now()
  await ensureWeek(leagueEnv(), NEXT_MONDAY)
  const took = performance.now() - started
  assert.ok(backend.calls.length - before <= 5, `${backend.calls.length - before} calls`)
  assert.ok(lg.members.every(m => m.week_xp === 0 && m.last_week))
  assert.ok(took < 400, `closing took ${Math.round(took)} ms`)
})

// ── the owner ─────────────────────────────────────────────────────────────────────────────────────────────────

test('the owner can list everyone and the reports, remove a student, bring them back, and reset a name', async () => {
  boot()
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M'); await join('tok-zara', 'Zara B')
  await ask('tok-ada', { action: 'report', pid: rowFor(KOFI).pid, reason: 'rude' })
  await ask('tok-zara', { action: 'report', pid: rowFor(KOFI).pid, reason: 'other' })
  const e = leagueEnv()
  const all = await adminLeague(e)
  assert.equal(all.members.length, 3)
  assert.equal(all.reports.length, 2)
  assert.ok(all.reports.every(r => r.nickname === 'Kofi M' && r.target === KOFI.id))

  const reset = await adminAct(e, { op: 'reset_name', pid: rowFor(KOFI).pid })
  assert.match(rowFor(KOFI).nickname, /^Learner \d{4}$/)
  assert.ok(cleanNickname(rowFor(KOFI).nickname).ok)
  assert.equal(reset.newName, rowFor(KOFI).nickname)
  assert.ok(Date.parse(rowFor(KOFI).name_changed_at) > NOW - 5000, 'he cannot rename himself straight back')
  assert.equal((await ask('tok-kofi', { action: 'rename', nickname: 'Rude Again' })).status, 429)
  assert.deepEqual((await adminLeague(e)).reports, [], 'the reports about him are closed')
  assert.ok(lg.reports.every(r => r.status === 'done'))

  await adminAct(e, { op: 'remove', pid: rowFor(KOFI).pid })
  assert.equal(rowFor(KOFI).hidden, true)
  const gone = await board('tok-kofi')
  assert.deepEqual([gone.body.member, gone.body.removed], [null, true])
  assert.ok(!(await board('tok-ada')).body.board.some(r => /Learner/.test(r.nickname)), 'a removed student is off everyone\'s board')
  await adminAct(e, { op: 'restore', pid: rowFor(KOFI).pid })
  assert.equal(rowFor(KOFI).hidden, false)
  assert.ok((await board('tok-kofi')).body.me)
})

test('the owner\'s actions refuse nonsense and say when a student is gone', async () => {
  boot()
  await join('tok-ada', 'Ada Obi')
  const e = leagueEnv()
  await assert.rejects(adminAct(e, { op: 'explode', pid: rowFor(ADA).pid }), err => err instanceof LeagueError && err.status === 400)
  await assert.rejects(adminAct(e, { op: 'remove', pid: 'nope' }), err => err instanceof LeagueError && err.status === 400)
  await assert.rejects(adminAct(e, { op: 'remove', pid: 'zzzzzzzz' }), err => err instanceof LeagueError && err.status === 404)
  await assert.rejects(adminDismiss(e, { pid: 'zzzzzzzz' }), err => err instanceof LeagueError && err.status === 404)
  assert.equal(rowFor(ADA).hidden, false)
})

test('closing the reports about someone without doing anything to them', async () => {
  boot()
  await join('tok-ada', 'Ada Obi'); await join('tok-kofi', 'Kofi M')
  await ask('tok-ada', { action: 'report', pid: rowFor(KOFI).pid, reason: 'other' })
  const out = await adminDismiss(leagueEnv(), { pid: rowFor(KOFI).pid })
  assert.equal(out.nickname, 'Kofi M')
  assert.ok(lg.reports.every(r => r.status === 'done'))
  assert.equal(rowFor(KOFI).hidden, false)
  assert.equal(rowFor(KOFI).nickname, 'Kofi M')
})

test('the System screen can tell whether the tables exist', async () => {
  boot()
  assert.equal(await leagueTables(leagueEnv()), 'ok')
  boot({ tables: false })
  assert.equal(await leagueTables(leagueEnv()), 'missing')
})

test('the browser\'s own sign-in token can never read or change the league tables', async () => {
  boot({ members: crowd(3) })
  const read = await backend.fetch(`${URL_BASE}/rest/v1/league_members?select=*`, { headers: { apikey: ANON, Authorization: 'Bearer tok-ada' } })
  assert.equal(read.status, 401)
  const write = await backend.fetch(`${URL_BASE}/rest/v1/league_members`, { method: 'PATCH', headers: { apikey: ANON, Authorization: 'Bearer tok-ada', 'Content-Type': 'application/json' }, body: JSON.stringify({ week_xp: 99999 }) })
  assert.equal(write.status, 401)
  assert.ok(lg.members.every(m => m.week_xp === 0))
})

test('syncing a row the server already has fresh does nothing', async () => {
  boot({ results: practice(ADA, 1) })
  await join('tok-ada', 'Ada Obi')
  const row = await getMember(leagueEnv(), ADA.id)
  const calls = backend.calls.length
  const same = await syncMember(leagueEnv(), row, { now: Date.parse(row.synced_at) + 1000 })
  assert.equal(backend.calls.length, calls, 'no calls at all')
  assert.equal(same.week_xp, 20)
})
