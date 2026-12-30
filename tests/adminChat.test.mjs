// The owner's side of chat between friends, through /api/admin: the reports with the copy of the messages, closing one, and turning chat off for
// a student. What students see and do is in chatApi.test.mjs; the screen is in adminScreens.test.mjs.
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import handler from '../api/admin.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { forgetLeague } from '../src/lib/leagueServer.js'
import { forgetFriends } from '../src/lib/friendsServer.js'
import { weekKey } from '../src/lib/league.js'
import { DEFAULT_AVATAR } from '../src/lib/avatar.js'

const person = (n, email, name) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: name }, app_metadata: {} })
const OWNER = person(1, 'owner@example.com', 'The Owner')
const COACH = person(2, 'coach@example.com', 'Coach Ada')
const ADA = person(3, 'ada@example.com', 'Adaeze Okonkwo')
const KOFI = person(4, 'kofi@example.com', 'Kofi Mensah')
const ZARA = person(5, 'zara@example.com', 'Zara Bello')
const everyone = [OWNER, COACH, ADA, KOFI, ZARA]
const TOKENS = { 'tok-owner': OWNER, 'tok-coach': COACH, 'tok-ada': ADA }
const NOW = Date.now()
const THIS_WEEK = weekKey(NOW)

const row = (who, nick, pid, extra = {}) => ({
  user_id: who.id, pid, nickname: nick, nick_key: nick.toLowerCase().replace(/\W/g, ''), avatar: { ...DEFAULT_AVATAR }, tier: 1, grp: 1, week: THIS_WEEK, week_xp: 40,
  xp_at: iso(1), synced_at: null, idle: 0, last_week: null, hidden: false, name_changed_at: null, joined_at: iso(10), ...extra,
})
const report = (id, reporter, target, reason, text, extra = {}) => ({
  id, created_at: iso(id), reporter: reporter.id, target: target.id, reason, status: 'open',
  snapshot: { names: { reporter: 'x', target: 'y' }, messages: [{ who: 'target', at: iso(id), text }] }, ...extra,
})

const saved = {}
let backend, realFetch, ch, logRows
function boot({ env = {}, withChat = true, reports, prefs = [], adminLog = [] } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, ADMIN_EMAILS: 'owner@example.com', MENTOR_EMAILS: 'coach@example.com', LEAGUE: undefined, CHAT: undefined, APPS_SCRIPT_URL: undefined, APPS_SCRIPT_SECRET: undefined }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  forgetLeague(); forgetFriends()
  const lg = {
    members: [row(ADA, 'Ada Obi', 'adaadaad'), row(KOFI, 'Kofi M', 'kemkemke'), row(ZARA, 'Zara B', 'zarazara')],
    reports: [], state: [{ id: 1, week: THIS_WEEK, open: 1 }],
  }
  const fr = { links: [], requests: [], blocks: [], prefs: [] }
  ch = withChat ? { prefs, messages: [], threads: [], reports: reports || [
    report(2, ADA, KOFI, 'rude', 'You are rubbish at this'),
    report(1, ZARA, KOFI, 'personal', 'Where do you live?'),
    report(3, KOFI, ZARA, 'spam', 'Buy my course', { status: 'done' }),
  ] } : null
  logRows = adminLog
  backend = makeBackend({ tokens: TOKENS, users: everyone, league: lg, friends: fr, adminLog: logRows, ...(ch ? { chat: ch } : {}) })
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

test('the owner sees the open chat reports, the one waiting longest first, with who and what for and the copy of the messages', async () => {
  boot()
  const d = await ok('chat')
  assert.deepEqual([d.ready, d.missing, d.on], [true, false, true])
  assert.deepEqual(d.reports.map(r => r.id), [2, 1], 'the report made longest ago first')
  const [first, second] = d.reports
  assert.deepEqual([first.reasonLabel, first.reporter.nickname, first.target.nickname, first.target.pid], ['Rude, unkind or bullying', 'Ada Obi', 'Kofi M', 'kemkemke'])
  assert.equal(first.messages[0].text, 'You are rubbish at this')
  assert.deepEqual([second.reasonLabel, second.reporter.nickname], ['Asks for personal details or contact information', 'Zara B'])
  assert.deepEqual(d.totals, { reports: 2, banned: 0 }, 'a report that was dealt with is not listed')
  assert.ok(!JSON.stringify(d).includes('@'), 'no email address anywhere in what is sent')
})

test('before the chat step is run the owner is told it is missing, not given an error', async () => {
  boot({ withChat: false })
  const d = await ok('chat')
  assert.deepEqual([d.ready, d.missing, d.on], [false, true, true])
  const r = await read(await call('chat_ban', { pid: 'kemkemke', on: true }))
  assert.deepEqual([r.status, r.body.error], [409, 'needs_chat'])
  assert.match(r.body.message, /docs\/sql\/chat\.sql/)
  assert.equal((await read(await call('chat_dismiss', { id: 2 }))).body.error, 'needs_chat')
})

test('the System screen knows whether the chat tables exist and whether chat is paused', async () => {
  boot()
  let s = await ok('system')
  assert.equal(s.database.tables.chat, 'ok')
  assert.deepEqual(s.chat, { enabled: true })
  boot({ withChat: false, env: { CHAT: 'off' } })
  s = await ok('system')
  assert.equal(s.database.tables.chat, 'missing')
  assert.deepEqual(s.chat, { enabled: false })
})

test('closing a report changes nothing for the student and is written in the history', async () => {
  boot()
  const out = await ok('chat_dismiss', { id: 2 })
  assert.deepEqual([out.id, out.logged], [2, true])
  assert.equal(ch.reports.find(r => r.id === 2).status, 'done')
  assert.equal(ch.reports.find(r => r.id === 1).status, 'open')
  assert.equal(ch.prefs.length, 0, 'nothing was done to the student')
  assert.deepEqual(logRows.map(r => [r.kind, r.target]), [['chat_dismiss', KOFI.id]])
  assert.deepEqual(logRows[0].detail, { nickname: 'Kofi M' })
  const again = await read(await call('chat_dismiss', { id: 2 }))
  assert.deepEqual([again.status, again.body.error], [404, 'not_found'])
  assert.equal((await read(await call('chat_dismiss', { id: 'x' }))).status, 400)
  assert.equal((await read(await call('chat_dismiss', {}))).status, 400)
})

test('turning chat off for a student closes the reports about them, lists them, and is written down; giving it back needs them to switch it on again', async () => {
  boot({ prefs: [{ user_id: KOFI.id, enabled: true, banned: false }] })
  const out = await ok('chat_ban', { pid: 'kemkemke', on: true })
  assert.deepEqual([out.pid, out.on, out.logged], ['kemkemke', true, true])
  assert.deepEqual(ch.prefs.find(p => p.user_id === KOFI.id) && [ch.prefs[0].banned, ch.prefs[0].enabled], [true, false])
  assert.deepEqual(ch.reports.filter(r => r.target === KOFI.id).map(r => r.status), ['done', 'done'])
  const d = await ok('chat')
  assert.deepEqual(d.banned.map(b => [b.nickname, b.pid]), [['Kofi M', 'kemkemke']])
  assert.equal(d.totals.banned, 1)
  const back = await ok('chat_ban', { pid: 'kemkemke', on: false })
  assert.equal(back.on, false)
  assert.deepEqual([ch.prefs[0].banned, ch.prefs[0].enabled], [false, false])
  assert.deepEqual(logRows.map(r => r.kind), ['chat_off', 'chat_on'])
})

test('a student who never had a chat row is turned off by making one, and giving chat back to them writes nothing', async () => {
  boot()
  await ok('chat_ban', { pid: 'zarazara', on: true })
  assert.deepEqual(ch.prefs.map(p => [p.user_id, p.banned]), [[ZARA.id, true]])
  boot()
  await ok('chat_ban', { pid: 'zarazara', on: false })
  assert.deepEqual(ch.prefs, [], 'nothing to give back')
})

test('what cannot be done is refused with a sentence: an unknown student, a code that is not a code, something that is not on or off', async () => {
  boot()
  assert.equal((await read(await call('chat_ban', { pid: 'zzzzzzzz', on: true }))).status, 404)
  assert.equal((await read(await call('chat_ban', { pid: 'bad', on: true }))).status, 400)
  assert.equal((await read(await call('chat_ban', { pid: 'kemkemke', on: 'yes' }))).status, 400)
  assert.equal((await read(await call('chat_ban', { pid: 'kemkemke' }))).status, 400)
  assert.deepEqual(ch.prefs, [])
  assert.equal(logRows.length, 0)
})

test('a mentor who is only looking can read the reports but cannot change anything, and a student can do neither', async () => {
  boot({ env: { ADMIN_EMAILS: undefined } })
  const d = await ok('chat', {}, 'tok-coach')
  assert.equal(d.ready, true)
  for (const [action, extra] of [['chat_dismiss', { id: 2 }], ['chat_ban', { pid: 'kemkemke', on: true }]]) {
    const r = await read(await call(action, extra, 'tok-coach'))
    assert.deepEqual([r.status, r.body.error], [403, 'view_only'], action)
  }
  assert.ok(ch.reports.filter(r => r.status === 'open').length === 2 && ch.prefs.length === 0)
  boot()
  for (const [action, extra] of [['chat', {}], ['chat_dismiss', { id: 2 }], ['chat_ban', { pid: 'kemkemke', on: true }]]) {
    const r = await read(await call(action, extra, 'tok-ada'))
    assert.deepEqual([r.status, r.body.error], [403, 'forbidden'], action)
    assert.ok(!JSON.stringify(r.body).includes('Where do you live'))
  }
  assert.equal((await read(await call('chat', {}, null))).status, 401)
})
