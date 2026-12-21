import test from 'node:test'
import assert from 'node:assert/strict'
import { XP_RULES, LEVEL_NAMES, xpToReach, perfectXp } from '../src/lib/game.js'
import { earnRows, levelRows, unlockWords, explainedRules, XP_EFFORT, XP_ONCE, XP_PROMISE } from '../src/lib/xpGuide.js'
import { UNLOCKABLE } from '../src/lib/avatar.js'

test('every XP rule is explained once, so a new rule cannot be added without telling students', () => {
  assert.deepEqual([...explainedRules()].sort(), Object.keys(XP_RULES).sort())
  const rows = earnRows()
  assert.equal(new Set(rows.map(r => r.key)).size, rows.length, 'no rule is listed twice')
  for (const r of rows) {
    assert.equal(r.xp, XP_RULES[r.key], `${r.key} shows the real number`)
    assert.ok(r.what.length > 8, `${r.key} has words`)
  }
})

test('the explained numbers add up to the real best case', () => {
  const by = Object.fromEntries(earnRows().map(r => [r.key, r.xp]))
  // a perfect Daily 5 is the finish, five right answers and the 5-out-of-5 bonus
  assert.equal(by.attempt + 5 * by.perCorrect + by.perfectDaily5, perfectXp('daily5'))
  // a perfect nine-question lesson is the finish, nine right answers and the no-mistake bonus
  assert.equal(by.attempt + 9 * by.perCorrect + by.perfectLesson, perfectXp('lesson', 9))
})

test('the pass mark quoted for a unit challenge is the real one', () => {
  const row = earnRows().find(r => r.key === 'challengePass')
  assert.match(row.what, /80%/)
})

test('every level is listed with the real XP and what it gives, and the whole list is used once', () => {
  const rows = levelRows()
  assert.equal(rows.length, LEVEL_NAMES.length)
  rows.forEach((r, i) => {
    assert.equal(r.level, i + 1)
    assert.equal(r.name, LEVEL_NAMES[i])
    assert.equal(r.xp, xpToReach(i + 1))
    if (r.level > 1) assert.ok(r.unlocks.length >= 1, `level ${r.level} gives nothing`)
  })
  assert.equal(rows.flatMap(r => r.unlocks).length, UNLOCKABLE.length, 'every unlock is shown, none twice')
  assert.equal(unlockWords(rows[0]), 'Your first buddy')
  assert.equal(unlockWords(rows[3]), 'Super learner cape')
  assert.equal(unlockWords(rows[4]), 'Gold fur')
  assert.equal(unlockWords(rows[7]), 'Starry night background')
})

test('the three sentences promise what the app does: effort, once per test, and nothing of real value', () => {
  assert.match(XP_EFFORT, /how much you practise/)
  assert.match(XP_EFFORT, /not measure how good your English is/)
  assert.match(XP_ONCE, /counts once/)
  assert.match(XP_PROMISE, /never costs anything/)
  assert.match(XP_PROMISE, /never unlocks lessons or exam material/)
})
