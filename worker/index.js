// Cloudflare Worker entry point. See docs/CLOUDFLARE.md.
//
// Cloudflare serves the built site (dist/) itself, with the single-page-app fallback, and only wakes this
// code for /api/* requests (run_worker_first in wrangler.jsonc) and for the schedule (every ten minutes: worker/router.js runScheduled).
import { handle, runScheduled } from './router.js'

export default {
  fetch: (request, env) => handle(request, env),
  scheduled: (event, env, ctx) => { ctx.waitUntil(runScheduled(env, console, event)) },
}
