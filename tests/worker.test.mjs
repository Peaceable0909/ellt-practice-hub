// The Cloudflare Worker's routing and daily job (worker/router.js). Plain Node, no Cloudflare needed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { MORNING_HOUR, handle, runScheduled } from '../worker/router.js'
import { SCHEDULE } from '../src/lib/adminSchedule.js'
import { APP_PATHS } from '../src/lib/seo.js'
import worker from '../worker/index.js'

const ASSET_BODY = '<!doctype html><title>app</title>'
function makeEnv() {
  const seen = []
  return { seen, ASSETS: { fetch: async req => { seen.push(new URL(req.url).pathname); return new Response(ASSET_BODY, { headers: { 'Content-Type': 'text/html' } }) } } }
}
const req = (path, init) => new Request(`https://example.test${path}`, init)

// Run a test with some process.env values and a fake fetch, then put everything back.
async function withEnv(vars, fetchImpl, fn) {
  const before = {}
  for (const k of Object.keys(vars)) { before[k] = process.env[k]; if (vars[k] === undefined) delete process.env[k]; else process.env[k] = vars[k] }
  const realFetch = globalThis.fetch
  globalThis.fetch = fetchImpl || (async () => { throw new Error('unexpected outgoing call') })
  try { return await fn() } finally {
    globalThis.fetch = realFetch
    for (const k of Object.keys(vars)) { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k] }
  }
}
const quiet = () => { const lines = []; return { lines, log: (...a) => lines.push(a.join(' ')) } }

// ── routing ──────────────────────────────────────────────────────────────────

test('API routes reach their handler and never touch the static files', async () => {
  const env = makeEnv()
  const res = await handle(req('/api/mentor'), env)          // the mentor API only answers POST
  assert.equal(res.status, 405)
  assert.equal((await res.json()).error, 'method_not_allowed')
  assert.equal((await handle(req('/api/feedback'), env)).status, 405)
  assert.deepEqual(env.seen, [])
})

test('a trailing slash still reaches the handler', async () => {
  const env = makeEnv()
  assert.equal((await handle(req('/api/mentor/'), env)).status, 405)
  assert.deepEqual(env.seen, [])
})

test('unknown API paths are a JSON 404, including names that exist on every object', async () => {
  const env = makeEnv()
  for (const p of ['/api/nope', '/api/', '/api/__proto__', '/api/constructor', '/api/toString', '/api/mentor/extra']) {
    const res = await handle(req(p), env)
    assert.equal(res.status, 404, p)
    assert.equal((await res.json()).error, 'not_found', p)
    assert.equal(res.headers.get('cache-control'), 'no-store')
  }
  assert.deepEqual(env.seen, [])
})

// A stand-in for the built site's static files: only what is listed exists (the real build has a file for each public page, app.html and 404.html)
function siteEnv(extra = {}) {
  const files = { '/': 'HOME', '/privacy': 'PRIVACY', '/about': 'ABOUT', '/app': 'APP SHELL', '/404': 'NOT FOUND PAGE', '/assets/app.js': 'JS', '/audio/a.mp3': 'MP3', ...extra }
  const seen = []
  return {
    seen,
    ASSETS: {
      fetch: async request => {
        const path = new URL(request.url).pathname
        seen.push(`${request.method} ${path}`)
        if (!(path in files) || files[path] === null) return new Response('Not found', { status: 404 })
        if (request.headers.get('if-none-match') === '"v1"') return new Response(null, { status: 304 })
        return new Response(request.method === 'HEAD' ? null : files[path], { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', ETag: '"v1"' } })
      },
    },
  }
}

test('a file that exists is served as it is, and the Worker adds nothing', async () => {
  const env = siteEnv()
  for (const [p, body] of [['/', 'HOME'], ['/privacy', 'PRIVACY'], ['/about', 'ABOUT'], ['/assets/app.js', 'JS'], ['/audio/a.mp3', 'MP3']]) {
    const res = await handle(req(p), env)
    assert.equal(res.status, 200, p)
    assert.equal(await res.text(), body)
    assert.equal(res.headers.get('x-robots-tag'), null, `${p} is a public file: it must never be marked noindex`)
  }
})

test('the signed-in app\'s addresses get the app shell, marked noindex, with the status 200', async () => {
  const env = siteEnv()
  const paths = [...APP_PATHS, '/today/', '/today/plan/edit', '/learn/lesson/f1-l1', '/learn/unlock?x=1', '/det/speaking', '/practice/reading/r1', '/mentor/students']
  for (const p of paths) {
    const res = await handle(req(p), env)
    assert.equal(res.status, 200, p)
    assert.equal(await res.text(), 'APP SHELL', p)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow', p)
    assert.equal(res.headers.get('etag'), null, 'the shell is sent under another address, so it must not carry that file\'s validator')
  }
})

test('any other address is a real 404 with the not-found page, marked noindex', async () => {
  const env = siteEnv()
  for (const p of ['/nope', '/todays', '/detail', '/wp-login.php', '/assets/missing.js', '/privacy.php', '/a/b/c', '/NOPE', '/home', '/login']) {
    const res = await handle(req(p), env)
    assert.equal(res.status, 404, p)
    assert.equal(await res.text(), 'NOT FOUND PAGE', p)
    assert.equal(res.headers.get('x-robots-tag'), 'noindex, nofollow', p)
    assert.equal(res.headers.get('cache-control'), 'no-cache', p)
    assert.equal(res.headers.get('etag'), null)
  }
})

test('a browser that already holds the page cannot turn the shell or the 404 into an empty answer', async () => {
  const env = siteEnv()
  const held = { headers: { 'If-None-Match': '"v1"', 'If-Modified-Since': 'Sat, 19 Dec 2026 00:00:00 GMT', Range: 'bytes=0-9' } }
  const shell = await handle(req('/today', held), env)
  assert.equal(shell.status, 200); assert.equal(await shell.text(), 'APP SHELL')
  const gone = await handle(req('/nope', held), env)
  assert.equal(gone.status, 404); assert.equal(await gone.text(), 'NOT FOUND PAGE')
  assert.equal((await handle(req('/privacy', held), env)).status, 304, 'a real file still answers "not modified"')
})

test('capital letters on a public or app address send the visitor to the right one', async () => {
  const env = siteEnv()
  for (const [from, to] of [['/Privacy', '/privacy'], ['/ABOUT', '/about'], ['/TODAY?x=1', '/today?x=1'], ['/Learn/Lesson/F1-L1', '/learn/lesson/f1-l1']]) {
    const res = await handle(req(from), env)
    assert.equal(res.status, 301, from)
    assert.equal(res.headers.get('location'), to)
  }
  assert.equal((await handle(req('/NOPE'), env)).status, 404, 'no such page in any case')
})

test('only reading is answered for addresses that are not files', async () => {
  const env = siteEnv()
  const post = await handle(req('/nope', { method: 'POST', body: 'x' }), env)
  assert.equal(post.status, 405)
  assert.equal(post.headers.get('allow'), 'GET, HEAD')
  const head = await handle(req('/nope', { method: 'HEAD' }), env)
  assert.equal(head.status, 404)
  assert.equal(await head.text(), '')
  assert.equal(head.headers.get('x-robots-tag'), 'noindex, nofollow')
  const headShell = await handle(req('/today', { method: 'HEAD' }), env)
  assert.equal(headShell.status, 200)
})

test('if the build lacks the shell or the 404 page, the answer is still honest', async () => {
  const noShell = siteEnv({ '/app': null })
  const res = await handle(req('/today'), noShell)
  assert.equal(res.status, 404, 'never the home page with a 200 for a page of the app')
  assert.equal(await res.text(), 'NOT FOUND PAGE')
  const nothing = siteEnv({ '/app': null, '/404': null })
  const plain = await handle(req('/today'), nothing)
  assert.equal(plain.status, 404)
  assert.equal(await plain.text(), 'Not found')
  assert.equal(plain.headers.get('x-robots-tag'), 'noindex, nofollow')
})

test('a handler that throws gives a plain JSON 500 with no details', async () => {
  const env = makeEnv()
  const bad = { url: 'https://example.test/api/mentor', get method() { throw new Error('secret internal detail') } }
  const res = await handle(bad, env)
  assert.equal(res.status, 500)
  const text = await res.text()
  assert.equal(JSON.parse(text).error, 'server_error')
  assert.ok(!/secret internal detail/.test(text))
})

test('the Worker exports a fetch and a scheduled handler, and scheduled waits for the job', async () => {
  assert.equal(typeof worker.fetch, 'function')
  assert.equal(typeof worker.scheduled, 'function')
  assert.equal((await worker.fetch(req('/api/mentor'), makeEnv())).status, 405)
  const waits = []
  worker.scheduled({}, { CRON_ENABLED: 'false' }, { waitUntil: p => waits.push(p) })
  assert.equal(waits.length, 1)
  await waits[0]
})

test('the Worker hands the schedule event to the job, so the job knows which tick it is', async () => {
  const calls = []
  const waits = []
  const vars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-the-test-0123' }
  await withEnv(vars, async url => { calls.push(String(url)); return new Response('boom', { status: 404 }) }, async () => {
    worker.scheduled({ scheduledTime: Date.UTC(2026, 11, 28, 12, 30) }, { CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret' }, { waitUntil: p => waits.push(p) })
    await waits[0]
  })
  assert.ok(calls.some(u => u.includes('/rest/v1/admin_scheduled?')), 'a midday tick looks for emails written ahead of time')
  assert.ok(!calls.some(u => u.includes('email_reminders')), 'and does not send the daily reminders')
})

// ── the daily reminder job ───────────────────────────────────────────────────

test('the daily job does nothing, and calls nothing, until CRON_ENABLED is "true"', async () => {
  const out = quiet()
  for (const v of [undefined, '', 'false', '0', 'yes']) {
    const res = await withEnv({}, null, () => runScheduled({ CRON_ENABLED: v, CRON_SECRET: 's' }, out))
    assert.equal(res, null, String(v))
  }
  assert.match(out.lines[0], /off/i)
})

test('when switched on it runs the reminder handler, then the come-back job, each with the secret from the environment', async () => {
  const calls = []
  const vars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-the-test-0123', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
  const out = quiet()
  const res = await withEnv(vars, async url => { calls.push(String(url)); return new Response('[]', { headers: { 'Content-Type': 'application/json' } }) },
    () => runScheduled({ CRON_ENABLED: 'TRUE', CRON_SECRET: 'cron-secret' }, out))
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(res.body), { sent: 0, reason: 'no active schedules' })
  assert.deepEqual([res.lifecycle.status, JSON.parse(res.lifecycle.body)], [200, { sent: 0, reason: 'nobody is due today' }])
  assert.ok(calls.some(u => u.startsWith('https://db.test/rest/v1/student_schedules?email_reminders=eq.true')), 'the reminder job read the reminder schedules')
  assert.ok(calls.some(u => u.startsWith('https://db.test/auth/v1/admin/users')), 'the come-back job read the accounts')
  assert.match(out.lines.join('\n'), /Daily reminders: 200/)
  assert.match(out.lines.at(-1), /Come-back and weekly emails: 200/)
  assert.ok(calls.findIndex(u => u.includes('email_reminders=eq.true')) < calls.findIndex(u => u.includes('/auth/v1/admin/users')), 'reminders go first, so they always get the day\'s email allowance first')
})

test('one of the two daily jobs failing does not stop the other', async () => {
  const vars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-the-test-0123', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
  const ok = () => new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  const noReminders = await withEnv(vars, async url => (String(url).includes('email_reminders=eq.true') ? new Response('boom', { status: 500 }) : ok()),
    () => runScheduled({ CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret' }, quiet()))
  assert.equal(noReminders.status, 500)
  assert.equal(noReminders.lifecycle.status, 200, 'the come-back job still ran')
  const noLifecycle = await withEnv(vars, async url => (String(url).includes('/auth/v1/admin/users') ? new Response('boom', { status: 500 }) : ok()),
    () => runScheduled({ CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret' }, quiet()))
  assert.equal(noLifecycle.status, 200, 'the reminders already went')
  assert.equal(noLifecycle.lifecycle.status, 500)
})

test('LIFECYCLE_EMAILS=off leaves the reminders alone and stops the come-back job before it reads anything', async () => {
  const calls = []
  const vars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-the-test-0123', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas', LIFECYCLE_EMAILS: 'off' }
  const res = await withEnv(vars, async url => { calls.push(String(url)); return new Response('[]', { headers: { 'Content-Type': 'application/json' } }) },
    () => runScheduled({ CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret' }, quiet()))
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(res.lifecycle.body), { sent: 0, reason: 'switched off' })
  assert.ok(!calls.some(u => u.includes('/auth/v1/admin/users')))
})

test('a missing or wrong secret stops the daily job before anything is sent', async () => {
  const vars = { CRON_SECRET: 'right', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
  const wrong = await withEnv(vars, null, () => runScheduled({ CRON_ENABLED: 'true', CRON_SECRET: 'wrong' }, quiet()))
  assert.equal(wrong.status, 401)
  const missing = await withEnv({ ...vars, CRON_SECRET: undefined }, null, () => runScheduled({ CRON_ENABLED: 'true' }, quiet()))
  assert.equal(missing.status, 500)
})

// ── the ten-minute schedule: which tick does what ────────────────────────────

const at = (h, m = 0) => ({ scheduledTime: Date.UTC(2026, 11, 28, h, m) })
const jobVars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'service-key-for-the-test-0123', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
const on = { CRON_ENABLED: 'true', CRON_SECRET: 'cron-secret' }

test('only the 06:00 tick sends the daily emails; a call with no tick (a test, a manual run) means the daily emails', async () => {
  const calls = []
  const fetchImpl = async url => { calls.push(String(url)); return new Response('[]', { headers: { 'Content-Type': 'application/json' } }) }
  const six = await withEnv(jobVars, fetchImpl, () => runScheduled(on, quiet(), at(MORNING_HOUR, 0)))
  assert.equal(six.job, undefined)
  assert.ok(six.lifecycle, 'reminders and come-back notes both ran')
  assert.ok(calls.some(u => u.includes('email_reminders=eq.true')))
  calls.length = 0
  const none = await withEnv(jobVars, fetchImpl, () => runScheduled(on, quiet()))
  assert.ok(none.lifecycle, 'no event: the daily emails')
  const sixTen = await withEnv(jobVars, async url => { calls.push(String(url)); return new Response('boom', { status: 404 }) }, () => runScheduled(on, quiet(), at(MORNING_HOUR, 10)))
  assert.equal(sixTen.job, 'send', '06:10 is an ordinary tick')
  assert.equal(sixTen.lifecycle, undefined)
})

test('the 05:00 tick sends the morning summary and nothing else', async () => {
  const calls = []
  const out = quiet()
  const res = await withEnv({ ...jobVars, ADMIN_EMAILS: undefined }, async url => { calls.push(String(url)); return new Response('[]') }, () => runScheduled(on, out, at(SCHEDULE.digestHour, 0)))
  assert.equal(res.job, 'digest')
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(res.body), { sent: 0, reason: 'ADMIN_EMAILS is not set' })
  assert.deepEqual(calls, [], 'nothing was read: nobody could receive it')
  assert.match(out.lines.join('\n'), /Morning summary: 200/)
})

test('every other tick looks for an email whose time has come, quietly, and does nothing when the table is not there', async () => {
  for (const [h, m] of [[0, 0], [5, 10], [7, 0], [12, 30], [23, 50]]) {
    const calls = []
    const res = await withEnv(jobVars, async url => { calls.push(String(url)); return new Response('not found', { status: 404 }) }, () => runScheduled(on, quiet(), at(h, m)))
    assert.equal(res.job, 'send', `${h}:${m}`)
    assert.equal(res.status, 200)
    assert.match(JSON.parse(res.body).reason, /admin_scheduled table has not been created/)
    assert.equal(calls.length, 1, 'one small question to the database, nothing else')
  }
})

test('while CRON_ENABLED is off, every tick does nothing, and only the daily one says so (no log line every ten minutes)', async () => {
  for (const [h, m] of [[3, 20], [5, 0], [12, 30]]) {
    const out = quiet()
    assert.equal(await withEnv({}, null, () => runScheduled({ CRON_ENABLED: 'false', CRON_SECRET: 's' }, out, at(h, m))), null)
    assert.deepEqual(out.lines, [], `${h}:${m}`)
  }
  const daily = quiet()
  assert.equal(await withEnv({}, null, () => runScheduled({ CRON_ENABLED: 'false', CRON_SECRET: 's' }, daily, at(MORNING_HOUR, 0))), null)
  assert.match(daily.lines[0], /off/i)
})

test('a failing timed job answers with an error and never throws', async () => {
  const res = await withEnv(jobVars, async () => { throw new Error('network down') }, () => runScheduled(on, quiet(), at(12, 30)))
  assert.equal(res.job, 'send')
  assert.equal(res.status, 500)
})

// ── guards against drifting out of step with Vercel and the dashboard ────────

test('every file in api/ has a route in the Worker (so Cloudflare does not 404 it)', async () => {
  const files = readdirSync(new URL('../api/', import.meta.url)).filter(f => f.endsWith('.js'))
  assert.ok(files.length >= 3)
  for (const f of files) {
    const res = await handle(req('/api/' + f.replace(/\.js$/, '')), makeEnv())
    const body = await res.text().then(t => { try { return JSON.parse(t) } catch { return {} } })
    assert.notEqual(body.error, 'not_found', `api/${f} is missing from the route table in worker/router.js`)
  }
})

test('wrangler.jsonc keeps the settings the Worker depends on', () => {
  const text = readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, '')
  const cfg = JSON.parse(text)
  assert.ok(existsSync(new URL('../' + cfg.main, import.meta.url)), 'main points at a real file')
  assert.ok(cfg.compatibility_flags.includes('nodejs_compat'), 'the API code reads process.env')
  assert.ok(cfg.compatibility_date >= '2025-04-01', 'process.env is filled from the Worker settings from this date')
  assert.equal(cfg.assets.directory, './dist')
  assert.equal(cfg.assets.not_found_handling, 'none', 'an address that is not a file must reach the Worker, which answers the app\'s addresses with the shell and the rest with a real 404')
  assert.deepEqual(cfg.assets.run_worker_first, ['/api/*', '/library', '/library/*', '/sitemap.xml'], 'the API, and the pages that are drawn from the database for each visit')
  assert.equal(cfg.assets.binding, 'ASSETS')
  assert.equal(cfg.keep_vars, true, 'settings added in the dashboard must survive a deploy')
  assert.ok(!('vars' in cfg), 'variables and secrets live in the dashboard, never in the repo')
  assert.match(cfg.triggers.crons[0], /^\S+ \S+ \S+ \S+ \S+$/)
})

test('the Worker has one schedule, every ten minutes, and the daily emails still go at the hour Vercel sends the reminders', () => {
  const cfg = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''))
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.deepEqual(cfg.triggers.crons, [`*/${SCHEDULE.tickMinutes} * * * *`], 'one schedule on Cloudflare (the free plan allows a handful): each tick does one small job')
  assert.equal(SCHEDULE.tickMinutes, 10)
  const reminder = vercel.crons.find(c => c.path === '/api/send-reminder').schedule.split(' ')
  assert.deepEqual([reminder[0], Number(reminder[1])], ['0', MORNING_HOUR], 'the daily emails go at the same time on both hosts')
  assert.ok(SCHEDULE.digestHour < MORNING_HOUR, 'the morning summary comes before the daily emails, and the two never share a tick')
})

test('Vercel runs the come-back job in a later hour than the reminders, so the reminders get the day\'s email allowance first', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  const hour = path => Number(vercel.crons.find(c => c.path === path).schedule.split(' ')[1])
  assert.ok(hour('/api/send-lifecycle') > hour('/api/send-reminder'), 'Vercel\'s free plan runs a job at any time within its hour')
  for (const c of vercel.crons) assert.ok(existsSync(new URL(`..${c.path}.js`, import.meta.url)), `${c.path} is a real function`)
})

test('vercel.json and _headers agree with the Worker about the app\'s addresses and about noindex', () => {
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.equal(vercel.cleanUrls, true, 'about.html is served at /about')
  const shell = vercel.rewrites.find(r => r.destination === '/app.html')
  assert.ok(shell, 'the signed-in app\'s addresses open app.html')
  const names = shell.source.match(/^\/\(([a-z|]+)\)\(\/\.\*\)\?$/)?.[1].split('|')
  assert.deepEqual(names, APP_PATHS.map(p => p.slice(1)), 'vercel.json lists the same app addresses as src/lib/seo.js')
  assert.ok(!vercel.rewrites.some(r => /\/index\.html$/.test(r.destination)), 'no address may fall back to the home page')
  assert.ok(vercel.headers.some(h => h.has?.[0]?.type === 'host' && /vercel/.test(h.has[0].value) && h.headers.some(x => x.key === 'X-Robots-Tag' && /noindex/.test(x.value))), 'the *.vercel.app copy of the site is not listed by search engines')
  const headers = readFileSync(new URL('../public/_headers', import.meta.url), 'utf8')
  for (const path of ['/app', '/404']) assert.match(headers, new RegExp(`^${path}\\n  X-Robots-Tag: noindex, nofollow$`, 'm'), `${path} is marked noindex in _headers`)
})
