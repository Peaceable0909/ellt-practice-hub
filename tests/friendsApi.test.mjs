// Friends in the weekly league on the server: /api/league with the friend action, run against a stand-in for Supabase.
// The rules (codes, ranks, limits) are in friends.test.mjs; this file is about what the server does with them: who may ask whom, what is
// written, what other students can find out, what happens when someone leaves, and how few calls it all takes.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import league from '../api/league.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { forgetBrake, forgetLeague, adminAct } from '../src/lib/leagueServer.js'
import { FRIEND_OPS, dropRequestsFrom, forgetFriends, friendsTables } from '../src/lib/friendsServer.js'
import { FRIENDS, pairOf } from '../src/lib/friends.js'
import { weekKey } from '../src/lib/league.js'
import { DEFAULT_AVATAR } from '../src/lib/avatar.js'

const saved = {}
let backend, realFetch, lg, fr

const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const person = (n, email, name) => ({ id: uid(n), email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: name }, app_metadata: {} })
const ADA = person(1, 'ada@example.com', 'Adaeze Okonkwo'), KOFI = person(2, 'kofi@example.com', 'Kofi Mensah'), ZARA = person(3, 'zara@example.com', 'Zara Bello'), OWNER = person(4, 'owner@example.com', 'The Owner')
const TOKENS = { 'tok-ada': ADA, 'tok-kofi': KOFI, 'tok-zara': ZARA, 'tok-owner': OWNER }
const NOW = Date.now()
const THIS_WEEK = weekKey(NOW)
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const pidOf = n => `abcdef${ALPHABET[n % 31]}${ALPHABET[Math.floor(n / 31) % 31]}`

/** A member row as the database holds it. */
const member = (n, extra = {}) => ({
  user_id: uid(n), pid: pidOf(n), nickname: `Student ${n}`, nick_key: `student${n}`, avatar: { ...DEFAULT_AVATAR }, tier: 1, grp: 1, week: THIS_WEEK, week_xp: 0,
  xp_at: new Date(NOW - 3600000).toISOString(), synced_at: new Date(NOW).toISOString(), idle: 0, last_week: null, hidden: false, name_changed_at: null, joined_at: iso(10), ...extra,
})
const ADA_ROW = () => member(1, { nickname: 'Ada Obi', nick_key: 'adaobi', week_xp: 30 })
const KOFI_ROW = () => member(2, { nickname: 'Kofi M', nick_key: 'kofim', week_xp: 80 })
const ZARA_ROW = () => member(3, { nickname: 'Zara B', nick_key: 'zarab', week_xp: 10, tier: 2 })
const trio = () => [ADA_ROW(), KOFI_ROW(), ZARA_ROW()]

function boot({ env = {}, members = trio(), friends = true, links = [], requests = [], blocks = [], prefs = [], results = [], users = [ADA, KOFI, ZARA, OWNER] } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, LEAGUE: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  forgetLeague(); forgetFriends()
  lg = { members, reports: [], state: [{ id: 1, week: THIS_WEEK, open: 1 }] }
  fr = friends ? { links, requests, blocks, prefs } : null
  backend = makeBackend({ tokens: TOKENS, users, results, league: lg, friends: fr })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

async function ask(token, body, { method = 'POST', brake = false } = {}) {
  if (!brake) forgetBrake()
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const res = await league(new Request('https://elltpulse.com/api/league', { method, headers, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) }))
  return { status: res.status, body: await res.json().catch(() => null), res }
}
const friend = (token, op, extra = {}, opts) => ask(token, { action: 'friend', op, ...extra }, opts)
const board = (token, extra = {}) => ask(token, { action: 'board', friends: true, ...extra })
const rest = () => backend.calls.filter(c => c.path.startsWith('/rest/v1/'))
const nicknames = list => list.map(r => r.nickname)
const ADA_CODE = pidOf(1), KOFI_CODE = pidOf(2), ZARA_CODE = pidOf(3)

// ── the tables may not be there yet ──────────────────────────────────────────────────────────────

test('until the friends step is run, the board answers as before with friends marked not ready, and a minute of asking costs one try', async () => {
  boot({ friends: false })
  const first = await board('tok-ada')
  assert.equal(first.status, 200)
  assert.equal(first.body.member, true, 'the league itself works')
  assert.deepEqual(first.body.friends, { ready: false, why: 'missing' })
  const tries = rest().filter(c => /friend_/.test(c.path)).length
  assert.ok(tries >= 1 && tries <= 5, 'one round of reads fails, and then it knows')
  await board('tok-ada'); await ask('tok-ada', { action: 'board', compact: true })
  assert.equal(rest().filter(c => /friend_/.test(c.path)).length, tries, 'and does not ask again for a while')
  const out = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.deepEqual([out.status, out.body.ok, out.body.ready, out.body.why], [200, true, false, 'not_set_up'])
})

test('once the tables exist friends start working without a restart (the "missing" note lasts a minute at most and a friend action ignores it)', async () => {
  boot({ friends: false })
  await board('tok-ada')
  // the owner runs the SQL now
  fr = { links: [], requests: [], blocks: [], prefs: [] }
  backend = makeBackend({ tokens: TOKENS, users: [ADA, KOFI, ZARA, OWNER], league: lg, friends: fr })
  globalThis.fetch = backend.fetch
  const sent = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.equal(sent.body.result, 'sent')
  assert.equal((await board('tok-ada')).body.friends.ready, true)
})

// ── who may ask ────────────────────────────────────────────────────────────────────────────────

test('only a signed-in student who is in the league can use the friend action, and only with a known operation', async () => {
  boot({ members: [ADA_ROW(), KOFI_ROW()] })
  assert.equal((await friend(null, 'add', { target: KOFI_CODE })).status, 401)
  assert.equal((await friend('tok-zara', 'add', { target: KOFI_CODE })).body.error, 'not_member')
  assert.equal((await friend('tok-zara', 'add', { target: KOFI_CODE })).status, 403)
  const odd = await friend('tok-ada', 'befriend-everyone')
  assert.deepEqual([odd.status, odd.body.error], [400, 'bad_request'])
  assert.equal((await ask('tok-ada', { action: 'friend' })).status, 400)
  assert.equal((await ask('tok-ada', { action: 'friend', op: ['add'] })).status, 400)
  assert.deepEqual(FRIEND_OPS, ['add', 'accept', 'decline', 'cancel', 'remove', 'block', 'unblock', 'settings'])
  assert.equal(fr.requests.length, 0, 'nothing was written')
})

test('a student the owner removed cannot ask, answer, block or change settings', async () => {
  boot({ members: [{ ...ADA_ROW(), hidden: true }, KOFI_ROW()] })
  for (const [op, extra] of [['add', { target: KOFI_CODE }], ['accept', { pid: KOFI_CODE }], ['block', { pid: KOFI_CODE }], ['settings', { requests: false }]]) {
    const out = await friend('tok-ada', op, extra)
    assert.deepEqual([out.status, out.body.error], [403, 'removed'], op)
  }
})

// ── asking ──────────────────────────────────────────────────────────────────────────────────────

test('asking by friend code writes one request, and the answer is the new Friends tab with only what a league member may see', async () => {
  boot()
  const out = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.equal(out.status, 200)
  assert.deepEqual([out.body.ok, out.body.ready, out.body.result, out.body.name], [true, true, 'sent', 'Kofi M'])
  assert.deepEqual(fr.requests.map(r => [r.from_user, r.to_user]), [[ADA.id, KOFI.id]])
  assert.deepEqual(nicknames(out.body.friends.outgoing), ['Kofi M'])
  assert.equal(out.body.friends.code, ADA_CODE)
  assert.deepEqual(nicknames(out.body.friends.board), ['Ada Obi'], 'nobody is a friend yet')
  assert.equal(out.body.friends.outgoing[0].pid, KOFI_CODE)
})

test('asking by league name works with other capitals, spaces and dashes, and by the code with spaces', async () => {
  boot()
  assert.equal((await friend('tok-ada', 'add', { target: '  KOFI-m ' })).body.result, 'sent')
  boot()
  assert.equal((await friend('tok-ada', 'add', { target: `${KOFI_CODE.slice(0, 4)} ${KOFI_CODE.slice(4).toUpperCase()}` })).body.result, 'sent')
})

test('the student asked sees the request and a number for the badge, in the full tab and in the short answer of the Today card', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  await friend('tok-zara', 'add', { target: KOFI_CODE })
  const full = await board('tok-kofi')
  assert.deepEqual(nicknames(full.body.friends.incoming), ['Zara B', 'Ada Obi'], 'newest first')
  assert.equal(full.body.friends.requests, 2)
  const short = await ask('tok-kofi', { action: 'board', compact: true })
  assert.deepEqual(short.body.friends, { ready: true, requests: 2, messages: 0 })
  assert.deepEqual(short.body.board, [], 'the short answer has no list of students')
  assert.equal((await ask('tok-ada', { action: 'board', compact: true })).body.friends.requests, 0)
})

test('the board without friends asked for carries only the count', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  const plain = await ask('tok-kofi', { action: 'board' })
  assert.deepEqual(plain.body.friends, { ready: true, requests: 1, messages: 0 })
})

test('someone who is not in the league gets no friends in the answer', async () => {
  boot({ members: [ADA_ROW()] })
  const out = await board('tok-kofi')
  assert.equal(out.body.member, null)
  assert.ok(!('friends' in out.body))
})

test('asking twice does not write twice, and asking someone who is already a friend says so', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  const again = await friend('tok-ada', 'add', { target: 'Kofi M' })
  assert.equal(again.body.result, 'already_sent')
  assert.equal(fr.requests.length, 1)
  await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  const friends = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.equal(friends.body.result, 'already_friends')
  assert.equal(fr.links.length, 1)
  assert.equal(fr.requests.length, 0)
})

test('you cannot ask yourself, and nonsense is turned away before anything is read', async () => {
  boot()
  const me = await friend('tok-ada', 'add', { target: ADA_CODE })
  assert.deepEqual([me.status, me.body.error], [400, 'bad_request'])
  assert.match(me.body.message, /your own friend code/)
  assert.equal((await friend('tok-ada', 'add', { target: 'Ada Obi' })).status, 400)
  const before = rest().length
  for (const target of ['', '   ', 5, null, ['a'], '<b>x</b>', 'x'.repeat(100)]) {
    const out = await friend('tok-ada', 'add', { target })
    assert.equal(out.status, 400, JSON.stringify(target))
  }
  assert.equal(rest().length - before, 0, 'no database read for nonsense')
})

test('if the other student asked first, asking back is saying yes', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  const out = await friend('tok-kofi', 'add', { target: ADA_CODE })
  assert.equal(out.body.result, 'accepted')
  assert.deepEqual(fr.links.map(l => [l.a, l.b]), [pairOf(ADA.id, KOFI.id)])
  assert.equal(fr.requests.length, 0)
  assert.deepEqual(nicknames(out.body.friends.board), ['Kofi M', 'Ada Obi'])
})

// ── answering ──────────────────────────────────────────────────────────────────────────────────

test('accepting makes one friendship (the smaller account number first), removes the request, and both see each other ranked by this week\'s XP', async () => {
  boot()
  await friend('tok-zara', 'add', { target: ADA_CODE })
  const out = await friend('tok-ada', 'accept', { pid: ZARA_CODE })
  assert.deepEqual([out.body.result, out.body.name], ['accepted', 'Zara B'])
  assert.deepEqual(fr.links.map(l => [l.a, l.b]), [[ADA.id, ZARA.id]])
  assert.ok(fr.links[0].a < fr.links[0].b)
  assert.equal(fr.requests.length, 0)
  assert.deepEqual(out.body.friends.board.map(r => [r.rank, r.nickname, r.xp, r.you]), [[1, 'Ada Obi', 30, true], [2, 'Zara B', 10, false]])
  assert.equal(out.body.friends.board[1].tier, 2, 'the league a friend plays in is shown')
  const theirs = await board('tok-zara')
  assert.deepEqual(nicknames(theirs.body.friends.board), ['Ada Obi', 'Zara B'])
  assert.equal(theirs.body.friends.count, 1)
})

test('accepting twice is fine, and accepting a request that is gone says so', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.equal((await friend('tok-kofi', 'accept', { pid: ADA_CODE })).body.result, 'accepted')
  assert.equal((await friend('tok-kofi', 'accept', { pid: ADA_CODE })).body.result, 'already_friends')
  assert.equal(fr.links.length, 1)
  const none = await friend('tok-zara', 'accept', { pid: ADA_CODE })
  assert.deepEqual([none.status, none.body.error, none.body.message], [404, 'not_found', 'That request is no longer there.'])
  assert.equal(fr.links.length, 1)
})

test('a request that was taken back cannot be accepted', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  await friend('tok-ada', 'cancel', { pid: KOFI_CODE })
  const out = await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  assert.equal(out.status, 404)
  assert.equal(fr.links.length, 0)
})

test('declining deletes the request and tells the asker nothing; declining again, or something that is not there, is fine', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  const out = await friend('tok-kofi', 'decline', { pid: ADA_CODE })
  assert.deepEqual([out.body.result, out.body.name], ['declined', 'Ada Obi'])
  assert.equal(fr.requests.length, 0)
  assert.equal((await friend('tok-kofi', 'decline', { pid: ADA_CODE })).status, 200)
  assert.equal((await friend('tok-kofi', 'decline', { pid: 'zzzzzzzz' })).body.result, 'declined')
  assert.equal(fr.links.length, 0)
  assert.deepEqual((await board('tok-ada')).body.friends.outgoing, [], 'the asker just sees it is not there any more')
})

test('taking back a request deletes only that one', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  await friend('tok-ada', 'add', { target: ZARA_CODE })
  const out = await friend('tok-ada', 'cancel', { pid: KOFI_CODE })
  assert.equal(out.body.result, 'cancelled')
  assert.deepEqual(fr.requests.map(r => r.to_user), [ZARA.id])
  assert.equal((await friend('tok-ada', 'cancel', { pid: KOFI_CODE })).status, 200, 'again is fine')
})

test('removing a friend deletes the friendship for both, and asking again is possible', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE }); await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  const out = await friend('tok-kofi', 'remove', { pid: ADA_CODE })
  assert.equal(out.body.result, 'removed')
  assert.equal(fr.links.length, 0)
  assert.deepEqual(nicknames((await board('tok-ada')).body.friends.board), ['Ada Obi'])
  assert.equal((await friend('tok-kofi', 'remove', { pid: ADA_CODE })).status, 200, 'again is fine')
  assert.equal((await friend('tok-ada', 'add', { target: KOFI_CODE })).body.result, 'sent')
})

// ── blocking ──────────────────────────────────────────────────────────────────────────────────────

test('blocking ends the friendship and every waiting request between the two, and nothing else', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE }); await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  await friend('tok-ada', 'add', { target: ZARA_CODE })
  await friend('tok-kofi', 'add', { target: ZARA_CODE })
  const out = await friend('tok-ada', 'block', { pid: KOFI_CODE })
  assert.equal(out.body.result, 'blocked')
  assert.equal(fr.links.length, 0)
  assert.deepEqual(fr.requests.map(r => [r.from_user, r.to_user]).sort(), [[ADA.id, ZARA.id], [KOFI.id, ZARA.id]], 'requests to other students stay')
  assert.deepEqual(fr.blocks.map(b => [b.blocker, b.blocked]), [[ADA.id, KOFI.id]])
  assert.deepEqual(nicknames(out.body.friends.blocked), ['Kofi M'])
  assert.deepEqual(nicknames(out.body.friends.board), ['Ada Obi'])
})

test('a blocked student cannot ask, cannot be found, and does not learn they were blocked; the blocker is told how to undo it', async () => {
  boot()
  await friend('tok-ada', 'block', { pid: KOFI_CODE })
  const asked = await friend('tok-kofi', 'add', { target: ADA_CODE })
  assert.deepEqual([asked.status, asked.body.error], [404, 'not_found'])
  const byName = await friend('tok-kofi', 'add', { target: 'adaobi' })
  assert.equal(byName.body.message, asked.body.message)
  const back = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.deepEqual([back.status, back.body.error], [409, 'blocked'])
  assert.match(back.body.message, /Unblock them first/)
  assert.equal(fr.requests.length, 0)
  // an old request cannot be answered round a block either
  boot({ requests: [{ from_user: KOFI.id, to_user: ADA.id, created_at: iso(1) }], blocks: [{ blocker: ADA.id, blocked: KOFI.id, created_at: iso(1) }] })
  assert.equal((await friend('tok-ada', 'accept', { pid: KOFI_CODE })).status, 404)
  assert.equal(fr.links.length, 0)
})

test('unblocking lets them ask again, and blocking twice is one block', async () => {
  boot()
  await friend('tok-ada', 'block', { pid: KOFI_CODE })
  assert.equal((await friend('tok-ada', 'block', { pid: KOFI_CODE })).status, 200)
  assert.equal(fr.blocks.length, 1)
  const out = await friend('tok-ada', 'unblock', { pid: KOFI_CODE })
  assert.deepEqual([out.body.result, out.body.friends.blocked], ['unblocked', []])
  assert.equal(fr.blocks.length, 0)
  assert.equal((await friend('tok-kofi', 'add', { target: ADA_CODE })).body.result, 'sent')
  assert.equal((await friend('tok-ada', 'unblock', { pid: KOFI_CODE })).status, 200, 'again is fine')
})

test('you cannot block yourself or someone who is not in the league', async () => {
  boot()
  assert.equal((await friend('tok-ada', 'block', { pid: ADA_CODE })).status, 400)
  assert.equal((await friend('tok-ada', 'block', { pid: 'zzzzzzzz' })).status, 404)
  assert.equal((await friend('tok-ada', 'block', { pid: 'not a pid' })).status, 400)
  assert.equal(fr.blocks.length, 0)
})

test('a block stays when the blocked student leaves the league and comes back, but goes when the blocker leaves', async () => {
  boot()
  await friend('tok-ada', 'block', { pid: KOFI_CODE })
  // Kofi leaves (the row goes, and with it everything of Kofi\'s that points at the league) and joins again with a new public id
  assert.equal((await ask('tok-kofi', { action: 'leave' })).status, 200)
  assert.equal(fr.blocks.length, 1, 'the block is Ada\'s own record')
  assert.equal((await ask('tok-kofi', { action: 'join', nickname: 'Kofi Again' })).status, 200)
  const newCode = lg.members.find(m => m.user_id === KOFI.id).pid
  assert.notEqual(newCode, KOFI_CODE)
  assert.equal((await friend('tok-kofi', 'add', { target: ADA_CODE })).status, 404, 'still blocked')
  assert.deepEqual(nicknames((await board('tok-ada')).body.friends.blocked), ['Kofi Again'], 'and shown again, so it can be undone')
  // the blocker leaves: their blocks go with them
  assert.equal((await ask('tok-ada', { action: 'leave' })).status, 200)
  assert.equal(fr.blocks.length, 0)
})

// ── settings ──────────────────────────────────────────────────────────────────────────────────────

test('switching requests off hides the student from "Add a friend" exactly like a student that does not exist; switching on again deletes the row', async () => {
  boot()
  const off = await friend('tok-kofi', 'settings', { requests: false })
  assert.equal(off.body.friends.requestsOn, false)
  assert.deepEqual(fr.prefs.map(p => [p.user_id, p.requests]), [[KOFI.id, false]])
  const hidden = await friend('tok-ada', 'add', { target: KOFI_CODE })
  const nobody = await friend('tok-ada', 'add', { target: 'qqqqqqqq' })
  assert.deepEqual([hidden.status, hidden.body.error, hidden.body.message], [nobody.status, nobody.body.error, nobody.body.message], 'the same answer')
  assert.equal((await friend('tok-ada', 'add', { target: 'Kofi M' })).status, 404)
  assert.equal(fr.requests.length, 0)
  const on = await friend('tok-kofi', 'settings', { requests: true })
  assert.equal(on.body.friends.requestsOn, true)
  assert.equal(fr.prefs.length, 0)
  assert.equal((await friend('tok-ada', 'add', { target: KOFI_CODE })).body.result, 'sent')
})

test('with requests off a student can still ask others, and answer the requests that were already waiting', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  await friend('tok-kofi', 'settings', { requests: false })
  assert.equal((await friend('tok-kofi', 'add', { target: ZARA_CODE })).body.result, 'sent')
  assert.equal((await friend('tok-kofi', 'accept', { pid: ADA_CODE })).body.result, 'accepted')
  assert.equal((await friend('tok-ada', 'add', { target: KOFI_CODE })).body.result, 'already_friends')
})

test('the setting needs a real on or off, and switching the same way twice is fine', async () => {
  boot()
  for (const requests of ['yes', 1, null, undefined, 'false']) assert.equal((await friend('tok-kofi', 'settings', { requests })).status, 400, String(requests))
  assert.equal((await friend('tok-kofi', 'settings', { requests: false })).status, 200)
  assert.equal((await friend('tok-kofi', 'settings', { requests: false })).status, 200)
  assert.equal(fr.prefs.length, 1)
})

// ── nobody can tell why they cannot be found ─────────────────────────────────────────────────────

test('a student who does not exist, one the owner removed, one who turned requests off and one who blocked you all get the same answer', async () => {
  boot({
    members: [...trio(), member(7, { nickname: 'Hidden One', nick_key: 'hiddenone', hidden: true })],
    prefs: [{ user_id: KOFI.id, requests: false }], blocks: [{ blocker: ZARA.id, blocked: ADA.id, created_at: iso(1) }],
  })
  const answers = []
  for (const target of ['qqqqqqqq', pidOf(7), 'Hidden One', KOFI_CODE, 'Kofi M', ZARA_CODE, 'Zara B']) answers.push(await friend('tok-ada', 'add', { target }, { brake: false }))
  for (const a of answers) assert.deepEqual([a.status, a.body.error, a.body.message], [404, 'not_found', answers[0].body.message], JSON.stringify(a.body))
  assert.deepEqual(answers.map(a => Object.keys(a.body).sort().join()), answers.map(() => 'error,message,ok'))
  assert.equal(fr.requests.length, 0)
})

// ── limits ─────────────────────────────────────────────────────────────────────────────────────────

const manyFriends = (me, count, from = 100) => Array.from({ length: count }, (_, i) => { const [a, b] = pairOf(me.id, uid(from + i)); return { a, b, created_at: iso(5) } })
const manyMembers = (count, from = 100) => Array.from({ length: count }, (_, i) => member(from + i, { nickname: `Pal ${from + i}`, nick_key: `pal${from + i}` }))

test('nobody can have more than 50 friends: asking and accepting are both refused at the limit, for either side', async () => {
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxFriends)], links: manyFriends(ADA, FRIENDS.maxFriends) })
  const mine = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.deepEqual([mine.status, mine.body.error], [409, 'friends_full'])
  assert.match(mine.body.message, /50 friends already/)
  assert.equal(fr.requests.length, 0)
  // Kofi asks Ada: Ada is full, so accepting is refused and no friendship is made
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxFriends)], links: manyFriends(ADA, FRIENDS.maxFriends), requests: [{ from_user: KOFI.id, to_user: ADA.id, created_at: iso(1) }] })
  assert.equal((await friend('tok-ada', 'accept', { pid: KOFI_CODE })).body.error, 'friends_full')
  // and the other way: Ada has room, Kofi does not
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxFriends)], links: manyFriends(KOFI, FRIENDS.maxFriends), requests: [{ from_user: KOFI.id, to_user: ADA.id, created_at: iso(1) }] })
  const theirs = await friend('tok-ada', 'accept', { pid: KOFI_CODE })
  assert.deepEqual([theirs.status, theirs.body.error], [409, 'their_friends_full'])
  assert.equal(fr.links.length, FRIENDS.maxFriends, 'no friendship was made')
  assert.equal(fr.requests.length, 1, 'and the request stays until they make room or it is declined')
})

test('nobody can have more than 20 requests waiting for an answer', async () => {
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxOutgoing)], requests: Array.from({ length: FRIENDS.maxOutgoing }, (_, i) => ({ from_user: ADA.id, to_user: uid(100 + i), created_at: iso(2) })) })
  const out = await friend('tok-ada', 'add', { target: KOFI_CODE })
  assert.deepEqual([out.status, out.body.error], [429, 'too_many'])
  assert.equal(fr.requests.length, FRIENDS.maxOutgoing)
  await friend('tok-ada', 'cancel', { pid: pidOf(100) })
  assert.equal((await friend('tok-ada', 'add', { target: KOFI_CODE })).body.result, 'sent')
})

test('nobody can block more than 100 students, but blocking one already blocked is still fine', async () => {
  const blocks = Array.from({ length: FRIENDS.maxBlocks }, (_, i) => ({ blocker: ADA.id, blocked: uid(100 + i), created_at: iso(3) }))
  boot({ members: [...trio(), ...manyMembers(1)], blocks })
  const out = await friend('tok-ada', 'block', { pid: KOFI_CODE })
  assert.deepEqual([out.status, out.body.error], [429, 'too_many'])
  assert.equal(fr.blocks.length, FRIENDS.maxBlocks)
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxBlocks)], blocks })
  assert.equal((await friend('tok-ada', 'block', { pid: pidOf(100) })).status, 200, 'one that is already blocked')
})

// ── leaving, removal, deleting an account ────────────────────────────────────────────────────────

test('leaving the league takes the friendships and requests with it, and joining again starts with none', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE }); await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  await friend('tok-zara', 'add', { target: ADA_CODE })
  await friend('tok-ada', 'settings', { requests: false })
  assert.equal((await ask('tok-ada', { action: 'leave' })).status, 200)
  assert.deepEqual([fr.links.length, fr.requests.length, fr.prefs.length], [0, 0, 0])
  assert.deepEqual(nicknames((await board('tok-kofi')).body.friends.board), ['Kofi M'])
  assert.deepEqual((await board('tok-zara')).body.friends.outgoing, [])
  await ask('tok-ada', { action: 'join', nickname: 'Ada Again' })
  const back = (await board('tok-ada')).body.friends
  assert.deepEqual([back.count, back.requests, back.requestsOn], [0, 0, true])
})

test('the owner removing a student takes their waiting requests off other students\' lists but keeps their friendships for when they are back', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE }); await friend('tok-kofi', 'accept', { pid: ADA_CODE })
  await friend('tok-ada', 'add', { target: ZARA_CODE })
  const e = { url: URL_BASE, anon: ANON, service: SERVICE }
  await adminAct(e, { op: 'remove', pid: ADA_CODE })
  await dropRequestsFrom(e, ADA.id)
  assert.equal(fr.requests.length, 0)
  assert.equal((await board('tok-zara')).body.friends.requests, 0)
  assert.deepEqual(nicknames((await board('tok-kofi')).body.friends.board), ['Kofi M'], 'while removed they are not shown')
  await adminAct(e, { op: 'restore', pid: ADA_CODE })
  assert.deepEqual(nicknames((await board('tok-kofi')).body.friends.board), ['Kofi M', 'Ada Obi'], 'and they are back, friendship and all')
})

test('removing requests of a student when the friends tables are missing does nothing and says nothing', async () => {
  boot({ friends: false })
  await dropRequestsFrom({ url: URL_BASE, anon: ANON, service: SERVICE }, ADA.id)
  assert.equal(await friendsTables({ url: URL_BASE, anon: ANON, service: SERVICE }), 'missing')
})

test('the System screen can tell whether the friends tables exist', async () => {
  boot()
  const e = { url: URL_BASE, anon: ANON, service: SERVICE }
  assert.equal(await friendsTables(e), 'ok')
  boot({ friends: false })
  assert.equal(await friendsTables(e), 'missing')
  globalThis.fetch = async () => new Response('boom', { status: 500 })
  assert.equal(await friendsTables(e), 'error')
})

// ── what leaves the server ─────────────────────────────────────────────────────────────────────────

test('nothing a student is sent holds an account number, an email address, a real name or anything stored for the league\'s own use', async () => {
  boot({ results: [] })
  const seen = []
  const note = out => { seen.push(JSON.stringify(out.body)) }
  note(await friend('tok-ada', 'add', { target: KOFI_CODE }))
  note(await friend('tok-zara', 'add', { target: KOFI_CODE }))
  note(await friend('tok-kofi', 'accept', { pid: ADA_CODE }))
  note(await friend('tok-kofi', 'block', { pid: ZARA_CODE }))
  note(await board('tok-kofi'))
  note(await board('tok-ada'))
  note(await ask('tok-ada', { action: 'board', compact: true }))
  note(await friend('tok-ada', 'add', { target: 'nobody-here' }))
  const all = seen.join('\n')
  assert.ok(!/00000000-0000-4000/.test(all), 'no account number')
  assert.ok(!/@example\.com|Adaeze|Okonkwo|Mensah|Bello|Owner/.test(all), 'no email address and no real name')
  assert.ok(!/user_id|from_user|to_user|blocker|synced_at|nick_key|hidden|created_at/.test(all), 'no column names of the tables')
})

test('what the friends tables hold is only account numbers and times', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE }); await friend('tok-kofi', 'accept', { pid: ADA_CODE }); await friend('tok-ada', 'block', { pid: ZARA_CODE })
  await friend('tok-kofi', 'settings', { requests: false })
  for (const row of [...fr.links, ...fr.requests, ...fr.blocks, ...fr.prefs]) {
    for (const [k, v] of Object.entries(row)) assert.ok(/^(a|b|from_user|to_user|blocker|blocked|user_id|created_at|requests)$/.test(k) && !/@|Ada|Kofi/.test(String(v)), `${k}: ${v}`)
  }
})

test('the browser\'s own sign-in token can never read or change the friends tables', async () => {
  boot()
  await friend('tok-ada', 'add', { target: KOFI_CODE })
  for (const table of ['friend_links', 'friend_requests', 'friend_blocks', 'friend_prefs']) {
    const read = await backend.fetch(`${URL_BASE}/rest/v1/${table}?select=*`, { headers: { apikey: ANON, Authorization: 'Bearer tok-ada' } })
    assert.equal(read.status, 401, table)
    const write = await backend.fetch(`${URL_BASE}/rest/v1/${table}`, { method: 'POST', headers: { apikey: ANON, Authorization: 'Bearer tok-ada', 'Content-Type': 'application/json' }, body: JSON.stringify({ from_user: ADA.id, to_user: ZARA.id }) })
    assert.equal(write.status, 401, table)
  }
})

// ── how much it costs ───────────────────────────────────────────────────────────────────────────

test('every friend action is a handful of calls to the database (the free plan allows 50 outgoing calls in one request)', async () => {
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxFriends)], links: manyFriends(KOFI, 10) })
  const count = async (fn) => { const before = backend.calls.length; await fn(); return backend.calls.length - before }
  const budget = 25
  const costs = {
    add: await count(() => friend('tok-ada', 'add', { target: KOFI_CODE })),
    accept: await count(() => friend('tok-kofi', 'accept', { pid: ADA_CODE })),
    block: await count(() => friend('tok-ada', 'block', { pid: ZARA_CODE })),
    unblock: await count(() => friend('tok-ada', 'unblock', { pid: ZARA_CODE })),
    remove: await count(() => friend('tok-kofi', 'remove', { pid: ADA_CODE })),
    settings: await count(() => friend('tok-ada', 'settings', { requests: false })),
    board: await count(() => board('tok-kofi')),
    compact: await count(() => ask('tok-kofi', { action: 'board', compact: true })),
  }
  for (const [name, n] of Object.entries(costs)) assert.ok(n <= budget, `${name} made ${n} calls`)
  assert.ok(costs.compact <= 7, `the Today card's short answer made ${costs.compact} calls`)
  assert.ok(costs.board <= 14, `the board with friends made ${costs.board} calls`)
})

test('a student with 50 friends gets their tab from a few reads, not one read per friend', async () => {
  boot({ members: [...trio(), ...manyMembers(FRIENDS.maxFriends)], links: manyFriends(ADA, FRIENDS.maxFriends) })
  const before = backend.calls.length
  const out = await board('tok-ada')
  assert.equal(out.body.friends.board.length, FRIENDS.maxFriends + 1)
  assert.ok(backend.calls.length - before <= 14, `${backend.calls.length - before} calls`)
  assert.ok(rest().every(c => c.url.length < 4000), 'no address gets long')
})

test('the same student asking again and again is slowed down, friend actions included', async () => {
  boot()
  assert.equal((await friend('tok-ada', 'add', { target: KOFI_CODE }, { brake: true })).status, 200)
  const quick = await friend('tok-ada', 'add', { target: ZARA_CODE }, { brake: true })
  assert.deepEqual([quick.status, quick.body.error], [429, 'slow_down'])
  assert.equal(fr.requests.length, 1)
})

test('the friend tab shows this week\'s XP as soon as the student has practised, because the row is brought up to date first', async () => {
  const practice = Array.from({ length: 3 }, (_, i) => ({ user_id: ADA.id, skill: 'reading', test_id: `p-${i}`, score: 5, total: 5, is_mock: false, completed_at: new Date(NOW - 60000 - i * 1000).toISOString() }))
  boot({ results: practice, members: [{ ...ADA_ROW(), synced_at: null }, KOFI_ROW(), ZARA_ROW()] })
  await friend('tok-kofi', 'add', { target: ADA_CODE })
  const out = await friend('tok-ada', 'accept', { pid: KOFI_CODE })
  assert.equal(out.body.friends.board.find(r => r.you).xp, 60)
  assert.equal(lg.members.find(m => m.user_id === ADA.id).week_xp, 60)
})
