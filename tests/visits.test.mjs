// The visit counter: what may be counted (pure rules), what the server keeps (only whole numbers per day), what the owner sees, and the
// promises the privacy page makes about it (no cookie, nothing on the device, no address, people who ask not to be tracked are left out).
import test, { beforeEach, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import visit from '../api/visit.js'
import admin from '../api/admin.js'
import { makeBackend, iso, URL_BASE, SERVICE, ANON } from './helpers/fakeSupabase.mjs'
import { renderPage, visibleText } from './helpers/render.mjs'
import {
  DEVICES, FROM_NAMES, PLAY_SOURCE, cleanTag, countryOf, deviceClass, deviceOf, fromGroup, isBot, pageGroup, postVisit, readVisit, visitAllowed, visitBody, visitDay,
} from '../src/lib/visitRules.js'
import { VISIT_WINDOW, buildVisits, lastDays } from '../src/lib/visitStats.js'

const PHONE = 'Mozilla/5.0 (Linux; Android 13; SM-A135F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
const NOW = Date.parse('2026-12-28T12:00:00Z')

// ── what a page is called, and where a visit came from ───────────────────────

test('pages are grouped so the table holds a few dozen values, never a person\'s lesson or a made-up address', () => {
  assert.equal(pageGroup('/'), '/')
  assert.equal(pageGroup('/today'), '/today')
  assert.equal(pageGroup('/Today/'), '/today')
  assert.equal(pageGroup('/today/plan/edit'), '/today/plan')
  assert.equal(pageGroup('/today/session/3/morning'), '/today/session')
  assert.equal(pageGroup('/learn/u1/l2/q4'), '/learn')
  assert.equal(pageGroup('/practice'), '/practice')
  assert.equal(pageGroup('/practice/reading/some-test-id'), '/practice/reading')
  assert.equal(pageGroup('/practice/anything-else'), '/practice')
  assert.equal(pageGroup('/library'), '/library')
  assert.equal(pageGroup('/library/how-to-use-articles'), '/library/article')
  assert.equal(pageGroup('/privacy'), '/privacy')
  assert.equal(pageGroup('/play'), '/play')
  assert.equal(pageGroup('/det/speaking'), '/det')
  assert.equal(pageGroup('/some/random/path?x=1'), 'other')
  assert.equal(pageGroup('/progress?tab=xp#top'), '/progress')
})

test('the owner\'s tools, the server and anything that is not an address are never counted', () => {
  for (const p of ['/admin', '/admin/users/abc', '/mentor', '/mentor/students', '/api/visit', '/api/admin', '', 'today', null, undefined, 42, '/' + 'a'.repeat(400)]) {
    assert.equal(pageGroup(p), '', String(p).slice(0, 30))
  }
})

test('where a visit came from is a short list of names, and the site\'s own pages are not "another site"', () => {
  const own = ['elltpulse.com']
  assert.equal(fromGroup('www.google.com', own), 'Google')
  assert.equal(fromGroup('www.google.com.ng', own), 'Google')
  assert.equal(fromGroup('l.facebook.com', own), 'Facebook')
  assert.equal(fromGroup('m.facebook.com', own), 'Facebook')
  assert.equal(fromGroup('t.co', own), 'X (Twitter)')
  assert.equal(fromGroup('com.google.android.gm', own), 'Other site', 'a made-up host that merely contains a name is not that site')
  assert.equal(fromGroup('notgoogle.com', own), 'Other site')
  assert.equal(fromGroup('www.bing.com', own), 'Bing')
  assert.equal(fromGroup('yandex.ru', own), 'Other search')
  assert.equal(fromGroup('my-friends-blog.example', own), 'Other site')
  assert.equal(fromGroup('elltpulse.com', own), 'Direct')
  assert.equal(fromGroup('www.elltpulse.com', own), 'Direct')
  assert.equal(fromGroup('', own), 'Direct')
  assert.equal(fromGroup(undefined, own), 'Direct')
  assert.equal(fromGroup('has spaces', own), 'Direct', 'anything that is not a host name counts as no information')
  assert.equal(fromGroup(PLAY_SOURCE, own), 'Play Store app')
  for (const host of ['www.google.com', 'l.facebook.com', 'whatever.example', '', PLAY_SOURCE]) assert.ok(FROM_NAMES.includes(fromGroup(host, own)))
})

test('a label on a link is a short, plain word; anything else is dropped', () => {
  assert.equal(cleanTag('fb-post-3'), 'fb-post-3')
  assert.equal(cleanTag(' FB_Post.3 '), 'fb_post.3')
  for (const bad of ['', 'a'.repeat(25), '-start', 'has space', 'semi;colon', '<script>', 'a@b.co', null, undefined, 7]) assert.equal(cleanTag(bad), '', String(bad))
})

test('device, country and robot checks give only values from a fixed set', () => {
  assert.deepEqual(['phone', 'tablet', 'computer'], DEVICES)
  assert.equal(deviceClass(390), 'phone')
  assert.equal(deviceClass(820), 'tablet')
  assert.equal(deviceClass(1440), 'computer')
  assert.equal(deviceClass(0), 'unknown')
  assert.equal(deviceClass('abc'), 'unknown')
  assert.equal(deviceOf('phone'), 'phone')
  assert.equal(deviceOf('<b>x</b>'), 'unknown')
  assert.equal(countryOf('ng'), 'NG')
  for (const bad of ['XX', 'T1', 'ZZ', 'Nigeria', '', null, undefined, 'N']) assert.equal(countryOf(bad), 'unknown', String(bad))
  assert.equal(isBot(PHONE), false)
  assert.equal(isBot('Mozilla/5.0 (Linux; Android 9; CUBOT_X19 Build/PPR1) AppleWebKit/537.36 Chrome/120 Mobile Safari/537.36'), false, 'a phone brand with "bot" in its name is a person')
  for (const ua of ['Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)', 'Mozilla/5.0 HeadlessChrome/120.0', 'curl/8.4.0', 'python-requests/2.31', '', undefined]) assert.equal(isBot(ua), true, String(ua))
  assert.equal(visitDay(NOW), '2026-12-28')
})

// ── what the page sends, and what the server makes of it ─────────────────────

test('the first count of a visit carries where it came from and the link label; later ones do not', () => {
  const first = visitBody({ pathname: '/learn/u1/l1', search: '?src=fb-post-3', referrer: 'https://l.facebook.com/l.php?u=secret-page', entry: true, width: 390, signedIn: false, installed: false, ownHost: 'elltpulse.com' })
  assert.deepEqual(first, { p: '/learn/u1/l1', e: true, d: 'phone', s: false, a: false, r: 'l.facebook.com', t: 'fb-post-3' })
  assert.ok(!JSON.stringify(first).includes('secret-page'), 'only the other site\'s name is sent, never the page or what it asked for')
  const later = visitBody({ pathname: '/progress', search: '?src=fb-post-3', referrer: 'https://l.facebook.com/', entry: false, width: 1440, signedIn: true, installed: true, ownHost: 'elltpulse.com' })
  assert.deepEqual(later, { p: '/progress', e: false, d: 'computer', s: true, a: true })
  assert.deepEqual(visitBody({ pathname: '/', entry: true, referrer: 'https://elltpulse.com/privacy', ownHost: 'elltpulse.com', width: 800 }), { p: '/', e: true, d: 'tablet', s: false, a: false })
  assert.equal(visitBody({ pathname: '/', entry: true, referrer: 'android-app://com.elltpulse.app/', width: 400 }).r, PLAY_SOURCE)
  assert.equal(visitBody({ pathname: '/', entry: true, referrer: 'not an address', width: 400 }).r, undefined)
  assert.equal(visitBody({ pathname: '/admin/users', entry: true }), null, 'the owner\'s own pages send nothing')
  assert.equal(visitBody({ pathname: '/mentor', entry: false }), null)
})

test('the server works the groups out itself, and leaves out people who asked not to be tracked, robots, and the tools', () => {
  const body = { p: '/practice/reading/t1', e: true, d: 'phone', s: true, a: false, r: 'www.google.com', t: 'Launch' }
  const r = readVisit({ body, ua: PHONE, country: 'ng', own: ['elltpulse.com'], now: NOW })
  assert.deepEqual(r, { ok: true, day: '2026-12-28', load: true, pairs: [['all', 'all'], ['page', '/practice/reading'], ['country', 'NG'], ['device', 'phone'], ['who', 'signed in'], ['app', 'browser'], ['from', 'Google'], ['tag', 'launch']] })
  const quiet = readVisit({ body: { p: '/today', e: false, d: 'computer', r: 'www.google.com', t: 'x' }, ua: PHONE, country: 'US', now: NOW })
  assert.deepEqual(quiet.pairs.map(p => p[0]), ['all', 'page', 'country', 'device', 'who', 'app'], 'a page opened inside the app has no "from" and no label')
  assert.equal(quiet.load, false)
  assert.deepEqual(readVisit({ body, ua: PHONE, dnt: '1' }), { ok: false, why: 'private' })
  assert.deepEqual(readVisit({ body, ua: PHONE, gpc: '1' }), { ok: false, why: 'private' })
  assert.deepEqual(readVisit({ body, ua: 'Googlebot/2.1' }), { ok: false, why: 'bot' })
  assert.deepEqual(readVisit({ body, ua: '' }), { ok: false, why: 'bot' })
  assert.deepEqual(readVisit({ body: null, ua: PHONE }), { ok: false, why: 'bad' })
  assert.deepEqual(readVisit({ body: [1], ua: PHONE }), { ok: false, why: 'bad' })
  assert.deepEqual(readVisit({ body: { p: '/admin' }, ua: PHONE }), { ok: false, why: 'skip' })
  assert.deepEqual(readVisit({ body: { p: 5 }, ua: PHONE }), { ok: false, why: 'skip' })
  const junk = readVisit({ body: { p: '/x', e: 'yes', d: '<img>', s: 'true', a: 1, r: '<script>', t: '<b>' }, ua: PHONE, country: '<b>', now: NOW })
  assert.deepEqual(junk.pairs, [['all', 'all'], ['page', 'other'], ['country', 'unknown'], ['device', 'unknown'], ['who', 'visitor'], ['app', 'browser']], 'nothing made up reaches the table')
})

test('this browser may be counted unless it asked not to be tracked or is driven by a program', () => {
  assert.equal(visitAllowed({}, {}), true)
  assert.equal(visitAllowed({ doNotTrack: '1' }, {}), false)
  assert.equal(visitAllowed({}, { doNotTrack: '1' }), false)
  assert.equal(visitAllowed({ doNotTrack: '0' }, {}), true)
  assert.equal(visitAllowed({ globalPrivacyControl: true }, {}), false)
  assert.equal(visitAllowed({ webdriver: true }, {}), false)
  assert.equal(visitAllowed(null, null), true)
})

test('sending a count never throws, waits for nothing, and asks for no cookie', async () => {
  const seen = []
  postVisit({ p: '/today', e: true }, (url, init) => { seen.push([url, init]); return Promise.resolve({ ok: true }) })
  assert.equal(seen.length, 1)
  assert.equal(seen[0][0], '/api/visit')
  assert.equal(seen[0][1].method, 'POST')
  assert.equal(seen[0][1].credentials, 'omit')
  assert.equal(seen[0][1].keepalive, true)
  assert.deepEqual(JSON.parse(seen[0][1].body), { p: '/today', e: true })
  postVisit({ p: '/today' }, () => Promise.reject(new Error('offline')))
  postVisit({ p: '/today' }, () => { throw new Error('boom') })
  postVisit(null, () => assert.fail('nothing to send'))
  postVisit({ p: '/today' }, undefined)
  await new Promise(r => setTimeout(r, 5))
})

// ── the server that keeps the counts ─────────────────────────────────────────

const saved = {}
let backend, realFetch, table
function boot({ env = {}, visits = [] } = {}) {
  const base = { VITE_SUPABASE_URL: URL_BASE, VITE_SUPABASE_ANON_KEY: ANON, SUPABASE_SERVICE_ROLE_KEY: SERVICE, SITE_URL: 'https://elltpulse.com', VISITS: undefined, ADMIN_EMAILS: 'owner@example.com', MENTOR_EMAILS: 'coach@example.com' }
  for (const k of [...Object.keys(base), ...Object.keys(env)]) { if (!(k in saved)) saved[k] = process.env[k] }
  for (const [k, v] of Object.entries({ ...base, ...env })) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
  table = visits
  backend = makeBackend({ visits, tokens: TOKENS, users: [OWNER, COACH, STUDENT] })
  globalThis.fetch = backend.fetch
}
beforeEach(() => { realFetch = globalThis.fetch })
afterEach(() => {
  globalThis.fetch = realFetch
  for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
})

const user = (n, email) => ({ id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, email, email_confirmed_at: '2026-01-01', created_at: iso(100), user_metadata: { full_name: email.split('@')[0] }, app_metadata: {} })
const OWNER = user(1, 'owner@example.com'), COACH = user(2, 'coach@example.com'), STUDENT = user(3, 'student@example.com')
const TOKENS = { 'tok-owner': OWNER, 'tok-coach': COACH, 'tok-student': STUDENT }

function count(body, { headers = {}, method = 'POST', cf = null, raw = null } = {}) {
  const req = new Request('https://elltpulse.com/api/visit', { method, headers: { 'Content-Type': 'application/json', 'User-Agent': PHONE, 'X-Forwarded-For': '203.0.113.9', ...headers }, ...(method === 'POST' ? { body: raw ?? JSON.stringify(body) } : {}) })
  if (cf) Object.defineProperty(req, 'cf', { value: cf })
  return visit(req)
}
const rowsOf = dim => table.filter(r => r.dim === dim).map(r => [r.value, r.views, r.loads])

test('a visit adds one to the day\'s counts and answers with nothing at all', async () => {
  boot()
  const res = await count({ p: '/learn/u1/l1', e: true, d: 'phone', s: true, a: false, r: 'l.facebook.com', t: 'fb-post-3' }, { cf: { country: 'NG' } })
  assert.equal(res.status, 204)
  assert.equal(await res.text(), '')
  assert.equal(res.headers.get('x-visits'), 'counted')
  assert.equal(res.headers.get('set-cookie'), null, 'no cookie, ever')
  const day = visitDay()
  assert.deepEqual(rowsOf('all'), [['all', 1, 1]])
  assert.deepEqual(rowsOf('page'), [['/learn', 1, 1]])
  assert.deepEqual(rowsOf('country'), [['NG', 1, 1]])
  assert.deepEqual(rowsOf('device'), [['phone', 1, 1]])
  assert.deepEqual(rowsOf('who'), [['signed in', 1, 1]])
  assert.deepEqual(rowsOf('app'), [['browser', 1, 1]])
  assert.deepEqual(rowsOf('from'), [['Facebook', 1, 1]])
  assert.deepEqual(rowsOf('tag'), [['fb-post-3', 1, 1]])
  assert.ok(table.every(r => r.day === day))
  // a page opened inside the visit adds a view, not a visit
  await count({ p: '/progress', e: false, d: 'phone', s: true, a: false }, { cf: { country: 'NG' } })
  assert.deepEqual(rowsOf('all'), [['all', 2, 1]])
  assert.deepEqual(rowsOf('page').sort(), [['/learn', 1, 1], ['/progress', 1, 0]])
  assert.deepEqual(rowsOf('from'), [['Facebook', 1, 1]])
})

test('nothing that could identify anyone is written down', async () => {
  boot()
  await count({ p: '/', e: true, d: 'computer', s: false, a: false, r: 'www.google.com' }, { cf: { country: 'GB' }, headers: { Referer: 'https://elltpulse.com/secret-page', Cookie: 'sb=abc' } })
  const kept = JSON.stringify(table)
  for (const secret of ['203.0.113.9', 'Mozilla', 'Chrome', 'Android', 'secret-page', 'sb=abc', '@']) assert.ok(!kept.includes(secret), `the table must not hold "${secret}"`)
  assert.deepEqual([...new Set(table.flatMap(r => Object.keys(r)))].sort(), ['day', 'dim', 'loads', 'value', 'views'])
  const sentToDatabase = backend.calls.map(c => `${c.url} ${c.body || ''}`).join('\n')
  for (const secret of ['203.0.113.9', 'Mozilla', 'sb=abc']) assert.ok(!sentToDatabase.includes(secret), `the database must not be sent "${secret}"`)
})

test('people who asked not to be tracked, robots, the tools, and bad requests are left out, quietly', async () => {
  boot()
  const ok = { p: '/today', e: true, d: 'phone' }
  const dnt = await count(ok, { headers: { DNT: '1' } })
  const gpc = await count(ok, { headers: { 'Sec-GPC': '1' } })
  const bot = await count(ok, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' } })
  const none = await count(ok, { headers: { 'User-Agent': '' } })
  const admin = await count({ p: '/admin/users', e: true })
  const mentor = await count({ p: '/mentor', e: true })
  const notJson = await count(null, { raw: '{oops' })
  const big = await count(null, { raw: JSON.stringify({ p: '/today', pad: 'x'.repeat(3000) }) })
  assert.deepEqual([dnt, gpc, bot, none, admin, mentor, notJson, big].map(r => r.status), Array(8).fill(204))
  assert.deepEqual([dnt, gpc, bot, none, admin, mentor, notJson, big].map(r => r.headers.get('x-visits')), ['private', 'private', 'bot', 'bot', 'skip', 'skip', 'bad', 'bad'])
  assert.deepEqual(table, [])
  assert.equal(backend.calls.length, 0, 'nothing is even sent to the database')
})

test('only a POST is answered, and the counter can be switched off or left unset without a visitor ever seeing a problem', async () => {
  boot()
  const get = await count(null, { method: 'GET' })
  assert.equal(get.status, 405)
  assert.equal(get.headers.get('allow'), 'POST')
  boot({ env: { VISITS: 'off' } })
  assert.equal((await count({ p: '/today' })).headers.get('x-visits'), 'off')
  assert.equal(backend.calls.length, 0)
  boot({ env: { SUPABASE_SERVICE_ROLE_KEY: undefined } })
  const unset = await count({ p: '/today', e: true })
  assert.deepEqual([unset.status, unset.headers.get('x-visits')], [204, 'not-set-up'])
  boot({ visits: null })      // the table and function were never created: the database answers "not found"
  const missing = await count({ p: '/today', e: true })
  assert.deepEqual([missing.status, missing.headers.get('x-visits')], [204, 'not-set-up'])
})

test('a made-up link label cannot grow the table without limit', async () => {
  boot()
  for (let n = 0; n < 65; n++) await count({ p: '/', e: true, t: `tag${n}` })
  const tags = rowsOf('tag')
  assert.equal(tags.length, 61, '60 different labels, and the rest under "other"')
  assert.deepEqual(tags.find(t => t[0] === 'other'), ['other', 5, 5])
})

test('only the server may call the counting function', async () => {
  boot()
  const attempt = await backend.fetch(`${URL_BASE}/rest/v1/rpc/count_visit`, { method: 'POST', headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_day: '2026-12-28', p_pairs: [['all', 'all']], p_load: true }) })
  assert.equal(attempt.status, 401)
  assert.deepEqual(table, [])
  const read = await backend.fetch(`${URL_BASE}/rest/v1/site_visits?select=*`, { headers: { apikey: ANON, Authorization: `Bearer ${ANON}` } })
  assert.equal(read.status, 401, 'nor read the table')
})

// ── what the owner sees ──────────────────────────────────────────────────────

const row = (day, dim, value, views, loads = views) => ({ day, dim, value, views, loads })
const days = lastDays(NOW, VISIT_WINDOW)
const today = days.at(-1), yesterday = days.at(-2), longAgo = days[0]

test('the numbers are summed for the days asked for, with the lists biggest first and old rows left out', () => {
  const rows = [
    row(today, 'all', 'all', 30, 12), row(yesterday, 'all', 'all', 20, 8), row(longAgo, 'all', 'all', 9, 4), row('2020-01-01', 'all', 'all', 999, 999),
    row(today, 'page', '/today', 14, 0), row(today, 'page', '/learn', 9, 0), row(longAgo, 'page', '/learn', 9, 0), row(yesterday, 'page', '/', 6, 5),
    row(today, 'from', 'Google', 7, 7), row(yesterday, 'from', 'Facebook', 3, 3), row(longAgo, 'from', 'Facebook', 4, 4),
    row(today, 'country', 'NG', 10, 10), row(today, 'country', 'GB', 2, 2),
    row(today, 'bogus', 'x', 5, 5), row(today, 'page', '', 5, 5), { day: 7, dim: 'all' }, null,
  ]
  const month = buildVisits(rows, { now: NOW, range: 30 })
  assert.equal(month.days.length, 30)
  assert.deepEqual([month.today.views, month.today.loads, month.yesterday.views, month.yesterday.loads], [30, 12, 20, 8])
  assert.deepEqual(month.week, { views: 50, loads: 20 })
  assert.deepEqual(month.month, { views: 59, loads: 24 })
  assert.equal(month.first, longAgo)
  assert.deepEqual(month.tops.page.map(p => [p.value, p.views]), [['/learn', 18], ['/today', 14], ['/', 6]])
  assert.deepEqual(month.tops.from.map(p => [p.value, p.loads]), [['Facebook', 7], ['Google', 7]], 'a tie is listed by name')
  assert.deepEqual(month.tops.country.map(c => c.value), ['NG', 'GB'])
  const week = buildVisits(rows, { now: NOW, range: 7 })
  assert.equal(week.days.length, 7)
  assert.deepEqual(week.tops.from.map(p => [p.value, p.loads]), [['Google', 7], ['Facebook', 3]], 'the lists follow the days asked for')
  assert.deepEqual(week.month, month.month, 'the totals do not change with the range')
  assert.deepEqual(buildVisits([], { now: NOW }).month, { views: 0, loads: 0 })
  assert.deepEqual(buildVisits(null, { now: NOW }).tops.page, [])
})

const call = (action, extra = {}, token = 'tok-owner') => admin(new Request('https://app.test/api/admin', {
  method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ action, tz: 0, ...extra }),
}))

test('the owner and a mentor who is only looking can read the visit counts; a student cannot', async () => {
  boot()
  await count({ p: '/today', e: true, d: 'phone', s: true }, { cf: { country: 'NG' } })
  const owner = await (await call('visits')).json()
  assert.deepEqual([owner.ok, owner.ready, owner.missing, owner.enabled, owner.range], [true, true, false, true, 30])
  assert.deepEqual(owner.today, { day: visitDay(), views: 1, loads: 1 })
  assert.deepEqual(owner.tops.country, [{ value: 'NG', views: 1, loads: 1 }])
  boot({ env: { ADMIN_EMAILS: undefined } })
  await count({ p: '/today', e: true })
  assert.equal((await call('visits', {}, 'tok-coach')).status, 200)
  assert.equal((await call('visits', {}, 'tok-student')).status, 403)
  const week = await (await call('visits', { range: 7 }, 'tok-coach')).json()
  assert.equal(week.days.length, 7)
})

test('without the table the screen is told so, and the counter being off is reported', async () => {
  boot({ visits: null })
  const missing = await (await call('visits')).json()
  assert.deepEqual([missing.ok, missing.ready, missing.missing], [true, false, true])
  boot({ env: { VISITS: 'off' } })
  assert.equal((await (await call('visits')).json()).enabled, false)
  const system = await (await call('system')).json()
  assert.deepEqual(system.visits, { enabled: false })
  assert.equal(system.database.tables.visits, 'ok')
  boot({ visits: null })
  assert.equal((await (await call('system')).json()).database.tables.visits, 'missing')
})

// ── the screen ───────────────────────────────────────────────────────────────

const page = (props) => renderPage('src/components/Admin/Visits.jsx', { env: { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon-key' }, named: 'VisitsBody', props })
const full = (over = {}) => ({
  ok: true, ready: true, missing: false, enabled: true, truncated: false, ...buildVisits([
    row(today, 'all', 'all', 30, 12), row(yesterday, 'all', 'all', 20, 8),
    row(today, 'page', '/', 10, 6), row(today, 'page', '/learn', 12, 0), row(today, 'page', '/practice/reading', 5, 0), row(today, 'page', 'other', 3, 0), row(today, 'page', '/privacy', 2, 0), row(today, 'page', '/cookies', 1, 0),
    row(today, 'from', 'Google', 5, 5), row(today, 'from', 'Direct', 7, 7), row(today, 'tag', 'fb-post-3', 2, 2),
    row(today, 'country', 'NG', 9, 9), row(today, 'country', 'unknown', 3, 3), row(today, 'device', 'phone', 10, 10), row(today, 'device', 'computer', 2, 2),
    row(today, 'who', 'signed in', 4, 4), row(today, 'who', 'visitor', 8, 8), row(today, 'app', 'app', 3, 3), row(today, 'app', 'browser', 9, 9),
  ], { now: Date.now(), range: 30 }), ...over,
})

test('the Visits screen shows the totals, the charts and every breakdown in plain words, with what the numbers mean', async () => {
  const html = await page({ d: full() })
  const t = visibleText(html)
  for (const s of ['Visits today so far', '12', '30 pages opened', 'Visits yesterday', 'Visits, last 30 days', 'Visits each day', 'Pages opened each day', 'Most opened pages', 'Home page', 'Learn', 'Reading practice', 'Other pages',
    'Privacy', 'Where visits came from', 'Google', 'Direct', 'Links you labelled', 'fb-post-3', 'Countries', 'Nigeria', 'Not known', 'Phone or computer', 'Phone', 'Computer', 'Signed in or not', 'Not signed in',
    'App or browser', 'Installed app', 'In a browser', 'What these numbers mean', 'not different people', 'Do Not Track', 'midnight UTC']) assert.ok(t.includes(s), s)
  assert.match(html, /role="img" aria-label="Visits each day, last 30 days/, 'a screen reader gets the numbers of the chart')
  assert.ok(!t.includes('not turned on'))
  assert.ok(!t.includes('/privacy') && !t.includes('/cookies'), 'public pages are shown by their titles, not their addresses')
})

test('before anything is counted the screen says what to do, and without the table it shows the one-time setup', async () => {
  const none = visibleText(await page({ d: full({ ...buildVisits([], { now: Date.now() }) }) }))
  assert.ok(none.includes('Nothing counted yet'))
  assert.ok(none.includes('Do Not Track'))
  const html = await page({ d: { ok: true, ready: false, missing: true, enabled: true } })
  const missing = visibleText(html)
  assert.ok(missing.includes('The visit counter is not turned on yet'))
  assert.ok(missing.includes('Turn on the visit counter (one step, once)'))
  assert.ok(html.includes('create table if not exists public.site_visits'))
  assert.ok(html.includes('create or replace function public.count_visit'))
  const off = visibleText(await page({ d: full({ enabled: false }) }))
  assert.ok(off.includes('The counter is switched off'))
})

// ── the promises ─────────────────────────────────────────────────────────────

test('the code that counts uses no cookie and nothing on the device, and the pages say what is counted', () => {
  const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
  for (const file of ['api/visit.js', 'src/lib/visitRules.js', 'src/lib/useVisitCounter.js', 'src/lib/visitStats.js']) {
    const text = read(file).replace(/\/\/.*$/gm, '')
    assert.ok(!/localStorage|sessionStorage|document\.cookie|set-cookie|indexedDB/i.test(text), `${file} must not store anything on the device`)
  }
  const privacy = read('src/components/game/Privacy.jsx'), cookies = read('src/components/trust/Cookies.jsx')
  assert.ok(privacy.includes('We set no cookies of our own'))
  assert.ok(privacy.includes('Counting visits'), 'the privacy page has a section on it')
  assert.ok(privacy.includes('Do Not Track'))
  assert.ok(cookies.includes('does not set cookies of its own'))
  assert.ok(/counts visits/i.test(cookies), 'the Cookies page mentions the count')
})
