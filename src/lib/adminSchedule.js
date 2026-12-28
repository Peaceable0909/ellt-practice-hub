// Emails written ahead of time ("Send later" on the Admin Email screen): the rules, as pure functions so a test can hold them.
// The table is admin_scheduled (docs/sql/admin.sql). The Email screen asks api/admin.js to write and cancel rows; the timed job in
// api/admin-jobs.js (every ten minutes on the Cloudflare Worker, see worker/router.js) sends them out in small batches.
//
// Who gets it is fixed WHEN IT IS WRITTEN: the people in the group at that moment. Someone who joins later is not included, and
// everyone is checked again at the moment of sending (still there, confirmed, not blocked, not unsubscribed).

export const SCHEDULE = {
  digestHour: 5,        // the UTC hour of the morning summary (worker/router.js); the daily reminders run an hour later
  tickMinutes: 10,      // how often the Worker looks for something to send
  aheadMinutes: 15,     // the soonest an email can be set for, from now
  aheadDays: 60,        // the furthest ahead
  maxPending: 10,       // emails waiting at once: a brake against a slip of the finger
  batch: 25,            // people per run of the job (the same as one "Send" on the Email screen)
  lateHours: 12,        // an email that has not even started this long after its time is not sent: "Happy new year" is no good three days late
  staleHours: 48,       // an email that started but could not finish for this long is stopped (the day's email allowance ran out, say)
  tries: 3,             // runs a batch is tried again when some addresses fail, before the others are counted as failed and the job moves on
}

export const STATUSES = ['pending', 'sending', 'done', 'cancelled', 'missed']
export const OPEN = ['pending', 'sending']

const MINUTE = 60000

/**
 * The moment an email will go out: the time asked for, rounded UP to the next ten-minute mark (the job only looks every ten minutes).
 * Resolves { ok: true, at (ISO text, UTC) } or { ok: false, reason: 'bad' | 'soon' | 'far' }.
 */
export function scheduleTime(input, now = Date.now()) {
  const t = typeof input === 'number' ? input : typeof input === 'string' ? Date.parse(input) : NaN
  if (!Number.isFinite(t)) return { ok: false, reason: 'bad' }
  const step = SCHEDULE.tickMinutes * MINUTE
  const at = Math.ceil(t / step) * step
  if (at < now + SCHEDULE.aheadMinutes * MINUTE) return { ok: false, reason: 'soon' }
  if (at > now + SCHEDULE.aheadDays * 86400000) return { ok: false, reason: 'far' }
  return { ok: true, at: new Date(at).toISOString() }
}

export const SCHEDULE_PROBLEMS = {
  bad: 'Choose a date and a time for it to go out.',
  soon: `Choose a time at least ${SCHEDULE.aheadMinutes} minutes from now. To send right away, use Send now.`,
  far: `Choose a time within the next ${SCHEDULE.aheadDays} days.`,
}

/**
 * What the timed job should do with one waiting email right now.
 *   'wait'    its time has not come
 *   'send'    send the next batch
 *   'late'    it never started and is too late to send (stop it, say so)
 *   'stale'   it started but has made no progress for too long (stop it, say so)
 */
export function dueDecision(row, now = Date.now()) {
  const at = Date.parse(row?.send_at)
  if (!Number.isFinite(at)) return 'late'
  if (at > now + MINUTE) return 'wait'           // a minute of slack: a timer that fires early still counts
  if (row.status === 'sending') {
    const last = Date.parse(row.last_run)
    const since = Number.isFinite(last) ? last : at
    return now - since > SCHEDULE.staleHours * 3600000 ? 'stale' : 'send'
  }
  return now - at > SCHEDULE.lateHours * 3600000 ? 'late' : 'send'
}

export const MISSED_NOTES = {
  late: 'It was too late to send it by the time the job ran, so nothing was sent.',
  stale: 'It could not be finished for two days, so it was stopped.',
}

/** A row of the table as the screens see it. The message itself stays on the server. */
export function scheduleItem(row) {
  const n = v => Math.max(0, Math.floor(Number(v) || 0))
  return {
    id: String(row.id || ''),
    at: row.send_at || null,
    status: STATUSES.includes(row.status) ? row.status : 'pending',
    subject: String(row.subject || '').slice(0, 120),
    audience: String(row.audience || 'custom').slice(0, 20),
    people: n(row.total),
    done: n(row.next),
    sent: n(row.sent),
    skipped: n(row.skipped),
    failed: n(row.failed),
    note: row.note ? String(row.note).slice(0, 200) : '',
  }
}

/** A short random campaign id, in the form the mail script's "same email twice" check expects. */
export function newCampaignId(random = globalThis.crypto) {
  const bytes = new Uint8Array(8)
  random.getRandomValues(bytes)
  return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
}

// ── the date and time field on the Email screen ──────────────────────────────
// A <input type="datetime-local"> holds text like "2026-12-29T19:00" in the device's own clock, with no zone. These two turn that text
// into a moment and back, so the screen can offer a sensible time and send the server an exact one.

const two = n => String(n).padStart(2, '0')

/** The field's text for a moment, in the device's own time. */
export function toLocalInput(ms) {
  const d = new Date(ms)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}:${two(d.getMinutes())}`
}

/** A moment (ms) for the field's text, or NaN when it is empty or not a date and time. */
export function fromLocalInput(text) {
  if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(text)) return NaN
  return new Date(text).getTime()   // no zone in the text, so the device's own clock
}

/** The time the screen offers first: nine in the morning tomorrow, on the device's clock. */
export function suggestedTime(now = Date.now()) {
  const d = new Date(now)
  d.setDate(d.getDate() + 1)
  d.setHours(9, 0, 0, 0)
  return d.getTime()
}

/** The same clock check the server makes, so the button can say why it is waiting: 'ok' | 'bad' | 'soon' | 'far'. */
export function timeProblem(text, now = Date.now()) {
  const t = fromLocalInput(text)
  const res = scheduleTime(t, now)
  return res.ok ? 'ok' : res.reason
}
