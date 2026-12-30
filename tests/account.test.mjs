// Deleting your own account (docs/ACCOUNT.md): the server (api/account.js) against a stand-in for Supabase, the lists the server and the
// page share (src/lib/account.js), the page itself, and the way into it from the app. Google Play requires all of this to work.
import test, { afterEach, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import handler from '../api/account.js'
import { handle } from '../worker/router.js'
import { ACCOUNT_TABLES, OWN_KEYS_EXACT, OWN_KEYS_PREFIX, OWN_KEYS_WITH_ACCOUNT, SHARED_TABLES, deleteFailure, forgetThisDevice, removeStoredSignIn, sameEmail } from '../src/lib/account.js'
import { STORAGE_ITEMS } from '../src/lib/trustData.js'
import { TRUST_PATHS } from '../src/lib/trust.js'
import { PAGES } from '../src/lib/seo.js'
import { renderPage, visibleText } from './helpers/render.mjs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')

// ── a stand-in for Supabase: sign-in check, the three tables, the admin delete ─────────────────────────────────────────
const URL_BASE = 'https://sb.test'
const ANON = 'anon-key'
const SERVICE = 'service-key-secret'

const ADA = { id: 'u-ada', email: 'ada@example.com' }
const KOFI = { id: 'u-kofi', email: 'kofi@example.com' }

function makeProject() {
  const calls = []
  const project = {
    calls,
    fail: {},                                   // { <table or 'auth'>: status number, or 'network' }
    state: {
      users: [{ ...ADA }, { ...KOFI }],
      tables: {
        ellt_test_results: [{ id: 1, user_id: ADA.id }, { id: 2, user_id: ADA.id }, { id: 3, user_id: KOFI.id }],
        student_schedules: [{ user_id: ADA.id, user_email: ADA.email }, { user_id: KOFI.id, user_email: KOFI.email }],
        profiles: [{ id: ADA.id, full_name: 'Ada' }, { id: KOFI.id, full_name: 'Kofi' }],
        // The site owner's private history (docs/ADMIN.md): a note about each student, and an email line that is about nobody in particular
        admin_log: [
          { id: 11, target: ADA.id, kind: 'note', detail: { text: 'asked to stop the emails', email: ADA.email } },
          { id: 12, target: KOFI.id, kind: 'note', detail: { text: 'gifted the course', email: KOFI.email } },
          { id: 13, target: null, kind: 'email', detail: { subject: 'Unit 8 is open' } },
        ],
        // The weekly league (docs/LEAGUE.md): each student's row, and reports about nicknames (sent by one student, about another)
        league_members: [{ user_id: ADA.id, pid: 'adapid22', nickname: 'Ada' }, { user_id: KOFI.id, pid: 'kofipid2', nickname: 'Kofi' }],
        // Friends (docs/FRIENDS.md): a friendship, requests both ways, a block each way and a setting, for Ada; and Kofi's own with someone else
        friend_links: [{ a: ADA.id, b: KOFI.id }, { a: KOFI.id, b: 'u-someone-else' }],
        friend_requests: [
          { from_user: ADA.id, to_user: 'u-someone-else' }, { from_user: 'u-someone-else', to_user: ADA.id }, { from_user: KOFI.id, to_user: 'u-someone-else' },
        ],
        friend_blocks: [
          { blocker: ADA.id, blocked: 'u-someone-else' }, { blocker: 'u-someone-else', blocked: ADA.id }, { blocker: KOFI.id, blocked: 'u-someone-else' },
        ],
        friend_prefs: [{ user_id: ADA.id, requests: false }, { user_id: KOFI.id, requests: false }],
        // Chat between friends (docs/CHAT.md): the words of Ada's chat with Kofi (and one of Kofi's with someone else), when it last moved, each one's
        // switch, and reports about a friend's messages in both directions
        chat_messages: [
          { id: 31, a: ADA.id, b: KOFI.id, sender: ADA.id, body: 'Hello Kofi' }, { id: 32, a: ADA.id, b: KOFI.id, sender: KOFI.id, body: 'Hello Ada' },
          { id: 33, a: KOFI.id, b: 'u-someone-else', sender: KOFI.id, body: 'Hello you' },
        ],
        chat_threads: [{ a: ADA.id, b: KOFI.id, last_from: KOFI.id }, { a: KOFI.id, b: 'u-someone-else', last_from: KOFI.id }],
        chat_prefs: [{ user_id: ADA.id, enabled: true }, { user_id: KOFI.id, enabled: true }],
        chat_reports: [
          { id: 41, reporter: ADA.id, target: KOFI.id, reason: 'rude' }, { id: 42, reporter: KOFI.id, target: ADA.id, reason: 'spam' },
          { id: 43, reporter: KOFI.id, target: 'u-someone-else', reason: 'rude' },
        ],
        league_reports: [
          { id: 21, reporter: ADA.id, target: KOFI.id, reason: 'rude' },
          { id: 22, reporter: KOFI.id, target: ADA.id, reason: 'other' },
          { id: 23, reporter: KOFI.id, target: 'u-someone-else', reason: 'rude' },
        ],
      },
    },
  }
  const tokens = { 'tok-ada': ADA.id, 'tok-kofi': KOFI.id }
  project.fetch = async (input, init = {}) => {
    const url = new globalThis.URL(typeof input === 'string' ? input : input.url)
    const headers = Object.fromEntries(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), v]))
    const bearer = String(headers.authorization || '').replace(/^Bearer\s+/i, '')
    const method = init.method || 'GET'
    calls.push({ method, path: url.pathname, search: url.search, bearer, apikey: headers.apikey })
    const reply = (status, body) => (body === undefined ? new Response(null, { status }) : new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }))
    const isService = bearer === SERVICE && headers.apikey === SERVICE

    if (url.pathname === '/auth/v1/user') {
      const user = project.state.users.find(u => u.id === tokens[bearer])
      return user ? reply(200, { ...user, email_confirmed_at: '2026-01-01' }) : reply(401, { message: 'invalid' })
    }
    if (url.pathname.startsWith('/rest/v1/')) {
      const table = url.pathname.split('/')[3]
      if (!isService) return reply(401, { message: 'jwt' })
      if (project.fail[table] === 'network') throw new TypeError('fetch failed')
      if (project.fail[table]) return reply(project.fail[table], { message: 'boom' })
      if (!(table in project.state.tables)) return reply(404, { code: 'PGRST205', message: 'no such table' })
      if (method !== 'DELETE') return reply(200, project.state.tables[table])
      const filter = [...url.searchParams].find(([, v]) => v.startsWith('eq.'))
      // A delete with no filter would empty the table: the stand-in does exactly that, so a missing filter shows up in the tests
      project.state.tables[table] = filter ? project.state.tables[table].filter(r => String(r[filter[0]]) !== filter[1].slice(3)) : []
      return reply(204)
    }
    if (url.pathname.startsWith('/auth/v1/admin/users/')) {
      if (!isService) return reply(401, { message: 'not allowed' })
      if (project.fail.auth === 'network') throw new TypeError('fetch failed')
      if (project.fail.auth) return reply(project.fail.auth, { message: 'boom' })
      const id = url.pathname.split('/')[5]
      const at = project.state.users.findIndex(u => u.id === id)
      if (at < 0) return reply(404, { message: 'User not found' })
      if (method === 'DELETE') project.state.users.splice(at, 1)
      return reply(200, {})
    }
    return reply(404, { message: 'unknown route' })
  }
  return project
}

const realFetch = globalThis.fetch
const realError = console.error
const saved = {}
let project, logged

function setEnv(over = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE }
  for (const k of Object.keys(base)) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...over })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
}
beforeEach(() => {
  setEnv()
  project = makeProject()
  globalThis.fetch = project.fetch
  logged = []
  console.error = (...args) => { logged.push(args.map(String).join(' ')) }
})
afterEach(() => {
  globalThis.fetch = realFetch
  console.error = realError
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const post = (body, token = 'tok-ada') => handler(new Request('https://site.test/api/account', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
  body: typeof body === 'string' ? body : JSON.stringify(body),
}))
const answer = async res => ({ status: res.status, body: await res.json(), headers: res.headers })
const deleteCalls = () => project.calls.filter(c => c.method === 'DELETE')
const rowsOf = table => project.state.tables[table]
/** How many rows in the tables on the deletion list belong to this student. */
const ownedBy = id => ACCOUNT_TABLES.reduce((n, t) => n + rowsOf(t.table).filter(r => r[t.column] === id).length, 0)

// ── the server ─────────────────────────────────────────────────────────────────────────────────────────────

test('deleting works for the person asking: their rows go from every table, then the sign-in account, and nobody else is touched', async () => {
  assert.equal(ownedBy(ADA.id), 20, 'two results, a plan, a name, a history line, a league row, one report sent and one report received, six friend rows (a friendship, two requests, two blocks and a setting) and six chat rows (two messages, the thread, the switch, and one report sent and one received)')
  const { status, body, headers } = await answer(await post({ action: 'delete', confirm: 'ada@example.com' }))
  assert.equal(status, 200)
  assert.deepEqual(body, { ok: true })
  assert.match(headers.get('cache-control'), /no-store/)
  assert.deepEqual(rowsOf('ellt_test_results'), [{ id: 3, user_id: KOFI.id }])
  assert.deepEqual(rowsOf('student_schedules'), [{ user_id: KOFI.id, user_email: KOFI.email }])
  assert.deepEqual(rowsOf('profiles'), [{ id: KOFI.id, full_name: 'Kofi' }])
  assert.deepEqual(rowsOf('league_members').map(r => r.pid), ['kofipid2'], 'their place in the league goes, and nobody else\'s')
  assert.deepEqual(rowsOf('league_reports').map(r => r.id), [23], 'the reports they sent and the reports about them go; a report between two other students stays')
  assert.deepEqual(rowsOf('friend_links'), [{ a: KOFI.id, b: 'u-someone-else' }], 'their friendships go, and a friendship between two other students stays')
  assert.deepEqual(rowsOf('friend_requests'), [{ from_user: KOFI.id, to_user: 'u-someone-else' }], 'the requests they sent and the ones sent to them go')
  assert.deepEqual(rowsOf('friend_blocks'), [{ blocker: KOFI.id, blocked: 'u-someone-else' }], 'the blocks they placed and the blocks placed on them go')
  assert.deepEqual(rowsOf('friend_prefs'), [{ user_id: KOFI.id, requests: false }], 'and their setting')
  assert.deepEqual(rowsOf('chat_messages').map(r => r.id), [33], 'every chat they were in goes, with the words of both sides, and a chat between two other students stays')
  assert.deepEqual(rowsOf('chat_threads').map(r => r.a), [KOFI.id])
  assert.deepEqual(rowsOf('chat_prefs'), [{ user_id: KOFI.id, enabled: true }], 'and their chat switch')
  assert.deepEqual(rowsOf('chat_reports').map(r => r.id), [43], 'the reports they sent and the reports about their messages go, with the copies that came with them')
  assert.deepEqual(project.state.users.map(u => u.id), [KOFI.id])
})

test('what the site owner wrote about the student goes too: notes and history lines about them, and nobody else\'s', async () => {
  const { status } = await answer(await post({ action: 'delete', confirm: ADA.email }))
  assert.equal(status, 200)
  assert.deepEqual(rowsOf('admin_log').map(r => r.id), [12, 13], 'the other student\'s note and the email line about nobody stay')
  assert.ok(!JSON.stringify(rowsOf('admin_log')).includes(ADA.email), 'no line is left with the deleted address in it')
})

test('a project that never made the history table (it is optional) deletes the account all the same', async () => {
  delete project.state.tables.admin_log
  const { status, body } = await answer(await post({ action: 'delete', confirm: ADA.email }))
  assert.equal(status, 200)
  assert.deepEqual(body, { ok: true })
  assert.deepEqual(project.state.users.map(u => u.id), [KOFI.id])
})

test('the rows go first and the sign-in account last, so a failure in between leaves an account that can try again', async () => {
  await post({ action: 'delete', confirm: ADA.email })
  const order = deleteCalls().map(c => c.path.split('/').slice(1, 4).join('/'))
  assert.deepEqual(order, [...ACCOUNT_TABLES.map(t => `rest/v1/${t.table}`), `auth/v1/admin`])
  const last = deleteCalls().at(-1)
  assert.equal(last.path, `/auth/v1/admin/users/${ADA.id}`)
})

test('every delete is limited to the person asking, uses the service key, and nothing in the request can point it elsewhere', async () => {
  // Someone tries to name another student, in every way the body allows
  await post({ action: 'delete', confirm: ADA.email, userId: KOFI.id, id: KOFI.id, user_id: KOFI.id, email: KOFI.email })
  for (const c of deleteCalls()) {
    assert.equal(c.bearer, SERVICE, 'deleting is done with the service key, never with the student\'s own token')
    assert.equal(c.apikey, SERVICE)
    assert.ok(c.search.includes(`eq.${ADA.id}`) || c.path.endsWith(`/${ADA.id}`), `${c.path}${c.search} is not limited to the asker`)
    assert.ok(!c.search.includes(KOFI.id) && !c.path.includes(KOFI.id))
  }
  assert.equal(deleteCalls().length, ACCOUNT_TABLES.length + 1)
  assert.equal(rowsOf('ellt_test_results').length, 1, 'the other student keeps their results')
  assert.ok(project.state.users.some(u => u.id === KOFI.id))
})

test('what was typed may differ in capitals and spaces, but it must be the address on the account', async () => {
  assert.equal((await post({ action: 'delete', confirm: '  ADA@Example.COM ' })).status, 200)
  for (const [i, confirm] of [KOFI.email, 'ada@example.org', '', '   ', undefined, null, 42, ['ada@example.com'], { email: 'ada@example.com' }, 'ada@example.com.'].entries()) {
    project = makeProject(); globalThis.fetch = project.fetch
    const { status, body } = await answer(await post({ action: 'delete', confirm }))
    assert.equal(status, 400, `case ${i}: ${JSON.stringify(confirm)}`)
    assert.equal(body.error, 'confirm_mismatch')
    assert.equal(deleteCalls().length, 0, `case ${i}: nothing may be deleted`)
    assert.equal(project.state.users.length, 2)
  }
})

test('nobody who is not signed in can delete anything, and a stranger\'s token is no better', async () => {
  for (const token of [null, '', 'tok-nobody', 'Bearer', 'tok-ada-but-wrong']) {
    const { status, body } = await answer(await post({ action: 'delete', confirm: ADA.email }, token))
    assert.equal(status, 401, `token ${JSON.stringify(token)}`)
    assert.equal(body.error, 'unauthorized')
  }
  assert.equal(deleteCalls().length, 0)
  // Kofi's own token with Ada's address typed: still Kofi's account at stake, and the address does not match
  const { status, body } = await answer(await post({ action: 'delete', confirm: ADA.email }, 'tok-kofi'))
  assert.equal(status, 400)
  assert.equal(body.error, 'confirm_mismatch')
  assert.equal(project.state.users.length, 2)
})

test('only POST, only the one action, and a broken body is refused before anything is touched', async () => {
  const get = await answer(await handler(new Request('https://site.test/api/account', { method: 'GET', headers: { Authorization: 'Bearer tok-ada' } })))
  assert.equal(get.status, 405)
  assert.equal(get.headers.get('allow'), 'POST')
  for (const body of ['not json', '[]', 'null', '"delete"', JSON.stringify({ confirm: ADA.email }), JSON.stringify({ action: 'wipe', confirm: ADA.email }), JSON.stringify({ action: 'status' })]) {
    const { status, body: out } = await answer(await post(body))
    assert.equal(status, 400, body)
    assert.equal(out.error, 'bad_request')
  }
  assert.equal(deleteCalls().length, 0)
  assert.equal(project.state.users.length, 2)
})

test('without the service key it says so plainly and deletes nothing, so the page can send the student to the contact page', async () => {
  setEnv({ SUPABASE_SERVICE_ROLE_KEY: undefined })
  const { status, body } = await answer(await post({ action: 'delete', confirm: ADA.email }))
  assert.equal(status, 503)
  assert.equal(body.error, 'not_set_up')
  assert.equal(deleteCalls().length, 0)
  // ...but it still checks who is asking first
  assert.equal((await answer(await post({ action: 'delete', confirm: ADA.email }, null))).status, 401)
})

test('if the sign-in service is not configured or cannot be reached, nobody is deleted', async () => {
  setEnv({ VITE_SUPABASE_URL: undefined })
  assert.equal((await answer(await post({ action: 'delete', confirm: ADA.email }))).status, 401)
  setEnv()
  globalThis.fetch = async () => { throw new TypeError('fetch failed') }
  assert.equal((await answer(await post({ action: 'delete', confirm: ADA.email }))).status, 401)
  assert.equal(project.state.users.length, 2)
})

test('a table that fails stops everything before the sign-in account is touched, and trying again finishes the job', async () => {
  for (const failing of [500, 'network']) {
    project = makeProject(); globalThis.fetch = project.fetch
    project.fail.student_schedules = failing
    const first = await answer(await post({ action: 'delete', confirm: ADA.email }))
    assert.equal(first.status, 502, String(failing))
    assert.equal(first.body.error, 'delete_failed')
    assert.ok(project.state.users.some(u => u.id === ADA.id), 'the account is still there, so the student can sign in and try again')
    assert.ok(!deleteCalls().some(c => c.path.startsWith('/auth/')), 'the sign-in account is only deleted once every table is clear')
    project.fail = {}
    const again = await answer(await post({ action: 'delete', confirm: ADA.email }))
    assert.equal(again.status, 200, 'every step can be repeated')
    assert.ok(!project.state.users.some(u => u.id === ADA.id))
    assert.equal(ownedBy(ADA.id), 0, 'nothing of hers is left')
    assert.equal(ownedBy(KOFI.id), 14, 'and nothing of his is gone: a result, a plan, a name, a history line, his league row, the report he sent about someone else, his own friend rows (a friendship, a request, a block and a setting) and his own chat rows (a chat with someone else, its thread, his switch and a report he sent about someone else)')
  }
})

test('a failure while deleting the sign-in account is reported, and a second try (or an account that is already gone) counts as done', async () => {
  project.fail.auth = 500
  const first = await answer(await post({ action: 'delete', confirm: ADA.email }))
  assert.equal(first.status, 502)
  assert.equal(first.body.error, 'delete_failed')
  assert.equal(rowsOf('ellt_test_results').filter(r => r.user_id === ADA.id).length, 0, 'the rows are already gone, which is why a retry is safe')
  project.fail = {}
  assert.equal((await answer(await post({ action: 'delete', confirm: ADA.email }))).status, 200)

  // The answer to the first try was lost on the way: the account is gone at the service, and the server says "not found" for it
  project = makeProject(); globalThis.fetch = project.fetch
  const realFetchImpl = project.fetch
  globalThis.fetch = async (input, init) => {
    const res = await realFetchImpl(input, init)
    if (init?.method === 'DELETE' && String(input).includes('/auth/v1/admin/users/')) return new Response(JSON.stringify({ message: 'User not found' }), { status: 404 })
    return res
  }
  assert.equal((await answer(await post({ action: 'delete', confirm: ADA.email }))).status, 200)
})

test('a project that has no such table has nothing of ours in it, so deleting carries on', async () => {
  delete project.state.tables.profiles
  const { status } = await answer(await post({ action: 'delete', confirm: ADA.email }))
  assert.equal(status, 200)
  assert.ok(!project.state.users.some(u => u.id === ADA.id))
})

test('the answers and the logs never carry the service key, the address, or anyone\'s data', async () => {
  project.fail.profiles = 500
  const failed = await handler(new Request('https://site.test/api/account', { method: 'POST', headers: { Authorization: 'Bearer tok-ada' }, body: JSON.stringify({ action: 'delete', confirm: ADA.email }) }))
  const text = await failed.text()
  for (const secret of [SERVICE, ANON, ADA.email, ADA.id, 'tok-ada']) {
    assert.ok(!text.includes(secret), `the answer contains ${secret}`)
    assert.ok(!logged.join('\n').includes(secret), `the log contains ${secret}`)
  }
  assert.ok(logged.length > 0, 'a failure is logged for the owner (table and status only)')
  project.fail = {}
  const ok = await (await post({ action: 'delete', confirm: ADA.email })).text()
  assert.equal(ok, '{"ok":true}')
})

test('the Worker serves it too (Vercel does by the file name)', async () => {
  assert.ok(existsSync(new URL('api/account.js', root)))
  const res = await handle(new Request('https://site.test/api/account', { method: 'POST', body: '{}' }), { ASSETS: { fetch: async () => new Response('x') } })
  assert.equal(res.status, 401, 'routed to the handler, which wants a sign-in')
  assert.equal((await res.json()).error, 'unauthorized')
})

// ── what the page and the server share ─────────────────────────────────────────────────────────────────────────

test('sameEmail ignores capitals and spaces, and never matches an empty address', () => {
  assert.ok(sameEmail(' Ada@Example.com ', 'ada@example.com'))
  assert.ok(sameEmail('ada@example.com', 'ADA@EXAMPLE.COM'))
  assert.ok(!sameEmail('', ''))
  assert.ok(!sameEmail(undefined, undefined))
  assert.ok(!sameEmail('ada@example.com', ''))
  assert.ok(!sameEmail('ada@example.com', 'ada@example.org'))
  assert.ok(!sameEmail('ada@example.com ', 'ada@example.com.'))
})

test('every table the app and the server read is on the deletion list, or is shared and holds nothing about a student', () => {
  const found = new Set()
  const files = []
  const walk = dir => {
    for (const name of readdirSync(new URL(`${dir}/`, root))) {
      const rel = `${dir}/${name}`
      if (statSync(new URL(rel, root)).isDirectory()) walk(rel)
      else if (/\.(js|jsx)$/.test(name)) files.push(rel)
    }
  }
  for (const dir of ['src', 'api', 'worker']) walk(dir)
  for (const file of files) {
    const text = code(read(file))
    for (const m of text.matchAll(/\.from\(\s*['"]([a-z_]+)['"]\s*\)/g)) found.add(m[1])
    for (const m of text.matchAll(/rest\/v1\/([a-z_]+)/g)) { if (m[1] !== 'rpc') found.add(m[1]) }   // 'rpc' is a call to a database function, not a table (the visit counter, which only ever adds to site_visits)
    for (const m of text.matchAll(/['"`]([a-z]+(?:_[a-z]+)+)\?(?:select|user_id|id|status|order|limit|from_user|to_user|blocker|or|a)=/g)) found.add(m[1])   // the first thing after the question mark: what is asked for, or the column it is filtered on
    for (const m of text.matchAll(/\bTABLE\s*=\s*['"]([a-z_]+)['"]/g)) found.add(m[1])
  }
  assert.ok(found.size >= 4, `the scan should see the tables the app uses (it saw ${[...found]})`)
  const listed = new Set([...ACCOUNT_TABLES.map(t => t.table), ...SHARED_TABLES])
  for (const table of found) assert.ok(listed.has(table), `${table} is used by the code but is not in ACCOUNT_TABLES (src/lib/account.js): if it holds anything about a student, "Delete my account" would leave it behind`)
  for (const t of ACCOUNT_TABLES) assert.ok(found.has(t.table), `${t.table} is on the deletion list but the code no longer uses it`)
  const sql = read('docs/sql/library.sql')
  assert.ok(!/user_id|auth\.users/i.test(sql), 'the library table must not hold anything tied to a student, or it belongs on the deletion list')
})

// ── what is cleared on the device ──────────────────────────────────────────────────────────────────────────

function fakeStorage(names) {
  const map = new Map(names.map(n => [n, 'x']))
  return { get length() { return map.size }, key: i => [...map.keys()][i] ?? null, removeItem: k => { map.delete(k) }, getItem: k => map.get(k) ?? null, names: () => [...map.keys()] }
}

/** A real key for each listed item, with the placeholders filled in. */
const keyFor = (item, id) => item.key.replace('sb-…-auth-token', 'sb-abc-auth-token').replace('<account>', id).replace('<test>', 'ielts-r1').replace('<date>-<session>', '2026-12-24-morning').replace('<date>', '2026-12-24').replace('<week>', '2026-52')

test('deleting an account clears what belongs to it on the device and leaves the device\'s own settings', () => {
  const names = STORAGE_ITEMS.map(i => keyFor(i, ADA.id))
  for (const n of names) assert.ok(!/[<>]/.test(n), `${n}: a placeholder was not filled in`)
  const others = [`ellt-learn-pending:${KOFI.id}`, `ellt-level-seen:${KOFI.id}`, `ellt-ads-seen:${KOFI.id}`]
  const storage = fakeStorage([...names, ...others])
  const removed = forgetThisDevice(storage, ADA.id)
  const kept = storage.names()
  for (const n of [`ellt-learn-pending:${ADA.id}`, `ellt-level-seen:${ADA.id}`, `ellt-ads-seen:${ADA.id}`, 'ellt-draft-ielts-r1', 'ellt-unlock-pending']) {
    assert.ok(removed.includes(n) && !kept.includes(n), `${n} should be removed`)
  }
  for (const n of ['ellt-theme', 'ellt-sound', 'ellt-haptics', 'ellt-goal', 'ellt-week-goal', 'ellt-consent', 'ellt-mock-count', 'ellt-install-snoozed', 'ellt_exam_prompt_snoozed', 'det-seen-v1', 'det-rs-timer', ...others]) {
    assert.ok(kept.includes(n), `${n} is a setting of the device (or someone else's) and must stay`)
  }
  assert.equal(removed.length, 5, `exactly the account's own keys go: ${removed}`)
})

test('every key the Cookies page lists that belongs to an account is on the cleanup list', () => {
  for (const item of STORAGE_ITEMS) {
    if (item.key.includes('<account>')) {
      const prefix = item.key.replace('<account>', '')
      assert.ok(OWN_KEYS_WITH_ACCOUNT.includes(prefix), `${item.key} belongs to an account: add "${prefix}" to OWN_KEYS_WITH_ACCOUNT in src/lib/account.js so deleting the account clears it`)
    }
  }
  for (const prefix of OWN_KEYS_WITH_ACCOUNT) assert.ok(STORAGE_ITEMS.some(i => i.key === `${prefix}<account>`), `${prefix} is cleaned up but not listed on the Cookies page`)
  for (const key of OWN_KEYS_EXACT) assert.ok(STORAGE_ITEMS.some(i => i.key === key), `${key} is cleaned up but not listed on the Cookies page`)
  for (const prefix of OWN_KEYS_PREFIX) assert.ok(STORAGE_ITEMS.some(i => i.key.startsWith(prefix)), `${prefix}… is cleaned up but not listed on the Cookies page`)
})

test('cleaning the device never throws, whatever the browser does', () => {
  assert.deepEqual(forgetThisDevice(null, ADA.id), [])
  assert.deepEqual(forgetThisDevice(undefined, ADA.id), [])
  const broken = { get length() { throw new Error('blocked') }, key: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } }
  assert.deepEqual(forgetThisDevice(broken, ADA.id), [])
  const stubborn = { length: 2, key: i => ['ellt-draft-a', 'ellt-draft-b'][i], removeItem: k => { if (k === 'ellt-draft-a') throw new Error('no') } }
  assert.deepEqual(forgetThisDevice(stubborn, ADA.id), ['ellt-draft-b'])
  assert.deepEqual(forgetThisDevice(fakeStorage([`ellt-learn-pending:${ADA.id}`]), undefined), [], 'without an id, only what has no id in its name can go')
})

test('the stored sign-in can be removed by hand, and only that', () => {
  const storage = fakeStorage(['sb-abc-auth-token', 'sb-abc-auth-token-code-verifier', 'sb-my-project-auth-token', 'ellt-theme', 'sb-other', 'xsb-abc-auth-token', 'sb--auth-token'])
  assert.deepEqual(removeStoredSignIn(storage).sort(), ['sb-abc-auth-token', 'sb-abc-auth-token-code-verifier', 'sb-my-project-auth-token'])
  assert.deepEqual(storage.names().sort(), ['ellt-theme', 'sb--auth-token', 'sb-other', 'xsb-abc-auth-token'])
  assert.deepEqual(removeStoredSignIn(null), [])
  assert.deepEqual(removeStoredSignIn({ get length() { throw new Error('blocked') }, key: () => null, removeItem: () => {} }), [])
})

test('each way it can fail has its own plain words, and none shows a code', () => {
  const seen = new Set()
  for (const code of ['unauthorized', 'confirm_mismatch', 'not_set_up', 'network', 'delete_failed', 'bad_response', undefined]) {
    const words = deleteFailure(code)
    assert.ok(words.length > 30 && /[.]$/.test(words), String(code))
    assert.ok(!/delete_failed|not_set_up|bad_response|undefined|\bnull\b/.test(words))
    seen.add(words)
  }
  assert.ok(seen.size >= 5, 'the common cases do not share one message')
  assert.match(deleteFailure('not_set_up'), /write to us/)
})

// ── the page ─────────────────────────────────────────────────────────────────────────────────────────────────

const PAGE = 'src/components/trust/DeleteAccount.jsx'

test('the page is a public information page with its own address, title and place in the footer and the sitemap', () => {
  assert.ok(TRUST_PATHS.includes('/delete-account'))
  const page = PAGES.find(p => p.path === '/delete-account')
  assert.ok(page, 'it must be in the sitemap list')
  assert.match(page.title, /Delete your account/)
  assert.ok(read('src/components/trust/index.jsx').includes("'/delete-account': DeleteAccount"))
  assert.ok(read('src/lib/trustData.js').includes("link('/delete-account')"), 'the footer must link to it from every page')
})

test('a visitor who is not signed in is told how, what is deleted and what is kept, and is shown no form', async () => {
  const html = await renderPage(PAGE, { route: '/delete-account', props: { loggedIn: false, dark: true, setDark() {} } })
  const text = visibleText(html)
  assert.ok(!/<form/.test(html) && !/type="email"/.test(html))
  for (const need of ['Delete your ELLTPulse account', 'What is deleted', 'What we keep', 'Log in', 'Delete my account', 'cannot be undone', 'results', 'study plan', 'Backups', 'Payment records', 'If you cannot log in', 'Forgot password']) {
    assert.ok(text.includes(need), `the page should say "${need}"`)
  }
  assert.ok(/href="\/today"/.test(html), 'it links to the log-in screen')
  assert.ok(/href="\/privacy"/.test(html))
})

test('someone who is signed in gets the form: their address, a box to type it in, and a red button that waits for it', async () => {
  const html = await renderPage(PAGE, { route: '/delete-account', props: { loggedIn: true, user: { id: ADA.id, email: ADA.email }, dark: true, setDark() {} } })
  const text = visibleText(html)
  assert.ok(text.includes(ADA.email), 'it says which account')
  assert.match(html, /<form[\s>]/)
  assert.match(html, /<input[^>]*id="delete-confirm"[^>]*type="email"|<input[^>]*type="email"[^>]*id="delete-confirm"/)
  assert.match(html, /<label[^>]*for="delete-confirm"/)
  assert.match(html, /<button[^>]*type="submit"[^>]*disabled[^>]*>Delete my account permanently<\/button>|<button[^>]*disabled[^>]*type="submit"[^>]*>Delete my account permanently<\/button>/, 'the button starts switched off')
  assert.ok(text.includes('No, keep my account'))
  assert.ok(!text.includes('Log in to ELLTPulse'), 'the steps for signed-out visitors are not shown to someone already in')
  assert.match(html, /autoComplete="off"|autocomplete="off"/i)
})

test('after the page is loaded again with ?deleted=1 a signed-out visitor is told, and a signed-in one is never told that', async () => {
  const props = { loggedIn: false, dark: true, setDark() {} }
  const told = await renderPage(PAGE, { route: '/delete-account?deleted=1', props })
  assert.ok(visibleText(told).includes('Your account has been deleted'))
  assert.ok(!/<form/.test(told))
  const plain = await renderPage(PAGE, { route: '/delete-account', props })
  assert.ok(!visibleText(plain).includes('Your account has been deleted'), 'the plain address does not claim anything')
  const signedIn = await renderPage(PAGE, { route: '/delete-account?deleted=1', props: { ...props, loggedIn: true, user: { id: ADA.id, email: ADA.email } } })
  assert.ok(!visibleText(signedIn).includes('Your account has been deleted') && /<form/.test(signedIn), 'someone who is signed in still gets the form')
  for (const other of ['?deleted=0', '?deleted=', '?deleted=true', '?x=1']) assert.ok(!visibleText(await renderPage(PAGE, { route: `/delete-account${other}`, props })).includes('Your account has been deleted'), other)
})

test('the page and the server agree: the page asks for the same action the server handles, and says what the server removes', () => {
  const page = read(PAGE)
  const api = read('src/lib/accountApi.js')
  const server = read('api/account.js')
  assert.ok(api.includes("'/api/account'") && api.includes("action: 'delete'") && api.includes('confirm'))
  assert.ok(server.includes("body.action !== 'delete'"))
  assert.ok(page.includes('deleteMyAccount(typed)') && page.includes('forgetThisDevice(window.localStorage, user.id)') && page.includes('leaveThisDevice()'))
  assert.ok(api.includes("scope: 'local'"), 'the account is already gone, so the sign-out must not ask the server')
  assert.ok(api.includes('Authorization: `Bearer ${token}`'))
  assert.ok(/forgetThisDevice[\s\S]{0,200}setStage\('done'\)[\s\S]{0,500}leaveThisDevice/.test(page), 'the device is tidied while the account id is still known, then the page leaves')
  assert.ok(/if \(!\(await leaveThisDevice\(\)\)\)[\s\S]{0,400}removeStoredSignIn\(window\.localStorage\)[\s\S]{0,200}window\.location\.replace\('\/delete-account\?deleted=1'\)/.test(page), 'if the sign-out could not be made, the old session is removed by hand and the page is loaded again')
  // what the page says is deleted covers every table the server clears
  for (const word of ['results', 'study plan', 'sign-in account', 'buddy', 'mentor', 'email choices', 'unlocked']) assert.ok(page.includes(word), `the page should mention "${word}"`)
})

test('there is a way in from the app (the account menu) and the other pages point to the page', () => {
  const nav = read('src/components/Nav.jsx')
  assert.ok(/label: 'Delete my account', to: '\/delete-account'/.test(nav), 'Google Play wants a path to deletion inside the app')
  assert.ok(read('src/App.jsx').includes('<TrustPage path={publicPath} loggedIn={!!session} user={session?.user}'), 'the page needs to know who is signed in')
  for (const file of ['src/components/game/Privacy.jsx', 'src/components/trust/Help.jsx', 'src/components/trust/Contact.jsx', 'src/components/trust/Terms.jsx', 'src/components/trust/Cookies.jsx']) {
    assert.ok(read(file).includes('to="/delete-account"'), `${file} should link to the delete page`)
  }
  assert.ok(!/ask us to delete your account|ask us, and we will delete it/i.test(read('src/components/trust/Help.jsx') + read('src/components/trust/Terms.jsx')), 'the old "ask us" answers are gone')
})

test('the Play guide gives the address of this page and the in-app path', () => {
  const guide = read('docs/PLAY.md')
  assert.ok(guide.includes('https://elltpulse.com/delete-account'))
  assert.ok(guide.includes('Delete my account'))
  assert.ok(existsSync(new URL('docs/ACCOUNT.md', root)))
})
