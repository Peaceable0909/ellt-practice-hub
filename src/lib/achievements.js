// Achievements: small badges for things a student has done.
//
// Like XP, they are worked out from the result rows the student already has, so nothing extra is stored and the list can be
// recomputed at any time. They are for fun: an achievement never unlocks, skips or costs anything of real value (see docs/GAME.md).
// Pure code: no network, no browser, no clock (callers pass `tz`, the minutes east of UTC).

import { activityDays, longestStreak, isELLT, isLocalOnly, isDET, SKILLS } from './mentorInsights.js'
import { isDaily5, scoredRows, weekStart, LEARN_PASS } from './game.js'
import { INDEX, progressFrom, parseTestId } from './learn/engine.js'
import { listWords } from './levelUp.js'

/** The icon names the screens know how to draw (src/components/game/Badge.jsx). A test keeps this list and that file in step. */
export const BADGE_ICONS = ['footprints', 'book', 'zap', 'layers', 'clipboard', 'languages', 'flame', 'calendar', 'star', 'sparkles', 'flag', 'trophy', 'medal', 'target', 'rocket', 'award']

export const GROUPS = Object.freeze({
  start:   { title: 'Getting started', tone: 'green' },
  habit:   { title: 'Habits',          tone: 'amber' },
  mastery: { title: 'Mastery',         tone: 'purple' },
  volume:  { title: 'Milestones',      tone: 'blue' },
})

// text: what to do (shown while it is still to earn). done: what the student did (said when they earn it).
// need: how much of `have` it takes (a number, or a function of the facts when it differs, like the size of a unit).
const CATALOG = [
  { id: 'first-step',       group: 'start',   icon: 'footprints', title: 'First step',        text: 'Finish your first practice.',                                done: 'You finished your first practice.',                       need: 1,  have: f => f.practices },
  { id: 'first-lesson',     group: 'start',   icon: 'book',       title: 'First lesson',      text: 'Finish a lesson on the Learn path.',                         done: 'You finished your first lesson.',                         need: 1,  have: f => f.lessons },
  { id: 'daily-five',       group: 'start',   icon: 'zap',        title: 'Daily 5 player',    text: 'Finish a Daily 5.',                                          done: 'You finished a Daily 5.',                                 need: 1,  have: f => f.daily5 },
  { id: 'all-skills',       group: 'start',   icon: 'layers',     title: 'All four skills',   text: 'Do a reading, a listening, a writing and a speaking practice.', done: 'You have practised reading, listening, writing and speaking.', need: 4,  have: f => f.skills },
  { id: 'first-mock',       group: 'start',   icon: 'clipboard',  title: 'Mock test taker',   text: 'Finish a mock test section.',                                done: 'You finished a mock test section.',                       need: 1,  have: f => f.mocks },
  { id: 'first-det',        group: 'start',   icon: 'languages',  title: 'DET explorer',      text: 'Finish a DET practice.',                                     done: 'You finished a DET practice.',                            need: 1,  have: f => f.det },

  { id: 'streak-3',         group: 'habit',   icon: 'flame',      title: '3 days in a row',   text: 'Practise 3 days in a row.',                                  done: 'You practised 3 days in a row.',                          need: 3,  have: f => f.bestStreak },
  { id: 'streak-7',         group: 'habit',   icon: 'flame',      title: '7 days in a row',   text: 'Practise 7 days in a row.',                                  done: 'You practised 7 days in a row.',                          need: 7,  have: f => f.bestStreak },
  { id: 'streak-14',        group: 'habit',   icon: 'flame',      title: '14 days in a row',  text: 'Practise 14 days in a row.',                                 done: 'You practised 14 days in a row.',                         need: 14, have: f => f.bestStreak },
  { id: 'streak-30',        group: 'habit',   icon: 'flame',      title: '30 days in a row',  text: 'Practise 30 days in a row.',                                 done: 'You practised 30 days in a row.',                         need: 30, have: f => f.bestStreak },
  { id: 'five-day-week',    group: 'habit',   icon: 'calendar',   title: 'Five-day week',     text: 'Practise on 5 days in one week, Monday to Sunday.',          done: 'You practised on 5 days in one week.',                    need: 5,  have: f => f.bestWeek },

  { id: 'perfect-lesson',   group: 'mastery', icon: 'star',       title: 'Flawless lesson',   text: 'Finish a lesson with every answer right the first time.',    done: 'You finished a lesson with every answer right the first time.', need: 1, have: f => f.perfectLessons },
  { id: 'perfect-daily',    group: 'mastery', icon: 'sparkles',   title: 'Perfect Daily 5',   text: 'Get all 5 right in a Daily 5.',                              done: 'You got all 5 right in a Daily 5.',                       need: 1,  have: f => f.perfectDaily },
  { id: 'unit-finished',    group: 'mastery', icon: 'flag',       title: 'Unit finished',     text: 'Finish every lesson in a Learn unit.',                       done: 'You finished every lesson in a Learn unit.',              need: f => f.bestUnit.need, have: f => f.bestUnit.have },
  { id: 'unit-mastered',    group: 'mastery', icon: 'trophy',     title: 'Unit mastered',     text: `Pass a unit challenge (${Math.round(LEARN_PASS * 100)}% or more right).`, done: 'You passed a unit challenge.',               need: 1,  have: f => f.challengesPassed },
  { id: 'section-mastered', group: 'mastery', icon: 'medal',      title: 'Section mastered',  text: 'Pass the Checkpoint test at the end of Unit 7.',             done: 'You passed the Checkpoint test.',                         need: 1,  have: f => f.checkpointPassed },

  { id: 'practices-10',     group: 'volume',  icon: 'target',     title: '10 practices',      text: 'Finish 10 lessons, tests or Daily 5s.',                      done: 'You have finished 10 practices.',                         need: 10,  have: f => f.practices },
  { id: 'practices-50',     group: 'volume',  icon: 'rocket',     title: '50 practices',      text: 'Finish 50 lessons, tests or Daily 5s.',                      done: 'You have finished 50 practices.',                         need: 50,  have: f => f.practices },
  { id: 'practices-100',    group: 'volume',  icon: 'award',      title: '100 practices',     text: 'Finish 100 lessons, tests or Daily 5s.',                     done: 'You have finished 100 practices.',                        need: 100, have: f => f.practices },
]

const checkpointUnit = INDEX.units.find(u => u.checkpoint) || null

/** The facts the badges are decided from, counted over the results. Rows that only live in the browser count for nothing. */
export function factsFrom(rows = [], { tz = 0 } = {}) {
  const real = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r === 'object' && typeof r.test_id === 'string' && r.test_id && !isLocalOnly(r))
  const days = activityDays(real, null, tz)

  const perWeek = new Map()
  for (const day of days) { const w = weekStart(day); perWeek.set(w, (perWeek.get(w) || 0) + 1) }

  let daily5 = 0, perfectDaily = 0, perfectLessons = 0, mocks = 0, det = 0
  const skills = new Set()
  for (const r of real) {
    const total = Number(r.total), score = Number(r.score)
    const everyRight = total >= 5 && score >= total
    if (isDaily5(r)) { daily5++; if (everyRight) perfectDaily++ }
    else if (parseTestId(r.test_id)?.kind === 'lesson') { if (everyRight) perfectLessons++ }
    if (isDET(r)) det++
    if (isELLT(r)) {
      if (SKILLS.includes(r.skill)) skills.add(r.skill)
      if (r.is_mock) mocks++
    }
  }

  // Learn: the path's own reading of the rows, so the badges and the path can never disagree
  const progress = progressFrom(real)
  let bestUnit = { have: 0, need: INDEX.units[0]?.lessons.length || 1 }
  for (const unit of INDEX.units) {
    const have = unit.lessons.filter(l => progress.lessons[l.id]).length
    if (have / unit.lessons.length > bestUnit.have / bestUnit.need) bestUnit = { have, need: unit.lessons.length }
  }
  const challengesPassed = INDEX.units.filter(u => !u.checkpoint && progress.challenges[u.id]?.passed).length

  return {
    practices: scoredRows(real).length,
    lessons: Object.keys(progress.lessons).length,
    daily5, perfectDaily, perfectLessons, mocks, det,
    skills: skills.size,
    bestStreak: longestStreak(days),
    bestWeek: Math.max(0, ...perWeek.values()),
    bestUnit,
    challengesPassed,
    checkpointPassed: checkpointUnit && progress.challenges[checkpointUnit.id]?.passed ? 1 : 0,
  }
}

/**
 * Every achievement, in a fixed order, with where the student stands:
 * { list: [{ id, group, tone, icon, title, text, done, need, have, earned }], earned, total }.
 * `have` is never more than `need`.
 */
export function achievements(rows = [], opts = {}) {
  const f = factsFrom(rows, opts)
  const list = CATALOG.map(b => {
    const need = typeof b.need === 'function' ? b.need(f) : b.need
    const have = Math.max(0, Math.min(need, Math.floor(Number(b.have(f)) || 0)))
    return { id: b.id, group: b.group, tone: GROUPS[b.group].tone, icon: b.icon, title: b.title, text: b.text, done: b.done, need, have, earned: have >= need }
  })
  return { list, earned: list.filter(b => b.earned).length, total: list.length }
}

/** Every achievement there is, without anybody's progress: for checks and for words. */
export const ALL_ACHIEVEMENTS = CATALOG.map(({ have, need, ...b }) => ({ ...b, tone: GROUPS[b.group].tone }))

/** What the student still has to earn, the closest first (ties keep the fixed order). */
export function stillToEarn(list = []) {
  return list
    .map((b, i) => ({ b, i, share: b.need > 0 ? b.have / b.need : 0 }))
    .filter(x => !x.b.earned)
    .sort((a, c) => c.share - a.share || a.i - c.i)
    .map(x => x.b)
}

/** What the "you earned it" message says for these achievement ids: { badges, headline, line }, or null when none of them is real. */
export function badgeWords(ids = []) {
  const badges = ids.map(id => ALL_ACHIEVEMENTS.find(b => b.id === id)).filter(Boolean)
  if (!badges.length) return null
  return {
    badges,
    headline: badges.length === 1 ? badges[0].title : `${badges.length} new achievements`,
    line: badges.length === 1 ? badges[0].done : `${listWords(badges.map(b => b.title))}.`,
  }
}
