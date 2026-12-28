// Edge function: the Admin area's timed jobs. Runs unchanged on Vercel and on a Cloudflare Worker, but only the Worker's schedule
// calls it (worker/router.js runScheduled: the free Vercel plan allows two daily schedules and both are already used).
//
//   ?job=digest   the owner's morning summary: one short email to each person in ADMIN_EMAILS (unless they turned it off), with
//                 yesterday's numbers, who joined, who may need a nudge, exams this week and the emails written ahead of time.
//   ?job=send     the emails written ahead of time ("Send later" on the Email screen, table admin_scheduled): looks for one whose
//                 time has come and sends its next batch of 25. Called every ten minutes, so a long list goes out over a few runs.
//
// Anyone can open the address, so it only does anything when the request carries "Authorization: Bearer <CRON_SECRET>".
// Add &dry=1 to see what it WOULD do without sending anything (the answer holds counts only, no names, no addresses).
//
// Safety, in the order a person would worry about it:
//   - Who gets a scheduled email was fixed when it was written; each person is checked AGAIN here (still there, confirmed, not blocked,
//     not unsubscribed) by the same code the Send button uses (src/lib/adminServer.js sendAnnouncement).
//   - Every message has a key made from the campaign and the person, and the mail script refuses a key it has already sent, so a run
//     that is repeated, or two runs at once, cannot write to anybody twice.
//   - An email that never started is dropped when it is more than 12 hours late; one that started and cannot finish for 2 days is
//     stopped (src/lib/adminSchedule.js). Cancelling it on the screen stops the next batch.
//
// Env: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, CRON_SECRET, ADMIN_EMAILS,
//      SITE_URL (optional), EMAIL_REPLY_TO (optional), MENTOR_EMAILS (optional), EMAIL_LINK_SECRET (optional).
import { adminEmails } from '../src/lib/adminList.js'
import { MISSED_NOTES, OPEN, SCHEDULE, dueDecision } from '../src/lib/adminSchedule.js'
import { PROBLEM_TEXT, sendMail } from '../src/lib/mailer.js'
import { cleanButtonLabel, validButtonPath } from '../src/lib/email/announcement.js'
import { siteOrigin } from '../src/lib/email/brand.js'
import { validEmail } from '../src/lib/email/lifecycle.js'
import { digestMessage, loadDigest, logAction, rest, sendAnnouncement, serverEnv, svc } from '../src/lib/adminServer.js'

export const config = { runtime: 'edge' }

const text = (status, body) => new Response(body, { status })
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

const validId = v => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v)
const confirmed = u => !!(u.email_confirmed_at || u.confirmed_at)

// ── the emails written ahead of time ─────────────────────────────────────────

/** The waiting emails whose time has come, oldest first, with only the light columns. null when the table has not been created. */
async function dueRows(e, now) {
  const until = encodeURIComponent(new Date(now + 60000).toISOString())
  const res = await fetch(`${e.url}/rest/v1/admin_scheduled?status=in.(${OPEN.join(',')})&send_at=lte.${until}&order=send_at.asc&limit=10&select=id,send_at,status,last_run`, { headers: svc(e) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const rows = await res.json()
  return Array.isArray(rows) ? rows : []
}

/**
 * Changes one row, but only while it is still waiting or sending and (when given) still at the place this run read it. That is how a
 * cancel on the screen, or a second run at the same moment, wins over this one. Resolves with the changed rows (none: somebody got there first).
 */
async function patchRow(e, id, patch, { next = null } = {}) {
  const where = `id=eq.${encodeURIComponent(id)}&status=in.(${OPEN.join(',')})${next === null ? '' : `&next=eq.${next}`}`
  const res = await fetch(`${e.url}/rest/v1/admin_scheduled?${where}`, {
    method: 'PATCH', headers: { ...svc(e), 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify(patch),
  })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const rows = await res.json()
  return Array.isArray(rows) ? rows : []
}

async function sendJob(e, dry) {
  const now = Date.now()
  const waiting = await dueRows(e, now)
  if (waiting === null) return json(200, { sent: 0, reason: 'the admin_scheduled table has not been created' })

  // Emails that are too late to send are stopped first, so they stop turning up. The first one that is ready is the one to work on.
  let chosen = null
  let stopped = 0
  for (const r of waiting) {
    const what = dueDecision(r, now)
    if (what === 'wait') continue
    if (what === 'send') { chosen = r; break }
    stopped++
    if (!dry) await patchRow(e, r.id, { status: 'missed', note: MISSED_NOTES[what], ids: [], last_run: new Date(now).toISOString() })
  }
  if (!chosen) return json(200, { sent: 0, reason: stopped ? 'stopped what was too late' : 'nothing is due', stopped })
  if (!dry && !(e.gas && e.gasSecret)) return json(200, { sent: 0, reason: 'email is not set up', stopped })

  const found = await rest(e, `admin_scheduled?id=eq.${encodeURIComponent(chosen.id)}&select=*&limit=1`)
  const row = Array.isArray(found) ? found[0] : null
  if (!row || !OPEN.includes(row.status)) return json(200, { sent: 0, reason: 'it changed', stopped })

  const ids = Array.isArray(row.ids) ? row.ids.filter(validId) : []
  const start = Math.max(0, Math.floor(Number(row.next) || 0))
  const batch = ids.slice(start, start + SCHEDULE.batch)
  if (dry) return json(200, { dry: true, due: 1, remaining: Math.max(0, ids.length - start), stopped })

  const stamp = new Date(now).toISOString()
  if (!batch.length) {
    await patchRow(e, row.id, { status: 'done', ids: [], note: null, last_run: stamp }, { next: start })
    return json(200, { sent: 0, status: 'done', stopped })
  }

  const draft = {
    subject: String(row.subject || ''),
    message: String(row.message || ''),
    button: row.button_label && validButtonPath(row.button_path) && cleanButtonLabel(row.button_label) ? { label: cleanButtonLabel(row.button_label), path: row.button_path } : null,
  }
  const origin = siteOrigin(process.env)   // a scheduled job has no visitor: SITE_URL, else the real address
  const result = await sendAnnouncement(e, { ids: batch, draft, campaign: row.campaign, origin, now })
  const fresh = Math.max(0, result.out.sent - (result.out.duplicates || 0))   // delivered just now; a repeat of an earlier try is not counted twice
  const problem = result.out.problem || null

  const patch = { sent: Math.max(0, Number(row.sent) || 0) + fresh }
  let advanced = false
  let gaveUp = 0                                                  // addresses counted as failed in this run (only once they have had their tries)
  if (!problem && result.failed.length === 0) {
    advanced = true                                              // the whole batch was dealt with
    patch.tries = 0
    patch.skipped = (Number(row.skipped) || 0) + result.skippedTotal
    patch.note = null
  } else if (!problem) {
    const tries = (Number(row.tries) || 0) + 1
    if (tries >= SCHEDULE.tries) {                                // some addresses keep failing: count them and move on
      advanced = true
      gaveUp = result.failed.length
      patch.tries = 0
      patch.failed = (Number(row.failed) || 0) + gaveUp
      patch.skipped = (Number(row.skipped) || 0) + result.skippedTotal
      patch.note = null
    } else {
      patch.tries = tries
      patch.note = 'Some emails could not be sent. Trying again.'
    }
  } else {
    patch.note = PROBLEM_TEXT[problem] || 'The mail script reported a problem. Trying again later.'   // nothing moves: the same batch is tried at the next run
  }
  if (advanced) patch.next = start + batch.length
  if (advanced || fresh > 0) patch.last_run = stamp
  const finished = advanced && start + batch.length >= ids.length
  patch.status = finished ? 'done' : advanced || fresh > 0 ? 'sending' : row.status   // it only counts as started once something went out
  if (finished) { patch.ids = []; patch.note = null }

  const changed = await patchRow(e, row.id, patch, { next: start })
  // The history groups every batch of a campaign into one line (src/lib/adminInsights.js groupCampaigns), the same as the Send button does.
  if (changed.length && (fresh > 0 || advanced)) {
    await logAction(e, { email: row.created_by }, 'email', null, {
      campaign: row.campaign, subject: draft.subject, audience: row.audience || 'custom', scheduled: true,
      sent: fresh, failed: gaveUp, skipped: advanced ? result.skippedTotal : 0,
    })
  }
  return json(changed.length ? 200 : 409, {
    sent: fresh, skipped: advanced ? result.skippedTotal : 0, failed: result.failed.length, status: changed.length ? patch.status : 'changed',
    remaining: Math.max(0, ids.length - (advanced ? start + batch.length : start)), stopped,
    ...(problem ? { problem, message: PROBLEM_TEXT[problem] } : {}),
  })
}

// ── the morning summary ──────────────────────────────────────────────────────

async function digestJob(e, dry) {
  const owners = new Set(adminEmails(process.env))
  if (!owners.size) return json(200, { sent: 0, reason: 'ADMIN_EMAILS is not set' })
  if (!dry && !(e.gas && e.gasSecret)) return json(200, { sent: 0, reason: 'email is not set up' })

  const now = Date.now()
  const { users, data, scheduled } = await loadDigest(e, now)
  const readers = users.filter(u => owners.has(String(u.email || '').toLowerCase()) && confirmed(u) && !(Date.parse(u.banned_until) > now) && !u.app_metadata?.digest_off && validEmail(u.email))
  if (!readers.length) return json(200, { sent: 0, reason: 'nobody to send it to' })
  if (dry) return json(200, { dry: true, to: readers.length, newPeople: data.yesterday.signups, practised: data.yesterday.active })

  const origin = siteOrigin(process.env)
  const messages = await Promise.all(readers.map(u => digestMessage(
    { id: u.id, email: u.email, name: u.user_metadata?.full_name || u.user_metadata?.name || '' },
    { data, scheduled, origin, key: `digest:${u.id}:${data.day}` },
  )))
  const out = await sendMail({ url: e.gas, secret: e.gasSecret, messages })
  const fresh = Math.max(0, out.sent - (out.duplicates || 0))
  return json(fresh === 0 && out.failed.length ? 502 : 200, {
    sent: fresh, repeats: out.duplicates || 0, errors: out.failed.length, remaining: out.remaining,
    ...(out.problem ? { problem: out.problem, message: PROBLEM_TEXT[out.problem] } : {}),
  })
}

// ── entry point ──────────────────────────────────────────────────────────────

export default async function handler(req) {
  const secret = process.env.CRON_SECRET
  if (!secret) return text(500, 'CRON_SECRET not configured on server')
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return text(401, 'Unauthorized')

  const e = serverEnv()
  if (!e.url || !e.service) return text(500, 'VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured on server')

  const params = new URL(req.url).searchParams
  const dry = params.get('dry') === '1'
  try {
    if (params.get('job') === 'send') return await sendJob(e, dry)
    if (params.get('job') === 'digest') return await digestJob(e, dry)
    return json(400, { error: 'Unknown job. Use ?job=send or ?job=digest.' })
  } catch (err) {
    return json(500, { error: String(err?.message || err).slice(0, 200) })
  }
}
