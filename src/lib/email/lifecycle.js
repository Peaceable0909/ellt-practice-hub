// The rules for the emails that follow a student through ELLTPulse: a welcome, a come-back note when they stop practising,
// and a weekly summary. Pure functions: people and their results go in, a list of who should get what today comes out.
// Nothing here reads a database, the clock or the network, so every rule can be tested with made-up data.
//
// Three promises the rules keep (tests/lifecycle.test.mjs checks each):
//   1. A student gets at most ONE study email a day. The daily plan reminder comes first, then a come-back note, then the weekly summary.
//   2. Nobody is emailed who has not confirmed their address, who has unsubscribed, who is a mentor, or who switched their plan
//      emails off. A brand-new feature never sends a burst to everyone: each rule fires on one exact day, so only the students who
//      reach that day today are chosen.
//   3. Come-back notes stop after the third (two weeks without practice). Nobody is chased for ever.
import { activityDays, dayKey, daysBetween, planInfo, shiftDay, streakFrom, isELLT, isDET, isGame, isLocalOnly, SKILLS } from '../mentorInsights.js'
import { scoredRows, weekXp, isDaily5, isLearn } from '../game.js'

export const KINDS = ['welcome', 'nudge', 'weekly']
export const NUDGE_DAYS = [3, 7, 14]    // days without practice that bring the 1st, 2nd and 3rd come-back note
export const LOOKBACK_DAYS = 15         // how far back the job reads results: the last come-back day plus one
export const WELCOME_DAYS = 7           // an account older than this never gets a welcome (so switching the feature on welcomes nobody late)
export const WEEKLY_WEEKDAY = 1         // Monday, in UTC
export const MAX_NUDGES = 40            // most come-back notes in one run: a brake in case a rule is ever wrong
export const MAX_WEEKLY = 60

export const validEmail = v => typeof v === 'string' && v.length <= 254 && /^[^\s@<>"',;:\\()]+@[^\s@<>"',;:\\()]+\.[^\s@<>"',;:\\()]+$/.test(v)

/**
 * Which of the three emails are switched on. LIFECYCLE_EMAILS: empty, "on" or "all" means all three; "off" means none;
 * otherwise a list such as "welcome,weekly". A word that is not one of the three is ignored (a typo switches that email off).
 */
export function enabledKinds(env = {}) {
  const v = String(env.LIFECYCLE_EMAILS ?? '').trim().toLowerCase()
  if (!v || ['on', 'true', 'yes', 'all', '1'].includes(v)) return new Set(KINDS)
  if (['off', 'false', 'no', 'none', '0'].includes(v)) return new Set()
  return new Set(v.split(/[\s,;+]+/).filter(k => KINDS.includes(k)))
}

/** A person from the sign-in service's account record, in the shape the rules use. */
export function toPerson(u = {}) {
  return {
    id: u.id || '',
    email: String(u.email || '').trim(),
    confirmed: !!(u.email_confirmed_at || u.confirmed_at),
    createdAt: u.created_at || null,
    name: u.user_metadata?.full_name || u.user_metadata?.name || '',
    off: !!u.app_metadata?.email_off,           // unsubscribed from come-back and weekly emails (set by api/email.js only)
    welcomed: !!u.app_metadata?.welcomed,       // the day the welcome went out
  }
}

// ── the welcome ──────────────────────────────────────────────────────────────

/**
 * May this signed-in person be sent their welcome now? `person` is from toPerson; `hasResults` says whether they have already
 * saved any practice. The welcome is for people who have just joined and not yet started: anyone else would find it odd.
 * Returns { ok: true } or { ok: false, reason }.
 */
export function welcomeDecision({ person, now, hasResults = false, mentors = new Set() }) {
  if (!person?.id || !validEmail(person.email)) return { ok: false, reason: 'no_email' }
  if (!person.confirmed) return { ok: false, reason: 'unconfirmed' }
  if (mentors.has(person.email.toLowerCase())) return { ok: false, reason: 'mentor' }
  if (person.welcomed) return { ok: false, reason: 'already' }
  if (person.off) return { ok: false, reason: 'opted_out' }
  const made = Date.parse(person.createdAt)
  if (!Number.isFinite(made) || now - made > WELCOME_DAYS * 86400000 || made - now > 86400000) return { ok: false, reason: 'not_new' }
  if (hasResults) return { ok: false, reason: 'started' }
  return { ok: true }
}

// ── who is reachable at all ──────────────────────────────────────────────────

/** True when the student gets the daily plan reminder this morning (same test the reminder job uses). */
export function remindedToday(schedule, now) {
  if (!schedule || schedule.email_reminders !== true || !validEmail(schedule.user_email)) return false
  return planInfo(schedule, now, 0)?.state === 'active'
}

function reachable(p, sched, mentors) {
  if (!p.id || !validEmail(p.email) || !p.confirmed || p.off) return false
  if (mentors.has(p.email.toLowerCase())) return false
  if (sched && sched.email_reminders === false) return false      // they switched study emails off in their plan
  return true
}

// ── what a row is ────────────────────────────────────────────────────────────

/** 'learn' | 'daily5' | 'det' | 'mock' | 'listening' | 'reading' | 'writing' | 'speaking' | 'other' */
export function rowKind(r) {
  if (isLearn(r)) return 'learn'
  if (isDaily5(r)) return 'daily5'
  if (isDET(r)) return 'det'
  if (isGame(r)) return 'other'
  if (r?.is_mock) return 'mock'
  return isELLT(r) ? r.skill : 'other'
}

const KIND_WORDS = { learn: 'a Learn lesson', daily5: 'the Daily 5', det: 'Duolingo English Test practice', mock: 'a mock test', listening: 'Listening practice', reading: 'Reading practice', writing: 'Writing practice', speaking: 'Speaking practice' }
export const kindWords = k => KIND_WORDS[k] || 'a practice session'

/** What the student did on `day` (their newest real result that day), in words; 'a plan session' when only a ticked-off session shows. */
function lastKindOn(rows, day) {
  let best = null, bestAt = -1
  for (const r of rows) {
    if (isLocalOnly(r) || dayKey(r.completed_at, 0) !== day) continue
    const t = Date.parse(r.completed_at)
    if (t > bestAt) { best = r; bestAt = t }
  }
  return best ? kindWords(rowKind(best)) : 'a plan session'
}

const newest = (days, today) => { let last = null; for (const k of days) if (k <= today && (!last || k > last)) last = k; return last }

// ── the come-back note ───────────────────────────────────────────────────────

/**
 * Students to write to today. A student is picked on the exact day their pause reaches 3, 7 and 14 days, so each gets at most
 * three notes per pause, and a student who comes back and pauses again starts over.
 *   variant 'return'  they have practised before: counted from their last day of practice
 *   variant 'start'   they joined but never practised: counted from the day they joined
 * people: [toPerson]; rowsBy: Map id -> result rows from the last LOOKBACK_DAYS; schedBy: Map id -> student_schedules row.
 */
export function nudgesDue({ people, rowsBy, schedBy, now, mentors = new Set(), max = MAX_NUDGES }) {
  const today = dayKey(now, 0)
  const out = []
  for (const p of people) {
    const sched = schedBy.get(p.id) || null
    if (!reachable(p, sched, mentors) || remindedToday(sched, now)) continue
    const rows = rowsBy.get(p.id) || []
    const last = newest(activityDays(rows, sched?.completed_sessions, 0), today)
    let idle, variant
    if (last) { idle = daysBetween(last, today); variant = 'return' }
    else {
      const joined = dayKey(p.createdAt, 0)
      if (!joined) continue
      idle = daysBetween(joined, today); variant = 'start'
    }
    const stage = NUDGE_DAYS.indexOf(idle) + 1
    if (!stage) continue
    out.push({ userId: p.id, email: p.email, name: p.name, variant, stage, idle, lastDay: last, lastKind: last ? lastKindOn(rows, last) : null })
  }
  // If there are more than the brake allows, the freshest pauses come first: they are the ones most likely to return.
  return out.sort((a, b) => a.stage - b.stage || String(b.lastDay).localeCompare(String(a.lastDay)) || a.userId.localeCompare(b.userId)).slice(0, max)
}

// ── the weekly summary ───────────────────────────────────────────────────────

/** A week of practice, from Monday to Sunday (`to` is the Sunday, as a day key). */
export function weekStats(rows = [], completedSessions = null, to) {
  const from = shiftDay(to, -6)
  const days = activityDays(rows, completedSessions, 0)
  let daysActive = 0
  for (let i = 0; i < 7; i++) if (days.has(shiftDay(from, i))) daysActive++

  const kinds = { learn: 0, daily5: 0, det: 0, mock: 0, listening: 0, reading: 0, writing: 0, speaking: 0, other: 0 }
  let items = 0, elltBefore = 0
  for (const r of scoredRows(rows)) {
    const k = dayKey(r.completed_at, 0)
    if (!k) continue
    if (k >= from && k <= to) { kinds[rowKind(r)]++; items++ }
    if (k <= to && isELLT(r) && !r.is_mock) elltBefore++
  }
  // A skill to point at: only for students who take ELLT practice tests, and only when one of the four was skipped this week.
  let focus = null
  if (elltBefore >= 2) {
    const least = SKILLS.reduce((m, s) => (kinds[s] < kinds[m] ? s : m), SKILLS[0])
    if (kinds[least] === 0) focus = least
  }
  return {
    from, to, daysActive, items, kinds, focus,
    xp: weekXp(rows, to, 0), lastXp: weekXp(rows, shiftDay(to, -7), 0),
    streak: streakFrom(days, to),
  }
}

/** Students to send last week's summary to. Mondays only; a student who did nothing last week gets a come-back note instead. */
export function weeklyDue({ people, rowsBy, schedBy, now, mentors = new Set(), max = MAX_WEEKLY }) {
  if (new Date(now).getUTCDay() !== WEEKLY_WEEKDAY) return []
  const to = shiftDay(dayKey(now, 0), -1)
  const out = []
  for (const p of people) {
    const sched = schedBy.get(p.id) || null
    if (!reachable(p, sched, mentors) || remindedToday(sched, now)) continue
    const week = weekStats(rowsBy.get(p.id) || [], sched?.completed_sessions, to)
    if (week.daysActive < 1) continue
    out.push({ userId: p.id, email: p.email, name: p.name, week })
  }
  return out.sort((a, b) => b.week.daysActive - a.week.daysActive || a.userId.localeCompare(b.userId)).slice(0, max)
}

// ── everything for one morning ───────────────────────────────────────────────

/**
 * What the daily job sends, in the order it is sent. `kinds` is the set from enabledKinds. A student appears once at most:
 * a come-back note beats the weekly summary (someone who paused for three days on a Monday needs the nudge, not a report).
 * The caps apply after that, so a cut-off never lets one student in twice.
 */
export function lifecycleDue({ people, rowsBy, schedBy, now, mentors = new Set(), kinds = new Set(KINDS), maxNudges = MAX_NUDGES, maxWeekly = MAX_WEEKLY }) {
  const nudges = kinds.has('nudge') ? nudgesDue({ people, rowsBy, schedBy, now, mentors, max: maxNudges }) : []
  const taken = new Set(nudges.map(n => n.userId))
  const weekly = kinds.has('weekly')
    ? weeklyDue({ people, rowsBy, schedBy, now, mentors, max: Infinity }).filter(w => !taken.has(w.userId)).slice(0, maxWeekly)
    : []
  return { nudges, weekly }
}
