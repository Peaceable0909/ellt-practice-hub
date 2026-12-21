// Sends emails through the Apps Script web app (apps-script/Code.gs). Used by api/mentor.js and api/send-reminder.js.
//
// Messages travel in groups of up to 10 per request and 3 requests at a time, so a batch of 25 students
// is 3 outgoing calls instead of 25. That is faster, easier on Google's limits, and keeps a free
// Cloudflare Worker far below its cap of 50 outgoing calls per request.
//
// A copy of the script from before version 2 still works until you replace it: it is sent one message at a time.

export const GROUP = 10
export const PARALLEL = 3
const TIMEOUT_MS = 25000

/** What each problem means, in words a mentor can act on. */
export const PROBLEM_TEXT = {
  unauthorized: "The email script did not accept the secret. Make sure APPS_SCRIPT_SECRET in your hosting settings is the secret that script shows when you run setup().",
  not_set_up: 'The email script has no secret yet. Run setup() in the script, then copy the secret it shows into APPS_SCRIPT_SECRET.',
  quota: "Google's daily email limit for the sending account has been reached. The rest will have to wait until tomorrow.",
  unreachable: 'Could not reach the email script. Check APPS_SCRIPT_URL, and that the script is deployed as a web app open to Anyone.',
}

const STOPPING = new Set(['unauthorized', 'not_set_up', 'quota'])

const HINT_MINUTES = 30

/**
 * What the script last said it could still send today, kept in memory for a short while. It lets an email that can wait (a welcome)
 * step aside when the day's allowance is nearly gone, so the daily reminders still have room. It is only a hint: it starts empty
 * when the server restarts and it expires after 30 minutes, so a new day's allowance is never held back by an old answer.
 */
export const allowanceHint = {
  remaining: null,
  at: 0,
  note(n) { if (typeof n === 'number' && Number.isFinite(n)) { this.remaining = n; this.at = Date.now() } },
  /** True when a recent answer said `limit` or fewer emails are left today. */
  isBelow(limit, now = Date.now()) { return this.remaining !== null && now - this.at < HINT_MINUTES * 60000 && this.remaining <= limit },
  forget() { this.remaining = null; this.at = 0 },
}

async function post(fetchImpl, url, payload) {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetchImpl(url, {
      method: 'POST', redirect: 'follow', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload), signal: ctl.signal,
    })
    const out = await res.json().catch(() => null)
    return { ok: res.ok, out: out && typeof out === 'object' ? out : null }
  } finally { clearTimeout(timer) }
}

/**
 * messages: [{ to, subject, html, text?, name?, replyTo?, key? }]
 *   key  an optional short label such as "welcome:<student id>". A script from version 3 on does not send the same key twice
 *        within three days (it answers "already sent"), so a job that runs twice cannot email anyone twice. Older scripts ignore it.
 * Resolves (never throws) with
 *   sent       how many were accepted, including any the script said it had already sent
 *   duplicates how many of those were already sent earlier (only a version 3 script can say)
 *   failed     positions in `messages` that were not sent
 *   remaining  emails Google will still let the account send today, or null if the script did not say
 *   problem    null, or 'unauthorized' | 'not_set_up' | 'quota' | 'unreachable' (see PROBLEM_TEXT)
 */
export async function sendMail({ url, secret, messages, fetchImpl = (...a) => globalThis.fetch(...a) }) {
  const done = new Array(messages.length).fill(false)
  const state = { remaining: null, problem: null, legacy: false, duplicates: 0 }
  const note = p => { if (!state.problem || (STOPPING.has(p) && !STOPPING.has(state.problem))) state.problem = p }
  const noteRemaining = n => { if (typeof n === 'number' && Number.isFinite(n)) state.remaining = state.remaining == null ? n : Math.min(state.remaining, n) }

  // The first version of the script took one message with these three fields.
  const singly = async (at, m) => {
    try {
      const r = await post(fetchImpl, url, { secret, to: [m.to], subject: m.subject, html: m.html })
      if (r.ok && r.out && !r.out.error) { done[at] = true; return }
      if (r.out && /unauthori[sz]ed/i.test(String(r.out.error))) note('unauthorized')
      else note('unreachable')
    } catch { note('unreachable') }
  }

  async function sendGroup(at, items) {
    if (state.legacy) { for (let k = 0; k < items.length && !STOPPING.has(state.problem); k++) await singly(at + k, items[k]); return }
    const payload = { secret, messages: items }
    if (items.length === 1) Object.assign(payload, { to: [items[0].to], subject: items[0].subject, html: items[0].html })   // for an old script
    let r
    try { r = await post(fetchImpl, url, payload) } catch { note('unreachable'); return }
    const out = r.out
    if (!out) { note('unreachable'); return }
    if (Array.isArray(out.results)) {
      noteRemaining(out.remaining)
      items.forEach((_, k) => {
        const x = out.results[k]
        if (x && x.ok === true) { done[at + k] = true; if (x.duplicate === true) state.duplicates++ }
        else if (x && x.error === 'quota') note('quota')
      })
      return
    }
    if (out.error === 'unauthorized' || /^unauthori[sz]ed/i.test(String(out.error || ''))) { note('unauthorized'); return }
    if (out.error === 'not_set_up') { note('not_set_up'); return }
    // No per-message results: this is an older script. One message is answered directly; several are redone one by one.
    state.legacy = true
    if (items.length === 1) { if (r.ok && !out.error) done[at] = true; else note('unreachable'); return }
    for (let k = 0; k < items.length && !STOPPING.has(state.problem); k++) await singly(at + k, items[k])
  }

  const groups = []
  for (let i = 0; i < messages.length; i += GROUP) groups.push([i, messages.slice(i, i + GROUP)])
  let next = 0
  await Promise.all(Array.from({ length: Math.min(PARALLEL, groups.length) }, async () => {
    while (next < groups.length && !STOPPING.has(state.problem)) {
      const [at, items] = groups[next++]
      await sendGroup(at, items)
    }
  }))

  allowanceHint.note(state.remaining)
  const failed = done.flatMap((ok, i) => (ok ? [] : [i]))
  return { sent: messages.length - failed.length, duplicates: state.duplicates, failed, remaining: state.remaining, problem: failed.length ? state.problem : null }
}

/**
 * Like sendMail, for mail that must not use up the whole day's allowance (come-back notes, weekly summaries). It sends one group
 * at a time and stops before the account's remaining quota falls to `reserve`, so the daily plan reminders, welcome emails and a
 * mentor's own messages still have room. What it did not try is reported as `skipped`; nothing is queued for later.
 *
 * It first sends a single message to learn how much of the day's allowance is left, then trims every group to fit. A script that
 * does not report the allowance (the original one) cannot be budgeted, so everything is sent.
 * Resolves with the same fields as sendMail (`failed` holds positions in `messages`) plus `skipped`.
 */
export async function sendMailBudgeted({ url, secret, messages, reserve = 20, fetchImpl }) {
  const out = { sent: 0, duplicates: 0, failed: [], remaining: null, problem: null, skipped: 0 }
  let at = 0
  while (at < messages.length) {
    let take = at === 0 && reserve > 0 && messages.length > 1 ? 1 : GROUP
    if (out.remaining !== null) {
      const room = out.remaining - reserve
      if (room <= 0) break
      take = Math.min(take, room)
    }
    const group = messages.slice(at, at + take)
    const r = await sendMail({ url, secret, messages: group, fetchImpl })
    out.sent += r.sent
    out.duplicates += r.duplicates
    out.failed.push(...r.failed.map(i => at + i))
    if (r.remaining !== null) out.remaining = r.remaining
    if (r.problem && (!out.problem || STOPPING.has(r.problem))) out.problem = r.problem
    at += group.length
    if (STOPPING.has(r.problem)) break
  }
  out.skipped = messages.length - at
  if (!out.failed.length) out.problem = null
  return out
}
