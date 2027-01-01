// Edge function: the come-back notes and the Monday weekly summaries. Runs unchanged on Vercel and on a Cloudflare Worker.
//
// It runs once a day, straight after the daily plan reminders (worker/router.js starts both from the one 06:00 UTC schedule).
// Anyone can open the address, so it only does anything when the request carries "Authorization: Bearer <CRON_SECRET>".
// Add ?dry=1 to see how many emails it WOULD send today, without sending any (the answer holds counts only, no addresses).
//
// Who gets what is decided by the rules in src/lib/email/lifecycle.js (a come-back note 3, 7 and 14 days after the last practice,
// a summary on Mondays, one study email a day, never to anyone who unsubscribed or switched their emails off). This file reads the
// data, builds the emails and hands them to the mailer. It sends in small groups and stops before it uses up the day's email
// allowance (Google limits free accounts), so the welcome emails and the daily reminders still have room.
//
// The welcome email is not sent from here: it goes out the moment a new student opens the app (api/email.js).
//
// Env: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, CRON_SECRET,
//      SITE_URL (optional), EMAIL_REPLY_TO (optional), MENTOR_EMAILS (optional), EMAIL_LINK_SECRET (optional),
//      LIFECYCLE_EMAILS (optional: "off", or a list such as "weekly").
import { comeBackEmail, weeklySummaryEmail } from '../src/lib/email/lifecycleTemplates.js'
import { enabledKinds, lifecycleDue, toPerson, validEmail, LOOKBACK_DAYS } from '../src/lib/email/lifecycle.js'
import { signingSecret, unsubscribeUrl } from '../src/lib/email/unsubscribe.js'
import { siteOrigin } from '../src/lib/email/brand.js'
import { dayKey } from '../src/lib/mentorInsights.js'
import { sendMailBudgeted, PROBLEM_TEXT } from '../src/lib/mailer.js'
import { mentorEmails } from '../src/lib/mentorList.js'

export const config = { runtime: 'edge' }

const PAGE = 1000            // the database returns at most 1000 rows per request
const USER_PAGES = 10
const SCHEDULE_PAGES = 5
const RESULT_PAGES = 12      // 12,000 results in the last two weeks; more than that and the job stops rather than guess
const RESERVE = 25           // emails left over for welcomes and mentors after this job has sent its share

const text = (status, body) => new Response(body, { status })
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

/** Reads up to `maxPages` pages of a query. `truncated` is true when there may be more rows than were read. */
async function getPages(base, headers, path, maxPages) {
  const rows = []
  for (let page = 0; page < maxPages; page++) {
    const res = await fetch(`${base}/rest/v1/${path}${path.includes('?') ? '&' : '?'}limit=${PAGE}&offset=${page * PAGE}`, { headers })
    if (!res.ok) throw new Error(`rest ${res.status}`)
    const got = await res.json()
    if (!Array.isArray(got)) throw new Error('rest shape')
    rows.push(...got)
    if (got.length < PAGE) return { rows, truncated: false }
  }
  return { rows, truncated: true }
}

async function listUsers(base, headers) {
  const users = []
  for (let page = 1; page <= USER_PAGES; page++) {
    const res = await fetch(`${base}/auth/v1/admin/users?page=${page}&per_page=${PAGE}`, { headers })
    if (!res.ok) throw new Error(`admin ${res.status}`)
    const body = await res.json()
    const got = Array.isArray(body) ? body : body.users || []
    users.push(...got)
    if (got.length < PAGE) return { users, truncated: false }
  }
  return { users, truncated: true }
}

export default async function handler(req) {
  const secret = process.env.CRON_SECRET
  if (!secret) return text(500, 'CRON_SECRET not configured on server')
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return text(401, 'Unauthorized')

  const kinds = enabledKinds(process.env)
  if (!kinds.has('nudge') && !kinds.has('weekly')) return json(200, { sent: 0, reason: 'switched off' })

  const dry = new URL(req.url).searchParams.get('dry') === '1'
  const SB_URL = process.env.VITE_SUPABASE_URL
  const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY
  const GAS_URL = process.env.APPS_SCRIPT_URL
  const GAS_SECRET = process.env.APPS_SCRIPT_SECRET
  if (!SB_URL || !SERVICE) return text(500, 'VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY not configured on server')
  if (!dry && (!GAS_URL || !GAS_SECRET)) return text(500, 'APPS_SCRIPT_URL / APPS_SCRIPT_SECRET not configured on server')
  // Every email carries a signed way out. Without a secret to sign it, no email is better than one without it.
  if (!signingSecret(process.env)) return text(500, 'No secret to sign unsubscribe links with. Set EMAIL_LINK_SECRET (16 characters or more).')

  try {
    const headers = { apikey: SERVICE, Authorization: `Bearer ${SERVICE}` }
    const now = Date.now()
    const since = encodeURIComponent(new Date(now - LOOKBACK_DAYS * 86400000).toISOString())

    const [accounts, schedules, results] = await Promise.all([
      listUsers(SB_URL, headers),
      getPages(SB_URL, headers, 'student_schedules?select=*', SCHEDULE_PAGES),
      getPages(SB_URL, headers, `ellt_test_results?select=user_id,skill,test_id,score,total,is_mock,mock_test_id,completed_at&completed_at=gte.${since}&order=completed_at.desc`, RESULT_PAGES),
    ])
    // A note that says "you have not practised" must never be written from half the facts.
    if (results.truncated) return json(200, { sent: 0, reason: 'too much data', message: 'There are more practice results from the last two weeks than this job reads in one go, so it sent nothing.' })

    const rowsBy = new Map()
    for (const r of results.rows) { if (!rowsBy.has(r.user_id)) rowsBy.set(r.user_id, []); rowsBy.get(r.user_id).push(r) }
    const schedBy = new Map(schedules.rows.map(s => [s.user_id, s]))
    const people = accounts.users.map(toPerson)
    const due = lifecycleDue({ people, rowsBy, schedBy, now, mentors: new Set(mentorEmails(process.env)), kinds })

    const stages = { 1: 0, 2: 0, 3: 0 }
    for (const n of due.nudges) stages[n.stage]++
    if (dry) return json(200, { dry: true, nudges: due.nudges.length, nudgeStages: stages, weekly: due.weekly.length })
    if (!due.nudges.length && !due.weekly.length) return json(200, { sent: 0, reason: 'nobody is due today' })

    const origin = siteOrigin(process.env)   // a scheduled job has no visitor: SITE_URL, else the real address (https://elltpulse.com)
    const replyTo = validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined
    const today = dayKey(now, 0)
    const messages = [], meta = []
    const add = (kind, userId, email, mail, key) => {
      messages.push({ to: email, subject: mail.subject, html: mail.html, text: mail.text, name: 'ELLTPulse', replyTo, key })
      meta.push({ kind, userId })
    }
    for (const n of due.nudges) {
      const link = await unsubscribeUrl(process.env, origin, n.userId)
      if (!link) continue
      add('nudge', n.userId, n.email, comeBackEmail({ name: n.name, variant: n.variant, stage: n.stage, idle: n.idle, lastDay: n.lastDay || '', lastKind: n.lastKind || '', origin, unsubscribeUrl: link, replyable: !!replyTo }), `lifecycle:nudge${n.stage}:${today}:${n.userId}`)
    }
    for (const w of due.weekly) {
      const link = await unsubscribeUrl(process.env, origin, w.userId)
      if (!link) continue
      add('weekly', w.userId, w.email, weeklySummaryEmail({ name: w.name, week: w.week, origin, unsubscribeUrl: link, replyable: !!replyTo }), `lifecycle:weekly:${today}:${w.userId}`)
    }
    if (!messages.length) return json(200, { sent: 0, reason: 'no email could be signed' })

    const out = await sendMailBudgeted({ url: GAS_URL, secret: GAS_SECRET, messages, reserve: RESERVE })

    const failed = new Set(out.failed)
    const tried = messages.length - out.skipped
    const sent = { nudge: 0, weekly: 0 }
    meta.forEach((m, i) => { if (i < tried && !failed.has(i)) sent[m.kind]++ })
    return json(out.sent === 0 ? 502 : 200, {
      sent: out.sent,
      nudges: sent.nudge,
      weekly: sent.weekly,
      repeats: out.duplicates,                 // emails the mail script recognised as already sent today
      skipped: out.skipped,                    // not tried, to leave the day's allowance for other emails
      errors: out.failed.length,
      errorDetails: out.failed.map(i => ({ userId: meta[i].userId, kind: meta[i].kind })),   // ids, not addresses, so logs hold no personal details
      remaining: out.remaining,
      ...(out.problem ? { problem: out.problem, message: PROBLEM_TEXT[out.problem] } : {}),
    })
  } catch (err) {
    console.error('send-lifecycle: unexpected failure', String(err?.message || err).slice(0, 120))   // the details stay in the log
    return json(500, { error: 'server_error' })
  }
}
