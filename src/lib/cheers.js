// Cheering for things that just happened: a new achievement, or the weekly goal reached (src/components/game/Celebrate.jsx).
//
// Nothing is stored for this. The screen takes a snapshot when the student's results have loaded, and again whenever they change;
// whatever is in the second snapshot and not in the first is new. So a student who signs in on a new phone with ten achievements is
// not congratulated ten times, and a student who finishes their first lesson is. Pure code, so the rules can be tested without a browser.

import { achievements } from './achievements.js'
import { weekGoal } from './game.js'

/** What to compare later: the ids of the achievements earned so far, and where the week stands. */
export function cheerSnapshot(rows = [], { todayKey, tz = 0, target } = {}) {
  const badges = achievements(rows, { tz }).list.filter(b => b.earned).map(b => b.id)
  const w = weekGoal(rows, todayKey, tz, target)
  return { badges, week: w ? { start: w.start, active: w.active, goal: w.goal } : null }
}

/**
 * What is new between two snapshots: { badges: [ids earned since], week: { active, goal } | null }.
 * The weekly goal is cheered when a day of practice takes this week to the goal. Changing the size of the goal, or the week turning
 * over on Sunday night, is not a day of practice, so neither is cheered.
 */
export function cheersBetween(prev, next) {
  if (!prev || !next) return { badges: [], week: null }
  const had = new Set(prev.badges || [])
  const badges = (next.badges || []).filter(id => !had.has(id))
  const a = prev.week, b = next.week
  const week = a && b && a.start === b.start && b.active > a.active && a.active < b.goal && b.active >= b.goal
    ? { active: b.active, goal: b.goal }
    : null
  return { badges, week }
}

/** The words of the weekly goal message. */
export function weekWords({ active, goal }) {
  const every = active >= 7
  return {
    headline: every ? 'Every day this week!' : 'Weekly goal reached!',
    line: every
      ? 'You practised on all 7 days. A new week starts on Monday.'
      : `You practised on ${active} days this week. Any more days are a bonus.`,
    goal,
  }
}
