// Request routing and the daily reminder job for the Cloudflare Worker. Kept free of Cloudflare-only
// imports so it can be tested with plain Node (tests/worker.test.mjs).
//
// The API handlers are the same modules Vercel runs from /api, so there is one copy of the server code.
import feedback from '../api/feedback.js'
import mentor from '../api/mentor.js'
import sendReminder from '../api/send-reminder.js'
import unlock from '../api/unlock.js'
import unlockWebhook from '../api/unlock-webhook.js'

const ROUTES = {
  '/api/feedback': feedback,
  '/api/mentor': mentor,
  '/api/send-reminder': sendReminder,
  '/api/unlock': unlock,
  '/api/unlock-webhook': unlockWebhook,
}

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})

/** Answers one request. Anything that is not an API route falls through to the static files. */
export async function handle(request, env) {
  const path = new URL(request.url).pathname.replace(/\/+$/, '') || '/'
  const route = Object.hasOwn(ROUTES, path) ? ROUTES[path] : null
  if (route) {
    try { return await route(request) }
    catch { return json(500, { ok: false, error: 'server_error', message: 'Something went wrong on the server.' }) }
  }
  if (path === '/api' || path.startsWith('/api/')) return json(404, { ok: false, error: 'not_found', message: 'Not found.' })
  return env.ASSETS.fetch(request)
}

/**
 * The daily reminder email job (what the Vercel cron does at 06:00 UTC). It is switched off until
 * CRON_ENABLED is "true", so connecting this Worker while Vercel still runs the same job cannot
 * send every student two emails.
 */
export async function runScheduled(env, log = console) {
  if (String(env.CRON_ENABLED || '').trim().toLowerCase() !== 'true') {
    log.log('Daily reminders are off. Set CRON_ENABLED to true to switch them on.')
    return null
  }
  const request = new Request('https://cron.invalid/api/send-reminder', {
    headers: { authorization: `Bearer ${env.CRON_SECRET || ''}` },
  })
  const res = await sendReminder(request)
  const body = await res.text()
  log.log('Daily reminders:', res.status, body)
  return { status: res.status, body }
}
