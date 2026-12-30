// Chat between friends on the server: /api/chat (open, send, report) and the chat switch in /api/league, run against a stand-in for Supabase.
// The rules (what may be written, who may chat) are in chat.test.mjs; this file is about what the server does with them: who may read whose
// messages, what is written, what other students can find out, what is deleted with what, and how few calls it all takes.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import chat from '../api/chat.js'
import league from '../api/league.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { forgetBrake, forgetLeague } from '../src/lib/leagueServer.js'
import { forgetFriends } from '../src/lib/friendsServer.js'
import { adminChat, adminChatBan, adminChatDismiss, chatTables, chatUnread } from '../src/lib/chatServer.js'
import { CHAT } from '../src/lib/chat.js'
import { pairOf } from '../src/lib/friends.js'
import { weekKey } from '../src/lib/league.js'
import { DEFAULT_AVATAR } from '../src/lib/avatar.js'

const saved = {}
let backend, realFetch, lg, fr, ch

const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const person = (n, email, name) => ({ id: uid(n), email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: name }, app_metadata: {} })
const ADA = person(1, 'ada@example.com', 'Adaeze Okonkwo'), KOFI = person(2, 'kofi@example.com', 'Kofi Mensah'), ZARA = person(3, 'zara@example.com', 'Zara Bello'), OWNER = person(4, 'owner@example.com', 'The Owner')
const TOKENS = { 'tok-ada': ADA, 'tok-kofi': KOFI, 'tok-zara': ZARA, 'tok-owner': OWNER }
const NOW = Date.now()
const THIS_WEEK = weekKey(NOW)
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const pidOf = n => `abcdef${ALPHABET[n % 31]}${ALPHABET[Math.floor(n / 31) % 31]}`
const ADA_CODE = pidOf(1), KOFI_CODE = pidOf(2), ZARA_CODE = pidOf(3)
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/

const member = (n, extra = {}) => ({
  user_id: uid(n), pid: pidOf(n), nickname: `Student ${n}`, nick_key: `student${n}`, avatar: { ...DEFAULT_AVATAR }, tier: 1, grp: 1, week: THIS_WEEK, week_xp: 0,
  xp_at: new Date(NOW - 3600000).toISOString(), synced_at: new Date(NOW).toISOString(), idle: 0, last_week: null, hidden: false, name_changed_at: null, joined_at: iso(10), ...extra,
})
const trio = () => [member(1, { nickname: 'Ada Obi', nick_key: 'adaobi', week_xp: 30 }), member(2, { nickname: 'Kofi M', nick_key: 'kofim', week_xp: 80 }), member(3, { nickname: 'Zara B', nick_key: 'zarab', week_xp: 10 })]
const link = (x, y) => { const [a, b] = pairOf(uid(x), uid(y)); return { a, b, created_at: iso(5) } }
const prefs = (...ns) => ns.map(n => ({ user_id: uid(n), enabled: true, banned: false, updated_at: iso(1) }))
const message = (n, from, to, body, secondsAgo = 3600, extra = {}) => {
  const [a, b] = pairOf(uid(from), uid(to))
  return { id: n, a, b, sender: uid(from), body, created_at: new Date(NOW - secondsAgo * 1000).toISOString(), ...extra }
}

function boot({ env = {}, members = trio(), withChat = true, links = [link(1, 2), link(1, 3)], chatPrefs = prefs(1, 2, 3), messages = [], threads = [], reports = [], users = [ADA, KOFI, ZARA, OWNER] } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, LEAGUE: undefined, CHAT: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  forgetLeague(); forgetFriends()
  lg = { members, reports: [], state: [{ id: 1, week: THIS_WEEK, open: 1 }] }
  fr = { links, requests: [], blocks: [], prefs: [] }
  ch = withChat ? { prefs: chatPrefs, messages, threads, reports } : null
  backend = makeBackend({ tokens: TOKENS, users, league: lg, friends: fr, chat: ch })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

async function post(handler, path, token, body, { method = 'POST', brake = false } = {}) {
  if (!brake) forgetBrake()
  const headers = { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }
  const res = await handler(new Request(`https://elltpulse.com/api/${path}`, { method, headers, ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}) }))
  return { status: res.status, body: await res.json().catch(() => null), res }
}
const ask = (token, body, opts) => post(chat, 'chat', token, body, opts)
const tab = (token, body, opts) => post(league, 'league', token, body, opts)
const open = (token, pid, extra = {}) => ask(token, { action: 'thread', pid, ...extra })
const send = (token, pid, text) => ask(token, { action: 'send', pid, text })
const report = (token, pid, reason = 'rude') => ask(token, { action: 'report', pid, reason })
const board = token => tab(token, { action: 'board', friends: true })
const chatSet = (token, on) => tab(token, { action: 'chat_set', on })
const calls = () => backend.calls.filter(c => c.path.startsWith('/rest/v1/'))
const chatCalls = () => calls().filter(c => /\/chat_/.test(c.path))
const seenBy = (thread, id) => (thread.a === id ? thread.a_seen : thread.b_seen)
const count = async fn => { const before = backend.calls.length; await fn(); return backend.calls.length - before }

// ── the tables may not be there, or chat may be paused ────────────────────────────────────────────

test('until the chat step is run, the Friends tab says chat is not ready and the chat calls answer quietly, without an error', async () => {
  boot({ withChat: false })
  const view = await board('tok-ada')
  assert.equal(view.status, 200)
  assert.equal(view.body.friends.ready, true, 'friends themselves work')
  assert.deepEqual(view.body.friends.chat, { ready: false, why: 'missing' })
  assert.ok(view.body.friends.board.every(r => !('chat' in r)))
  const short = await tab('tok-ada', { action: 'board', compact: true })
  assert.deepEqual(short.body.friends, { ready: true, requests: 0, messages: 0 })
  for (const out of [await open('tok-ada', KOFI_CODE), await send('tok-ada', KOFI_CODE, 'Hello'), await report('tok-ada', KOFI_CODE), await chatSet('tok-ada', true)]) {
    assert.deepEqual([out.status, out.body.ok, out.body.ready, out.body.why], [200, true, false, 'not_set_up'])
  }
  const tries = chatCalls().length
  await board('tok-ada'); await tab('tok-ada', { action: 'board', compact: true })
  assert.ok(tries >= 1)
  assert.ok(chatCalls().length - tries <= 4, 'the tab and the card stop asking for a while once the tables were found missing')
})

test('once the tables exist chat starts working without a restart, even inside the minute the "missing" note lasts', async () => {
  boot({ withChat: false })
  await board('tok-ada')
  ch = { prefs: [], messages: [], threads: [], reports: [] }
  backend = makeBackend({ tokens: TOKENS, users: [ADA, KOFI, ZARA, OWNER], league: lg, friends: fr, chat: ch })
  globalThis.fetch = backend.fetch
  const on = await chatSet('tok-ada', true)
  assert.equal(on.body.result, 'chat_on')
  assert.deepEqual(on.body.friends.chat, { ready: true, on: true, banned: false, unread: 0 })
})

test('CHAT=off hides chat everywhere and touches none of its tables, while the league and friends carry on', async () => {
  boot({ env: { CHAT: 'off' }, messages: [message(1, 2, 1, 'Hi Ada')] })
  const view = await board('tok-ada')
  assert.deepEqual(view.body.friends.chat, { ready: false, why: 'off' })
  assert.equal(view.body.friends.ready, true)
  const short = await tab('tok-ada', { action: 'board', compact: true })
  assert.equal(short.body.friends.messages, 0)
  for (const out of [await open('tok-ada', KOFI_CODE), await send('tok-ada', KOFI_CODE, 'Hello'), await report('tok-ada', KOFI_CODE), await chatSet('tok-ada', true)]) {
    assert.deepEqual([out.status, out.body.ok, out.body.ready, out.body.why], [200, true, false, 'off'])
  }
  assert.equal(chatCalls().length, 0)
  assert.equal(ch.messages.length, 1)
})

test('LEAGUE=off closes chat with the league', async () => {
  boot({ env: { LEAGUE: 'off' } })
  const out = await open('tok-ada', KOFI_CODE)
  assert.deepEqual([out.status, out.body.ready, out.body.why], [200, false, 'off'])
  assert.equal(chatCalls().length, 0)
})

// ── who may ask ──────────────────────────────────────────────────────────────────────────────────

test('the chat calls need a post, a sign-in, a league place and a sensible body', async () => {
  boot()
  assert.equal((await ask('tok-ada', null, { method: 'GET' })).status, 405)
  assert.equal((await ask(null, { action: 'thread', pid: KOFI_CODE })).status, 401)
  assert.equal((await ask('tok-nobody', { action: 'thread', pid: KOFI_CODE })).status, 401)
  assert.equal((await post(chat, 'chat', 'tok-ada', '{nope')).status, 400)
  assert.equal((await post(chat, 'chat', 'tok-ada', '[1,2]')).status, 400)
  assert.equal((await post(chat, 'chat', 'tok-ada', JSON.stringify({ action: 'send', pid: KOFI_CODE, text: 'x'.repeat(5000) }))).status, 400, 'a huge body is refused before anything is read')
  assert.equal((await ask('tok-ada', { action: 'delete', pid: KOFI_CODE })).status, 400)
  const outsider = await open('tok-owner', KOFI_CODE)
  assert.deepEqual([outsider.status, outsider.body.error], [403, 'not_member'])
  boot({ members: [member(1, { hidden: true }), member(2), member(3)] })
  const out = await open('tok-ada', KOFI_CODE)
  assert.deepEqual([out.status, out.body.error], [403, 'removed'], 'a student the team removed from the league has no chat either')
  assert.equal((await send('tok-ada', KOFI_CODE, 'Hello')).body.error, 'removed')
  assert.equal(ch.messages.length, 0)
})

test('a page that keeps asking is slowed down, not answered a hundred times', async () => {
  boot({ chatPrefs: prefs(1, 2, 3) })
  const first = await ask('tok-ada', { action: 'thread', pid: KOFI_CODE }, { brake: true })
  const second = await ask('tok-ada', { action: 'thread', pid: KOFI_CODE }, { brake: true })
  assert.equal(first.status, 200)
  assert.deepEqual([second.status, second.body.error], [429, 'slow_down'])
  assert.equal((await ask('tok-kofi', { action: 'thread', pid: ADA_CODE }, { brake: true })).status, 200, 'another student is not held back')
})

// ── the switch ───────────────────────────────────────────────────────────────────────────────────

test('nobody has chat on until they choose it, and the Friends tab says so', async () => {
  boot({ chatPrefs: [] })
  const view = await board('tok-ada')
  assert.deepEqual(view.body.friends.chat, { ready: true, on: false, banned: false, unread: 0 })
  assert.deepEqual(view.body.friends.board.filter(r => !r.you).map(r => [r.chat, r.unread]), [['off', false], ['off', false]])
  assert.ok(view.body.friends.board.find(r => r.you).chat === undefined)
  assert.equal(ch.prefs.length, 0, 'looking writes nothing')
})

test('a student switches their own chat on and off, and every switch answers with the fresh Friends tab', async () => {
  boot({ chatPrefs: [] })
  const on = await chatSet('tok-ada', true)
  assert.deepEqual([on.status, on.body.ok, on.body.result], [200, true, 'chat_on'])
  assert.deepEqual(on.body.friends.chat, { ready: true, on: true, banned: false, unread: 0 })
  assert.deepEqual(ch.prefs.map(p => [p.user_id, p.enabled, p.banned]), [[uid(1), true, false]])
  assert.equal((await chatSet('tok-ada', true)).body.result, 'chat_on', 'again is fine')
  assert.equal(ch.prefs.length, 1)
  const off = await chatSet('tok-ada', false)
  assert.equal(off.body.result, 'chat_off')
  assert.equal(off.body.friends.chat.on, false)
  assert.equal(ch.prefs[0].enabled, false)
  assert.equal(ch.prefs.find(p => p.user_id === uid(2)), undefined, 'nobody else was switched')
  const writes = backend.calls.filter(c => c.method === 'POST' && /chat_prefs/.test(c.path)).length
  await chatSet('tok-ada', false)
  assert.equal(backend.calls.filter(c => c.method === 'POST' && /chat_prefs/.test(c.path)).length, writes, 'off when it is already off writes nothing')
})

test('the chat switch refuses what is not on or off, a student who is not in the league and one the team turned chat off for', async () => {
  boot({ chatPrefs: [{ user_id: uid(2), enabled: false, banned: true }] })
  for (const on of ['yes', 1, null, undefined, {}]) {
    const out = await tab('tok-ada', { action: 'chat_set', on })
    assert.deepEqual([out.status, out.body.error], [400, 'bad_request'], String(on))
  }
  const outsider = await chatSet('tok-owner', true)
  assert.deepEqual([outsider.status, outsider.body.error], [403, 'not_member'])
  const banned = await chatSet('tok-kofi', true)
  assert.deepEqual([banned.status, banned.body.error], [403, 'chat_banned'])
  assert.match(banned.body.message, /ELLTPulse team turned chat off/)
  assert.deepEqual(ch.prefs, [{ user_id: uid(2), enabled: false, banned: true }], 'the ban cannot be lifted by the student')
  assert.equal((await chatSet('tok-kofi', false)).body.error, 'chat_banned')
})

// ── sending and reading ──────────────────────────────────────────────────────────────────────────

test('two friends with chat on write to each other: the message is stored once, in order, and each side sees what is new', async () => {
  boot()
  const sent = await send('tok-ada', KOFI_CODE, '  Hello   Kofi! Did you finish the reading test? ')
  assert.deepEqual([sent.status, sent.body.ok, sent.body.message.mine, sent.body.message.text], [200, true, true, 'Hello Kofi! Did you finish the reading test?'])
  assert.equal(typeof sent.body.message.id, 'number')
  assert.equal(ch.messages.length, 1)
  const [row] = ch.messages
  assert.deepEqual([row.a, row.b, row.sender], [...pairOf(uid(1), uid(2)), uid(1)])
  assert.equal(ch.threads.length, 1)
  assert.equal(ch.threads[0].last_from, uid(1))

  const kofiTab = await board('tok-kofi')
  assert.deepEqual(kofiTab.body.friends.chat, { ready: true, on: true, banned: false, unread: 1 })
  assert.deepEqual(kofiTab.body.friends.board.filter(r => r.chat === 'on').map(r => [r.nickname, r.unread]), [['Ada Obi', true]])
  assert.equal((await tab('tok-kofi', { action: 'board', compact: true })).body.friends.messages, 1, 'the Today card counts it too')
  const adaTab = await board('tok-ada')
  assert.equal(adaTab.body.friends.chat.unread, 0, 'what I wrote myself is never new to me')

  const read = await open('tok-kofi', ADA_CODE)
  assert.deepEqual([read.body.can, read.body.nickname, read.body.pid], [true, 'Ada Obi', ADA_CODE])
  assert.deepEqual(read.body.messages.map(m => [m.mine, m.text]), [[false, 'Hello Kofi! Did you finish the reading test?']])
  assert.equal(read.body.last, read.body.messages[0].id)
  assert.ok(seenBy(ch.threads[0], uid(2)), 'opening the chat marks it seen')
  assert.equal((await board('tok-kofi')).body.friends.chat.unread, 0)
  assert.equal((await tab('tok-kofi', { action: 'board', compact: true })).body.friends.messages, 0)

  await send('tok-kofi', ADA_CODE, 'Yes, 7.5 in reading!')
  const both = await open('tok-ada', KOFI_CODE)
  assert.deepEqual(both.body.messages.map(m => [m.mine, m.text]), [[true, 'Hello Kofi! Did you finish the reading test?'], [false, 'Yes, 7.5 in reading!']], 'oldest first, mine marked')
})

test('an open chat asks only for what is newer than it has, and a quiet check reads one thing and writes nothing', async () => {
  boot({ messages: [message(1, 1, 2, 'one', 500), message(2, 2, 1, 'two', 400), message(3, 1, 2, 'three', 300)] })
  const all = await open('tok-ada', KOFI_CODE)
  assert.deepEqual(all.body.messages.map(m => m.text), ['one', 'two', 'three'])
  assert.equal(all.body.last, 3)
  const quiet = await open('tok-ada', KOFI_CODE, { after: 3 })
  assert.deepEqual([quiet.body.can, quiet.body.messages, quiet.body.last], [true, [], 3])
  assert.equal(backend.calls.filter(c => c.method === 'PATCH').length, 1, 'only the first look wrote anything (the "seen" time)')
  ch.messages.push(message(4, 2, 1, 'four', 5))
  const news = await open('tok-ada', KOFI_CODE, { after: 3 })
  assert.deepEqual(news.body.messages.map(m => [m.id, m.text]), [[4, 'four']])
  assert.equal(news.body.last, 4)
  assert.equal(backend.calls.filter(c => c.method === 'PATCH').length, 2, 'a message from the other student that arrives while the chat is open is seen too')
  const bad = await open('tok-ada', KOFI_CODE, { after: 'x' })
  assert.equal(bad.body.messages.length, 4, 'a nonsense "after" means from the start')
})

test('both must have chat on: otherwise nothing is sent or shown, and each side is told what to do in words', async () => {
  boot({ chatPrefs: prefs(1), messages: [message(1, 2, 1, 'old message from Kofi')] })
  const out = await send('tok-ada', KOFI_CODE, 'Hello')
  assert.deepEqual([out.status, out.body.error], [409, 'they_off'])
  assert.equal(out.body.message, 'Kofi M has not turned on chat.')
  const read = await open('tok-ada', KOFI_CODE)
  assert.deepEqual([read.body.can, read.body.why, read.body.messages], [false, 'they_off', []], 'what they wrote earlier is not shown while they have chat off')
  assert.equal(read.body.nickname, 'Kofi M')
  const mine = await send('tok-kofi', ADA_CODE, 'Hello')
  assert.deepEqual([mine.status, mine.body.error], [409, 'chat_off'])
  assert.match(mine.body.message, /Turn on chat/)
  assert.equal((await open('tok-kofi', ADA_CODE)).body.why, 'i_off')
  assert.equal(ch.messages.length, 1, 'nothing new was written')
  assert.equal(ch.threads.length, 0)
})

test('a student the team turned chat off for cannot send or read, and to everyone else is simply a friend with chat off', async () => {
  boot({ chatPrefs: [...prefs(1, 3), { user_id: uid(2), enabled: false, banned: true }], messages: [message(1, 1, 2, 'hi', 900)] })
  const theirs = await send('tok-kofi', ADA_CODE, 'Hello')
  assert.deepEqual([theirs.status, theirs.body.error], [403, 'chat_banned'])
  assert.equal((await open('tok-kofi', ADA_CODE)).body.why, 'banned')
  const mine = await send('tok-ada', KOFI_CODE, 'Hello')
  assert.deepEqual([mine.status, mine.body.error], [409, 'they_off'], 'the ban is not shown to others')
  assert.ok(!JSON.stringify(mine.body).includes('team'), 'no word about the team in what Ada sees')
  const view = await board('tok-ada')
  assert.equal(view.body.friends.board.find(r => r.nickname === 'Kofi M').chat, 'off')
  assert.equal((await board('tok-kofi')).body.friends.chat.banned, true)
})

test('only friends can chat: a stranger, a former friend, a student who left and yourself all get nothing, and no name', async () => {
  boot({ chatPrefs: prefs(1, 2, 3), messages: [message(1, 1, 2, 'private between Ada and Kofi')] })
  const stranger = await open('tok-zara', KOFI_CODE)
  assert.deepEqual([stranger.status, stranger.body.can, stranger.body.why, stranger.body.messages], [200, false, 'not_friends', []])
  assert.ok(!('nickname' in stranger.body) && !('pid' in stranger.body), 'no name for someone who is not a friend')
  assert.ok(!JSON.stringify(stranger.body).includes('private between'))
  const send1 = await send('tok-zara', KOFI_CODE, 'Hello')
  assert.deepEqual([send1.status, send1.body.error], [409, 'not_friends'])
  const none = await open('tok-ada', pidOf(20))
  assert.deepEqual([none.body.can, none.body.why], [false, 'not_friends'], 'a code nobody has looks like a stranger')
  assert.equal((await send('tok-ada', pidOf(20), 'Hello')).status, 404)
  assert.equal((await send('tok-ada', ADA_CODE, 'Hello')).status, 400, 'not to yourself')
  assert.equal((await open('tok-ada', ADA_CODE)).body.can, false)
  for (const pid of ['nope', '', null, 7, 'ABCDEFGH', 'abcd0123']) {
    assert.equal((await open('tok-ada', pid)).status, 400, String(pid))
    assert.equal((await send('tok-ada', pid, 'Hello')).status, 400, String(pid))
    assert.equal((await report('tok-ada', pid)).status, 400, String(pid))
  }
  boot({ members: [member(1), member(2, { hidden: true }), member(3)], chatPrefs: prefs(1, 2, 3) })
  assert.equal((await send('tok-ada', KOFI_CODE, 'Hello')).status, 404, 'a student the team removed cannot be written to')
  assert.equal((await open('tok-ada', KOFI_CODE)).body.can, false)
})

test('nothing is written for a message that breaks the rules, and the reason comes back with a sentence to show', async () => {
  boot()
  const cases = [
    ['', 'empty', /Write a message/], ['   ', 'empty', /Write a message/], [42, 'empty', /Write a message/], ['x '.repeat(200), 'long', /at most 300/],
    ['call me on 08012345678', 'contact', /phone numbers/], ['add me on whatsapp', 'contact', /phone numbers/], ['you are a f*cking idiot', 'words', /not allowed/], ['aaaaaaaaaaaa', 'repeat', /same/],
  ]
  for (const [text, reason, message] of cases) {
    const out = await send('tok-ada', KOFI_CODE, text)
    assert.deepEqual([out.status, out.body.error, out.body.reason], [400, 'bad_message', reason], JSON.stringify(text))
    assert.match(out.body.message, message)
  }
  assert.equal(ch.messages.length, 0)
  assert.equal(chatCalls().length, 0, 'a message that is refused costs no read of the chat tables')
})

test('twelve messages a minute to one friend is the most, and the same message twice in a row is not sent twice', async () => {
  boot({ messages: Array.from({ length: CHAT.perMinute }, (_, i) => message(i + 1, 1, 2, `message ${i}`, 5 + i * 3)) })
  const fast = await send('tok-ada', KOFI_CODE, 'one more')
  assert.deepEqual([fast.status, fast.body.error], [429, 'too_fast'])
  assert.equal(ch.messages.length, CHAT.perMinute)
  assert.equal((await send('tok-kofi', ADA_CODE, 'my turn')).status, 200, 'the other student is not held back by it')
  boot()
  assert.equal((await send('tok-ada', KOFI_CODE, 'Hello there')).status, 200)
  const again = await send('tok-ada', KOFI_CODE, 'hello  THERE')
  assert.deepEqual([again.status, again.body.error], [409, 'repeat'])
  assert.equal(ch.messages.length, 1)
  assert.equal((await send('tok-ada', ZARA_CODE, 'Hello there')).status, 200, 'the same words to someone else are fine')
})

test('a chat keeps its newest 100 messages: the oldest are deleted as new ones arrive, and other chats are left alone', async () => {
  const old = Array.from({ length: 105 }, (_, i) => message(i + 1, i % 2 ? 1 : 2, i % 2 ? 2 : 1, `old ${i + 1}`, 100000 - i))
  boot({ messages: [...old, message(900, 1, 3, 'a chat with Zara', 99999)] })
  const out = await send('tok-ada', KOFI_CODE, 'The newest message')
  assert.equal(out.status, 200)
  const kofi = ch.messages.filter(m => m.body !== 'a chat with Zara')
  assert.equal(kofi.length, CHAT.keep)
  assert.equal(kofi.some(m => m.body === 'The newest message'), true)
  assert.equal(Math.min(...kofi.map(m => m.id)), 7, 'the six oldest went')
  assert.equal(ch.messages.filter(m => m.body === 'a chat with Zara').length, 1)
  const read = await open('tok-kofi', ADA_CODE)
  assert.equal(read.body.messages.length, CHAT.keep, 'a chat is opened with everything that is kept')
  assert.equal(read.body.messages.at(-1).text, 'The newest message')
})

test('what comes back about a chat never holds an account number, an email address or the other student\'s sign-in name', async () => {
  boot({ messages: [message(1, 2, 1, 'Hi Ada')] })
  const outs = [await open('tok-ada', KOFI_CODE), await send('tok-ada', KOFI_CODE, 'Hi Kofi'), await board('tok-ada'), await chatSet('tok-ada', true), await report('tok-ada', KOFI_CODE)]
  for (const out of outs) {
    const text = JSON.stringify(out.body)
    assert.ok(!UUID.test(text), 'no account number')
    assert.ok(!/@|example\.com|Mensah|Okonkwo|Bello/.test(text), 'no email address or real name')
  }
  assert.deepEqual(Object.keys((await open('tok-ada', KOFI_CODE)).body).sort(), ['avatar', 'can', 'last', 'messages', 'nickname', 'ok', 'pid', 'ready'])
})

// ── reports ──────────────────────────────────────────────────────────────────────────────────────

test('a report keeps a copy of the last messages for the team, and tells nobody else', async () => {
  const rows = Array.from({ length: 14 }, (_, i) => message(i + 1, i % 3 ? 2 : 1, i % 3 ? 1 : 2, `message ${i + 1}`, 1000 - i * 10))
  boot({ messages: rows })
  const out = await report('tok-ada', KOFI_CODE, 'rude')
  assert.deepEqual([out.status, out.body.ok, out.body.already], [200, true, false])
  assert.equal(ch.reports.length, 1)
  const [saved1] = ch.reports
  assert.deepEqual([saved1.reporter, saved1.target, saved1.reason, saved1.status], [uid(1), uid(2), 'rude', 'open'])
  assert.deepEqual(Object.keys(saved1.snapshot).sort(), ['messages', 'names'])
  assert.deepEqual(saved1.snapshot.names, { reporter: 'Ada Obi', target: 'Kofi M' })
  assert.equal(saved1.snapshot.messages.length, CHAT.reportMessages)
  assert.equal(saved1.snapshot.messages.at(-1).text, 'message 14')
  assert.equal(saved1.snapshot.messages[0].text, 'message 3', 'the twelve newest, oldest first')
  assert.ok(saved1.snapshot.messages.every(m => ['reporter', 'target'].includes(m.who)))
  assert.ok(!UUID.test(JSON.stringify(saved1.snapshot)), 'the copy holds no account number')
  assert.equal(ch.messages.length, 14, 'the chat itself is left as it is')
  const told = await board('tok-kofi')
  assert.deepEqual([told.body.friends.chat.banned, /report/i.test(JSON.stringify(told.body))], [false, false], 'and Kofi is not told, and is not held back')
  const again = await report('tok-ada', KOFI_CODE, 'spam')
  assert.deepEqual([again.status, again.body.already], [200, true], 'a second report about the same student while the first waits changes nothing')
  assert.equal(ch.reports.length, 1)
  ch.reports[0].status = 'done'
  assert.equal((await report('tok-ada', KOFI_CODE, 'spam')).body.already, false, 'once the team has dealt with it a new one can be made')
  assert.equal(ch.reports.length, 2)
})

test('a report needs a reason from the list, a friend, and something they wrote; and it works even when chat is off', async () => {
  boot({ messages: [message(1, 1, 2, 'only mine')], chatPrefs: [] })
  assert.equal((await report('tok-ada', KOFI_CODE, 'because')).status, 400)
  assert.equal((await report('tok-ada', KOFI_CODE, undefined)).status, 400)
  const nothing = await report('tok-ada', KOFI_CODE, 'rude')
  assert.deepEqual([nothing.status, nothing.body.error], [400, 'nothing_to_report'])
  assert.match(nothing.body.message, /Kofi M/)
  const stranger = await report('tok-zara', KOFI_CODE, 'rude')
  assert.deepEqual([stranger.status, stranger.body.error], [409, 'not_friends'])
  assert.equal((await report('tok-ada', ADA_CODE, 'rude')).status, 400)
  assert.equal((await report('tok-ada', pidOf(20), 'rude')).status, 404)
  ch.messages.push(message(2, 2, 1, 'rude words from Kofi'))
  const done = await report('tok-ada', KOFI_CODE, 'personal')
  assert.deepEqual([done.status, done.body.already], [200, false], 'chat is off for both, and reporting still works')
  assert.equal(ch.reports[0].reason, 'personal')
})

test('one student cannot flood the team with reports', async () => {
  boot({ messages: [message(1, 2, 1, 'rude words from Kofi')], reports: Array.from({ length: CHAT.maxOpenReports }, (_, i) => ({ id: i + 1, created_at: iso(1), reporter: uid(1), target: uid(100 + i), reason: 'spam', snapshot: { names: {}, messages: [] }, status: 'open' })) })
  const out = await report('tok-ada', KOFI_CODE, 'rude')
  assert.deepEqual([out.status, out.body.error], [429, 'too_many'])
  assert.equal(ch.reports.length, CHAT.maxOpenReports)
  assert.equal((await ask('tok-zara', { action: 'report', pid: KOFI_CODE, reason: 'rude' })).status, 409, 'and another student is not held back (they are only not friends with Kofi)')
})

// ── what ends a chat ─────────────────────────────────────────────────────────────────────────────

const withChats = () => boot({ messages: [message(1, 1, 2, 'to Kofi'), message(2, 2, 1, 'from Kofi'), message(3, 1, 3, 'to Zara')], threads: [
  { ...Object.fromEntries([['a', pairOf(uid(1), uid(2))[0]], ['b', pairOf(uid(1), uid(2))[1]]]), last_at: iso(1), last_from: uid(2), a_seen: null, b_seen: null },
  { ...Object.fromEntries([['a', pairOf(uid(1), uid(3))[0]], ['b', pairOf(uid(1), uid(3))[1]]]), last_at: iso(1), last_from: uid(1), a_seen: null, b_seen: null },
] })

test('removing a friend deletes the chat with them, and only that chat', async () => {
  withChats()
  const out = await tab('tok-ada', { action: 'friend', op: 'remove', pid: KOFI_CODE })
  assert.equal(out.body.result, 'removed')
  assert.deepEqual(ch.messages.map(m => m.body), ['to Zara'])
  assert.equal(ch.threads.length, 1)
  const read = await open('tok-ada', KOFI_CODE)
  assert.deepEqual([read.body.can, read.body.why, read.body.messages], [false, 'not_friends', []])
  assert.equal(ch.prefs.length, 3, 'the chat switches belong to the students, not to the friendship')
})

test('blocking a friend deletes the chat with them, and a new friendship starts with an empty chat', async () => {
  withChats()
  assert.equal((await tab('tok-kofi', { action: 'friend', op: 'block', pid: ADA_CODE })).body.result, 'blocked')
  assert.deepEqual(ch.messages.map(m => m.body), ['to Zara'])
  await tab('tok-kofi', { action: 'friend', op: 'unblock', pid: ADA_CODE })
  fr.links.push(link(1, 2))
  assert.deepEqual((await open('tok-ada', KOFI_CODE)).body.messages, [], 'the old words are gone for good')
})

test('leaving the league deletes that student\'s chats and chat setting, and nothing of anyone else\'s', async () => {
  withChats()
  assert.equal((await tab('tok-ada', { action: 'leave' })).body.member, null)
  assert.deepEqual(ch.messages, [])
  assert.deepEqual(ch.threads, [])
  assert.deepEqual(ch.prefs.map(p => p.user_id).sort(), [uid(2), uid(3)])
})

test('reports outlive the chat they came from', async () => {
  boot({ messages: [message(1, 2, 1, 'rude words from Kofi')] })
  await report('tok-ada', KOFI_CODE, 'rude')
  await tab('tok-ada', { action: 'friend', op: 'remove', pid: KOFI_CODE })
  assert.equal(ch.messages.length, 0)
  assert.equal(ch.reports.length, 1)
  assert.equal(ch.reports[0].snapshot.messages[0].text, 'rude words from Kofi')
})

// ── for the owner ────────────────────────────────────────────────────────────────────────────────

test('the owner sees open reports with the copy, can close one, and can turn chat off for a student and give it back', async () => {
  boot({ messages: [message(1, 2, 1, 'rude words from Kofi')] })
  await report('tok-ada', KOFI_CODE, 'sexual')
  const e = { url: URL_BASE, anon: ANON, service: SERVICE }
  const view = await adminChat(e)
  assert.deepEqual([view.totals.reports, view.totals.banned], [1, 0])
  const [r] = view.reports
  assert.deepEqual([r.reasonLabel, r.reporter.nickname, r.target.nickname, r.target.pid], ['Sexual or not suitable', 'Ada Obi', 'Kofi M', KOFI_CODE])
  assert.equal(r.messages[0].text, 'rude words from Kofi')

  const ban = await adminChatBan(e, { pid: KOFI_CODE, on: true })
  assert.deepEqual([ban.pid, ban.nickname], [KOFI_CODE, 'Kofi M'])
  assert.deepEqual(ch.prefs.find(p => p.user_id === uid(2)), { ...ch.prefs.find(p => p.user_id === uid(2)), enabled: false, banned: true })
  assert.equal(ch.reports[0].status, 'done', 'the reports about them are dealt with')
  assert.equal((await adminChat(e)).banned.length, 1)
  assert.equal((await send('tok-kofi', ADA_CODE, 'Hello')).body.error, 'chat_banned')
  assert.equal((await chatSet('tok-kofi', true)).body.error, 'chat_banned')

  await adminChatBan(e, { pid: KOFI_CODE, on: false })
  const back = ch.prefs.find(p => p.user_id === uid(2))
  assert.deepEqual([back.banned, back.enabled], [false, false], 'they must switch it on again themselves')
  assert.equal((await chatSet('tok-kofi', true)).body.result, 'chat_on')

  await report('tok-ada', KOFI_CODE, 'rude')
  const open1 = (await adminChat(e)).reports[0]
  assert.equal((await adminChatDismiss(e, { id: open1.id })).nickname, 'Kofi M')
  assert.equal((await adminChat(e)).reports.length, 0)
  await assert.rejects(() => adminChatDismiss(e, { id: open1.id }), /dealt with already/)
  await assert.rejects(() => adminChatDismiss(e, { id: 'x' }), /Choose a report/)
  await assert.rejects(() => adminChatBan(e, { pid: 'nope', on: true }), /Choose a student/)
  await assert.rejects(() => adminChatBan(e, { pid: pidOf(25), on: true }), /no longer in the league/)
  await assert.rejects(() => adminChatBan(e, { pid: KOFI_CODE, on: 'yes' }), /Choose what to do/)
  assert.equal(await chatTables(e), 'ok')
})

test('the owner can tell when the chat tables are missing', async () => {
  boot({ withChat: false })
  assert.equal(await chatTables({ url: URL_BASE, anon: ANON, service: SERVICE }), 'missing')
})

// ── cost ─────────────────────────────────────────────────────────────────────────────────────────

test('every chat call is a handful of calls to the database (the free plan allows 50 outgoing calls in one request)', async () => {
  boot({ messages: [message(1, 2, 1, 'Hi Ada')], threads: [{ a: pairOf(uid(1), uid(2))[0], b: pairOf(uid(1), uid(2))[1], last_at: iso(1), last_from: uid(2), a_seen: null, b_seen: null }] })
  const costs = {
    open: await count(() => open('tok-ada', KOFI_CODE)),
    poll: await count(() => open('tok-ada', KOFI_CODE, { after: 1 })),
    send: await count(() => send('tok-ada', KOFI_CODE, 'Hello Kofi')),
    report: await count(() => report('tok-kofi', ADA_CODE, 'rude')),
    switch: await count(() => chatSet('tok-zara', true)),
    tab: await count(() => board('tok-ada')),
    card: await count(() => tab('tok-kofi', { action: 'board', compact: true })),
  }
  for (const [name, n] of Object.entries(costs)) assert.ok(n <= 25, `${name} made ${n} calls`)
  assert.ok(costs.open <= 9 && costs.send <= 9 && costs.report <= 9, JSON.stringify(costs))
  assert.ok(costs.tab <= 17 && costs.card <= 10, JSON.stringify(costs))
})

test('the Today card reads two small things for chat, and a third only when a friend has written', async () => {
  boot()
  const e = { url: URL_BASE, anon: ANON, service: SERVICE }
  const quiet = await count(() => chatUnread(e, uid(1)))
  assert.equal(quiet, 2)
  await send('tok-kofi', ADA_CODE, 'Hello Ada')
  const waiting = await count(() => chatUnread(e, uid(1)))
  assert.equal(waiting, 3)
  assert.equal(await chatUnread(e, uid(1)), 1)
})

test('a message from a friend whose chat is now off is not counted, so the number can always go back down', async () => {
  boot({ chatPrefs: [...prefs(1), { user_id: uid(2), enabled: false, banned: false }], messages: [message(1, 2, 1, 'from Kofi')], threads: [{ a: pairOf(uid(1), uid(2))[0], b: pairOf(uid(1), uid(2))[1], last_at: iso(1), last_from: uid(2), a_seen: null, b_seen: null }] })
  const e = { url: URL_BASE, anon: ANON, service: SERVICE }
  assert.equal(await chatUnread(e, uid(1)), 0)
  assert.equal((await tab('tok-ada', { action: 'board', compact: true })).body.friends.messages, 0)
  assert.equal((await board('tok-ada')).body.friends.chat.unread, 0)
  ch.prefs.find(p => p.user_id === uid(2)).enabled = true
  assert.equal(await chatUnread(e, uid(1)), 1)
})
