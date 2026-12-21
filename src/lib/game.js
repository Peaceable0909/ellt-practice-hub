// The game rules: XP, levels and the daily goal.
//
// Everything is worked out from the result rows a student already has, so each number can be recomputed
// from the database at any time and nothing extra has to be stored. Pure functions: no network, no
// browser, no clock (callers pass `todayKey` and `tz`, the minutes east of UTC).

import { dayKey, shiftDay, isLocalOnly, activityDays } from './mentorInsights.js'

/** What earns XP. Change a number here and every screen, email and test follows. */
export const XP_RULES = Object.freeze({
  attempt: 10,        // finishing any attempt
  perCorrect: 2,      // each correct answer
  writing: 30,        // extra for a written answer (no right/wrong count to reward)
  speaking: 20,       // extra for a spoken answer
  mock: 10,           // extra for a mock test section
  perfectDaily5: 10,  // 5 out of 5 on the Daily 5
  perfectLesson: 10,  // a Learn lesson, review or challenge with no mistake on the first try (five or more questions)
  challengePass: 20,  // passing a Learn unit challenge
})
const MAX_ROW_XP = 300   // one corrupted row must not be able to give someone level 10

export const DAILY5_PREFIX = 'game:daily5:'
export const isDaily5 = r => typeof r?.test_id === 'string' && r.test_id.startsWith(DAILY5_PREFIX)

// Learn (docs/LEARN.md): lessons, unit challenges, reviews and weak-spot practice are all saved as game:learn:... rows
export const LEARN_PREFIX = 'game:learn:'
export const LEARN_PASS = 0.8            // share of a unit challenge that has to be right to pass it
export const isLearn = r => typeof r?.test_id === 'string' && r.test_id.startsWith(LEARN_PREFIX)
export const isLearnChallenge = r => typeof r?.test_id === 'string' && /^game:learn:[a-z]\d+-c$/.test(r.test_id)

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)

/** XP for one saved result. Practice that only ever lives in the browser (the old daily quiz, vocab drills) earns nothing. */
export function xpForRow(r) {
  if (!r || isLocalOnly(r)) return 0
  const total = Math.max(0, num(r.total))
  const score = Math.max(0, Math.floor(num(r.score)))
  const correct = total > 0 ? Math.min(score, Math.floor(total)) : Math.min(score, 200)
  let xp = XP_RULES.attempt + XP_RULES.perCorrect * correct
  if (r.skill === 'writing') xp += XP_RULES.writing
  else if (r.skill === 'speaking') xp += XP_RULES.speaking
  if (r.is_mock) xp += XP_RULES.mock
  if (isDaily5(r) && total >= 5 && correct === total) xp += XP_RULES.perfectDaily5
  if (isLearn(r) && total >= 5 && correct === total) xp += XP_RULES.perfectLesson
  if (isLearnChallenge(r) && total > 0 && correct / total >= LEARN_PASS) xp += XP_RULES.challengePass
  return Math.min(xp, MAX_ROW_XP)
}

// A retake replaces the earlier attempt on screen but the database keeps both rows, so counting every row would make
// XP jump after a reload. XP therefore counts each test once, by its latest attempt (the same rule the app uses on screen).
const attemptKey = r => `${r.skill}|${r.test_id}|${r.is_mock ? 1 : 0}|${r.is_mock ? r.mock_test_id || '' : ''}`
const stamp = r => { const t = Date.parse(r?.completed_at); return Number.isFinite(t) ? t : 0 }

/** The rows XP is counted over: no browser-only practice, one row per test (the latest). */
export function scoredRows(rows = []) {
  const latest = new Map()
  for (const r of rows) {
    if (!r || isLocalOnly(r)) continue
    const k = attemptKey(r)
    const hit = latest.get(k)
    if (!hit || stamp(r) >= stamp(hit)) latest.set(k, r)
  }
  return [...latest.values()]
}

export const totalXp = (rows = []) => scoredRows(rows).reduce((s, r) => s + xpForRow(r), 0)

// ── what an activity is worth, and what was just earned ─────────────────────────────────────────────────────

// A made-up but valid address for each kind, so "what is the most this can give" is answered by xpForRow itself and cannot drift from it
const SAMPLE_ID = { lesson: `${LEARN_PREFIX}f1-l1`, challenge: `${LEARN_PREFIX}f1-c`, daily5: `${DAILY5_PREFIX}2026-01-01` }

/**
 * The most XP one finished activity can give: every question right the first time. `kind` is 'lesson', 'challenge' or 'daily5';
 * `questions` is how many it asks (the Daily 5 always asks five). Used to say "up to N XP" before a student starts.
 */
export function perfectXp(kind, questions = 5) {
  const id = SAMPLE_ID[kind]
  if (!id) return 0
  const n = kind === 'daily5' ? 5 : Math.max(0, Math.floor(num(questions)))
  return xpForRow({ skill: 'reading', test_id: id, score: n, total: n })
}

/** What one saved result is called in a list: the title it was saved with, or something plain when there is none. */
export function rowTitle(r) {
  const t = String(r?.test_title || '').trim()
  if (t) return t
  if (isDaily5(r)) return 'Daily 5'
  if (isLearn(r)) return 'Learn path'
  const skill = String(r?.skill || '')
  return skill ? `${skill[0].toUpperCase()}${skill.slice(1)} practice` : 'Practice'
}

/** The latest results that earned XP, newest first: [{ key, title, xp, at }]. The same rows and the same rules as totalXp. */
export function recentXp(rows = [], limit = 8) {
  return scoredRows(rows)
    .map(r => ({ key: attemptKey(r), title: rowTitle(r), xp: xpForRow(r), at: r.completed_at, t: stamp(r) }))
    .filter(e => e.xp > 0)
    .sort((a, b) => b.t - a.t)
    .slice(0, Math.max(0, limit))
    .map(({ t, ...e }) => e)
}

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

/** When something was earned, in a few words on the student's own clock: 'Today', 'Yesterday' or '12 Dec' ('' when the time is not a time). */
export function dayLabel(when, todayKey, tz = 0) {
  const key = dayKey(when, tz)
  if (!key) return ''
  if (key === todayKey) return 'Today'
  if (todayKey && key === shiftDay(todayKey, -1)) return 'Yesterday'
  const [, m, d] = key.split('-').map(Number)
  return `${d} ${MONTH_NAMES[m - 1]}`
}

/** XP earned on one local day. */
export function xpOnDay(rows = [], key, tz = 0) {
  let xp = 0
  for (const r of scoredRows(rows)) if (dayKey(r.completed_at, tz) === key) xp += xpForRow(r)
  return xp
}

/** XP earned over the seven days that end on `todayKey`. */
export function weekXp(rows = [], todayKey, tz = 0) {
  const from = shiftDay(todayKey, -6)
  let xp = 0
  for (const r of scoredRows(rows)) {
    const k = dayKey(r.completed_at, tz)
    if (k && k >= from && k <= todayKey) xp += xpForRow(r)
  }
  return xp
}

// ── levels ───────────────────────────────────────────────────────────────────
//
// Reaching level n takes 50 x n x (n - 1) XP: 100, 300, 600, 1000, 1500 ... Early levels come quickly, then it slows.

export const LEVEL_NAMES = ['Starter', 'Explorer', 'Climber', 'Challenger', 'Achiever', 'Strategist', 'Scholar', 'Expert', 'Master', 'Legend']
export const xpToReach = level => 50 * level * (level - 1)

export function levelFor(xp) {
  const x = Math.max(0, Math.floor(num(xp)))
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * x) / 50)) / 2))
  while (xpToReach(level + 1) <= x) level++     // guard against rounding at the edges
  while (level > 1 && xpToReach(level) > x) level--
  const floor = xpToReach(level), next = xpToReach(level + 1)
  return {
    level,
    name: LEVEL_NAMES[Math.min(level, LEVEL_NAMES.length) - 1],
    xp: x, floor, next,
    into: x - floor, span: next - floor,
    pct: Math.round(((x - floor) / (next - floor)) * 100),
  }
}

// ── the daily goal ───────────────────────────────────────────────────────────

export const GOAL_CHOICES = [20, 40, 80]
export const DEFAULT_GOAL = 40
export const GOAL_LABELS = { 20: 'Casual', 40: 'Regular', 80: 'Serious' }

export function dailyGoal(rows = [], todayKey, tz = 0, goal = DEFAULT_GOAL) {
  const g = GOAL_CHOICES.includes(goal) ? goal : DEFAULT_GOAL
  const xp = xpOnDay(rows, todayKey, tz)
  return { xp, goal: g, pct: Math.min(100, Math.round((xp / g) * 100)), done: xp >= g }
}

// ── the weekly goal ──────────────────────────────────────────────────────────
//
// "Practise on N days this week." A day counts when anything was saved on it (the same days the streak counts), so the goal is about
// showing up, not about scoring. Weeks run Monday to Sunday on the student's own clock. The size is the student's choice and lives on
// their device, like the daily goal; the days themselves are worked out from the saved results.

export const WEEK_GOAL_CHOICES = [3, 5, 7]
export const DEFAULT_WEEK_GOAL = 5
export const WEEK_GOAL_LABELS = { 3: 'Light', 5: 'Steady', 7: 'Every day' }

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const isDayKey = k => typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k) && Number.isFinite(Date.parse(`${k}T00:00:00Z`))

/** The Monday of the week that holds this day ('YYYY-MM-DD'), or null when it is not a day. */
export function weekStart(key) {
  if (!isDayKey(key)) return null
  const sundayFirst = new Date(`${key}T00:00:00Z`).getUTCDay()     // 0 is Sunday
  return shiftDay(key, -((sundayFirst + 6) % 7))
}

/**
 * This week at a glance: the seven days, which of them had practice, and how far that is from the goal.
 *   days      [{ key, name, letter, active, today, future }] Monday first
 *   active    days with practice so far
 *   need      days still missing to reach the goal (0 once it is reached)
 *   left      days that can still add one (today counts while it has no practice yet)
 *   reachable false when there are not enough days left in the week
 * null when `todayKey` is not a day.
 */
export function weekGoal(rows = [], todayKey, tz = 0, target = DEFAULT_WEEK_GOAL) {
  const start = weekStart(todayKey)
  if (!start) return null
  const goal = WEEK_GOAL_CHOICES.includes(target) ? target : DEFAULT_WEEK_GOAL
  const practised = activityDays((Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object'), null, tz)
  const days = WEEKDAYS.map((name, i) => {
    const key = shiftDay(start, i)
    const future = key > todayKey
    return { key, name, letter: name[0], active: !future && practised.has(key), today: key === todayKey, future }     // a result dated ahead of this device's clock counts for nothing yet
  })
  const active = days.filter(d => d.active).length
  const today = days.find(d => d.today)
  const left = days.filter(d => d.future).length + (today && !today.active ? 1 : 0)
  const need = Math.max(0, goal - active)
  return { start, end: days[6].key, days, active, goal, need, left, done: active >= goal, reachable: need <= left }
}

/** Everything a screen needs in one go. */
export function gameSummary(rows = [], { todayKey, tz = 0, goal = DEFAULT_GOAL } = {}) {
  const xp = totalXp(rows)
  return { xp, ...levelFor(xp), today: todayKey ? dailyGoal(rows, todayKey, tz, goal) : null }
}
