import test from 'node:test'
import assert from 'node:assert/strict'
import { XP_RULES, xpForRow, scoredRows, totalXp, xpOnDay, weekXp, levelFor, xpToReach, LEVEL_NAMES, dailyGoal, gameSummary, DEFAULT_GOAL, GOAL_CHOICES, isDaily5, isLearn, isLearnChallenge, LEARN_PASS } from '../src/lib/game.js'

const at = (day, hh = 12) => `2026-03-${String(day).padStart(2, '0')}T${String(hh).padStart(2, '0')}:00:00Z`
const row = (over = {}) => ({ skill: 'listening', test_id: 'T1', score: 7, total: 10, completed_at: at(10), ...over })

test('an auto-marked attempt earns a base amount plus XP for each right answer', () => {
  assert.equal(xpForRow(row()), XP_RULES.attempt + 7 * XP_RULES.perCorrect)
  assert.equal(xpForRow(row({ score: 0 })), XP_RULES.attempt, 'finishing counts even with nothing right')
})

test('writing and speaking earn a flat bonus, mock sections a little extra', () => {
  assert.equal(xpForRow({ skill: 'writing', test_id: 'W1', band_score: 6.5, completed_at: at(1) }), XP_RULES.attempt + XP_RULES.writing)
  assert.equal(xpForRow({ skill: 'speaking', test_id: 'S1', band_score: 6, completed_at: at(1) }), XP_RULES.attempt + XP_RULES.speaking)
  assert.equal(xpForRow(row({ is_mock: true, mock_test_id: 'm1' })), XP_RULES.attempt + 7 * 2 + XP_RULES.mock)
})

test('a perfect Daily 5 gets a bonus, and only a Daily 5 does', () => {
  const d = (score, id = 'game:daily5:2026-03-10') => ({ skill: 'reading', test_id: id, score, total: 5, completed_at: at(10) })
  assert.equal(xpForRow(d(5)), XP_RULES.attempt + 10 + XP_RULES.perfectDaily5)
  assert.equal(xpForRow(d(4)), XP_RULES.attempt + 8)
  assert.equal(xpForRow(d(5, 'T-other')), XP_RULES.attempt + 10, 'a perfect score elsewhere has no bonus')
  assert.ok(isDaily5(d(5)) && !isDaily5(d(5, 'T-other')) && !isDaily5(null))
})

test('practice that only lives in the browser earns nothing, so XP never changes on reload', () => {
  assert.equal(xpForRow({ skill: 'listening', test_id: 'daily_challenge', score: 5, total: 5, completed_at: at(1) }), 0)
  assert.equal(xpForRow({ skill: 'vocab', test_id: 'vocab_daily', score: 5, total: 5, completed_at: at(1) }), 0)
  assert.equal(xpForRow(null), 0)
  assert.equal(xpForRow(undefined), 0)
})

test('odd values cannot inflate XP', () => {
  assert.equal(xpForRow(row({ score: 99, total: 10 })), XP_RULES.attempt + 10 * 2, 'more right than questions is capped at the question count')
  assert.equal(xpForRow(row({ score: -5 })), XP_RULES.attempt)
  assert.equal(xpForRow(row({ score: 'lots', total: 'many' })), XP_RULES.attempt)
  assert.equal(xpForRow(row({ score: 1e9, total: 1e9, is_mock: true, skill: 'writing' })), 300, 'one row is capped')
})

test('a retake counts once, by its latest attempt, so XP is the same before and after a reload', () => {
  const first = row({ completed_at: at(1), score: 4 })
  const retake = row({ completed_at: at(2), score: 9 })
  assert.equal(scoredRows([first, retake]).length, 1)
  assert.equal(totalXp([first, retake]), xpForRow(retake))
  assert.equal(totalXp([retake, first]), xpForRow(retake), 'the order the rows arrive in does not matter')
  const other = row({ test_id: 'T2', completed_at: at(3) })
  assert.equal(totalXp([first, retake, other]), xpForRow(retake) + xpForRow(other))
})

test('a mock section is kept apart from a practice result for the same test, and one mock run from another', () => {
  const practice = row()
  const m1 = row({ is_mock: true, mock_test_id: 'run-1' })
  const m2 = row({ is_mock: true, mock_test_id: 'run-2' })
  assert.equal(scoredRows([practice, m1, m2]).length, 3)
  assert.equal(scoredRows([m1, { ...m1, score: 2, completed_at: at(11) }]).length, 1, 'a retake of the same mock run replaces it')
})

test('levels start at 1 and get further apart: 100, 300, 600, 1000 XP', () => {
  assert.deepEqual([1, 2, 3, 4, 5, 6].map(xpToReach), [0, 100, 300, 600, 1000, 1500])
  for (const [xp, level] of [[0, 1], [99, 1], [100, 2], [299, 2], [300, 3], [599, 3], [600, 4], [4499, 9], [4500, 10], [100000, 45]]) {
    assert.equal(levelFor(xp).level, level, `${xp} XP`)
  }
})

test('every level boundary is exact, with no rounding slips (checked for the first 200 levels)', () => {
  for (let n = 1; n <= 200; n++) {
    assert.equal(levelFor(xpToReach(n)).level, n, `exactly at level ${n}`)
    if (n > 1) assert.equal(levelFor(xpToReach(n) - 1).level, n - 1, `one XP short of level ${n}`)
  }
})

test('level names are neutral, and the last one is kept for every level above it', () => {
  assert.equal(levelFor(0).name, 'Starter')
  assert.equal(levelFor(100).name, 'Explorer')
  assert.equal(levelFor(4500).name, 'Legend')
  assert.equal(levelFor(999999).name, 'Legend')
  assert.equal(LEVEL_NAMES.length, 10)
  assert.ok(LEVEL_NAMES.every(n => /^[A-Z][a-z]+$/.test(n)))
})

test('progress inside a level is described for the bar', () => {
  const l = levelFor(450)   // level 3 runs 300..600
  assert.deepEqual([l.level, l.floor, l.next, l.into, l.span, l.pct], [3, 300, 600, 150, 300, 50])
  assert.deepEqual([levelFor(-20).xp, levelFor(NaN).level, levelFor('abc').level, levelFor(undefined).pct], [0, 1, 1, 0])
})

test('XP on a day follows the student\'s own clock, not UTC', () => {
  const late = row({ test_id: 'L', score: 5, total: 5, completed_at: '2026-03-10T23:30:00Z' })
  assert.equal(xpOnDay([late], '2026-03-10', 0), xpForRow(late))
  assert.equal(xpOnDay([late], '2026-03-11', 0), 0)
  assert.equal(xpOnDay([late], '2026-03-11', 60), xpForRow(late), 'in UTC+1 it is already tomorrow')
  assert.equal(xpOnDay([late], '2026-03-10', 60), 0)
  assert.equal(xpOnDay([late], '2026-03-10', -300), xpForRow(late), 'in UTC-5 it is still the 10th')
})

test('the week is the seven days ending today, both ends included', () => {
  const rows = [4, 5, 10, 11].map((d, i) => row({ test_id: `X${i}`, score: 0, total: 10, completed_at: at(d) }))   // 10 XP each
  assert.equal(weekXp(rows, '2026-03-10', 0), 30, 'the 4th (six days back) counts, the 11th (tomorrow) does not')
  assert.equal(weekXp(rows, '2026-03-11', 0), 30, 'the 4th has just fallen out; the 5th, 10th and 11th remain')
  assert.equal(weekXp([], '2026-03-10'), 0)
})

test('the daily goal reports progress, caps at 100% and falls back to the default for a bad choice', () => {
  const rows = [row({ completed_at: at(10), score: 5 })]   // 20 XP
  assert.deepEqual(dailyGoal(rows, '2026-03-10', 0, 40), { xp: 20, goal: 40, pct: 50, done: false })
  assert.deepEqual(dailyGoal(rows, '2026-03-10', 0, 20), { xp: 20, goal: 20, pct: 100, done: true })
  assert.equal(dailyGoal(rows, '2026-03-10', 0, 5).goal, DEFAULT_GOAL)
  assert.equal(dailyGoal(rows, '2026-03-10', 0, undefined).goal, DEFAULT_GOAL)
  assert.equal(dailyGoal([row({ score: 10, completed_at: at(10) }), row({ test_id: 'B', score: 10, completed_at: at(10) })], '2026-03-10', 0, 20).pct, 100)
  assert.ok(GOAL_CHOICES.includes(DEFAULT_GOAL))
})

test('the summary joins total XP, the level and today\'s goal', () => {
  const rows = [row({ completed_at: at(10), score: 10 })]
  const s = gameSummary(rows, { todayKey: '2026-03-10', tz: 0, goal: 40 })
  assert.equal(s.xp, 30)
  assert.equal(s.level, 1)
  assert.deepEqual(s.today, { xp: 30, goal: 40, pct: 75, done: false })
  assert.equal(gameSummary(rows).today, null, 'no day given, no goal')
  assert.equal(gameSummary().xp, 0)
})

// ── Learn (lessons, challenges, reviews) ─────────────────────────────────────

const learn = (testId, score, total, over = {}) => ({ skill: 'reading', test_id: `game:learn:${testId}`, score, total, completed_at: at(10), ...over })

test('a lesson earns the base amount and 2 XP for each answer right on the first try', () => {
  assert.equal(xpForRow(learn('f1-l1', 6, 9)), XP_RULES.attempt + 6 * XP_RULES.perCorrect)
  assert.equal(xpForRow(learn('f1-l1', 0, 9)), XP_RULES.attempt, 'finishing counts even with nothing right first time')
})

test('a lesson with no first-try mistake gets a bonus (a perfect nine-question lesson is 38 XP)', () => {
  assert.equal(xpForRow(learn('f1-l1', 9, 9)), 10 + 18 + XP_RULES.perfectLesson)
  assert.equal(xpForRow(learn('f1-l1', 9, 9)), 38)
  assert.equal(xpForRow(learn('f1-l1', 8, 9)), 10 + 16, 'one mistake: no bonus')
  assert.equal(xpForRow(learn('f1-l1', 3, 3)), 10 + 6, 'too few questions for a bonus')
  assert.equal(xpForRow(learn('rev:f1-l1:1', 5, 5)), 10 + 10 + XP_RULES.perfectLesson, 'reviews can be perfect too')
})

test('passing a unit challenge (80%) earns a bonus, failing it does not, and only the challenge row counts as one', () => {
  assert.equal(LEARN_PASS, 0.8)
  assert.equal(xpForRow(learn('f1-c', 8, 10)), 10 + 16 + XP_RULES.challengePass)
  assert.equal(xpForRow(learn('f1-c', 7, 10)), 10 + 14)
  assert.equal(xpForRow(learn('f1-c', 10, 10)), 10 + 20 + XP_RULES.perfectLesson + XP_RULES.challengePass)
  assert.equal(xpForRow(learn('f1-l1', 8, 10)), 10 + 16, 'a lesson id never gets the challenge bonus')
  assert.equal(isLearnChallenge(learn('f2-c', 1, 1)), true)
  assert.equal(isLearnChallenge(learn('f2-l1', 1, 1)), false)
  assert.equal(isLearnChallenge(learn('fix:word-order:2026-03-10', 1, 1)), false)
  assert.equal(isLearnChallenge({ test_id: 'R-c' }), false)
})

test('the Learn bonuses belong to Learn rows only', () => {
  assert.equal(isLearn(learn('f1-l1', 1, 1)), true)
  assert.equal(isLearn({ test_id: 'game:daily5:2026-03-10' }), false)
  assert.equal(xpForRow({ skill: 'listening', test_id: 'T1', score: 10, total: 10, completed_at: at(10) }), 10 + 20)
  assert.equal(xpForRow({ skill: 'reading', test_id: 'game:daily5:2026-03-10', score: 5, total: 5, completed_at: at(10) }), 10 + 10 + XP_RULES.perfectDaily5)
})

test('each lesson counts once, by its latest attempt; reviews and weak-spot practice on other days count separately', () => {
  const rows = [
    learn('f1-l1', 9, 9, { completed_at: at(12) }),
    learn('f1-l1', 4, 9, { completed_at: at(10) }),                          // the earlier attempt is not added again
    learn('rev:f1-l1:1', 4, 5, { completed_at: at(11) }),
    learn('fix:word-order:2026-03-11', 5, 6, { completed_at: at(11) }),
    learn('fix:word-order:2026-03-12', 5, 6, { completed_at: at(12) }),
  ]
  const lesson = 38, review = 10 + 8, fix = 10 + 10
  assert.equal(totalXp(rows), lesson + review + 2 * fix)
  assert.equal(xpOnDay(rows, '2026-03-11'), review + fix)
})
