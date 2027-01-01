// Request routing and the daily reminder job for the Cloudflare Worker. Kept free of Cloudflare-only
// imports so it can be tested with plain Node (tests/worker.test.mjs).
//
// The API handlers are the same modules Vercel runs from /api, so there is one copy of the server code.
import account from '../api/account.js'
import admin from '../api/admin.js'
import adminJobs from '../api/admin-jobs.js'
import chat from '../api/chat.js'
import email from '../api/email.js'
import feedback from '../api/feedback.js'
import league from '../api/league.js'
import library from '../api/library.js'
import mentor from '../api/mentor.js'
import sendLifecycle from '../api/send-lifecycle.js'
import sendReminder from '../api/send-reminder.js'
import unlock from '../api/unlock.js'
import unlockWebhook from '../api/unlock-webhook.js'
import visit from '../api/visit.js'
import { handleLibrary, isLibraryAddress } from './library.js'
import { cleanPath, isAppPath, pageFor } from '../src/lib/seo.js'
import { withApiHeaders, withBaseHeaders } from '../src/lib/securityHeaders.js'
import { SCHEDULE } from '../src/lib/adminSchedule.js'

const ROUTES = {
  '/api/account': account,
  '/api/admin': admin,
  '/api/admin-jobs': adminJobs,
  '/api/chat': chat,
  '/api/email': email,
  '/api/feedback': feedback,
  '/api/league': league,
  '/api/library': library,
  '/api/mentor': mentor,
  '/api/send-lifecycle': sendLifecycle,
  '/api/send-reminder': sendReminder,
  '/api/unlock': unlock,
  '/api/unlock-webhook': unlockWebhook,
  '/api/visit': visit,
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})

const NOINDEX = 'noindex, nofollow'

/** The same address on the static files, without anything that could make the answer "not modified" or partial (we change the status ourselves). */
function innerRequest(request, pathname) {
  const headers = new Headers(request.headers)
  for (const h of ['if-none-match', 'if-modified-since', 'if-match', 'if-unmodified-since', 'if-range', 'range']) headers.delete(h)
  return new Request(new URL(pathname, request.url), { method: request.method, headers })
}

function answer(page, status) {
  const headers = new Headers(page.headers)
  headers.delete('etag')
  headers.delete('last-modified')
  headers.set('X-Robots-Tag', NOINDEX)
  if (status === 404) headers.set('Cache-Control', 'no-cache')
  return withBaseHeaders(new Response(page.body, { status, headers }))
}

/**
 * Everything that is not an API address. The built site (see scripts/prerender.mjs) has a file for each public page, so a real
 * file is served as it is. Anything else reaches this code, and is one of three things:
 *   - the signed-in app (/today, /learn/..., /det/..., see APP_PATHS in src/lib/seo.js): the empty app shell, with "noindex",
 *     because the app draws the page itself once it has started;
 *   - a public address typed in capitals (/Privacy): sent to the right one;
 *   - anything else: a real 404 with a page that helps, and "noindex". Search engines drop such addresses, and a broken link
 *     is no longer taken for a working page (the old setup answered every address with the app and the status 200).
 */
async function fromStaticFiles(request, env) {
  const first = await env.ASSETS.fetch(request)
  if (first.status !== 404) return first
  if (request.method !== 'GET' && request.method !== 'HEAD') return withBaseHeaders(new Response('Method not allowed', { status: 405, headers: { Allow: 'GET, HEAD' } }))

  const url = new URL(request.url)
  const lower = url.pathname.toLowerCase()
  if (lower !== url.pathname && (pageFor(lower) || isAppPath(lower))) {
    return withBaseHeaders(new Response(null, { status: 301, headers: { Location: `${lower}${url.search}`, 'Cache-Control': 'public, max-age=3600' } }))
  }
  if (isAppPath(cleanPath(url.pathname))) {
    const shell = await env.ASSETS.fetch(innerRequest(request, '/app'))
    if (shell.ok) return answer(shell, 200)
  }
  const missing = await env.ASSETS.fetch(innerRequest(request, '/404'))
  return answer(missing.ok ? missing : new Response('Not found', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } }), 404)
}

/** Answers one request. */
export async function handle(request, env) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/'
  const route = Object.hasOwn(ROUTES, path) ? ROUTES[path] : null
  // Every answer of the API carries the API's safety headers where the handler did not set its own (src/lib/securityHeaders.js)
  if (route) {
    try { return withApiHeaders(await route(request)) }
    catch { return withApiHeaders(json(500, { ok: false, error: 'server_error', message: 'Something went wrong on the server.' })) }
  }
  if (path === '/api' || path.startsWith('/api/')) return withApiHeaders(json(404, { ok: false, error: 'not_found', message: 'Not found.' }))
  // The Learning Library's pages and the sitemap come from the database (worker/library.js); it hands back anything that is a plain file or a 404
  if (isLibraryAddress(new URL(request.url).pathname)) {
    const page = await handleLibrary(request, env)
    if (page) return withBaseHeaders(page)
  }
  return fromStaticFiles(request, env)
}

/** The UTC hour of the daily reminders. The same as the reminder schedule in vercel.json (a test keeps them together). */
export const MORNING_HOUR = 6

/**
 * What the Worker's schedule runs. The schedule fires every ten minutes (wrangler.jsonc) and each tick does ONE thing, so no run is
 * heavier than the free plan allows (10 ms of work per run, see docs/CLOUDFLARE.md):
 *
 *   06:00 UTC   the daily emails: the plan reminders first, then the come-back notes and Monday summaries (api/send-lifecycle.js),
 *               which leave part of the day's email allowance unused. One failing never stops the other.
 *   05:00 UTC   the owner's morning summary (api/admin-jobs.js?job=digest), an hour earlier so it is waiting when the day starts.
 *   any other   the emails written ahead of time (api/admin-jobs.js?job=send): finds one whose time has come and sends its next
 *               25 people. Does nothing, quickly, when nothing is waiting.
 *
 * All of it is switched off until CRON_ENABLED is "true", so connecting this Worker while Vercel still runs the same jobs cannot
 * send every student two emails. `event` is what Cloudflare passes to scheduled(); without one (a test, a manual call) the daily emails run.
 * Resolves with the daily reminder job's { status, body } (as before) and the second job's answer as `lifecycle`; for the other ticks with { status, body, job }.
 */
export async function runScheduled(env, log = console, event = null) {
  const when = event && Number.isFinite(Number(event.scheduledTime)) ? new Date(Number(event.scheduledTime)) : null
  const onTheHour = when ? when.getUTCMinutes() === 0 : true
  const hour = when ? when.getUTCHours() : MORNING_HOUR
  const daily = onTheHour && hour === MORNING_HOUR
  if (String(env.CRON_ENABLED || '').trim().toLowerCase() !== 'true') {
    if (daily) log.log('Daily emails are off. Set CRON_ENABLED to true to switch them on.')   // once a day, not on every tick
    return null
  }
  const run = async (name, path, handler) => {
    try {
      const res = await handler(new Request(`https://cron.invalid${path}`, { headers: { authorization: `Bearer ${env.CRON_SECRET || ''}` } }))
      const body = await res.text()
      log.log(`${name}:`, res.status, body)
      return { status: res.status, body }
    } catch (err) {
      log.log(`${name}: failed`, String(err?.message || err))
      return { status: 500, body: JSON.stringify({ error: 'job_failed' }) }
    }
  }
  if (onTheHour && hour === SCHEDULE.digestHour) return { ...(await run('Morning summary', '/api/admin-jobs?job=digest', adminJobs)), job: 'digest' }
  if (!daily) return { ...(await run('Emails written ahead of time', '/api/admin-jobs?job=send', adminJobs)), job: 'send' }

  const reminders = await run('Daily reminders', '/api/send-reminder', sendReminder)
  const lifecycle = await run('Come-back and weekly emails', '/api/send-lifecycle', sendLifecycle)
  return { ...reminders, lifecycle }
}
