// Edge function: mentor tools. Runs unchanged on Vercel and on a Cloudflare Worker (see worker/index.js).
//
// Everything a mentor can see or do goes through this one endpoint, and every call is checked here,
// on the server, never in the browser:
//   1. The caller must be signed in (Supabase access token in the Authorization header).
//   2. Their email must be confirmed and listed in MENTOR_EMAILS.
//   3. Reads use the Supabase service key when it is set, so a mentor sees every student. Without it
//      the caller's own access is used, which shows whatever your database policies already allow.
//
// Actions (POST JSON { action, ... }):
//   whoami     is this person a mentor, and which features are switched on (answers 200 for everyone)
//   roster     every student with activity, scores and plain-language flags
//   student    one student's history, latest writing/speaking work and DET summary
//   note       set the focus / note a student sees on their Today screen (needs the service key)
//   unlock     give a student the full Learn course as a gift, or take a gift back (needs the service key)
//   broadcast  email up to 25 students per call through your Apps Script (needs APPS_SCRIPT_*)
//   test_email send the mentor themself a test of a message, or a sample of any automatic email (daily reminder, welcome,
//              come-back note, weekly summary); never anyone else
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (already used by the app),
//      SUPABASE_SERVICE_ROLE_KEY (recommended), MENTOR_EMAILS (comma separated),
//      APPS_SCRIPT_URL, APPS_SCRIPT_SECRET (for broadcast),
//      SITE_URL (optional: the address links and the logo in emails point to),
//      EMAIL_REPLY_TO (optional: where replies go; otherwise to the mentor who wrote the email).

import { summarizeStudent, attentionScore, dayKey, shiftDay, cleanMentorNote, isELLT, SKILLS } from '../src/lib/mentorInsights.js'
import { detStats } from '../src/lib/det/stats.js'
import { sendMail, PROBLEM_TEXT } from '../src/lib/mailer.js'
import { mentorMessage, sampleReminder } from '../src/lib/email/templates.js'
import { sampleWelcome, sampleComeBack, sampleWeekly } from '../src/lib/email/lifecycleTemplates.js'
import { unsubscribeUrl } from '../src/lib/email/unsubscribe.js'
import { siteOrigin, cleanOrigin, firstName } from '../src/lib/email/brand.js'
import { mentorEmails as listedMentors, isMentorUser } from '../src/lib/mentorList.js'
import { adminLevel } from '../src/lib/adminList.js'
import { paymentConfig } from '../src/lib/payments/config.js'
import { giftUnlock, revokeGift } from '../src/lib/payments/grant.js'
import { formatPrice } from '../src/lib/learn/access.js'
import { adConfig } from '../src/lib/learn/ads.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const WINDOW_DAYS = 120          // how far back the roster looks
const PAGE = 1000                // Supabase returns at most 1000 rows per request
const MAX_RESULT_PAGES = 30      // 30,000 result rows: more than that and the edge function's CPU budget gets tight
const MAX_BROADCAST = 25
const MAX_BODY = 64 * 1024       // the biggest request is a message to at most 25 students: a subject and 3,000 characters
const SAMPLE_KINDS = ['reminder', 'welcome', 'nudge', 'weekly']   // the automatic emails a mentor can send themself a sample of
const DAILY_EMAIL_CAP = 150

const sent = new Map()           // mentorId -> { day, count }. A brake, not a ledger.

const json = (status, body) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
})
const fail = (status, error, message) => json(status, { ok: false, error, message })

const env = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  gas: process.env.APPS_SCRIPT_URL || '',
  gasSecret: process.env.APPS_SCRIPT_SECRET || '',
})

const mentorEmails = () => listedMentors(process.env)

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
      token,
    }
  } catch {
    return null // cannot verify, so deny
  }
}

// True once SITE_URL says where links in emails should go.
const siteIsSet = () => !!cleanOrigin(process.env.SITE_URL)

const isMentor = u => isMentorUser(u, process.env)

// ── talking to Supabase ──────────────────────────────────────────────────────

// Full mode: the service key. Limited mode: the caller's own token, so row-level security still applies.
function headersFor(e, who) {
  return e.service
    ? { apikey: e.service, Authorization: `Bearer ${e.service}` }
    : { apikey: e.anon, Authorization: `Bearer ${who.token}` }
}

async function rest(e, who, path) {
  const res = await fetch(`${e.url}/rest/v1/${path}`, { headers: headersFor(e, who) })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return res.json()
}

// Reads every page of a query. After the first page the rest are fetched four at a time.
async function restAll(e, who, path, maxPages = 20) {
  const url = n => `${path}${path.includes('?') ? '&' : '?'}limit=${PAGE}&offset=${n * PAGE}`
  const first = await rest(e, who, url(0))
  if (!Array.isArray(first)) throw new Error('rest shape')
  const out = [...first]
  if (first.length < PAGE) return { rows: out, truncated: false }
  for (let p = 1; p < maxPages; p += 4) {
    const batch = await Promise.all(Array.from({ length: Math.min(4, maxPages - p) }, (_, i) => rest(e, who, url(p + i))))
    for (const rows of batch) { if (!Array.isArray(rows)) throw new Error('rest shape'); out.push(...rows) }
    if (batch.some(rows => rows.length < PAGE)) return { rows: out, truncated: false }
  }
  return { rows: out, truncated: true }
}

async function adminUsers(e) {
  const out = []
  for (let page = 1; page <= 10; page++) {
    const res = await fetch(`${e.url}/auth/v1/admin/users?page=${page}&per_page=${PAGE}`, {
      headers: { apikey: e.service, Authorization: `Bearer ${e.service}` },
    })
    if (!res.ok) throw new Error(`admin ${res.status}`)
    const body = await res.json()
    const users = Array.isArray(body) ? body : body.users || []
    out.push(...users)
    if (users.length < PAGE) break
  }
  return out
}

// Finds several accounts at once by paging through the user list (one call for the first 1000 people),
// instead of one call per person. That keeps a batch of 25 emails well inside a free Cloudflare Worker's
// limit of 50 outgoing calls per request.
async function adminUsersByIds(e, ids) {
  const want = new Set(ids)
  const found = new Map()
  for (let page = 1; page <= 10 && found.size < want.size; page++) {
    const res = await fetch(`${e.url}/auth/v1/admin/users?page=${page}&per_page=${PAGE}`, {
      headers: { apikey: e.service, Authorization: `Bearer ${e.service}` },
    })
    if (!res.ok) throw new Error(`admin ${res.status}`)
    const body = await res.json()
    const users = Array.isArray(body) ? body : body.users || []
    for (const u of users) if (want.has(u.id)) found.set(u.id, u)
    if (users.length < PAGE) break
  }
  return found
}

async function adminUser(e, id) {
  const res = await fetch(`${e.url}/auth/v1/admin/users/${id}`, { headers: { apikey: e.service, Authorization: `Bearer ${e.service}` } })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`admin ${res.status}`)
  return res.json()
}

const validTz = v => (Number.isFinite(Number(v)) ? Math.max(-840, Math.min(840, Math.round(Number(v)))) : 0)
const validId = v => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v)
const byUser = rows => { const m = new Map(); for (const r of rows) { if (!m.has(r.user_id)) m.set(r.user_id, []); m.get(r.user_id).push(r) } return m }

// ── actions ──────────────────────────────────────────────────────────────────

// What the mentor's setup screen shows about payments (api/unlock.js decides the rest). Never includes a key.
function paymentSummary() {
  const c = paymentConfig(process.env)
  return {
    enabled: c.enabled,
    ready: c.ready,
    provider: c.provider,
    test: c.test,
    price: c.provider ? { amount: c.price.amount, currency: c.price.currency, label: formatPrice(c.price) } : null,
    webhook: c.provider === 'stripe' ? !!c.webhookSecret : c.provider === 'flutterwave' ? !!c.secretHash : c.provider === 'paystack',
    problems: c.problems,
  }
}

// What the setup screen shows about the ad before a new unit. Nothing secret in it: this is what students are shown anyway.
function adsSummary() {
  const c = adConfig(process.env)
  return {
    enabled: c.enabled,
    custom: c.custom,
    seconds: c.seconds,
    sponsor: c.ad?.sponsor || '',
    media: c.ad?.video ? 'video' : c.ad?.image ? 'picture' : 'words',
    link: !!c.ad?.link,
    problems: c.problems,
  }
}

async function whoami(e, who) {
  return json(200, {
    ok: true,
    mentor: true,
    name: who.name || who.email.split('@')[0],
    signName: '',                      // emails are signed by the team, never by the mentor
    replyTo: replyAddress() || '',
    email: who.email,
    mode: e.service ? 'full' : 'limited',
    canNote: !!e.service,
    canBroadcast: !!(e.gas && e.gasSecret),
    siteSet: siteIsSet(),
    mentors: mentorEmails().length,
    admin: adminLevel(who, process.env, mentorEmails()) || false,   // 'owner' or 'viewer' opens the Admin area (api/admin.js decides again on every call)
    payments: paymentSummary(),
    ads: adsSummary(),
  })
}

async function roster(e, who, body) {
  const now = Date.now()
  const tz = validTz(body.tz)
  const since = new Date(now - WINDOW_DAYS * 86400000).toISOString()
  const select = 'user_id,skill,test_id,score,total,band_score,completed_at'

  const [users, schedules, results, profiles] = await Promise.all([
    e.service ? adminUsers(e) : Promise.resolve(null),
    restAll(e, who, 'student_schedules?select=*', 5).then(r => r.rows).catch(() => []),
    restAll(e, who, `ellt_test_results?select=${select}&completed_at=gte.${encodeURIComponent(since)}&order=completed_at.desc`, MAX_RESULT_PAGES),
    rest(e, who, 'profiles?select=id,full_name').catch(() => []),
  ])

  const rowsBy = byUser(results.rows)
  const schedBy = new Map(schedules.map(s => [s.user_id, s]))
  const names = new Map((Array.isArray(profiles) ? profiles : []).map(p => [p.id, p.full_name]))
  const mentors = new Set(mentorEmails())

  // Full mode lists every account. Limited mode can only see people who have a plan or a result.
  const people = users
    ? users.map(u => ({ id: u.id, email: u.email, created_at: u.created_at, last_sign_in_at: u.last_sign_in_at, user_metadata: u.user_metadata, app_metadata: u.app_metadata }))
    : [...new Set([...schedBy.keys(), ...rowsBy.keys()])].map(id => ({ id, email: schedBy.get(id)?.user_email || '' }))

  const students = people
    .filter(u => u.id !== who.id && !mentors.has(String(u.email || '').toLowerCase()))
    .map(u => summarizeStudent({ user: u, schedule: schedBy.get(u.id) || null, rows: rowsBy.get(u.id) || [], profileName: names.get(u.id) || null, now, tz }))
    .sort((a, b) => attentionScore(b) - attentionScore(a))

  // Cohort view for the Reports tab
  const today = dayKey(now, tz)
  const mentorIds = new Set([who.id, ...people.filter(u => mentors.has(String(u.email || '').toLowerCase())).map(u => u.id)])
  const activity = Array.from({ length: 14 }, (_, i) => ({ day: shiftDay(today, i - 13), attempts: 0, students: new Set() }))
  const slotOf = new Map(activity.map(a => [a.day, a]))
  const skills = Object.fromEntries(SKILLS.map(k => [k, { n: 0, bands: [], pcts: [] }]))
  for (const r of results.rows) {
    if (mentorIds.has(r.user_id)) continue
    const k = dayKey(r.completed_at, tz)
    const slot = slotOf.get(k)
    if (slot) { slot.attempts++; slot.students.add(r.user_id) }
    if (isELLT(r)) {
      const s = skills[r.skill]
      s.n++
      if (Number(r.band_score) > 0) s.bands.push(Number(r.band_score))
      else if (Number(r.total) > 0) s.pcts.push(Number(r.score) / Number(r.total))
    }
  }
  const avg = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
  const cohort = {
    activity: activity.map(a => ({ day: a.day, attempts: a.attempts, students: a.students.size })),
    skills: Object.fromEntries(SKILLS.map(k => [k, {
      n: skills[k].n,
      avgBand: skills[k].bands.length ? Math.round(avg(skills[k].bands) * 10) / 10 : null,
      avgPct: skills[k].pcts.length ? Math.round(avg(skills[k].pcts) * 100) : null,
    }])),
  }

  const onlySelf = !e.service && results.rows.length > 0 && results.rows.every(r => r.user_id === who.id)
  return json(200, {
    ok: true,
    students,
    cohort,
    meta: {
      mode: e.service ? 'full' : 'limited',
      generatedAt: new Date(now).toISOString(),
      windowDays: WINDOW_DAYS,
      truncated: results.truncated,
      warning: onlySelf || (!e.service && students.length === 0) ? 'limited_view' : null,
      canNote: !!e.service,
      canBroadcast: !!(e.gas && e.gasSecret),
      siteSet: siteIsSet(),
      payments: paymentSummary(),
      ads: adsSummary(),
    },
  })
}

// What a row in a student's history is, so the screen can tag it: a lesson from the Learn path ('game:learn:'), a game
// (the Daily 5), DET practice, or an ELLT test. Lessons and games are saved as 'reading' rows, so without the tag they would
// look like reading tests.
function historyKind(testId) {
  const id = String(testId || '')
  if (id.startsWith('det:')) return 'det'
  if (id.startsWith('game:learn:')) return 'learn'
  return id.startsWith('game:') ? 'game' : 'ellt'
}

async function student(e, who, body) {
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing student.')
  const id = body.userId
  const now = Date.now()
  const tz = validTz(body.tz)
  const enc = encodeURIComponent(id)
  const light = 'user_id,skill,test_id,test_title,score,total,band_score,completed_at'

  const [user, schedRows, history, work, detRows, profile] = await Promise.all([
    e.service ? adminUser(e, id) : Promise.resolve({ id }),
    rest(e, who, `student_schedules?user_id=eq.${enc}&select=*&limit=1`).catch(() => []),
    rest(e, who, `ellt_test_results?user_id=eq.${enc}&select=${light}&order=completed_at.desc&limit=400`),
    rest(e, who, `ellt_test_results?user_id=eq.${enc}&skill=in.(writing,speaking)&test_id=not.like.det:*&order=completed_at.desc&limit=8&select=skill,test_id,test_title,band_score,essay_text,feedback,completed_at`).catch(() => []),
    rest(e, who, `ellt_test_results?user_id=eq.${enc}&test_id=like.det:*&order=completed_at.desc&limit=200&select=test_id,score,total,answers,completed_at`).catch(() => []),
    rest(e, who, `profiles?id=eq.${enc}&select=full_name&limit=1`).catch(() => []),
  ])
  if (!user) return fail(404, 'not_found', 'That student no longer exists.')

  const schedule = Array.isArray(schedRows) ? schedRows[0] || null : null
  const person = e.service ? user : { id, email: schedule?.user_email || '', created_at: schedule?.created_at }
  const summary = summarizeStudent({
    user: { id: person.id, email: person.email, created_at: person.created_at, last_sign_in_at: person.last_sign_in_at, user_metadata: person.user_metadata, app_metadata: person.app_metadata },
    schedule, rows: history, profileName: Array.isArray(profile) ? profile[0]?.full_name : null, now, tz,
  })

  const clip = (s, n) => (typeof s === 'string' ? s.slice(0, n) : null)
  const det = detStats(detRows)
  return json(200, {
    ok: true,
    student: summary,
    history: history.slice(0, 150).map(r => ({
      at: r.completed_at, skill: r.skill, testId: r.test_id, title: r.test_title,
      score: r.score, total: r.total, band: r.band_score,
      kind: historyKind(r.test_id),
    })),
    work: (Array.isArray(work) ? work : []).map(r => ({
      at: r.completed_at, skill: r.skill, title: r.test_title, band: r.band_score,
      text: clip(r.essay_text, 3000), feedback: clip(r.feedback, 2500),
    })),
    det: {
      sessions: det.sessions,
      types: Object.entries(det.byType).map(([type, s]) => ({ type, n: s.n, avgPct: s.avgPct, avgDet: s.avgDet })),
    },
    mentorHistory: Array.isArray(person.app_metadata?.mentor?.history) ? person.app_metadata.mentor.history.slice(0, 3) : [],
    mode: e.service ? 'full' : 'limited',
  })
}

async function note(e, who, body) {
  if (!e.service) return fail(409, 'needs_service_key', 'Saving notes needs SUPABASE_SERVICE_ROLE_KEY in your hosting settings.')
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing student.')
  const focus = typeof body.focus === 'string' ? body.focus.trim().slice(0, 160) : ''
  const text = typeof body.note === 'string' ? body.note.trim().slice(0, 400) : ''
  const user = await adminUser(e, body.userId)
  if (!user) return fail(404, 'not_found', 'That student no longer exists.')
  if (mentorEmails().includes(String(user.email || '').toLowerCase())) return fail(400, 'bad_request', 'That account is a mentor.')

  // Keep the last few notes, small: this object travels inside the student's sign-in token.
  const before = cleanMentorNote(user.app_metadata?.mentor)
  const history = [
    ...(before?.note ? [{ note: before.note.slice(0, 200), at: before.at }] : []),
    ...(Array.isArray(user.app_metadata?.mentor?.history) ? user.app_metadata.mentor.history : []),
  ].slice(0, 3)
  const mentor = focus || text ? { focus, note: text, at: new Date().toISOString(), history } : null

  const res = await fetch(`${e.url}/auth/v1/admin/users/${body.userId}`, {
    method: 'PUT',
    headers: { apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_metadata: { mentor } }),   // null removes the key
  })
  if (!res.ok) return fail(502, 'upstream', 'Could not save the note. Please try again.')
  return json(200, { ok: true, mentor: mentor ? { focus, note: text, at: mentor.at } : null })
}

// Opens (on: true) or closes (on: false) the full course for one student as a gift. A payment is never replaced or removed here.
async function unlock(e, who, body) {
  if (!e.service) return fail(409, 'needs_service_key', 'Giving access needs SUPABASE_SERVICE_ROLE_KEY in your hosting settings.')
  if (!validId(body.userId)) return fail(400, 'bad_request', 'Missing student.')
  if (typeof body.on !== 'boolean') return fail(400, 'bad_request', 'Say whether to give or remove access.')
  const user = await adminUser(e, body.userId)
  if (!user) return fail(404, 'not_found', 'That student no longer exists.')
  if (mentorEmails().includes(String(user.email || '').toLowerCase())) return fail(400, 'bad_request', 'That account is a mentor, and mentors always have the full course.')

  if (body.on) {
    const out = await giftUnlock(e, body.userId, who.id)
    if (!out.ok) return fail(404, 'not_found', 'That student no longer exists.')
    return json(200, { ok: true, unlock: out.unlock })      // an earlier payment or gift is kept as it was
  }
  const out = await revokeGift(e, body.userId)
  if (!out.ok && out.error === 'paid') return fail(409, 'paid', 'This student paid, so the course stays open for them. If you have refunded them, remove the unlock on their account in your Supabase dashboard.')
  if (!out.ok) return fail(404, 'not_found', 'That student no longer exists.')
  return json(200, { ok: true, unlock: null })
}

const validEmail = v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>"',;:\\()]+@[^\s@<>"',;:\\()]+\.[^\s@<>"',;:\\()]+$/.test(v)

// A message from a mentor never carries the mentor's name or address: it comes from "ELLTPulse", is signed by the
// team, and replies go to EMAIL_REPLY_TO when that is set (otherwise to the inbox of the sending Gmail account).
const senderName = () => 'ELLTPulse'
const replyAddress = () => (validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined)

const usedToday = (who, today) => (sent.get(who.id)?.day === today ? sent.get(who.id).count : 0)
const mailNotice = out => (out.problem ? { problem: out.problem, problemMessage: PROBLEM_TEXT[out.problem] } : {})

async function broadcast(e, who, body, req) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : ''
  const message = typeof body.message === 'string' ? body.message.trim().slice(0, 3000) : ''
  const ids = Array.isArray(body.userIds) ? [...new Set(body.userIds.filter(validId))] : []
  if (!subject || !message) return fail(400, 'bad_request', 'Write a subject and a message first.')
  if (!ids.length) return fail(400, 'bad_request', 'Choose at least one student.')
  if (ids.length > MAX_BROADCAST) return fail(413, 'too_many', `Send to at most ${MAX_BROADCAST} students per request.`)

  const today = new Date().toISOString().slice(0, 10)
  const used = usedToday(who, today)
  if (used + ids.length > DAILY_EMAIL_CAP) return fail(429, 'rate_limited', 'Daily email limit reached. Try again tomorrow.')

  // Resolve addresses on the server: the browser never gets to choose an arbitrary recipient.
  const people = []
  const accounts = e.service ? await adminUsersByIds(e, ids).catch(() => new Map()) : null
  for (const id of ids) {
    if (e.service) {
      const u = accounts.get(id)
      if (u?.email && !mentorEmails().includes(String(u.email).toLowerCase())) people.push({ id, email: u.email, name: u.user_metadata?.full_name || u.user_metadata?.name || '' })
    } else {
      const s = (await rest(e, who, `student_schedules?user_id=eq.${encodeURIComponent(id)}&select=user_email&limit=1`).catch(() => []))[0]
      if (s?.user_email) people.push({ id, email: s.user_email, name: '' })
    }
  }

  const origin = siteOrigin(process.env, req.url)
  const from = senderName(), replyTo = replyAddress()
  const messages = people.map(p => {
    const m = mentorMessage({ subject, message, name: p.name, origin })
    return { to: p.email, subject: m.subject, html: m.html, text: m.text, name: from, replyTo }
  })
  const out = await sendMail({ url: e.gas, secret: e.gasSecret, messages })
  sent.set(who.id, { day: today, count: used + out.sent })
  return json(200, { ok: true, sent: out.sent, failed: out.failed.map(i => people[i].id), skipped: ids.length - people.length, remaining: out.remaining, ...mailNotice(out) })
}

// Sends the mentor a preview of what students will receive. The recipient is always the signed-in,
// confirmed mentor's own address, never something the browser supplies.
async function testEmail(e, who, body, req) {
  if (!(e.gas && e.gasSecret)) return fail(409, 'needs_email', 'Email is not set up. Add APPS_SCRIPT_URL and APPS_SCRIPT_SECRET in your hosting settings.')
  const today = new Date().toISOString().slice(0, 10)
  const used = usedToday(who, today)
  if (used + 1 > DAILY_EMAIL_CAP) return fail(429, 'rate_limited', 'Daily email limit reached. Try again tomorrow.')

  const origin = siteOrigin(process.env, req.url)
  const me = firstName(who.name)
  let mail, from = senderName(), replyTo = replyAddress()
  if (SAMPLE_KINDS.includes(body.kind)) {
    // The automatic emails come from "ELLTPulse" and replies go only to EMAIL_REPLY_TO, exactly as students get them.
    from = 'ELLTPulse'
    replyTo = validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined
    const common = { name: me, origin, replyable: !!replyTo, unsubscribeUrl: await unsubscribeUrl(process.env, origin, who.id) }
    if (body.kind === 'reminder') mail = sampleReminder({ name: me, origin })
    else if (body.kind === 'welcome') mail = sampleWelcome(common)
    else if (body.kind === 'weekly') mail = sampleWeekly(common)
    else {
      const stage = [1, 2, 3].includes(Number(body.stage)) ? Number(body.stage) : 1
      mail = sampleComeBack({ ...common, variant: body.variant === 'start' ? 'start' : 'return', stage })
    }
  } else {
    const subject = typeof body.subject === 'string' ? body.subject.trim().slice(0, 120) : ''
    const message = typeof body.message === 'string' ? body.message.trim().slice(0, 3000) : ''
    if (!subject || !message) return fail(400, 'bad_request', 'Write a subject and a message first.')
    mail = mentorMessage({ subject, message, name: me, origin, test: true })
  }
  const out = await sendMail({
    url: e.gas, secret: e.gasSecret,
    messages: [{ to: who.email, subject: mail.subject, html: mail.html, text: mail.text, name: from, replyTo }],
  })
  sent.set(who.id, { day: today, count: used + out.sent })
  return json(200, { ok: true, sent: out.sent, to: who.email, remaining: out.remaining, ...mailNotice(out) })
}

// ── entry point ──────────────────────────────────────────────────────────────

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

  // Everyone may ask "am I a mentor?" and gets a quiet 200, so students never see an error for it.
  if (action === 'whoami' && !isMentor(who)) return json(200, { ok: true, mentor: false })
  if (!isMentor(who)) return fail(403, 'forbidden', 'This area is for mentors.')

  try {
    if (action === 'whoami') return await whoami(e, who)
    if (action === 'roster') return await roster(e, who, body)
    if (action === 'student') return await student(e, who, body)
    if (action === 'note') return await note(e, who, body)
    if (action === 'unlock') return await unlock(e, who, body)
    if (action === 'broadcast') return await broadcast(e, who, body, req)
    if (action === 'test_email') return await testEmail(e, who, body, req)
    return fail(400, 'bad_request', 'Unknown action.')
  } catch (err) {
    if (e.service && /^(admin|rest) (401|403)/.test(String(err?.message))) {
      return fail(502, 'bad_service_key', 'Supabase rejected the service key. Check SUPABASE_SERVICE_ROLE_KEY in your hosting settings.')
    }
    return fail(502, 'upstream', 'Could not reach the database. Please try again.')
  }
}
