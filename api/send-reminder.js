// Edge function: the daily study-reminder emails.
//
// Runs once a day at 06:00 UTC, from the schedule in vercel.json or from the Cloudflare cron
// (worker/router.js). Anyone can open the address, so it only does anything when the request carries
// "Authorization: Bearer <CRON_SECRET>".
//
// For every student who has email reminders switched on and is inside their study plan today, it builds
// one email (the real sessions and times from their plan, their real practice streak) and hands the lot
// to the Apps Script in groups (see src/lib/mailer.js).
//
// Env: VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, CRON_SECRET,
//      SITE_URL (optional: where the links and the logo in the email point), EMAIL_REPLY_TO (optional).
import { planInfo, activityDays, streakFrom, dayKey, shiftDay } from '../src/lib/mentorInsights.js'
import { weekXp } from '../src/lib/game.js'
import { buildPlan } from '../src/data/timetable.js'
import { getDaySlots } from '../src/lib/planSlots.js'
import { dailyReminder } from '../src/lib/email/templates.js'
import { siteOrigin, firstName } from '../src/lib/email/brand.js'
import { sendMail, PROBLEM_TEXT } from '../src/lib/mailer.js'

export const config = { runtime: 'edge' }

const PAGE = 1000          // Supabase returns at most 1000 rows per request
const IDS_PER_QUERY = 40   // students per lookup, so the request address stays short
const LOOKBACK_DAYS = 90   // how far back a streak is counted (XP only needs the last week of it)

const text = (status, body) => new Response(body, { status })
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })

/** Reads up to `maxPages` pages of a query. */
async function getAll(base, headers, path, maxPages) {
  const out = []
  for (let page = 0; page < maxPages; page++) {
    const res = await fetch(`${base}/rest/v1/${path}${path.includes('?') ? '&' : '?'}limit=${PAGE}&offset=${page * PAGE}`, { headers })
    if (!res.ok) throw new Error(`rest ${res.status}`)
    const rows = await res.json()
    if (!Array.isArray(rows)) throw new Error('rest shape')
    out.push(...rows)
    if (rows.length < PAGE) break
  }
  return out
}

const validEmail = v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>"',;:\\()]+@[^\s@<>"',;:\\()]+\.[^\s@<>"',;:\\()]+$/.test(v)

export default async function handler(req) {
  const APPS_SCRIPT_URL = process.env.APPS_SCRIPT_URL
  const APPS_SCRIPT_SECRET = process.env.APPS_SCRIPT_SECRET
  const SB_URL = process.env.VITE_SUPABASE_URL
  const SB_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.VITE_SUPABASE_ANON_KEY
  const secret = process.env.CRON_SECRET

  if (!secret) return text(500, 'CRON_SECRET not configured on server')
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return text(401, 'Unauthorized')
  if (!APPS_SCRIPT_URL || !APPS_SCRIPT_SECRET) return text(500, 'APPS_SCRIPT_URL / APPS_SCRIPT_SECRET not configured on server')
  if (!SB_URL || !SB_KEY) return text(500, 'Missing Supabase env vars')

  try {
    const headers = { apikey: SB_KEY, Authorization: `Bearer ${SB_KEY}` }
    const now = Date.now()
    const today = dayKey(now, 0)

    const schedules = await getAll(SB_URL, headers, 'student_schedules?email_reminders=eq.true&select=*', 5)
    if (!schedules.length) return json(200, { sent: 0, reason: 'no active schedules' })

    // Who is inside their plan today (day 1 up to the last day).
    const due = []
    for (const s of schedules) {
      if (!s.user_id || !validEmail(s.user_email)) continue
      const plan = planInfo(s, now, 0)
      if (plan?.state === 'active') due.push({ s, plan })
    }
    if (!due.length) return json(200, { sent: 0, reason: 'nobody is due today' })

    // First names and recent practice, a group of students at a time.
    const names = new Map(), rowsBy = new Map(), known = new Set()
    const ids = [...new Set(due.map(d => d.s.user_id))]
    const since = encodeURIComponent(new Date(now - LOOKBACK_DAYS * 86400000).toISOString())
    for (let i = 0; i < ids.length; i += IDS_PER_QUERY) {
      const group = ids.slice(i, i + IDS_PER_QUERY)
      const inList = `in.(${group.map(encodeURIComponent).join(',')})`
      const [profiles, results] = await Promise.all([
        getAll(SB_URL, headers, `profiles?select=id,full_name&id=${inList}`, 1).catch(() => []),
        getAll(SB_URL, headers, `ellt_test_results?select=user_id,skill,test_id,score,total,is_mock,mock_test_id,completed_at&user_id=${inList}&completed_at=gte.${since}&order=completed_at.desc`, 3).catch(() => null),
      ])
      for (const p of profiles) names.set(p.id, p.full_name)
      if (results) {
        for (const id of group) known.add(id)
        for (const r of results) { if (!rowsBy.has(r.user_id)) rowsBy.set(r.user_id, []); rowsBy.get(r.user_id).push(r) }
      }
    }

    const origin = siteOrigin(process.env)   // no visitor on a scheduled job: SITE_URL, else the real address (https://elltpulse.com)
    const replyTo = validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined
    const messages = [], owners = []
    for (const { s, plan } of due) {
      const start = String(s.start_date).slice(0, 10)
      const days = activityDays(rowsBy.get(s.user_id) || [], s.completed_sessions, 0)
      const slots = getDaySlots(buildPlan(s.period, start)[plan.dayNum - 1], s).map(sl => ({
        label: sl.label, time: sl.time, title: sl.session.label, tasks: (sl.session.tasks || []).map(t => t.label), minutes: sl.session.duration,
      }))
      const mail = dailyReminder({
        name: firstName(names.get(s.user_id)),
        dayNum: plan.dayNum, totalDays: plan.totalDays, period: s.period, slots, origin,
        streak: known.has(s.user_id) ? streakFrom(days, today) : null,   // unknown beats wrong
        daysPracticed: [...days].filter(k => k >= start && k <= today).length,
        sessionsDone: plan.sessionsDone,
        weekXp: known.has(s.user_id) ? weekXp(rowsBy.get(s.user_id) || [], shiftDay(today, -1), 0) : null,   // the seven full days before today's reminder
      })
      messages.push({ to: s.user_email, subject: mail.subject, html: mail.html, text: mail.text, replyTo })
      owners.push(s.user_id)
    }

    const out = await sendMail({ url: APPS_SCRIPT_URL, secret: APPS_SCRIPT_SECRET, messages })
    return json(out.sent === 0 ? 502 : 200, {
      sent: out.sent,
      errors: out.failed.length,
      errorDetails: out.failed.map(i => ({ userId: owners[i] })),   // ids, not addresses, so logs hold no personal details
      remaining: out.remaining,
      ...(out.problem ? { problem: out.problem, message: PROBLEM_TEXT[out.problem] } : {}),
    })
  } catch (err) {
    console.error('send-reminder: unexpected failure', String(err?.message || err).slice(0, 120))   // the details stay in the log
    return json(500, { error: 'server_error' })
  }
}
