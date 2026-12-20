import test from 'node:test'
import assert from 'node:assert/strict'
import { INDEX, lessonTestId, challengeTestId, reviewTestId, fixTestId } from '../src/lib/learn/engine.js'
import { planFor } from '../src/lib/learn/plan.js'

const TODAY = '2026-03-20'
const at = (day, hh = 12) => `2026-03-${String(day).padStart(2, '0')}T${String(hh).padStart(2, '0')}:00:00Z`
const lessonRow = (id, day = 10, over = {}) => ({ skill: 'reading', test_id: lessonTestId(id), score: 7, total: 8, completed_at: at(day), answers: { game: true, type: 'lesson', concepts: {}, wrong: [] }, ...over })
const challengeRow = (unit, score, day = 12) => ({ skill: 'reading', test_id: challengeTestId(unit), score, total: 10, completed_at: at(day), answers: { game: true, type: 'challenge' } })
const reviewRow = (lesson, stage, day) => ({ skill: 'reading', test_id: reviewTestId(lesson, stage), score: 4, total: 5, completed_at: at(day), answers: { game: true, type: 'review' } })
const plan = (kind, params, rows = []) => planFor(kind, params, rows, { todayKey: TODAY })
const first = n => INDEX.order.slice(0, n)

test('the next lesson opens, a finished one opens as practice, and a locked one will not open', () => {
  const p = plan('lesson', { id: 'f1-l1' })
  assert.equal(p.ok, true)
  assert.equal(p.practice, false)
  assert.equal(p.testId, 'game:learn:f1-l1')
  assert.equal(p.label, 'Unit 1 · Lesson 1')
  assert.deepEqual(p.units, ['f1'])

  const locked = plan('lesson', { id: 'f1-l3' })
  assert.equal(locked.ok, false)
  assert.equal(locked.reason, 'locked')
  assert.equal(locked.next.id, 'f1-l1', 'the answer says where to go instead')

  const done = plan('lesson', { id: 'f1-l1' }, [lessonRow('f1-l1')])
  assert.equal(done.ok, true)
  assert.equal(done.practice, true, 'replaying a finished lesson is practice and is not saved')
  assert.equal(plan('lesson', { id: 'f1-l2' }, [lessonRow('f1-l1')]).practice, false)
})

test('a lesson that only counts as done through the unit challenge is still a first, saved attempt', () => {
  const rows = [challengeRow('f1', 9)]
  const p = plan('lesson', { id: 'f1-l3' }, rows)
  assert.equal(p.ok, true)
  assert.equal(p.practice, false)
})

test('typed addresses that mean nothing are refused, whatever they look like', () => {
  for (const id of ['f9-l1', 'f1-l9', '', undefined, null, '__proto__', 'constructor', 'f1-c', '../f1-l1']) {
    assert.equal(plan('lesson', { id }).reason, 'unknown', String(id))
  }
  for (const unit of ['f9', '', undefined, '__proto__', 'f8', 'f0']) {
    assert.equal(plan('challenge', { unit }).reason, 'unknown', String(unit))
  }
  for (const concept of ['nope', '', undefined, '__proto__', 'constructor', 'toString', 'hasOwnProperty']) {
    assert.equal(plan('fix', { concept }).reason, 'unknown', String(concept))
  }
  assert.equal(plan('teleport', {}).reason, 'unknown')
  assert.equal(plan('review', { lesson: 'zz', stage: 1 }).reason, 'unknown')
})

test('unit challenge: open for the current unit (test-out), locked for later ones, never retaken once passed', () => {
  const open = plan('challenge', { unit: 'f1' })
  assert.equal(open.ok, true)
  assert.equal(open.testId, 'game:learn:f1-c')
  assert.equal(open.practice, false)
  assert.deepEqual(open.extra, { unit: 'f1' })

  assert.equal(plan('challenge', { unit: 'f2' }).reason, 'locked', 'a later unit is not open yet')

  const failed = plan('challenge', { unit: 'f1' }, [challengeRow('f1', 6)])
  assert.equal(failed.ok, true, 'a failed attempt can be tried again')

  const passed = plan('challenge', { unit: 'f1' }, [challengeRow('f1', 9)])
  assert.equal(passed.ok, false)
  assert.equal(passed.reason, 'passed')

  // a later weaker attempt saved from another device does not undo the pass
  const mixed = plan('challenge', { unit: 'f1' }, [challengeRow('f1', 9, 12), challengeRow('f1', 3, 15)])
  assert.equal(mixed.reason, 'passed')

  // the unit after a passed one is now the current one, so its challenge is open
  assert.equal(plan('challenge', { unit: 'f2' }, [challengeRow('f1', 8)]).ok, true)
  assert.equal(plan('challenge', { unit: 'f3' }, [challengeRow('f1', 8)]).reason, 'locked')
})

test('the Checkpoint test: named, twenty questions, asks about the whole section, open from the day unit 7 is reached', () => {
  const sixDone = INDEX.order.slice(0, 24).map(id => lessonRow(id))
  assert.equal(plan('challenge', { unit: 'f7' }, INDEX.order.slice(0, 20).map(id => lessonRow(id))).reason, 'locked', 'not before unit 6 is complete')
  const p = plan('challenge', { unit: 'f7' }, sixDone)
  assert.equal(p.ok, true)
  assert.equal(p.testId, 'game:learn:f7-c')
  assert.equal(p.size, 20)
  assert.equal(p.name, 'Checkpoint test')
  assert.equal(p.title, 'Checkpoint test')
  assert.equal(p.heading, 'Checkpoint test')
  assert.equal(p.section, true)
  assert.equal(p.minutes, 10)
  assert.deepEqual(p.units, ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'], 'the questions come from every unit of the section')
  assert.deepEqual(p.extra, { unit: 'f7' })
  const attempt = score => ({ skill: 'reading', test_id: challengeTestId('f7'), score, total: 20, completed_at: at(12), answers: { game: true, type: 'challenge' } })
  assert.equal(plan('challenge', { unit: 'f7' }, [...sixDone, attempt(15)]).ok, true, '15 of 20 is not a pass, so it can be tried again')
  assert.equal(plan('challenge', { unit: 'f7' }, [...sixDone, attempt(16)]).reason, 'passed', '16 of 20 is, and it is not taken again once passed')
})

test('an ordinary unit challenge keeps its name, its ten questions and its own unit only', () => {
  const p = plan('challenge', { unit: 'f1' })
  assert.equal(p.size, 10)
  assert.equal(p.name, 'Unit challenge')
  assert.equal(p.title, 'Unit challenge: Build a sentence')
  assert.equal(p.section, false)
  assert.deepEqual(p.units, ['f1'])
  assert.equal(p.label, 'Unit 1 challenge')
})

test('a review needs its lesson first, and only the next stage opens', () => {
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 1 }).reason, 'needs-lesson')
  const rows = [lessonRow('f1-l1')]
  const one = plan('review', { lesson: 'f1-l1', stage: 1 }, rows)
  assert.equal(one.ok, true)
  assert.equal(one.testId, 'game:learn:rev:f1-l1:1')
  assert.deepEqual(one.extra, { lesson: 'f1-l1', stage: 1 })
  assert.equal(one.practice, false)

  assert.equal(plan('review', { lesson: 'f1-l1', stage: '1' }, rows).ok, true, 'the stage arrives from the address as text')
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 2 }, rows).reason, 'done', 'stage 2 only after stage 1')
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 0 }, rows).reason, 'done')
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 'x' }, rows).reason, 'done')

  const after1 = [...rows, reviewRow('f1-l1', 1, 11)]
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 1 }, after1).reason, 'done', 'stage 1 cannot be earned twice')
  assert.equal(plan('review', { lesson: 'f1-l1', stage: 2 }, after1).ok, true)

  const all = [...rows, reviewRow('f1-l1', 1, 11), reviewRow('f1-l1', 2, 13), reviewRow('f1-l1', 3, 17)]
  for (const stage of [1, 2, 3, 4]) assert.equal(plan('review', { lesson: 'f1-l1', stage }, all).reason, 'done')
})

test('a lesson that was only tested out of cannot be reviewed (the student never took it)', () => {
  const rows = [challengeRow('f1', 10)]
  assert.equal(plan('review', { lesson: 'f1-l2', stage: 1 }, rows).reason, 'needs-lesson')
})

test('weak-spot practice needs the lesson that teaches the idea, and draws only on lessons the student has done', () => {
  assert.equal(plan('fix', { concept: 'sv-agreement' }).reason, 'needs-lesson')
  assert.equal(plan('fix', { concept: 'sv-agreement' }, first(3).map(id => lessonRow(id))).reason, 'needs-lesson', 'f2-l1 is not done yet')

  const rows = first(5).map(id => lessonRow(id))
  const p = plan('fix', { concept: 'sv-agreement' }, rows)
  assert.equal(p.ok, true)
  assert.equal(p.testId, fixTestId('sv-agreement', TODAY))
  assert.deepEqual(p.extra, { concept: 'sv-agreement' })
  assert.deepEqual([...new Set(p.units)].sort(), ['f1', 'f2'])
  assert.equal(p.only.length, 5)
  assert.ok(p.only.every(id => INDEX.order.includes(id)))
  assert.equal(p.practice, false)

  // doing it again on the same day replays without saving, so the XP of the first go cannot go down
  const again = plan('fix', { concept: 'sv-agreement' }, [...rows, { skill: 'reading', test_id: fixTestId('sv-agreement', TODAY), score: 5, total: 6, completed_at: at(20), answers: { game: true } }])
  assert.equal(again.practice, true)
  // another day starts fresh
  const tomorrow = planFor('fix', { concept: 'sv-agreement' }, [...rows, { skill: 'reading', test_id: fixTestId('sv-agreement', TODAY), score: 5, total: 6, completed_at: at(20), answers: { game: true } }], { todayKey: '2026-03-21' })
  assert.equal(tomorrow.practice, false)
})

test('a student who tested out of a unit can practise its ideas', () => {
  const rows = [challengeRow('f1', 9)]
  assert.equal(plan('fix', { concept: 'be-forms' }, rows).ok, true)
})
