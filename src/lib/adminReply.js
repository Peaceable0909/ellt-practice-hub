// What an answer from /api/admin means, in one place so a test can hold it (the browser file that calls the server cannot run in Node).

/**
 * `body` is the parsed JSON of the answer, or null when the server sent something else, such as the hosting company's own error page.
 * Always returns an object with `ok`; a failure always has a `message` that can be shown as it is.
 */
export function readAdminReply(status, body) {
  if (body && typeof body === 'object') return { ...body, status }
  if (status >= 500) {
    // Cloudflare's free plan stops a call that works for more than 10 milliseconds and shows its own page (error 1102), not JSON.
    return {
      ok: false, status, error: 'server_busy',
      message: 'The server ran out of time before it could answer. Try once more. If it keeps happening, the site has grown past what the free Cloudflare plan can add up: the $5 plan fixes it (docs/CLOUDFLARE.md, "What the free plan allows").',
    }
  }
  return { ok: false, status, error: 'bad_response', message: 'The server sent an unexpected reply.' }
}
