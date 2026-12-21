import test from 'node:test'
import assert from 'node:assert/strict'
import { cheerSnapshot, cheersBetween, weekWords } from '../src/lib/cheers.js'
import { INDEX } from '../src/lib/learn/engine.js'

// December 2026: Monday the 14th ... Sunday the 20th, Monday the 21st
const on = (day, over = {}) => ({ skill: 'reading', test_id: `D${day}-${over.test_id || 'a'}`, score: 6, total: 10, completed_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`, ...over })
const lesson = (id, day) => ({ skill: 'reading', test_id: `game:learn:${id}`, score: 9, total: 9, completed_at: `2026-12-${String(day).padStart(2, '0')}T12:00:00Z`, answers: { game: true, type: 'lesson', concepts: {}, wrong: [] } })
const snap = (rows, todayKey = '2026-12-16', target = 5) => cheerSnapshot(rows, { todayKey, tz: 0, target })
const between = (a, b) => cheersBetween(snap(a.rows, a.today, a.target), snap(b.rows, b.today, b.target))

test('nothing is new when nothing was added, however many achievements there already are', () => {
  const rows = [on(14), on(15), lesson(INDEX.units[0].lessons[0].id, 16)]
  const a = snap(rows)
  assert.ok(a.badges.length >= 2, 'the student already has some')
  assert.deepEqual(cheersBetween(a, snap(rows)), { badges: [], week: null })
  assert.deepEqual(cheersBetween(a, a), { badges: [], week: null })
})

test('a new result that earns an achievement is cheered once, and only that one', () => {
  const before = [on(14)]
  const after = [...before, lesson(INDEX.units[0].lessons[0].id, 14)]
  const c = cheersBetween(snap(before), snap(after))
  assert.deepEqual(c.badges.sort(), ['first-lesson', 'perfect-lesson'])
  assert.equal(c.week, null)
  // the next snapshot is the new baseline, so the same achievements are not cheered again
  assert.deepEqual(cheersBetween(snap(after), snap(after)).badges, [])
})

test('the very first result cheers "First step"', () => {
  assert.deepEqual(cheersBetween(snap([]), snap([on(16)])).badges, ['first-step'])
})

test('a student who opens the app on a new device starts from what they already have: no flood of cheers', () => {
  // the first snapshot on a device is taken after their results have loaded, so it already holds everything they earned
  const rows = Array.from({ length: 12 }, (_, i) => on(14 + (i % 3), { test_id: `p${i}` }))
  const first = snap(rows)
  assert.ok(first.badges.length >= 2)
  assert.deepEqual(cheersBetween(first, snap(rows)), { badges: [], week: null })
})

test('the weekly goal is cheered when a day of practice reaches it', () => {
  const rows4 = [on(14), on(15), on(16), on(17)]              // Thursday evening, four days, goal 5
  const rows5 = [...rows4, on(18)]
  const c = cheersBetween(snap(rows4, '2026-12-17'), snap(rows5, '2026-12-18'))
  assert.deepEqual(c.week, { active: 5, goal: 5 })
})

test('more practice on a day that already counted is not a new day, so it is not cheered', () => {
  const rows = [on(14), on(15), on(16), on(17), on(18)]
  const more = [...rows, on(18, { test_id: 'second' })]
  assert.equal(cheersBetween(snap(rows, '2026-12-18'), snap(more, '2026-12-18')).week, null)
})

test('after the goal is reached, extra days are a bonus and are not cheered again as the goal', () => {
  const five = [on(14), on(15), on(16), on(17), on(18)]
  const six = [...five, on(19)]
  assert.equal(cheersBetween(snap(five, '2026-12-18'), snap(six, '2026-12-19')).week, null)
})

test('changing the size of the goal is not a day of practice, so it does not start a cheer', () => {
  const rows = [on(14), on(15), on(16)]
  assert.equal(between({ rows, today: '2026-12-16', target: 5 }, { rows, today: '2026-12-16', target: 3 }).week, null, 'three days, goal lowered to three')
})

test('a new week is not a cheer: Sunday night turning into Monday starts again from nothing', () => {
  const rows = [on(14), on(15), on(16), on(17), on(18)]
  const sunday = snap(rows, '2026-12-20')
  const monday = snap([...rows, on(21)], '2026-12-21')
  assert.equal(cheersBetween(sunday, monday).week, null)
  // and the first days of the new week count towards the new week only
  assert.equal(monday.week.active, 1)
})

test('a goal of seven is cheered on the seventh day', () => {
  const six = [14, 15, 16, 17, 18, 19].map(d => on(d))
  const c = cheersBetween(snap(six, '2026-12-19', 7), snap([...six, on(20)], '2026-12-20', 7))
  assert.deepEqual(c.week, { active: 7, goal: 7 })
})

test('missing or broken snapshots never make a cheer', () => {
  for (const bad of [null, undefined, {}, { badges: null, week: null }]) {
    assert.deepEqual(cheersBetween(bad, snap([on(16)])).week, null)
    assert.deepEqual(cheersBetween(snap([on(16)]), bad).week, null)
  }
  assert.deepEqual(cheersBetween(null, null), { badges: [], week: null })
  assert.equal(cheerSnapshot([], { todayKey: 'nope', target: 5 }).week, null, 'no day, no week')
  assert.deepEqual(cheerSnapshot(null, { todayKey: '2026-12-16' }).badges, [])
})

test('the message for the weekly goal says how many days, and has its own words for every day of the week', () => {
  const five = weekWords({ active: 5, goal: 5 })
  assert.equal(five.headline, 'Weekly goal reached!')
  assert.match(five.line, /5 days/)
  assert.match(five.line, /bonus/)
  const seven = weekWords({ active: 7, goal: 7 })
  assert.equal(seven.headline, 'Every day this week!')
  assert.match(seven.line, /all 7 days/)
})

// ── the size of the weekly goal, kept on the device ─────────────────────────────

import { readWeekGoal, writeWeekGoal, WEEK_GOAL_KEY } from '../src/lib/weekGoalChoice.js'
import { DEFAULT_WEEK_GOAL, WEEK_GOAL_CHOICES } from '../src/lib/game.js'

const memory = (start = {}) => {
  const data = { ...start }
  return { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, data }
}

test('the chosen goal size is remembered on the device, and only a real choice is kept', () => {
  const storage = memory()
  assert.equal(readWeekGoal(storage), DEFAULT_WEEK_GOAL, 'nothing chosen yet')
  for (const n of WEEK_GOAL_CHOICES) { assert.equal(writeWeekGoal(storage, n), true); assert.equal(readWeekGoal(storage), n) }
  assert.equal(storage.data[WEEK_GOAL_KEY], '7')
  for (const bad of [4, 0, 8, '5', null, undefined, NaN, 1e9]) assert.equal(writeWeekGoal(storage, bad), false, String(bad))
  assert.equal(readWeekGoal(storage), 7, 'a refused value changes nothing')
})

test('a damaged stored value, a missing storage or one that refuses to answer all fall back to the default', () => {
  for (const stored of ['', 'five', '4', '-5', '5.5', '999', '[5]', 'null']) assert.equal(readWeekGoal(memory({ [WEEK_GOAL_KEY]: stored })), DEFAULT_WEEK_GOAL, stored)
  assert.equal(readWeekGoal(null), DEFAULT_WEEK_GOAL)
  assert.equal(readWeekGoal(undefined), DEFAULT_WEEK_GOAL)
  assert.equal(readWeekGoal({ getItem() { throw new Error('blocked') } }), DEFAULT_WEEK_GOAL)
  assert.equal(writeWeekGoal(null, 5), false)
  assert.equal(writeWeekGoal({ setItem() { throw new Error('full') } }, 5), false)
})
