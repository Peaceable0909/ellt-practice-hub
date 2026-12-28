// Server-side helpers for the Admin area, shared by the two edge functions that use them:
//   api/admin.js        the Admin screens (a person, signed in, asking for something)
//   api/admin-jobs.js   the timed jobs (the morning summary and the emails that were written ahead of time)
//
// Everything here talks to Supabase with the service key, so it is only ever called from code that has already checked who is asking
// (a signed-in admin, or the cron secret). It touches no browser, and it reads settings from process.env, as the other edge functions do.
import { WINDOW_DAYS, accountRow, buildOverview, digestData, statsByUser } from './adminInsights.js'
import { mentorEmails as listedMentors } from './mentorList.js'
import { sendMail } from './mailer.js'
import { announcementEmail } from './email/announcement.js'
import { digestEmail } from './email/digest.js'
import { unsubscribeUrl } from './email/unsubscribe.js'
import { validEmail } from './email/lifecycle.js'

export const PAGE = 1000                // Supabase returns at most 1000 rows per request
export const MAX_USER_PAGES = 10        // 10,000 accounts. More than that and the screens say so
export const MAX_RESULT_PAGES = 20      // 20,000 practice rows in the window: a free Cloudflare Worker is allowed 50 outgoing calls per request
export const MAX_SEND = 25              // people per email_send call (the mentor tools use the same size)
export const MAX_AUDIENCE = 2000        // people one send can be aimed at
export const DAILY_EMAIL_CAP = 500      // a brake of ours; Google's own limit (100 a day for a free Gmail, 1,500 for Workspace) is usually lower

export const serverEnv = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  gas: process.env.APPS_SCRIPT_URL || '',
  gasSecret: process.env.APPS_SCRIPT_SECRET || '',
})

export const mentorList = () => listedMentors(process.env)
export const staffSet = () => new Set(mentorList())
export const replyAddress = () => (validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined)

// ── talking to Supabase (always with the service key) ────────────────────────

export const svc = e => ({ apikey: e.service, Authorization: `Bearer ${e.service}` })

export async function rest(e, path) {
  const res = await fetch(`${e.url}/rest/v1/${path}`, { headers: svc(e) })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return res.json()
}

// Reads every page of a query. After the first page the rest are fetched four at a time.
export async function restAll(e, path, maxPages = 20) {
  const url = n => `${path}${path.includes('?') ? '&' : '?'}limit=${PAGE}&offset=${n * PAGE}`
  const first = await rest(e, url(0))
  if (!Array.isArray(first)) throw new Error('rest shape')
  const out = [...first]
  if (first.length < PAGE) return { rows: out, truncated: false }
  for (let p = 1; p < maxPages; p += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, maxPages - p) }, (_, i) => rest(e, url(p + i))))
    for (const rows of batch) { if (!Array.isArray(rows)) throw new Error('rest shape'); out.push(...rows) }
    if (batch.some(rows => rows.length < PAGE)) return { rows: out, truncated: false }
  }
  return { rows: out, truncated: true }
}

// Every account, a page of 1000 at a time.
export async function allUsers(e) {
  const users = []
  let truncated = false
  for (let page = 1; page <= MAX_USER_PAGES; page++) {
    const res = await fetch(`${e.url}/auth/v1/admin/users?page=${page}&per_page=${PAGE}`, { headers: svc(e) })
    if (!res.ok) throw new Error(`admin ${res.status}`)
    const body = await res.json()
    const list = Array.isArray(body) ? body : body.users || []
    users.push(...list)
    if (list.length < PAGE) break
    if (page === MAX_USER_PAGES) truncated = true
  }
  return { users, truncated }
}

// Several accounts at once, by paging through the list (one call per 1000 people) instead of one call per person.
export async function usersByIds(e, ids) {
  const want = new Set(ids)
  const found = new Map()
  for (let page = 1; page <= MAX_USER_PAGES && found.size < want.size; page++) {
    const res = await fetch(`${e.url}/auth/v1/admin/users?page=${page}&per_page=${PAGE}`, { headers: svc(e) })
    if (!res.ok) throw new Error(`admin ${res.status}`)
    const body = await res.json()
    const list = Array.isArray(body) ? body : body.users || []
    for (const u of list) if (want.has(u.id)) found.set(u.id, u)
    if (list.length < PAGE) break
  }
  return found
}

export async function oneUser(e, id) {
  const res = await fetch(`${e.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: svc(e) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`admin ${res.status}`)
  return res.json()
}

/** Changes an account. app_metadata keys are merged (null removes one). True when the sign-in service accepted it. */
export async function putUser(e, id, patch) {
  const res = await fetch(`${e.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: 'PUT', headers: { ...svc(e), 'Content-Type': 'application/json' }, body: JSON.stringify(patch),
  })
  return res.ok
}

export const RESULT_COLS = 'user_id,skill,test_id,test_title,score,total,band_score,completed_at'

/** Accounts, the last 30 days of practice and the plans: what most screens are built from. */
export async function loadWindow(e, now) {
  const since = new Date(now - (WINDOW_DAYS + 1) * 86400000).toISOString()   // a day extra, so every local day is whole in any time zone
  const [accounts, results, schedules] = await Promise.all([
    allUsers(e),
    restAll(e, `ellt_test_results?select=${RESULT_COLS}&completed_at=gte.${encodeURIComponent(since)}&order=completed_at.desc`, MAX_RESULT_PAGES),
    restAll(e, 'student_schedules?select=user_id,email_reminders', 5).then(r => r.rows).catch(() => null),   // null: plans unreadable, so nobody is called "without a plan"
  ])
  return { users: accounts.users, rows: results.rows, schedules, truncated: accounts.truncated || results.truncated }
}

export function accountRows(w, now, tz) {
  const staff = staffSet()
  const stats = statsByUser(w.rows, tz)
  const plans = w.schedules ? new Set(w.schedules.map(r => r.user_id)) : null
  return w.users.map(u => accountRow(u, { now, tz, staff, stat: stats.get(u.id) || null, hasPlan: plans ? plans.has(u.id) : null }))
}

/** 'ok', 'missing' (the table has not been created: docs/sql/admin.sql) or 'error'. */
export async function probeTable(e, table) {
  try {
    const res = await fetch(`${e.url}/rest/v1/${table}?select=*&limit=0`, { headers: svc(e) })
    return res.ok ? 'ok' : res.status === 404 ? 'missing' : 'error'
  } catch { return 'error' }
}

// ── the admin history (an optional table: docs/sql/admin.sql) ────────────────

export async function logAction(e, who, kind, target, detail = {}) {
  try {
    const res = await fetch(`${e.url}/rest/v1/admin_log`, {
      method: 'POST',
      headers: { ...svc(e), 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ admin: who.email, kind, target: target || null, detail }),
    })
    return res.ok
  } catch { return false }
}

/** { ok: true, rows } or { ok: false, missing } (missing: the table has not been created yet). */
export async function readLog(e, query) {
  try {
    const res = await fetch(`${e.url}/rest/v1/admin_log?${query}`, { headers: svc(e) })
    if (res.ok) { const rows = await res.json(); return { ok: Array.isArray(rows), missing: false, rows: Array.isArray(rows) ? rows : [] } }
    return { ok: false, missing: res.status === 404, rows: [] }
  } catch { return { ok: false, missing: false, rows: [] } }
}

// ── writing to people ────────────────────────────────────────────────────────

const NOTHING_SENT = { sent: 0, duplicates: 0, failed: [], remaining: null, problem: null }

/**
 * Writes one announcement to the people in `ids`: the Email screen's send and the timed job for emails written ahead of time both
 * come through here. Addresses are looked up here, never taken from the caller, and every person is checked again at this moment
 * (still there, confirmed, not blocked, not unsubscribed, a real address). Each message carries the person's own signed unsubscribe link and
 * a key made from the campaign and the person, so sending the same campaign twice reaches nobody twice.
 *
 *   draft    { subject, message, button } as checked by readDraft
 *   origin   the site's address, for the links
 * Resolves with { out (the mailer's answer), people, skipped (by reason), skippedTotal, failed (ids) }.
 */
export async function sendAnnouncement(e, { ids, draft, campaign, origin, now = Date.now() }) {
  const accounts = await usersByIds(e, ids)
  const skipped = { missing: 0, unconfirmed: 0, blocked: 0, unsubscribed: 0, noEmail: 0 }
  const people = []
  for (const id of ids) {
    const u = accounts.get(id)
    if (!u) skipped.missing++
    else if (!(u.email_confirmed_at || u.confirmed_at)) skipped.unconfirmed++
    else if (Date.parse(u.banned_until) > now) skipped.blocked++
    else if (u.app_metadata?.email_off) skipped.unsubscribed++
    else if (!validEmail(u.email)) skipped.noEmail++
    else people.push({ id, email: u.email, name: u.user_metadata?.full_name || u.user_metadata?.name || '' })
  }
  const replyTo = replyAddress()
  const messages = await Promise.all(people.map(async p => {
    const m = announcementEmail({ ...draft, name: p.name, origin, replyable: !!replyTo, unsubscribeUrl: await unsubscribeUrl(process.env, origin, p.id) })
    return { to: p.email, subject: m.subject, html: m.html, text: m.text, name: 'ELLTPulse', replyTo, key: `adm:${campaign}:${p.id}` }
  }))
  const out = messages.length ? await sendMail({ url: e.gas, secret: e.gasSecret, messages }) : NOTHING_SENT
  const skippedTotal = Object.values(skipped).reduce((a, b) => a + b, 0)
  return { out, people, skipped, skippedTotal, failed: out.failed.map(i => people[i].id) }
}

// ── the morning summary ──────────────────────────────────────────────────────

/**
 * The emails written ahead of time that belong in today's summary: waiting to go out in the next day, or finished (or stopped) in the
 * last day. Newest-first rows are read and filtered here. An empty list when the table does not exist.
 */
export async function scheduledAround(e, now) {
  try {
    const res = await fetch(`${e.url}/rest/v1/admin_scheduled?select=subject,send_at,status,total,sent,note&order=send_at.desc&limit=20`, { headers: svc(e) })
    if (!res.ok) return []
    const rows = await res.json()
    if (!Array.isArray(rows)) return []
    return rows
      .filter(r => r.status !== 'cancelled' && Date.parse(r.send_at) >= now - 86400000 && Date.parse(r.send_at) <= now + 86400000)
      .sort((a, b) => Date.parse(a.send_at) - Date.parse(b.send_at))
      .map(r => ({ subject: r.subject, at: r.send_at, status: r.status, people: r.total, sent: r.sent, note: r.note || '' }))
  } catch { return [] }
}

/**
 * Everything the morning summary needs, in one read: the numbers (always for UTC days, because the email says "UTC"), the accounts
 * (the job picks its readers from them) and the emails written ahead of time.
 */
export async function loadDigest(e, now) {
  const w = await loadWindow(e, now)
  const o = buildOverview({ users: w.users, rows: w.rows, schedules: w.schedules, now, tz: 0, staff: staffSet() })
  return { users: w.users, data: digestData(o), scheduled: await scheduledAround(e, now), truncated: w.truncated }
}

/** One person's copy of the summary, ready for the mailer. `person` is { id, email, name }. `key` keeps a job that runs twice from writing twice. */
export async function digestMessage(person, { data, scheduled, origin, key = '', test = false }) {
  const offUrl = await unsubscribeUrl(process.env, origin, person.id, 'digestoff')
  const m = digestEmail({ name: person.name, data, scheduled, origin, offUrl, test })
  return { to: person.email, subject: m.subject, html: m.html, text: m.text, name: 'ELLTPulse', ...(key ? { key } : {}) }
}
