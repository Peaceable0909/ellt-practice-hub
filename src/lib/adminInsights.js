// Admin insights: the numbers on the owner's Admin screens, as pure functions shared by /api/admin (server) and the screens (browser).
// Nothing here touches the network, the DOM or the clock: callers pass `now` (ms) and `tz` (minutes east of UTC), so every number is
// reproducible and can be tested.
//
// Honest limits, written into the words the screens show:
//   - Practice is read for the last 30 days only (WINDOW_DAYS). So "never practised" is only certain for people who joined inside that
//     window; for older accounts the screens say "no practice in 30 days".
//   - People on the staff lists (mentors and admins) are left out of every learner number, so testing the site does not look like growth.
import { SKILLS, dayKey, shiftDay, daysBetween, examInfo, isLocalOnly } from './mentorInsights.js'
import { readUnlock } from './learn/access.js'
import { validEmail } from './email/lifecycle.js'

export const WINDOW_DAYS = 30
export const PAGE_SIZE = 25

const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v)
const round1 = x => Math.round(x * 10) / 10

// ── what a saved row is ──────────────────────────────────────────────────────

/** 'learn' (a Learn lesson), 'game' (the Daily 5 and other games), 'det' (Duolingo practice), a skill (an ELLT-style test), or 'other'. */
export function kindOf(r) {
  const id = typeof r?.test_id === 'string' ? r.test_id : ''
  if (id.startsWith('det:')) return 'det'
  if (id.startsWith('game:learn:')) return 'learn'
  if (id.startsWith('game:')) return 'game'
  return SKILLS.includes(r?.skill) ? r.skill : 'other'
}

export const KIND_ORDER = ['learn', 'game', 'listening', 'reading', 'writing', 'speaking', 'det', 'other']
export const KIND_LABEL = {
  learn: 'Learn lessons', game: 'Daily 5 and games', listening: 'Listening tests', reading: 'Reading tests',
  writing: 'Writing tests', speaking: 'Speaking tests', det: 'Duolingo (DET) practice', other: 'Other',
}
const KIND_ONE = {
  learn: 'a Learn lesson', game: 'a Daily 5 game', listening: 'a Listening test', reading: 'a Reading test',
  writing: 'a Writing test', speaking: 'a Speaking test', det: 'DET practice', other: 'a practice item',
}

/** One saved row in plain words: { kind, what: 'a Reading test', title, score: 'Band 6.5' | '7/10' | '' }. */
export function describeRow(r) {
  const kind = kindOf(r)
  const band = Number(r?.band_score)
  const total = Number(r?.total)
  const score = band > 0 ? `Band ${round1(band)}` : total > 0 && Number.isFinite(Number(r.score)) ? `${Number(r.score)}/${total}` : ''
  return { kind, what: KIND_ONE[kind], title: clip(r?.test_title, 70), score }
}

/** "just now", "5 min ago", "3 hours ago", "2 days ago", "4 months ago". */
export function timeAgo(when, now = Date.now()) {
  const t = typeof when === 'number' ? when : Date.parse(when)
  if (!Number.isFinite(t)) return ''
  const s = Math.floor((now - t) / 1000)
  if (s < 45) return 'just now'
  const m = Math.floor(s / 60)
  if (m < 60) return `${Math.max(1, m)} min ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h} ${h === 1 ? 'hour' : 'hours'} ago`
  const d = Math.floor(h / 24)
  if (d < 30) return `${d} ${d === 1 ? 'day' : 'days'} ago`
  const mo = Math.floor(d / 30)
  if (mo < 12) return `${mo} ${mo === 1 ? 'month' : 'months'} ago`
  const y = Math.floor(d / 365)
  return `${y} ${y === 1 ? 'year' : 'years'} ago`
}

// ── one account, as a list row ───────────────────────────────────────────────

function providerOf(u) {
  const list = Array.isArray(u?.app_metadata?.providers) ? u.app_metadata.providers : []
  const p = clip(u?.app_metadata?.provider, 20) || clip(list[0], 20) || 'email'
  return p
}

/** What a person did in the window, from their result rows: { n, last (ms), days:Set, learn (Learn lessons), ai (writing and speaking tests) }. Local-only rows (never saved to the account) are skipped. */
export function statsByUser(rows, tz = 0) {
  const by = new Map()
  for (const r of rows) {
    if (!r || isLocalOnly(r)) continue
    const t = Date.parse(r.completed_at)
    if (!Number.isFinite(t)) continue
    let s = by.get(r.user_id)
    if (!s) { s = { n: 0, last: 0, days: new Set(), learn: 0, ai: 0 }; by.set(r.user_id, s) }
    s.n++
    const kind = kindOf(r)
    if (kind === 'learn') s.learn++
    else if (kind === 'writing' || kind === 'speaking') s.ai++
    if (t > s.last) s.last = t
    const k = dayKey(t, tz)
    if (k) s.days.add(k)
  }
  return by
}

/**
 * The light row the lists use. `u` is the account from the sign-in service, `stat` the person's entry from statsByUser (or null:
 * no practice in the window), `staff` a Set of lower-case addresses of mentors and admins, `hasPlan` whether they have a study plan
 * (true or false, or null when the plans could not be read, so nobody is called "without a plan" by mistake).
 */
export function accountRow(u, { now, tz = 0, staff = new Set(), stat = null, hasPlan = null }) {
  const um = isObj(u.user_metadata) ? u.user_metadata : {}
  const am = isObj(u.app_metadata) ? u.app_metadata : {}
  const email = String(u.email || '')
  const today = dayKey(now, tz)
  const joinDay = u.created_at ? dayKey(u.created_at, tz) : null
  const unlock = readUnlock(am.unlocks?.learn)
  const lastMs = stat?.last || 0
  const exam = examInfo(um.exam, now, tz)
  return {
    id: u.id,
    name: clip(um.full_name || um.name, 60) || email.split('@')[0] || 'Unknown',
    email,
    joinedAt: u.created_at || null,
    joinedDays: joinDay ? Math.max(0, daysBetween(joinDay, today)) : null,
    lastSignInAt: u.last_sign_in_at || null,
    lastActiveAt: lastMs ? new Date(lastMs).toISOString() : null,
    daysSinceActive: lastMs ? Math.max(0, daysBetween(dayKey(lastMs, tz), today)) : null,
    practised: !!stat,
    attempts: stat?.n || 0,
    activeDays: stat?.days?.size || 0,
    confirmed: !!(u.email_confirmed_at || u.confirmed_at),
    blocked: Date.parse(u.banned_until) > now,
    provider: providerOf(u),
    course: unlock ? (unlock.provider === 'mentor' ? 'gift' : 'paid') : null,
    emailOff: !!am.email_off,
    welcomed: !!am.welcomed,
    staff: staff.has(email.toLowerCase()),
    examDate: exam ? exam.date : null,
    examDays: exam ? exam.daysLeft : null,          // days to go (0 = today, negative = it has passed)
    hasPlan: hasPlan === null ? null : !!hasPlan,
    learnLessons: stat?.learn || 0,                 // Learn lessons done in the window
    aiTries: stat?.ai || 0,                         // writing and speaking tests done in the window
  }
}

/** True when a message may be sent to this person: a confirmed, working address, not blocked, not unsubscribed. */
export const mailable = row => !!row.confirmed && !row.blocked && !row.emailOff && validEmail(row.email)

// ── filters, audiences ───────────────────────────────────────────────────────

/** How the groups are laid out: the People screen shows one row of buttons for each, the Email screen one heading in its list. */
export const GROUP_SETS = [
  { key: 'people', label: 'People' },
  { key: 'practice', label: 'Practice' },
  { key: 'exam', label: 'Exam date' },
  { key: 'plan', label: 'Study plan and course' },
  { key: 'account', label: 'Account' },
]

/**
 * Groups of people. `test(row)` decides who is in; staff are in none of them except "everyone" and "staff".
 * The exam groups use the date a student typed into the app, the plan groups use whether they made a study plan, and the practice
 * groups look at the last WINDOW_DAYS days only.
 */
export const GROUPS = [
  { key: 'all', set: 'people', label: 'Everyone', test: () => true },
  { key: 'new7', set: 'people', label: 'Joined this week', test: r => !r.staff && r.joinedDays != null && r.joinedDays < 7 },
  { key: 'new30', set: 'people', label: 'Joined this month', test: r => !r.staff && r.joinedDays != null && r.joinedDays < WINDOW_DAYS },
  { key: 'notstarted', set: 'people', label: 'Not started yet', test: r => !r.staff && r.confirmed && !r.practised && r.joinedDays != null && r.joinedDays >= 1 && r.joinedDays < WINDOW_DAYS },
  { key: 'active7', set: 'practice', label: 'Practised this week', test: r => !r.staff && r.daysSinceActive != null && r.daysSinceActive < 7 },
  { key: 'quiet', set: 'practice', label: 'Quiet (7+ days)', test: r => !r.staff && r.confirmed && (r.practised ? r.daysSinceActive >= 7 : r.joinedDays != null && r.joinedDays >= WINDOW_DAYS) },
  { key: 'regulars', set: 'practice', label: 'Practising most days', test: r => !r.staff && r.activeDays >= 5 },
  { key: 'learn', set: 'practice', label: 'Doing Learn lessons', test: r => !r.staff && r.learnLessons > 0 },
  { key: 'ai', set: 'practice', label: 'Writing or speaking', test: r => !r.staff && r.aiTries > 0 },
  { key: 'exam7', set: 'exam', label: 'Exam in 7 days', test: r => !r.staff && r.examDays != null && r.examDays >= 0 && r.examDays <= 7 },
  { key: 'exam30', set: 'exam', label: 'Exam in 30 days', test: r => !r.staff && r.examDays != null && r.examDays >= 0 && r.examDays <= 30 },
  { key: 'examdone', set: 'exam', label: 'Exam just passed', test: r => !r.staff && r.examDays != null && r.examDays < 0 && r.examDays >= -30 },
  { key: 'noexam', set: 'exam', label: 'No exam date', test: r => !r.staff && r.confirmed && r.examDays == null },
  { key: 'hasplan', set: 'plan', label: 'Have a study plan', test: r => !r.staff && r.hasPlan === true },
  { key: 'noplan', set: 'plan', label: 'No study plan', test: r => !r.staff && r.confirmed && r.hasPlan === false },
  { key: 'course', set: 'plan', label: 'Full course', test: r => !r.staff && !!r.course },
  { key: 'unconfirmed', set: 'account', label: 'Not confirmed', test: r => !r.staff && !r.confirmed },
  { key: 'emailoff', set: 'account', label: 'Emails off', test: r => !r.staff && !!r.emailOff },
  { key: 'blocked', set: 'account', label: 'Blocked', test: r => r.blocked },
  { key: 'staff', set: 'account', label: 'Staff', test: r => r.staff },
]
const GROUP_BY_KEY = new Map(GROUPS.map(g => [g.key, g]))
export const isGroup = key => GROUP_BY_KEY.has(key)

/** The groups that make sense to email (people who cannot be reached are never in them, and the server checks again at send time). */
export const AUDIENCES = [
  { key: 'all', set: 'people', label: 'Everyone', hint: 'Every confirmed account that has not unsubscribed, staff accounts included.' },
  { key: 'new7', set: 'people', label: 'Joined this week', hint: 'A welcome, or a first nudge to start practising.' },
  { key: 'notstarted', set: 'people', label: 'Joined but not started', hint: 'Signed up in the last 30 days and have not done any practice.' },
  { key: 'active7', set: 'practice', label: 'Practised this week', hint: 'Your most active people. Good for news and thanks.' },
  { key: 'quiet', set: 'practice', label: 'Quiet for 7 days or more', hint: 'Practised before, but not in the last week.' },
  { key: 'regulars', set: 'practice', label: 'Practising most days', hint: 'Practised on 5 or more different days in the last 30. A good moment to thank them or ask for their opinion.' },
  { key: 'learn', set: 'practice', label: 'Doing Learn lessons', hint: 'Finished at least one Learn lesson in the last 30 days. Good for news about new units.' },
  { key: 'ai', set: 'practice', label: 'Writing or speaking', hint: 'Used writing or speaking feedback in the last 30 days.' },
  { key: 'exam7', set: 'exam', label: 'Exam in the next 7 days', hint: 'They typed an exam date that is this week. A short good-luck note and a last-days checklist fit well.' },
  { key: 'exam30', set: 'exam', label: 'Exam in the next 30 days', hint: 'They typed an exam date within the month, including the people whose exam is this week.' },
  { key: 'examdone', set: 'exam', label: 'Exam in the last 30 days', hint: 'Their exam date has just passed. Ask how it went.' },
  { key: 'noexam', set: 'exam', label: 'No exam date yet', hint: 'Confirmed, but never told the app when their exam is. A nudge to add it.' },
  { key: 'hasplan', set: 'plan', label: 'Have a study plan', hint: 'They made a plan in the app.' },
  { key: 'noplan', set: 'plan', label: 'No study plan yet', hint: 'Confirmed, but never made a plan. A nudge with the plan page as the button.' },
  { key: 'course', set: 'plan', label: 'Have the full course', hint: 'People who paid for it or were given it.' },
]
export const isAudience = key => AUDIENCES.some(a => a.key === key)

/** Who is in an audience, from the account rows. */
export function audienceRows(rows, key) {
  const g = GROUP_BY_KEY.get(key)
  return g && isAudience(key) ? rows.filter(r => g.test(r)) : []
}

// ── the lists ────────────────────────────────────────────────────────────────

export const SORTS = {
  joined: (a, b) => String(b.joinedAt || '').localeCompare(String(a.joinedAt || '')),
  active: (a, b) => (b.lastActiveAt ? Date.parse(b.lastActiveAt) : 0) - (a.lastActiveAt ? Date.parse(a.lastActiveAt) : 0),
  signin: (a, b) => String(b.lastSignInAt || '').localeCompare(String(a.lastSignInAt || '')),
  attempts: (a, b) => b.attempts - a.attempts,
  name: (a, b) => a.name.localeCompare(b.name),
  email: (a, b) => a.email.localeCompare(b.email),
}

/**
 * The Users list: filter, search, sort and cut one page. `rows` are accountRow results.
 * Returns { rows, total, page, pages, counts } where counts has the size of every group (for the filter buttons).
 */
export function listUsers(rows, { q = '', filter = 'all', sort = 'joined', page = 1, per = PAGE_SIZE } = {}) {
  const counts = Object.fromEntries(GROUPS.map(g => [g.key, 0]))
  for (const r of rows) for (const g of GROUPS) if (g.test(r)) counts[g.key]++
  const test = (GROUP_BY_KEY.get(filter) || GROUP_BY_KEY.get('all')).test
  const needle = String(q || '').trim().toLowerCase().slice(0, 80)
  const matched = rows.filter(r => test(r) && (!needle || r.name.toLowerCase().includes(needle) || r.email.toLowerCase().includes(needle) || r.id.toLowerCase().startsWith(needle)))
  matched.sort(SORTS[sort] || SORTS.joined)
  const size = Math.max(5, Math.min(100, Math.floor(Number(per)) || PAGE_SIZE))
  const pages = Math.max(1, Math.ceil(matched.length / size))
  const at = Math.max(1, Math.min(pages, Math.floor(Number(page)) || 1))
  return { rows: matched.slice((at - 1) * size, at * size), total: matched.length, page: at, pages, counts }
}

// ── the overview ─────────────────────────────────────────────────────────────

/**
 * Everything on the Overview screen.
 *   users      accounts from the sign-in service
 *   rows       result rows from the last WINDOW_DAYS days (light columns are enough)
 *   schedules  student_schedules rows (user_id, email_reminders)
 *   staff      Set of lower-case addresses of mentors and admins
 */
export function buildOverview({ users, rows, schedules = [], now, tz = 0, staff = new Set(), days = WINDOW_DAYS }) {
  const planIds = Array.isArray(schedules) ? new Set(schedules.map(s => s.user_id)) : null   // null: the plans could not be read
  const today = dayKey(now, tz)
  const slots = Array.from({ length: days }, (_, i) => ({ day: shiftDay(today, i - (days - 1)), signups: 0, active: new Set(), attempts: 0 }))
  const slotOf = new Map(slots.map(s => [s.day, s]))
  const stats = statsByUser(rows, tz)
  const people = users.map(u => accountRow(u, { now, tz, staff, stat: stats.get(u.id) || null, hasPlan: planIds ? planIds.has(u.id) : null }))
  const learners = people.filter(p => !p.staff)
  const learnerIds = new Set(learners.map(p => p.id))

  const kpi = {
    accounts: people.length,
    learners: learners.length,
    staff: people.length - learners.length,
    confirmed: learners.filter(p => p.confirmed).length,
    unconfirmed: learners.filter(p => !p.confirmed).length,
    blocked: people.filter(p => p.blocked).length,
    new: { today: 0, week: 0, month: 0 },
    active: { today: 0, week: 0, month: 0 },
    attempts: { today: 0, week: 0, month: 0 },
    ai: { week: 0, month: 0 },
    notStarted: learners.filter(GROUP_BY_KEY.get('notstarted').test).length,
    quiet: learners.filter(GROUP_BY_KEY.get('quiet').test).length,
    examWeek: learners.filter(GROUP_BY_KEY.get('exam7').test).length,
    activation: null,
    course: { paid: learners.filter(p => p.course === 'paid').length, gift: learners.filter(p => p.course === 'gift').length },
    emailOff: learners.filter(p => p.emailOff).length,
    welcomed: learners.filter(p => p.welcomed).length,
    withPlan: 0,
    remindersOn: 0,
  }

  let newInWindow = 0, newAndPractised = 0
  for (const p of learners) {
    const k = p.joinedAt ? dayKey(p.joinedAt, tz) : null
    const slot = k ? slotOf.get(k) : null
    if (slot) slot.signups++
    if (p.joinedDays != null) {
      if (p.joinedDays === 0) kpi.new.today++
      if (p.joinedDays < 7) kpi.new.week++
      if (p.joinedDays < days) { kpi.new.month++; newInWindow++; if (p.practised) newAndPractised++ }
    }
  }
  kpi.activation = newInWindow ? Math.round((newAndPractised / newInWindow) * 100) : null

  const kinds = Object.fromEntries(KIND_ORDER.map(k => [k, { attempts: 0, users: new Set() }]))
  const activeWho = [new Set(), new Set(), new Set()]   // today, 7 days, whole window
  for (const r of rows) {
    if (!r || isLocalOnly(r) || !learnerIds.has(r.user_id)) continue
    const k = dayKey(r.completed_at, tz)
    const slot = k ? slotOf.get(k) : null
    if (!slot) continue
    const ago = daysBetween(k, today)
    slot.attempts++
    slot.active.add(r.user_id)
    kpi.attempts.month++
    activeWho[2].add(r.user_id)
    if (ago < 7) { kpi.attempts.week++; activeWho[1].add(r.user_id) }
    if (ago === 0) { kpi.attempts.today++; activeWho[0].add(r.user_id) }
    const kind = kindOf(r)
    kinds[kind].attempts++
    kinds[kind].users.add(r.user_id)
    if (kind === 'writing' || kind === 'speaking') { kpi.ai.month++; if (ago < 7) kpi.ai.week++ }
  }
  kpi.active = { today: activeWho[0].size, week: activeWho[1].size, month: activeWho[2].size }

  for (const s of schedules || []) {
    if (!learnerIds.has(s.user_id)) continue
    kpi.withPlan++
    if (s.email_reminders !== false) kpi.remindersOn++
  }

  // Who the morning summary names: people who joined today or yesterday, and the exams in the next week.
  const recent = learners.filter(p => p.joinedDays != null && p.joinedDays <= 1).sort(SORTS.joined).slice(0, 30)
    .map(p => ({ id: p.id, name: p.name, joinedAt: p.joinedAt, confirmed: p.confirmed, practised: p.practised }))
  const examSoon = learners.filter(GROUP_BY_KEY.get('exam7').test).sort((a, b) => a.examDays - b.examDays).slice(0, 10)
    .map(p => ({ id: p.id, name: p.name, days: p.examDays }))

  const names = new Map(people.map(p => [p.id, p]))
  const newest = [...learners].sort(SORTS.joined).slice(0, 8)
    .map(p => ({ id: p.id, name: p.name, email: p.email, joinedAt: p.joinedAt, confirmed: p.confirmed, practised: p.practised, provider: p.provider }))
  const latest = rows.filter(r => r && !isLocalOnly(r) && learnerIds.has(r.user_id))
    .sort((a, b) => String(b.completed_at).localeCompare(String(a.completed_at))).slice(0, 12)
    .map(r => ({ at: r.completed_at, userId: r.user_id, name: names.get(r.user_id)?.name || 'Someone', ...describeRow(r) }))

  return {
    generatedAt: new Date(now).toISOString(),
    windowDays: days,
    kpi,
    series: slots.map(s => ({ day: s.day, signups: s.signups, active: s.active.size, attempts: s.attempts })),
    kinds: KIND_ORDER.filter(k => kinds[k].attempts > 0).map(k => ({ kind: k, label: KIND_LABEL[k], attempts: kinds[k].attempts, users: kinds[k].users.size })),
    newest,
    latest,
    recent,
    examSoon,
  }
}

/**
 * The facts for the owner's morning summary email, taken from the overview (buildOverview) so the email and the Overview screen can
 * never disagree. "Yesterday" is the day before the last day of the overview's series, in the time zone the overview was built for
 * (the morning job always builds it for UTC, and the email says so).
 */
export function digestData(o) {
  const series = Array.isArray(o?.series) ? o.series : []
  const y = series.length >= 2 ? series[series.length - 2] : { day: '', signups: 0, active: 0, attempts: 0 }
  const k = o?.kpi || { new: {}, active: {}, attempts: {} }
  const n = v => Math.max(0, Math.floor(Number(v) || 0))
  return {
    day: series.length ? series[series.length - 1].day : '',
    yesterday: { day: y.day, signups: n(y.signups), active: n(y.active), attempts: n(y.attempts) },
    week: { signups: n(k.new.week), active: n(k.active.week), attempts: n(k.attempts.week) },
    learners: n(k.learners),
    activeMonth: n(k.active.month),
    recent: Array.isArray(o?.recent) ? o.recent : [],
    examSoon: Array.isArray(o?.examSoon) ? o.examSoon : [],
    look: { notStarted: n(k.notStarted), quiet: n(k.quiet), unconfirmed: n(k.unconfirmed), examWeek: n(k.examWeek), emailOff: n(k.emailOff) },
  }
}

// ── the activity feed ────────────────────────────────────────────────────────

/**
 * The newest things that happened, mixed together: people joining, people signing in, people practising. Pass the result rows
 * newest first (the server asks for at most `limit` of them), and `before` (an ISO time) to read the next page back in time.
 * Returns { events, next } where next is the time to pass as `before` for more, or null when that was everything.
 */
export function buildActivity({ users, rows, before = null, limit = 40, staff = new Set(), includeStaff = false, now = Date.now() }) {
  const cutoff = before ? Date.parse(before) : Infinity
  const byId = new Map(users.map(u => [u.id, u]))
  const nameOf = u => clip(u?.user_metadata?.full_name || u?.user_metadata?.name, 60) || String(u?.email || '').split('@')[0] || 'Someone'
  const isStaff = u => !!u && staff.has(String(u.email || '').toLowerCase())
  const events = []
  for (const u of users) {
    if (!includeStaff && isStaff(u)) continue
    const joined = Date.parse(u.created_at)
    if (Number.isFinite(joined) && joined < cutoff) events.push({ type: 'signup', at: new Date(joined).toISOString(), userId: u.id, name: nameOf(u), confirmed: !!(u.email_confirmed_at || u.confirmed_at), provider: providerOf(u) })
    const seen = Date.parse(u.last_sign_in_at)
    if (Number.isFinite(seen) && seen < cutoff && seen - joined > 120000) events.push({ type: 'signin', at: new Date(seen).toISOString(), userId: u.id, name: nameOf(u) })
  }
  for (const r of rows) {
    if (!r || isLocalOnly(r)) continue
    const t = Date.parse(r.completed_at)
    if (!Number.isFinite(t) || t >= cutoff) continue
    const u = byId.get(r.user_id)
    if (!includeStaff && isStaff(u)) continue
    events.push({ type: 'practice', at: new Date(t).toISOString(), userId: r.user_id, name: nameOf(u), ...describeRow(r) })
  }
  events.sort((a, b) => b.at.localeCompare(a.at))
  const page = events.slice(0, limit)
  return { events: page, next: events.length > limit && page.length ? page[page.length - 1].at : null, generatedAt: new Date(now).toISOString() }
}

/** Groups what the history table holds (one row per sending batch) into one line per email campaign, newest first. */
export function groupCampaigns(logRows) {
  const by = new Map()
  for (const r of logRows) {
    if (r?.kind !== 'email' || !isObj(r.detail) || !r.detail.campaign) continue
    const id = String(r.detail.campaign)
    let c = by.get(id)
    if (!c) { c = { campaign: id, subject: clip(r.detail.subject, 120), audience: clip(r.detail.audience, 30), by: clip(r.admin, 80), firstAt: r.at, lastAt: r.at, sent: 0, failed: 0, skipped: 0 }; by.set(id, c) }
    c.sent += Number(r.detail.sent) || 0
    c.failed += Number(r.detail.failed) || 0
    c.skipped += Number(r.detail.skipped) || 0
    if (String(r.at) < String(c.firstAt)) c.firstAt = r.at
    if (String(r.at) > String(c.lastAt)) c.lastAt = r.at
  }
  return [...by.values()].sort((a, b) => String(b.lastAt).localeCompare(String(a.lastAt)))
}

// ── browser helpers that need no network ─────────────────────────────────────

/** A short, stable id for one email, made from its words: sending the exact same email twice cannot reach anyone twice. */
export async function campaignId(parts) {
  const bytes = new TextEncoder().encode(parts.map(p => String(p ?? '')).join('\u0001'))
  const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(digest)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('')
}

/** The people on a CSV row, for the spreadsheet download. */
export function usersCsv(rows) {
  const cell = v => {
    let s = v == null ? '' : String(v)
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`           // a spreadsheet must never run a name as a formula
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const yesNo = v => (v == null ? '' : v ? 'yes' : 'no')
  const head = ['Name', 'Email', 'Joined', 'Last signed in', 'Last practised', 'Practice in 30 days', 'Confirmed', 'Blocked', 'Full course', 'Emails off', 'Staff', 'Signed up with', 'Exam date', 'Study plan', 'Learn lessons in 30 days']
  const lines = rows.map(r => [r.name, r.email, r.joinedAt, r.lastSignInAt, r.lastActiveAt, r.attempts, r.confirmed ? 'yes' : 'no', r.blocked ? 'yes' : 'no', r.course || '', r.emailOff ? 'yes' : 'no', r.staff ? 'yes' : 'no', r.provider, r.examDate || '', yesNo(r.hasPlan), r.learnLessons ?? 0].map(cell).join(','))
  return [head.join(','), ...lines].join('\n')
}
