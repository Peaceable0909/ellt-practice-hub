// The Cloudflare Worker's routing and daily job (worker/router.js). Plain Node, no Cloudflare needed.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, existsSync } from 'node:fs'
import { handle, runScheduled } from '../worker/router.js'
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

test('everything else is served from the static files', async () => {
  const env = makeEnv()
  for (const p of ['/', '/mentor', '/today', '/assets/app.js', '/apix', '/audio/a.mp3']) {
    const res = await handle(req(p), env)
    assert.equal(res.status, 200, p)
    assert.equal(await res.text(), ASSET_BODY)
  }
  assert.deepEqual(env.seen, ['/', '/mentor', '/today', '/assets/app.js', '/apix', '/audio/a.mp3'])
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

// ── the daily reminder job ───────────────────────────────────────────────────

test('the daily job does nothing, and calls nothing, until CRON_ENABLED is "true"', async () => {
  const out = quiet()
  for (const v of [undefined, '', 'false', '0', 'yes']) {
    const res = await withEnv({}, null, () => runScheduled({ CRON_ENABLED: v, CRON_SECRET: 's' }, out))
    assert.equal(res, null, String(v))
  }
  assert.match(out.lines[0], /off/i)
})

test('when switched on it runs the reminder handler with the secret from the environment', async () => {
  const calls = []
  const vars = { CRON_SECRET: 'cron-secret', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
  const out = quiet()
  const res = await withEnv(vars, async url => { calls.push(String(url)); return new Response('[]', { headers: { 'Content-Type': 'application/json' } }) },
    () => runScheduled({ CRON_ENABLED: 'TRUE', CRON_SECRET: 'cron-secret' }, out))
  assert.equal(res.status, 200)
  assert.deepEqual(JSON.parse(res.body), { sent: 0, reason: 'no active schedules' })
  assert.ok(calls.some(u => u.startsWith('https://db.test/rest/v1/student_schedules')))
  assert.match(out.lines.at(-1), /Daily reminders: 200/)
})

test('a missing or wrong secret stops the daily job before anything is sent', async () => {
  const vars = { CRON_SECRET: 'right', VITE_SUPABASE_URL: 'https://db.test', SUPABASE_SERVICE_ROLE_KEY: 'svc', APPS_SCRIPT_URL: 'https://script.test/exec', APPS_SCRIPT_SECRET: 'gas' }
  const wrong = await withEnv(vars, null, () => runScheduled({ CRON_ENABLED: 'true', CRON_SECRET: 'wrong' }, quiet()))
  assert.equal(wrong.status, 401)
  const missing = await withEnv({ ...vars, CRON_SECRET: undefined }, null, () => runScheduled({ CRON_ENABLED: 'true' }, quiet()))
  assert.equal(missing.status, 500)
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
  assert.equal(cfg.assets.not_found_handling, 'single-page-application')
  assert.deepEqual(cfg.assets.run_worker_first, ['/api/*'])
  assert.equal(cfg.assets.binding, 'ASSETS')
  assert.equal(cfg.keep_vars, true, 'settings added in the dashboard must survive a deploy')
  assert.ok(!('vars' in cfg), 'variables and secrets live in the dashboard, never in the repo')
  assert.match(cfg.triggers.crons[0], /^\S+ \S+ \S+ \S+ \S+$/)
})

test('the daily schedule in wrangler.jsonc matches the one in vercel.json', () => {
  const cfg = JSON.parse(readFileSync(new URL('../wrangler.jsonc', import.meta.url), 'utf8').replace(/^\s*\/\/.*$/gm, ''))
  const vercel = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'))
  assert.deepEqual(cfg.triggers.crons, vercel.crons.map(c => c.schedule))
})
