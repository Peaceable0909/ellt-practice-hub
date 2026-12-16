// Mentor insights: who practised, who is slipping, who deserves a shout-out.
//
// Pure functions shared by /api/mentor (server) and the mentor screens (browser). Nothing here
// touches the network, the DOM or the clock: callers pass `now` (ms) and `tz` (minutes east of
// UTC, e.g. +60 for UTC+1) so every number is reproducible and can be unit-tested.

import { readAvatar } from './avatar.js'
import { readUnlock } from './learn/access.js'

export const SKILLS = ['listening', 'reading', 'writing', 'speaking']
const DAY_MS = 86400000
const PERIOD_DAYS = { '1_week': 7, '2_weeks': 14, '3_weeks': 21, '1_month': 30 }
export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 75, 100]

// ── days ─────────────────────────────────────────────────────────────────────
//
// A roster of a few hundred students means tens of thousands of dates, and the server has a small
// CPU budget, so day maths works on whole numbers and remembers the text form of each day.

const KEY_OF_DAY = new Map()   // days since 1970 -> 'YYYY-MM-DD'
const MS_OF_KEY = new Map()    // 'YYYY-MM-DD'    -> ms at 00:00 UTC
const CACHE_MAX = 4000

function keyOfDayNum(n) {
  let k = KEY_OF_DAY.get(n)
  if (k === undefined) {
    if (KEY_OF_DAY.size > CACHE_MAX) KEY_OF_DAY.clear()
    k = new Date(n * DAY_MS).toISOString().slice(0, 10)
    KEY_OF_DAY.set(n, k)
  }
  return k
}

function msOfKey(key) {
  let v = MS_OF_KEY.get(key)
  if (v === undefined) {
    if (MS_OF_KEY.size > CACHE_MAX) MS_OF_KEY.clear()
    v = Date.parse(`${key}T00:00:00Z`)
    MS_OF_KEY.set(key, v)
  }
  return v
}

/** 'YYYY-MM-DD' of the local day containing `when` (Date, ms or ISO string). */
export function dayKey(when, tz = 0) {
  const t = when instanceof Date ? when.getTime() : typeof when === 'number' ? when : Date.parse(when)
  if (!Number.isFinite(t)) return null
  const n = Math.floor((t + tz * 60000) / DAY_MS)
  return Math.abs(n) > 99999999 ? null : keyOfDayNum(n)
}

export function shiftDay(key, n) {
  return keyOfDayNum(Math.round(msOfKey(key) / DAY_MS) + n)
}

/** Whole days from day key `a` to day key `b` (negative when b is earlier). */
export function daysBetween(a, b) {
  return Math.round((msOfKey(b) - msOfKey(a)) / DAY_MS)
}

// Each result row's timestamp is parsed once, however many questions we ask about it.
const STAMPS = new WeakMap()
function stampOf(r) {
  const at = r.completed_at
  const hit = STAMPS.get(r)
  if (hit && hit.at === at) return hit.t
  const t = Date.parse(at)
  STAMPS.set(r, { at, t })
  return t
}

// ── what kind of row is it ───────────────────────────────────────────────────

const testId = r => (typeof r?.test_id === 'string' ? r.test_id : '')
export const isDET = r => testId(r).startsWith('det:')
export const isGame = r => testId(r).startsWith('game:')
export const isLocalOnly = r => testId(r) === 'daily_challenge' || testId(r) === 'vocab_daily'
/** A real ELLT/IELTS-style attempt (mock sections included). DET practice and games are scored on their own scales. */
export const isELLT = r => SKILLS.includes(r?.skill) && !isDET(r) && !isGame(r) && !isLocalOnly(r)

/** One comparable 0-100 number per row: band as a share of 9, otherwise percent correct. */
export function rowPct(r) {
  const band = Number(r?.band_score)
  if (band > 0) return (band / 9) * 100
  const total = Number(r?.total)
  if (total > 0) return (Number(r.score) / total) * 100
  return null
}

const mean = a => a.reduce((s, x) => s + x, 0) / a.length
const round1 = x => Math.round(x * 10) / 10
const clip = (s, n) => (typeof s === 'string' ? s.trim().slice(0, n) : '')
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
const cap = s => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s)

// ── activity, streaks ────────────────────────────────────────────────────────

/** Set of day keys on which the student did anything: a saved result, or a plan session ticked off. */
export function activityDays(rows = [], completedSessions = null, tz = 0) {
  const days = new Set()
  for (const r of rows) {
    if (isLocalOnly(r)) continue
    const k = dayKey(stampOf(r), tz)
    if (k) days.add(k)
  }
  if (completedSessions && typeof completedSessions === 'object') {
    for (const v of Object.values(completedSessions)) {
      const k = typeof v === 'string' ? dayKey(v, tz) : null
      if (k) days.add(k)
    }
  }
  return days
}

/** Consecutive active days ending today. A day still in progress (nothing yet today) does not break it. */
export function streakFrom(days, todayKey) {
  let k = days.has(todayKey) ? todayKey : shiftDay(todayKey, -1)
  let n = 0
  while (days.has(k)) { n++; k = shiftDay(k, -1) }
  return n
}

export function longestStreak(days) {
  let best = 0, run = 0, prev = null
  for (const k of [...days].sort()) {
    run = prev && daysBetween(prev, k) === 1 ? run + 1 : 1
    if (run > best) best = run
    prev = k
  }
  return best
}

/** Newest activity as ms since epoch, or null. */
export function lastActivityMs(rows = [], completedSessions = null) {
  let last = 0
  for (const r of rows) {
    if (isLocalOnly(r)) continue
    const t = stampOf(r)
    if (t > last) last = t
  }
  if (completedSessions && typeof completedSessions === 'object') {
    for (const v of Object.values(completedSessions)) {
      const t = typeof v === 'string' ? Date.parse(v) : NaN
      if (t > last) last = t
    }
  }
  return last || null
}

// ── scores ───────────────────────────────────────────────────────────────────

/** Per skill: attempts, averages, the last three vs the three before (trend) and the best earlier score. */
export function skillStats(rows = []) {
  const buckets = Object.fromEntries(SKILLS.map(k => [k, []]))
  for (const r of rows) if (isELLT(r)) buckets[r.skill].push(r)
  const out = {}
  for (const skill of SKILLS) {
    const mine = buckets[skill].sort((a, b) => stampOf(a) - stampOf(b))
    const withPct = mine.map(r => ({ r, p: rowPct(r) })).filter(x => x.p != null)
    const pcts = withPct.map(x => x.p)
    const banded = mine.filter(r => Number(r.band_score) > 0)
    const scored = mine.filter(r => Number(r.total) > 0)
    const last3 = pcts.slice(-3)
    const prev3 = pcts.slice(-6, -3)
    const lastRow = withPct.length ? withPct[withPct.length - 1] : null
    out[skill] = {
      n: mine.length,
      avgBand: banded.length ? round1(mean(banded.map(r => Number(r.band_score)))) : null,
      avgPct: scored.length ? Math.round(mean(scored.map(r => Number(r.score) / Number(r.total))) * 100) : null,
      meanPct: pcts.length ? Math.round(mean(pcts)) : null,
      recentPct: last3.length ? Math.round(mean(last3)) : null,
      trend: last3.length === 3 && prev3.length === 3 ? Math.round(mean(last3) - mean(prev3)) : null,
      last: lastRow ? { pct: Math.round(lastRow.p), band: Number(lastRow.r.band_score) > 0 ? Number(lastRow.r.band_score) : null, at: lastRow.r.completed_at } : null,
      bestBeforePct: pcts.length > 1 ? Math.round(Math.max(...pcts.slice(0, -1))) : null,
    }
  }
  return out
}

/** Duolingo English Test practice, summarised separately because it has its own scale. */
export function detSummary(rows = []) {
  const det = rows.filter(isDET)
  if (!det.length) return { sessions: 0, items: 0, avgPct: null }
  const sessions = new Set(det.map(r => String(testId(r).split(':')[2] || '').split('-')[0]))
  const scored = det.filter(r => Number(r.total) > 0)
  return {
    sessions: sessions.size,
    items: det.length,
    avgPct: scored.length ? Math.round(mean(scored.map(r => Number(r.score) / Number(r.total))) * 100) : null,
  }
}

// ── plan and exam ────────────────────────────────────────────────────────────

/** Where the student is in their study plan. `completed_sessions` keys look like day_3_morning. */
export function planInfo(schedule, nowMs, tz = 0) {
  if (!schedule?.start_date) return null
  const totalDays = PERIOD_DAYS[schedule.period] || 30
  const dayNum = daysBetween(String(schedule.start_date).slice(0, 10), dayKey(nowMs, tz)) + 1
  const keys = Object.keys(schedule.completed_sessions || {})
  const daysTouched = new Set(keys.map(k => (/^day_(\d+)_/.exec(k) || [])[1]).filter(Boolean)).size
  const elapsed = Math.min(Math.max(dayNum, 0), totalDays)
  return {
    period: schedule.period || null,
    totalDays,
    dayNum,
    state: dayNum < 1 ? 'upcoming' : dayNum > totalDays ? 'finished' : 'active',
    daysTouched,
    elapsed,
    adherence: elapsed >= 1 ? Math.min(1, daysTouched / elapsed) : null,
    daysLeft: Math.max(0, totalDays - dayNum),
    sessionsDone: keys.length,
    reminders: schedule.email_reminders !== false,
  }
}

/** The exam date a student entered (stored in their own account), with days to go. */
export function examInfo(exam, nowMs, tz = 0) {
  if (!exam || typeof exam.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(exam.date)) return null
  const today = dayKey(nowMs, tz)
  return { type: clip(exam.type, 20), date: exam.date, target: clip(exam.target, 30), daysLeft: daysBetween(today, exam.date) }
}

/** What the mentor last told the student. Stored in app_metadata, so only the server can write it. */
export function cleanMentorNote(m) {
  if (!m || typeof m !== 'object') return null
  const out = { focus: clip(m.focus, 160), note: clip(m.note, 400), at: typeof m.at === 'string' ? m.at.slice(0, 30) : null }
  return out.focus || out.note ? out : null
}

// ── one student, summarised ──────────────────────────────────────────────────

/**
 * Everything the mentor screens need to know about one student.
 *   user      { id, email, created_at, last_sign_in_at, user_metadata, app_metadata } (fields may be missing)
 *   schedule  the student's student_schedules row, if any
 *   rows      their ellt_test_results rows (light columns are enough)
 */
export function summarizeStudent({ user = {}, schedule = null, rows = [], profileName = null, now, tz = 0 }) {
  const today = dayKey(now, tz)
  const completed = schedule?.completed_sessions || null
  const usable = rows.filter(r => !isLocalOnly(r))
  const days = activityDays(usable, completed, tz)
  const lastMs = lastActivityMs(usable, completed)
  const daysSinceActive = lastMs ? Math.max(0, daysBetween(dayKey(lastMs, tz), today)) : null
  let activeDays7 = 0, activeDays30 = 0, attempts7 = 0, attempts30 = 0
  for (const k of days) {
    const d = daysBetween(k, today)
    if (d >= 0 && d < 30) { activeDays30++; if (d < 7) activeDays7++ }
  }
  for (const r of usable) {
    const k = dayKey(stampOf(r), tz)
    if (!k) continue
    const d = daysBetween(k, today)
    if (d >= 0 && d < 30) { attempts30++; if (d < 7) attempts7++ }
  }

  const skills = skillStats(usable)
  const ranked = SKILLS.filter(s => skills[s].meanPct != null).sort((a, b) => skills[a].meanPct - skills[b].meanPct)
  const joined = user.created_at || schedule?.created_at || null
  const um = user.user_metadata || {}
  const email = user.email || schedule?.user_email || ''

  const summary = {
    id: user.id || schedule?.user_id || null,
    name: clip(um.full_name || um.name || profileName || '', 60) || (email.split('@')[0] || 'Student'),
    email,
    avatar: readAvatar(um.avatar),          // the buddy the student chose, cleaned to known parts; null when they have not chosen one
    unlock: readUnlock(user.app_metadata?.unlocks?.learn),   // { at, provider, ... } once they paid or were given the full course, else null
    joinedAt: joined,
    joinedDays: joined ? Math.max(0, daysBetween(dayKey(joined, tz), today)) : null,
    lastSignInAt: user.last_sign_in_at || null,
    lastActiveAt: lastMs ? new Date(lastMs).toISOString() : null,
    daysSinceActive,
    activeDays7,
    activeDays30,
    attempts7,
    attempts30,
    attemptsTotal: usable.length,
    streak: streakFrom(days, today),
    longest: longestStreak(days),
    skills,
    weakest: ranked.length >= 2 ? ranked[0] : null,
    strongest: ranked.length >= 2 ? ranked[ranked.length - 1] : null,
    untried: SKILLS.filter(s => skills[s].n === 0),
    det: detSummary(usable),
    plan: planInfo(schedule, now, tz),
    exam: examInfo(um.exam, now, tz),
    mentor: cleanMentorNote(user.app_metadata?.mentor),
  }
  summary.flags = flagsFor(summary, { days, today, tz })
  return summary
}

// ── flags: who needs a message today ─────────────────────────────────────────

const SEVERITY = { high: 3, medium: 2, low: 1 }
export const severityWeight = s => SEVERITY[s] || 0

/**
 * Plain-language reasons a student appears on the mentor's board. Each flag is
 * { key, kind: 'attention' | 'celebrate' | 'info', severity: 'high' | 'medium' | 'low', title, reason }.
 */
export function flagsFor(s, { days = new Set(), today, tz = 0 } = {}) {
  const flags = []
  const add = (key, kind, severity, title, reason) => flags.push({ key, kind, severity, title, reason })
  const plan = s.plan
  const planOver = plan?.state === 'finished' && plan.dayNum > plan.totalDays + 7
  const examPassed = !!s.exam && s.exam.daysLeft < 0   // nobody needs nagging after their exam
  const quietOk = !planOver && !examPassed
  const active = s.daysSinceActive != null

  // ── needs attention
  if (!active && s.joinedDays != null && s.joinedDays >= 2 && quietOk) {
    add('not_started', 'attention', s.joinedDays >= 5 ? 'high' : 'medium', "Hasn't started",
      `Signed up ${plural(s.joinedDays, 'day')} ago and has not done any practice yet.`)
  }
  if (active && s.daysSinceActive >= 3 && quietOk) {
    const lastKey = dayKey(s.lastActiveAt, tz)
    const before = lastKey ? streakFrom(days, lastKey) : 0
    add('quiet', 'attention', s.daysSinceActive >= 7 ? 'high' : 'medium', s.daysSinceActive >= 7 ? 'Gone quiet' : 'Slipping',
      `Last practised ${plural(s.daysSinceActive, 'day')} ago.${before >= 5 ? ` Their ${before}-day streak ended.` : ''}`)
  }
  if (plan?.state === 'active' && plan.dayNum >= 4 && plan.adherence != null && plan.adherence < 0.5 && !examPassed) {
    add('behind_plan', 'attention', 'medium', 'Behind plan',
      `Did something on ${plan.daysTouched} of the first ${plural(plan.elapsed, 'plan day')}.`)
  }
  let worstDrop = null
  for (const sk of SKILLS) {
    const t = s.skills[sk].trend
    if (t != null && t <= -10 && (!worstDrop || t < worstDrop.t)) worstDrop = { sk, t }
  }
  if (worstDrop) {
    add('dropping', 'attention', 'medium', `${cap(worstDrop.sk)} scores dropping`,
      `Their last 3 ${worstDrop.sk} attempts are about ${Math.abs(worstDrop.t)} points lower than the 3 before.`)
  }
  for (const sk of SKILLS) {
    const st = s.skills[sk]
    if (st.n >= 3 && st.recentPct != null && st.recentPct < 50 && !(worstDrop && worstDrop.sk === sk)) {
      add('stuck_low', 'attention', 'low', `Struggling with ${sk}`, `Their last 3 ${sk} attempts average ${st.recentPct}%.`)
      break
    }
  }

  // ── time-sensitive context
  if (s.exam && s.exam.daysLeft >= 0 && s.exam.daysLeft <= 14) {
    const d = s.exam.daysLeft
    add('exam_soon', 'info', d <= 3 ? 'high' : d <= 7 ? 'medium' : 'low', d === 0 ? 'Exam today' : `Exam in ${plural(d, 'day')}`,
      `${s.exam.type || 'Exam'} on ${s.exam.date}${s.exam.target ? `, aiming for ${s.exam.target}` : ''}.`)
  } else if (s.exam && s.exam.daysLeft < 0 && s.exam.daysLeft >= -14) {
    add('exam_done', 'info', 'low', 'Exam date has passed',
      `Their ${s.exam.type || 'exam'} was ${plural(-s.exam.daysLeft, 'day')} ago. Ask how it went and whether they plan another attempt.`)
  } else if (!s.exam && active && s.joinedDays != null && s.joinedDays >= 3) {
    add('exam_missing', 'info', 'low', 'No exam date', 'They have not told the app when their exam is. It is worth asking.')
  }
  if (s.joinedDays != null && s.joinedDays <= 7 && !s.mentor && !flags.some(f => f.key === 'not_started')) {
    add('new_student', 'info', 'low', 'New student', `Joined ${s.joinedDays === 0 ? 'today' : `${plural(s.joinedDays, 'day')} ago`}. A short welcome goes a long way.`)
  }

  // ── worth celebrating
  if (STREAK_MILESTONES.includes(s.streak)) {
    add('streak', 'celebrate', s.streak >= 14 ? 'high' : 'medium', `${s.streak}-day streak`, `Practised ${s.streak} days in a row.`)
  }
  for (const sk of SKILLS) {
    const st = s.skills[sk]
    const recent = st.last && Date.parse(st.last.at) > Date.parse(`${today}T00:00:00Z`) - 3 * DAY_MS - tz * 60000
    if (st.n >= 3 && recent && st.bestBeforePct != null && st.last.pct >= st.bestBeforePct + 8) {
      add('best', 'celebrate', 'medium', `New best in ${sk}`,
        st.last.band ? `${cap(sk)} band ${st.last.band}, a clear step up from their earlier best.` : `${cap(sk)} ${st.last.pct}%, up from an earlier best of ${st.bestBeforePct}%.`)
      break
    }
  }
  if (s.activeDays7 >= 5) {
    add('consistent', 'celebrate', 'low', 'Very consistent', `Practised on ${s.activeDays7} of the last 7 days.`)
  }
  if (plan?.state === 'finished' && plan.dayNum <= plan.totalDays + 7 && plan.adherence != null && plan.adherence >= 0.7) {
    add('plan_done', 'celebrate', 'medium', 'Finished their plan', `Completed the ${plan.totalDays}-day plan.`)
  }

  return flags.sort((a, b) => severityWeight(b.severity) - severityWeight(a.severity))
}

/** How urgently a student needs the mentor: highest attention severity first, then the longest silence. */
export function attentionScore(s) {
  const top = Math.max(0, ...s.flags.filter(f => f.kind === 'attention').map(f => severityWeight(f.severity)))
  return top * 1000 + Math.min(999, s.daysSinceActive ?? s.joinedDays ?? 0)
}

/** Sensible next steps for the coach view. `template` names a message template in the UI. */
export function suggestionsFor(s) {
  const has = k => s.flags.some(f => f.key === k)
  const out = []
  if (has('not_started')) out.push({ template: 'not_started', text: 'Send a short, warm message. Ask what is stopping them and offer a 10-minute first session.' })
  if (has('quiet')) out.push({ template: 'comeback', text: 'Check in without pressure. Ask what got in the way and offer a smaller goal for this week.' })
  if (has('behind_plan') && !has('quiet')) out.push({ template: 'behind', text: 'Agree on one realistic session per day instead of the full plan.' })
  if (has('dropping') || has('stuck_low')) out.push({ template: 'focus', text: s.weakest ? `Set this week's focus on ${s.weakest} and ask them to send you their next attempt.` : 'Set a single focus for this week and ask them to send you their next attempt.' })
  if (has('exam_soon')) out.push({ template: 'exam', text: 'Book a 15-minute check-in. Agree on a light routine for the final days and what to do on exam day.' })
  if (has('exam_done')) out.push({ template: 'exam_done', text: 'Ask how the exam went. If they want another attempt, agree on what to change.' })
  if (has('exam_missing')) out.push({ template: 'exam_date', text: 'Ask for their exam date and target score. It changes what you should ask them to practise.' })
  if (has('new_student')) out.push({ template: 'welcome', text: 'Send a welcome message with one small first task.' })
  if (s.flags.some(f => f.kind === 'celebrate')) out.push({ template: 'celebrate', text: 'Send a specific shout-out. Naming what they did makes them repeat it.' })
  if (!out.length && s.weakest && s.skills[s.weakest].n >= 2) out.push({ template: 'focus', text: `Their ${s.weakest} is the lowest skill. Make it this week's focus.` })
  if (s.untried.length && s.attemptsTotal >= 3) out.push({ template: 'try_skill', text: `They have not tried ${s.untried.join(' or ')} yet. Suggest one short attempt.` })
  return out.slice(0, 4)
}
