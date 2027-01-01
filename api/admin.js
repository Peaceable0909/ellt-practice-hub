// Edge function: the owner's Admin area (docs/ADMIN.md). Runs unchanged on Vercel and on a Cloudflare Worker (see worker/index.js).
//
// Everything the Admin screens show or do goes through this one endpoint, and every call is checked here, on the server, never in
// the browser:
//   1. The caller must be signed in (Supabase access token in the Authorization header).
//   2. Their email must be confirmed and listed in ADMIN_EMAILS. (While ADMIN_EMAILS is not set, a mentor may LOOK: level "viewer".)
//   3. Everything is read with the Supabase service key. Without it the area says what is missing and shows nothing.
//   4. Anything that changes something or reaches other people needs level "owner" (listed in ADMIN_EMAILS).
//
// Actions (POST JSON { action, ... }):
//   whoami          is this person an admin, at which level, and what is switched on (answers 200 for everyone)
//   overview        the numbers on the first screen: accounts, new people, who practised, what they did, newest people, latest activity
//   users           the list of accounts: search, filter, sort, pages        export    every account, for a spreadsheet
//   user            one account in full: details, practice history, writing work, the admin history of that person
//   activity        the newest things that happened (people joining, signing in, practising), paged back in time
//   system          what is switched on and healthy (never a secret, only yes or no)
//   history         the last things admins did (needs the admin_log table, docs/sql/admin.sql)
//   email_audiences how many people are in each group you can write to      email_ids   the people in one group
//   email_test      send the admin themself a preview (any admin level; never anyone else)
//   email_send      email up to 25 people per call (owner only). Each person is checked again on the server
//   email_history   the emails that were sent, one line per campaign
//   schedule_list   the emails written ahead of time and where each one has got to (needs the admin_scheduled table)
//   schedule_create, schedule_cancel   (owner only) write an email for a group to go out later, or stop one that is waiting
//   digest_get      is the caller's morning summary on, and is the timed job switched on        digest_now   send the caller one right now
//   digest_set      (owner only) turn the caller's own morning summary on or off
//   visits          the visit counts of the last 7 or 30 days (needs the site_visits table, docs/sql/admin.sql; the counting is api/visit.js)
//   league          the weekly league: who is in it, and the names students have reported (needs docs/sql/league.sql; the league itself is api/league.js)
//   league_act      (owner only) reset a league name to a neutral one, remove a student from the league (their waiting friend requests go too), or let them back in
//   league_dismiss  (owner only) close the reports about one league name without doing anything to it
//   chat            chat between friends: the open reports (each with the copy of the last messages that came with it) and the students chat was turned
//                   off for (needs docs/sql/chat.sql; the chat itself is api/chat.js)
//   chat_dismiss    (owner only) close one chat report without doing anything to the student
//   chat_ban        (owner only) turn chat off for a student (their open reports are closed), or give it back (they must switch it on themselves)
//   block, unblock, confirm, delete, gift, revoke, note   (owner only) one account at a time
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (already used by the app), SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAILS,
//      MENTOR_EMAILS, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET, SITE_URL, EMAIL_REPLY_TO (as for api/mentor.js).

import { summarizeStudent, cleanMentorNote } from '../src/lib/mentorInsights.js'
import {
  AUDIENCES, WINDOW_DAYS, accountRow, audienceRows, buildActivity, buildOverview, describeRow, groupCampaigns, isAudience, isGroup,
  listUsers, mailable, statsByUser,
} from '../src/lib/adminInsights.js'
import { adminEmails, adminLevel, adminListSource } from '../src/lib/adminList.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'
import {
  DAILY_EMAIL_CAP, MAX_AUDIENCE, MAX_SEND, RESULT_COLS, accountRows, allUsers, digestMessage, loadDigest, loadWindow, logAction, mentorList, oneUser,
  probeTable, putUser, readLog, replyAddress, rest, restAll, sendAnnouncement, serverEnv, staffSet, svc,
} from '../src/lib/adminServer.js'
import { OPEN, SCHEDULE, SCHEDULE_PROBLEMS, newCampaignId, scheduleItem, scheduleTime } from '../src/lib/adminSchedule.js'
import { buildVisits, lastDays, VISIT_WINDOW } from '../src/lib/visitStats.js'
import { sendMail, PROBLEM_TEXT, allowanceHint } from '../src/lib/mailer.js'
import { announcementEmail, cleanButtonLabel, validButtonPath } from '../src/lib/email/announcement.js'
import { signingSecret, unsubscribeUrl } from '../src/lib/email/unsubscribe.js'
import { enabledKinds } from '../src/lib/email/lifecycle.js'
import { cleanOrigin, firstName, siteOrigin } from '../src/lib/email/brand.js'
import { ACCOUNT_TABLES, sameEmail } from '../src/lib/account.js'
import { giftUnlock, revokeGift } from '../src/lib/payments/grant.js'
import { paymentConfig } from '../src/lib/payments/config.js'
import { formatPrice, readUnlock } from '../src/lib/learn/access.js'
import { adConfig } from '../src/lib/learn/ads.js'
import { readAvatar } from '../src/lib/avatar.js'
import { adminView } from '../src/lib/league.js'
import { LeagueError, NotSetUp, adminAct, adminDismiss, adminLeague, ensureWeek, leagueOn, leagueTables, validPid } from '../src/lib/leagueServer.js'
import { dropRequestsFrom, friendsTables } from '../src/lib/friendsServer.js'
import { adminChat, adminChatBan, adminChatDismiss, chatOn, chatTables } from '../src/lib/chatServer.js'

export const config = { runtime: 'edge' }

const EXPORT_MAX = 5000
const MAX_BODY = 64 * 1024   // the biggest request is an email: a subject, a message of 3,000 characters and a list of at most 25 people
const BAN_FOREVER = '876000h'    // about a hundred years: how the sign-in service blocks someone

const sent = new Map()           // adminId -> { day, count }. A brake, not a ledger.

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})
const fail = (status, error, message) => json(status, { ok: false, error, message })

const env = serverEnv

const validTz = v => (Number.isFinite(Number(v)) ? Math.max(-840, Math.min(840, Math.round(Number(v)))) : 0)
const validId = v => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v)
const validIso = v => typeof v === 'string' && v.length <= 40 && Number.isFinite(Date.parse(v))
const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

// ── who is calling ───────────────────────────────────────────────────────────

async function caller(req, e) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !e.url || !e.anon) return null
  try {
    const res = await fetch(`${e.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: e.anon } })
    if (!res.ok) return null
    const u = await res.json()
    if (!u?.id) return null
    return {
      id: u.id,
      email: String(u.email || '').toLowerCase(),
      confirmed: !!(u.email_confirmed_at || u.confirmed_at),
      name: u.user_metadata?.full_name || u.user_metadata?.name || '',
    }
  } catch {
    return null // cannot verify, so deny
  }
}

// ── small summaries (never a key) ────────────────────────────────────────────

function paymentSummary() {
  const c = paymentConfig(process.env)
  return {
    enabled: c.enabled, ready: c.ready, provider: c.provider, test: c.test,
    price: c.provider ? { amount: c.price.amount, currency: c.price.currency, label: formatPrice(c.price) } : null,
    webhook: c.provider === 'stripe' ? !!c.webhookSecret : c.provider === 'flutterwave' ? !!c.secretHash : c.provider === 'paystack',
    problems: c.problems,
  }
}

function adsSummary() {
  const c = adConfig(process.env)
  return { enabled: c.enabled, custom: c.custom, seconds: c.seconds, sponsor: c.ad?.sponsor || '', problems: c.problems }
}

const usedToday = (who, today) => (sent.get(who.id)?.day === today ? sent.get(who.id).count : 0)
const mailNotice = out => (out.problem ? { problem: out.problem, problemMessage: PROBLEM_TEXT[out.problem] } : {})
const runtimeName = () => (typeof navigator !== 'undefined' && navigator.userAgent === 'Cloudflare-Workers' ? 'cloudflare' : process.env.VERCEL ? 'vercel' : 'other')

// ── reading ──────────────────────────────────────────────────────────────────

async function whoami(e, who, level) {
  return json(200, {
    ok: true,
    admin: true,
    level,
    name: who.name || who.email.split('@')[0],
    email: who.email,
    source: adminListSource(process.env),
    service: !!e.service,
    canSend: level === 'owner' && !!(e.gas && e.gasSecret),
    mailer: !!(e.gas && e.gasSecret),
    siteSet: !!cleanOrigin(process.env.SITE_URL),
  })
}

async function overview(e, who, body) {
  const now = Date.now()
  const w = await loadWindow(e, now)
  const out = buildOverview({ users: w.users, rows: w.rows, schedules: w.schedules, now, tz: validTz(body.tz), staff: staffSet() })
  return json(200, { ok: true, ...out, meta: { truncated: w.truncated } })
}

async function users(e, who, body) {
  const now = Date.now()
  const tz = validTz(body.tz)
  const w = await loadWindow(e, now)
  const list = listUsers(accountRows(w, now, tz), {
    q: text(body.q, 80), filter: isGroup(body.filter) ? body.filter : 'all', sort: text(body.sort, 12), page: body.page,
  })
  return json(200, { ok: true, ...list, meta: { truncated: w.truncated, windowDays: WINDOW_DAYS } })
}

async function exportUsers(e, who, body) {
  const now = Date.now()
  const w = await loadWindow(e, now)
  const rows = accountRows(w, now, validTz(body.tz)).sort((a, b) => String(b.joinedAt || '').localeCompare(String(a.joinedAt || ''))).slice(0, EXPORT_MAX)
  return json(200, { ok: true, rows, meta: { truncated: w.truncated || w.users.length > EXPORT_MAX, windowDays: WINDOW_DAYS } })
}

const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : null)
const dateText = v => (typeof v === 'string' && v ? v.slice(0, 30) : v ? 'yes' : null)

async function userDetail(e, who, body, level) {
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing person.')
  const id = body.userId
  const now = Date.now()
  const tz = validTz(body.tz)
  const enc = encodeURIComponent(id)
  const light = 'user_id,skill,test_id,test_title,score,total,band_score,completed_at'
  const [u, schedRows, past, work, profile, log] = await Promise.all([
    oneUser(e, id),
    rest(e, `student_schedules?user_id=eq.${enc}&select=*&limit=1`).catch(() => null),
    rest(e, `ellt_test_results?user_id=eq.${enc}&select=${light}&order=completed_at.desc&limit=400`).catch(() => []),
    rest(e, `ellt_test_results?user_id=eq.${enc}&skill=in.(writing,speaking)&test_id=not.like.det:*&order=completed_at.desc&limit=6&select=skill,test_id,test_title,band_score,essay_text,feedback,completed_at`).catch(() => []),
    rest(e, `profiles?id=eq.${enc}&select=full_name&limit=1`).catch(() => []),
    readLog(e, `target=eq.${enc}&order=at.desc&limit=40&select=at,admin,kind,detail`),
  ])
  if (!u) return fail(404, 'not_found', 'That account no longer exists.')

  const staff = staffSet()
  const schedule = Array.isArray(schedRows) ? schedRows[0] || null : null
  const rows = Array.isArray(past) ? past : []
  const am = u.app_metadata && typeof u.app_metadata === 'object' ? u.app_metadata : {}
  const um = u.user_metadata && typeof u.user_metadata === 'object' ? u.user_metadata : {}
  const summary = summarizeStudent({
    user: { id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, user_metadata: um, app_metadata: am },
    schedule, rows, profileName: Array.isArray(profile) ? profile[0]?.full_name : null, now, tz,
  })
  const account = accountRow(u, { now, tz, staff, stat: statsByUser(rows, tz).get(u.id) || null, hasPlan: Array.isArray(schedRows) ? !!schedule : null })
  return json(200, {
    ok: true,
    account,
    details: {
      confirmedAt: u.email_confirmed_at || u.confirmed_at || null,
      bannedUntil: account.blocked ? u.banned_until : null,
      providers: Array.isArray(am.providers) ? am.providers.slice(0, 5).map(p => String(p).slice(0, 20)) : [account.provider],
      emailOffAt: dateText(am.email_off),
      welcomedAt: dateText(am.welcomed),
      unlock: readUnlock(am.unlocks?.learn),
      mentorNote: cleanMentorNote(am.mentor),
      buddy: readAvatar(um.avatar),
      planReminders: schedule ? schedule.email_reminders !== false : null,
    },
    student: summary,
    history: rows.slice(0, 120).map(r => ({ at: r.completed_at, userId: id, ...describeRow(r), skill: r.skill })),
    work: (Array.isArray(work) ? work : []).map(r => ({
      at: r.completed_at, skill: r.skill, title: clip(r.test_title, 120), band: r.band_score, text: clip(r.essay_text, 3000), feedback: clip(r.feedback, 2500),
    })),
    log: { ready: log.ok, missing: log.missing, rows: log.rows.map(r => ({ at: r.at, admin: clip(r.admin, 80), kind: clip(r.kind, 20), detail: r.detail && typeof r.detail === 'object' ? r.detail : {} })) },
    isSelf: id === who.id,
    isStaff: account.staff,
    level,
  })
}

async function activity(e, who, body) {
  const limit = 40
  const before = validIso(body.before) ? new Date(body.before).toISOString() : null
  const cut = before ? `&completed_at=lt.${encodeURIComponent(before)}` : ''
  const [accounts, rows] = await Promise.all([
    allUsers(e),
    rest(e, `ellt_test_results?select=${RESULT_COLS}&order=completed_at.desc&limit=${limit * 2}${cut}`).catch(() => []),
  ])
  const out = buildActivity({ users: accounts.users, rows: Array.isArray(rows) ? rows : [], before, limit, staff: staffSet(), includeStaff: body.includeStaff === true })
  return json(200, { ok: true, ...out, meta: { truncated: accounts.truncated } })
}

async function system(e, who, level) {
  const [ping, results, schedules, profiles, library, adminLog, scheduled, visits, league, friends, chat] = await Promise.all([
    fetch(`${e.url}/auth/v1/admin/users?page=1&per_page=1`, { headers: svc(e) }).then(r => (r.ok ? 'ok' : r.status === 401 || r.status === 403 ? 'rejected' : 'error')).catch(() => 'error'),
    probeTable(e, 'ellt_test_results'), probeTable(e, 'student_schedules'), probeTable(e, 'profiles'), probeTable(e, 'library_articles'), probeTable(e, 'admin_log'),
    probeTable(e, 'admin_scheduled'), probeTable(e, 'site_visits'), leagueTables(e), friendsTables(e), chatTables(e),
  ])
  return json(200, {
    ok: true,
    generatedAt: new Date().toISOString(),
    runtime: runtimeName(),
    access: { level, source: adminListSource(process.env), admins: adminEmails(process.env).length, mentors: mentorList().length },
    database: { serviceKey: ping, tables: { results, schedules, profiles, library, adminLog, scheduled, visits, league, friends, chat } },
    email: {
      configured: !!(e.gas && e.gasSecret),
      replyTo: !!replyAddress(),
      siteSet: !!cleanOrigin(process.env.SITE_URL),
      linkSecret: !!signingSecret(process.env),
      ownLinkSecret: String(process.env.EMAIL_LINK_SECRET || '').trim().length >= 16,
      allowance: allowanceHint.remaining,
      dailyCap: DAILY_EMAIL_CAP,
      lifecycle: [...enabledKinds(process.env)],
    },
    cron: { enabled: String(process.env.CRON_ENABLED || '').toLowerCase() === 'true', secret: !!String(process.env.CRON_SECRET || '').trim() },
    timed: { digestHour: SCHEDULE.digestHour, tickMinutes: SCHEDULE.tickMinutes, batch: SCHEDULE.batch },
    visits: { enabled: visitsOn() },
    league: { enabled: leagueOn() },
    chat: { enabled: chatOn() },
    ai: { key: !!process.env.GEMINI_API_KEY, dailyLimit: Number(process.env.FEEDBACK_DAILY_LIMIT) || 40 },
    payments: paymentSummary(),
    ads: adsSummary(),
  })
}

async function history(e, who) {
  const log = await readLog(e, 'order=at.desc&limit=60&select=at,admin,kind,target,detail')
  return json(200, { ok: true, ready: log.ok, missing: log.missing, rows: log.rows.map(r => ({ at: r.at, admin: clip(r.admin, 80), kind: clip(r.kind, 20), target: clip(r.target, 60), detail: r.detail && typeof r.detail === 'object' ? r.detail : {} })) })
}

// ── email ────────────────────────────────────────────────────────────────────

function mailState(e, who) {
  const today = new Date().toISOString().slice(0, 10)
  return { configured: !!(e.gas && e.gasSecret), allowance: allowanceHint.remaining, usedToday: usedToday(who, today), dailyCap: DAILY_EMAIL_CAP, batch: MAX_SEND, replyTo: !!replyAddress(), linkSecret: !!signingSecret(process.env) }
}

async function emailAudiences(e, who, body) {
  const now = Date.now()
  const w = await loadWindow(e, now)
  const rows = accountRows(w, now, validTz(body.tz))
  return json(200, {
    ok: true,
    audiences: AUDIENCES.map(a => { const match = audienceRows(rows, a.key); return { ...a, total: match.length, count: match.filter(mailable).length } }),
    mail: mailState(e, who),
    meta: { truncated: w.truncated },
  })
}

async function emailIds(e, who, body) {
  if (!isAudience(body.audience)) return fail(400, 'bad_request', 'Choose who the email is for.')
  const now = Date.now()
  const w = await loadWindow(e, now)
  const match = audienceRows(accountRows(w, now, validTz(body.tz)), body.audience)
  const reachable = match.filter(mailable)
  return json(200, { ok: true, ids: reachable.slice(0, MAX_AUDIENCE).map(r => r.id), count: reachable.length, total: match.length, capped: reachable.length > MAX_AUDIENCE })
}

async function emailHistory(e, who) {
  const log = await readLog(e, 'kind=eq.email&order=at.desc&limit=300&select=at,admin,kind,detail')
  return json(200, { ok: true, ready: log.ok, missing: log.missing, campaigns: groupCampaigns(log.rows).slice(0, 20) })
}

/** The parts of an email the admin writes, checked. Returns { subject, message, button } or a Response to send back. */
function readDraft(body) {
  const subject = text(body.subject, 120)
  const message = text(body.message, 3000)
  if (!subject || !message) return fail(400, 'bad_request', 'Write a subject and a message first.')
  let button = null
  if (body.button) {
    const label = cleanButtonLabel(body.button.label)
    if (!label || !validButtonPath(body.button.path)) return fail(400, 'bad_request', 'The button needs a short label and a page of the site.')
    button = { label, path: body.button.path }
  }
  return { subject, message, button }
}

async function emailTest(e, who, body, req) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const draft = readDraft(body)
  if (draft instanceof Response) return draft
  const today = new Date().toISOString().slice(0, 10)
  const used = usedToday(who, today)
  if (used + 1 > DAILY_EMAIL_CAP) return fail(429, 'rate_limited', 'Daily email limit reached. Try again tomorrow.')
  const origin = siteOrigin(process.env, req.url)
  const replyTo = replyAddress()
  const mail = announcementEmail({ ...draft, name: firstName(who.name), origin, replyable: !!replyTo, unsubscribeUrl: await unsubscribeUrl(process.env, origin, who.id), test: true })
  const out = await sendMail({ url: e.gas, secret: e.gasSecret, messages: [{ to: who.email, subject: mail.subject, html: mail.html, text: mail.text, name: 'ELLTPulse', replyTo }] })
  sent.set(who.id, { day: today, count: used + out.sent })
  return json(200, { ok: true, sent: out.sent, to: who.email, remaining: out.remaining, ...mailNotice(out) })
}

async function emailSend(e, who, body, req) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const draft = readDraft(body)
  if (draft instanceof Response) return draft
  const ids = Array.isArray(body.userIds) ? [...new Set(body.userIds.filter(validId))] : []
  if (!ids.length) return fail(400, 'bad_request', 'Choose at least one person.')
  if (ids.length > MAX_SEND) return fail(413, 'too_many', `Send to at most ${MAX_SEND} people per request.`)
  const campaign = typeof body.campaign === 'string' && /^[a-z0-9]{8,32}$/.test(body.campaign) ? body.campaign : ''
  if (!campaign) return fail(400, 'bad_request', 'Missing campaign.')

  const now = Date.now()
  const today = new Date(now).toISOString().slice(0, 10)
  const used = usedToday(who, today)
  if (used + ids.length > DAILY_EMAIL_CAP) return fail(429, 'rate_limited', 'Daily email limit reached. Try again tomorrow.')

  // Addresses are looked up in sendAnnouncement: the browser never chooses a recipient, and every person is checked again.
  const origin = siteOrigin(process.env, req.url)
  const { out, skipped, skippedTotal, failed } = await sendAnnouncement(e, { ids, draft, campaign, origin, now })
  sent.set(who.id, { day: today, count: used + out.sent - (out.duplicates || 0) })
  const logged = await logAction(e, who, 'email', null, {
    campaign, subject: draft.subject, audience: isAudience(body.audience) ? body.audience : 'custom',
    sent: out.sent - (out.duplicates || 0), failed: failed.length, skipped: skippedTotal,
  })
  return json(200, { ok: true, sent: out.sent, duplicates: out.duplicates || 0, failed, skipped, skippedTotal, remaining: out.remaining, logged, ...mailNotice(out) })
}

// ── emails written ahead of time (the optional admin_scheduled table) ────────

const SCHEDULED_COLS = 'id,send_at,status,subject,audience,total,next,sent,skipped,failed,note'
const needsScheduled = () => fail(409, 'needs_scheduled', 'Sending later needs one more table. Run docs/sql/admin.sql once in Supabase (see docs/ADMIN.md).')
const visitsOn = () => String(process.env.VISITS || '').trim().toLowerCase() !== 'off'
const jobsOn = () => String(process.env.CRON_ENABLED || '').trim().toLowerCase() === 'true' && !!String(process.env.CRON_SECRET || '').trim()

async function scheduleList(e) {
  const res = await fetch(`${e.url}/rest/v1/admin_scheduled?select=${SCHEDULED_COLS}&order=send_at.desc&limit=30`, { headers: svc(e) }).catch(() => null)
  const rows = res?.ok ? await res.json().catch(() => null) : null
  return json(200, { ok: true, ready: Array.isArray(rows), missing: res?.status === 404, jobs: jobsOn(), items: Array.isArray(rows) ? rows.map(scheduleItem) : [] })
}

async function scheduleCreate(e, who, body) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const draft = readDraft(body)
  if (draft instanceof Response) return draft
  if (!isAudience(body.audience)) return fail(400, 'bad_request', 'Choose who the email is for.')
  const now = Date.now()
  const when = scheduleTime(body.sendAt, now)
  if (!when.ok) return fail(400, 'bad_time', SCHEDULE_PROBLEMS[when.reason])

  // The table must exist, and only so many may wait at once (a brake against a slip of the finger).
  const open = await fetch(`${e.url}/rest/v1/admin_scheduled?status=in.(${OPEN.join(',')})&select=id&limit=${SCHEDULE.maxPending + 1}`, { headers: svc(e) }).catch(() => null)
  if (open?.status === 404) return needsScheduled()
  if (!open?.ok) return fail(502, 'upstream', 'Could not reach the database. Please try again.')
  const waiting = await open.json().catch(() => [])
  if (Array.isArray(waiting) && waiting.length >= SCHEDULE.maxPending) return fail(409, 'too_many_waiting', `${SCHEDULE.maxPending} emails are already waiting. Cancel one, or wait until one has gone out.`)

  // Who it is for is decided now, from the group as it is at this moment, and checked again when it goes out.
  const w = await loadWindow(e, now)
  const match = audienceRows(accountRows(w, now, validTz(body.tz)), body.audience).filter(mailable)
  if (!match.length) return fail(400, 'nobody', 'Nobody in that group can be written to right now, so there is nobody to send it to.')
  const ids = match.slice(0, MAX_AUDIENCE).map(r => r.id)

  const res = await fetch(`${e.url}/rest/v1/admin_scheduled`, {
    method: 'POST',
    headers: { ...svc(e), 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({
      created_by: who.email, send_at: when.at, status: 'pending', campaign: newCampaignId(), audience: body.audience,
      subject: draft.subject, message: draft.message, button_label: draft.button?.label || null, button_path: draft.button?.path || null, ids, total: ids.length,
    }),
  }).catch(() => null)
  if (res?.status === 404) return needsScheduled()
  const made = res?.ok ? await res.json().catch(() => null) : null
  if (!Array.isArray(made) || !made[0]) return fail(502, 'upstream', 'Could not save it. Please try again.')
  const logged = await logAction(e, who, 'schedule', made[0].id, { campaign: made[0].campaign, subject: draft.subject, audience: body.audience, people: ids.length, at: when.at })
  return json(200, { ok: true, item: scheduleItem(made[0]), capped: match.length > MAX_AUDIENCE, logged })
}

async function scheduleCancel(e, who, body) {
  if (!validId(body.id)) return fail(400, 'bad_request', 'Missing email.')
  const res = await fetch(`${e.url}/rest/v1/admin_scheduled?id=eq.${encodeURIComponent(body.id)}&status=in.(${OPEN.join(',')})`, {
    method: 'PATCH',
    headers: { ...svc(e), 'Content-Type': 'application/json', Prefer: 'return=representation' },
    body: JSON.stringify({ status: 'cancelled', ids: [], note: 'Cancelled.' }),
  }).catch(() => null)
  if (res?.status === 404) return needsScheduled()
  if (!res?.ok) return fail(502, 'upstream', 'Could not cancel it. Please try again.')
  const rows = await res.json().catch(() => [])
  if (!Array.isArray(rows) || !rows.length) return fail(404, 'not_waiting', 'That email is not waiting any more. It may already have gone out.')
  const logged = await logAction(e, who, 'unschedule', body.id, { subject: rows[0].subject, audience: rows[0].audience })
  return json(200, { ok: true, item: scheduleItem(rows[0]), logged })
}

// ── the weekly league (the optional tables in docs/sql/league.sql; the league itself is api/league.js) ─────────

const needsLeague = () => fail(409, 'needs_league', 'The weekly league needs its tables first. Run docs/sql/league.sql once in Supabase (the System screen has a Copy box for it).')

async function leagueRead(e) {
  const on = leagueOn()
  const now = Date.now()
  let raw, week, open
  try {
    ({ week, open } = await ensureWeek(e, now))
    raw = await adminLeague(e)
  } catch (err) {
    if (err instanceof NotSetUp) return json(200, { ok: true, ready: false, missing: true, on })
    throw err
  }
  const view = adminView({ members: raw.members, reports: raw.reports, week, now })
  return json(200, { ok: true, ready: true, missing: false, on, open, more: raw.more, ...view })
}

/** reset_name, remove or restore one league name (by its public id), and write it down. */
async function leagueAct(e, who, body) {
  if (!['reset_name', 'remove', 'restore'].includes(body.op)) return fail(400, 'bad_request', 'Unknown action.')
  if (!validPid(body.pid)) return fail(400, 'bad_request', 'Choose a student.')
  const out = await adminAct(e, { op: body.op, pid: body.pid })
  if (body.op === 'remove') await dropRequestsFrom(e, out.user_id)   // their waiting friend requests leave other students' lists (friends stay for when they are back)
  const logged = await logAction(e, who, `league_${body.op}`, out.user_id, { nickname: out.nickname, ...(out.newName ? { newName: out.newName } : {}) })
  return json(200, { ok: true, op: body.op, pid: out.pid, nickname: out.newName || out.nickname, logged })
}

async function leagueDismiss(e, who, body) {
  if (!validPid(body.pid)) return fail(400, 'bad_request', 'Choose a student.')
  const out = await adminDismiss(e, { pid: body.pid })
  const logged = await logAction(e, who, 'league_dismiss', out.user_id, { nickname: out.nickname })
  return json(200, { ok: true, pid: out.pid, logged })
}

// ── chat between friends (the optional tables in docs/sql/chat.sql; the chat itself is api/chat.js) ─────────

const needsChat = () => fail(409, 'needs_chat', 'Chat needs its tables first. Run docs/sql/chat.sql once in Supabase (the System screen has a Copy box for it).')

async function chatRead(e) {
  const on = chatOn()
  try {
    return json(200, { ok: true, ready: true, missing: false, on, ...(await adminChat(e)) })
  } catch (err) {
    if (err instanceof NotSetUp) return json(200, { ok: true, ready: false, missing: true, on })
    throw err
  }
}

async function chatDismiss(e, who, body) {
  try {
    const out = await adminChatDismiss(e, { id: body.id })
    const logged = await logAction(e, who, 'chat_dismiss', out.user_id, { nickname: out.nickname })
    return json(200, { ok: true, id: out.id, logged })
  } catch (err) {
    if (err instanceof NotSetUp) return needsChat()
    throw err
  }
}

/** Turn chat off for one student (by their public id), or give it back, and write it down. */
async function chatBan(e, who, body) {
  try {
    const out = await adminChatBan(e, { pid: body.pid, on: body.on })
    const logged = await logAction(e, who, body.on ? 'chat_off' : 'chat_on', out.user_id, { nickname: out.nickname })
    return json(200, { ok: true, pid: out.pid, on: body.on, logged })
  } catch (err) {
    if (err instanceof NotSetUp) return needsChat()
    throw err
  }
}

// ── the morning summary ──────────────────────────────────────────────────────

// The visit counts of the last 7 or 30 days. The counting itself is api/visit.js; this only reads what it kept.
async function visits(e, body) {
  const range = Number(body?.range) === 7 ? 7 : VISIT_WINDOW
  const since = lastDays(Date.now(), VISIT_WINDOW)[0]
  let rows = [], truncated = false
  try {
    ({ rows, truncated } = await restAll(e, `site_visits?select=day,dim,value,views,loads&day=gte.${since}&order=day.asc,dim.asc,value.asc`, 5))
  } catch (err) {
    if (/^rest 404/.test(String(err?.message))) return json(200, { ok: true, ready: false, missing: true, enabled: visitsOn() })
    throw err
  }
  return json(200, { ok: true, ready: true, missing: false, enabled: visitsOn(), truncated, ...buildVisits(rows, { now: Date.now(), range }) })
}

async function digestGet(e, who, level) {
  const u = await oneUser(e, who.id)
  return json(200, { ok: true, on: !u?.app_metadata?.digest_off, receives: level === 'owner', jobs: jobsOn(), canSend: !!(e.gas && e.gasSecret), hour: SCHEDULE.digestHour })
}

async function digestSet(e, who, body) {
  const on = body.on === true
  if (!(await putUser(e, who.id, { app_metadata: { digest_off: on ? null : new Date().toISOString().slice(0, 10) } }))) return fail(502, 'upstream', 'Could not save the change. Please try again.')
  return json(200, { ok: true, on })
}

// One copy for the person asking, built from the same numbers the morning job uses. It is not marked as already sent, so asking again sends again.
async function digestNow(e, who, req) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const today = new Date().toISOString().slice(0, 10)
  const used = usedToday(who, today)
  if (used + 1 > DAILY_EMAIL_CAP) return fail(429, 'rate_limited', 'Daily email limit reached. Try again tomorrow.')
  const { data, scheduled } = await loadDigest(e, Date.now())
  const message = await digestMessage({ id: who.id, email: who.email, name: who.name }, { data, scheduled, origin: siteOrigin(process.env, req.url), test: true })
  const out = await sendMail({ url: e.gas, secret: e.gasSecret, messages: [message] })
  sent.set(who.id, { day: today, count: used + out.sent })
  return json(200, { ok: true, sent: out.sent, to: who.email, remaining: out.remaining, ...mailNotice(out) })
}

// ── doing things to one account ──────────────────────────────────────────────

/** The account an action is aimed at, or a Response to send back when it must not be touched. */
async function target(e, who, body) {
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing person.')
  const u = await oneUser(e, body.userId)
  if (!u) return fail(404, 'not_found', 'That account no longer exists.')
  if (u.id === who.id) return fail(400, 'self', 'That is your own account, so it is left alone.')
  if (staffSet().has(String(u.email || '').toLowerCase())) return fail(400, 'staff', 'That account is on the staff list (admins and mentors). Take it off the list in your hosting settings first.')
  return u
}

async function block(e, who, body, on) {
  const u = await target(e, who, body)
  if (u instanceof Response) return u
  if (!(await putUser(e, u.id, { ban_duration: on ? BAN_FOREVER : 'none' }))) return fail(502, 'upstream', 'Could not save the change. Please try again.')
  const logged = await logAction(e, who, on ? 'block' : 'unblock', u.id, { email: u.email })
  return json(200, { ok: true, blocked: on, logged })
}

async function confirmEmail(e, who, body) {
  const u = await target(e, who, body)
  if (u instanceof Response) return u
  if (!(await putUser(e, u.id, { email_confirm: true }))) return fail(502, 'upstream', 'Could not save the change. Please try again.')
  const logged = await logAction(e, who, 'confirm', u.id, { email: u.email })
  return json(200, { ok: true, confirmed: true, logged })
}

async function gift(e, who, body, on) {
  const u = await target(e, who, body)
  if (u instanceof Response) return u
  if (on) {
    const out = await giftUnlock(e, u.id, who.id)
    if (!out.ok) return fail(404, 'not_found', 'That account no longer exists.')
    const logged = await logAction(e, who, 'gift', u.id, { email: u.email, already: !!out.already })
    return json(200, { ok: true, unlock: out.unlock, logged })
  }
  const out = await revokeGift(e, u.id)
  if (!out.ok && out.error === 'paid') return fail(409, 'paid', 'This person paid, so the course stays open for them. If you have refunded them, remove the unlock on their account in your Supabase dashboard.')
  if (!out.ok) return fail(404, 'not_found', 'That account no longer exists.')
  const logged = await logAction(e, who, 'revoke', u.id, { email: u.email })
  return json(200, { ok: true, unlock: null, logged })
}

async function note(e, who, body) {
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing person.')
  const t = text(body.text, 600)
  if (!t) return fail(400, 'bad_request', 'Write the note first.')
  const u = await oneUser(e, body.userId)
  if (!u) return fail(404, 'not_found', 'That account no longer exists.')
  const log = await readLog(e, 'limit=0&select=id')
  if (!log.ok) return fail(409, 'needs_log', 'Private notes are kept in the admin history table. Run docs/sql/admin.sql once in Supabase (see docs/ADMIN.md).')
  if (!(await logAction(e, who, 'note', u.id, { text: t, email: u.email }))) return fail(502, 'upstream', 'Could not save the note. Please try again.')
  return json(200, { ok: true, note: { at: new Date().toISOString(), admin: who.email, kind: 'note', detail: { text: t, email: u.email } } })
}

// Deletes the account the way api/account.js does for a student who deletes their own: rows first, then the sign-in account, so a failure
// half-way leaves something that can be tried again. The history lines about the person are cleared too; only the id and the day they
// joined are written down, never the address.
async function remove(e, who, body) {
  const u = await target(e, who, body)
  if (u instanceof Response) return u
  if (!sameEmail(body.confirm, u.email)) return fail(400, 'confirm_mismatch', 'The address typed is not the address on that account.')
  // ACCOUNT_TABLES starts with the history: what it says about this person (notes, earlier actions, their address) goes first, so that
  // afterwards only the fact of the deletion is written, with no address. A table that does not exist (404) has nothing to clear.
  for (const t of ACCOUNT_TABLES) {
    const res = await fetch(`${e.url}/rest/v1/${t.table}?${t.column}=eq.${encodeURIComponent(u.id)}`, { method: 'DELETE', headers: { ...svc(e), Prefer: 'return=minimal' } }).catch(() => null)
    if (!(res && (res.ok || res.status === 404))) return fail(502, 'delete_failed', 'Could not finish deleting. Please try again: every step can be repeated safely.')
  }
  const res = await fetch(`${e.url}/auth/v1/admin/users/${encodeURIComponent(u.id)}`, { method: 'DELETE', headers: svc(e) }).catch(() => null)
  if (!(res && (res.ok || res.status === 404))) return fail(502, 'delete_failed', 'Could not finish deleting. Please try again: every step can be repeated safely.')
  const logged = await logAction(e, who, 'delete', u.id, { joined: String(u.created_at || '').slice(0, 10) })
  return json(200, { ok: true, deleted: true, logged })
}

// ── entry point ──────────────────────────────────────────────────────────────

const OWNER_ONLY = new Set(['email_send', 'schedule_create', 'schedule_cancel', 'digest_set', 'league_act', 'league_dismiss', 'chat_dismiss', 'chat_ban', 'block', 'unblock', 'confirm', 'delete', 'gift', 'revoke', 'note'])

export default async function handler(req) {
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Method not allowed.')
  if (crossSite(req, siteHosts(process.env))) return fail(403, 'cross_site', CROSS_SITE_MESSAGE)
  const e = env()
  if (!e.url || !e.anon) return fail(500, 'not_configured', 'The server is missing its Supabase settings.')

  const who = await caller(req, e)
  if (!who) return fail(401, 'unauthorized', 'Please sign in.')

  const read = await readJson(req, MAX_BODY)
  if (!read.ok) return read.reason === 'too_big' ? fail(413, 'too_big', TOO_BIG_MESSAGE) : fail(400, 'bad_json', 'Invalid request.')
  const body = read.body
  const action = body?.action

  const level = adminLevel(who, process.env, mentorList())
  // Everyone may ask "am I an admin?" and gets a quiet 200, so nobody sees an error for it.
  if (action === 'whoami' && !level) return json(200, { ok: true, admin: false })
  if (!level) return fail(403, 'forbidden', 'This area is for the site owner.')
  if (action === 'whoami') return whoami(e, who, level)
  if (!e.service) return fail(409, 'needs_service_key', 'The Admin area needs SUPABASE_SERVICE_ROLE_KEY in your hosting settings.')
  if (OWNER_ONLY.has(action) && level !== 'owner') {
    return fail(403, 'view_only', 'You can look around, but only the people in ADMIN_EMAILS can do this. Add ADMIN_EMAILS in your hosting settings (see docs/ADMIN.md).')
  }

  try {
    if (action === 'overview') return await overview(e, who, body)
    if (action === 'users') return await users(e, who, body)
    if (action === 'export') return await exportUsers(e, who, body)
    if (action === 'user') return await userDetail(e, who, body, level)
    if (action === 'activity') return await activity(e, who, body)
    if (action === 'system') return await system(e, who, level)
    if (action === 'history') return await history(e, who)
    if (action === 'email_audiences') return await emailAudiences(e, who, body)
    if (action === 'email_ids') return await emailIds(e, who, body)
    if (action === 'email_history') return await emailHistory(e, who)
    if (action === 'email_test') return await emailTest(e, who, body, req)
    if (action === 'email_send') return await emailSend(e, who, body, req)
    if (action === 'schedule_list') return await scheduleList(e)
    if (action === 'schedule_create') return await scheduleCreate(e, who, body)
    if (action === 'schedule_cancel') return await scheduleCancel(e, who, body)
    if (action === 'visits') return await visits(e, body)
    if (action === 'league') return await leagueRead(e)
    if (action === 'league_act') return await leagueAct(e, who, body)
    if (action === 'league_dismiss') return await leagueDismiss(e, who, body)
    if (action === 'chat') return await chatRead(e)
    if (action === 'chat_dismiss') return await chatDismiss(e, who, body)
    if (action === 'chat_ban') return await chatBan(e, who, body)
    if (action === 'digest_get') return await digestGet(e, who, level)
    if (action === 'digest_set') return await digestSet(e, who, body)
    if (action === 'digest_now') return await digestNow(e, who, req)
    if (action === 'block') return await block(e, who, body, true)
    if (action === 'unblock') return await block(e, who, body, false)
    if (action === 'confirm') return await confirmEmail(e, who, body)
    if (action === 'gift') return await gift(e, who, body, true)
    if (action === 'revoke') return await gift(e, who, body, false)
    if (action === 'note') return await note(e, who, body)
    if (action === 'delete') return await remove(e, who, body)
    return fail(400, 'bad_request', 'Unknown action.')
  } catch (err) {
    if (err instanceof LeagueError) return fail(err.status, err.error, err.message)
    if (err instanceof NotSetUp) return needsLeague()
    if (/^(admin|rest) (401|403)/.test(String(err?.message))) {
      return fail(502, 'bad_service_key', 'Supabase rejected the service key. Check SUPABASE_SERVICE_ROLE_KEY in your hosting settings.')
    }
    return fail(502, 'upstream', 'Could not reach the database. Please try again.')
  }
}
