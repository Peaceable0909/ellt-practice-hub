import test from 'node:test'
import assert from 'node:assert/strict'
import { decideLevelUp, readSeen, writeSeen, seenKey, listWords, levelUpWords } from '../src/lib/levelUp.js'
import { levelFor } from '../src/lib/game.js'

const memory = (start = {}) => {
  const data = { ...start }
  return { getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, data }
}

test('the first time on a device nothing is celebrated, whatever the level: the level is just remembered', () => {
  for (const level of [1, 2, 6, 10, 12]) assert.deepEqual(decideLevelUp(null, level), { celebrate: null, seen: level }, `level ${level}`)
})

test('going up is celebrated, and the new level is the one to remember', () => {
  assert.deepEqual(decideLevelUp(1, 2), { celebrate: { from: 1, to: 2 }, seen: 2 })
  assert.deepEqual(decideLevelUp(2, 5), { celebrate: { from: 2, to: 5 }, seen: 5 }, 'a jump of several levels is one celebration')
})

test('staying, or falling back after a weaker retake, says nothing and never lowers what is remembered', () => {
  assert.deepEqual(decideLevelUp(4, 4), { celebrate: null, seen: 4 })
  assert.deepEqual(decideLevelUp(4, 3), { celebrate: null, seen: 4 })
  // fall to 3, then climb to 4 again: no second party for a level already celebrated
  const down = decideLevelUp(4, 3), up = decideLevelUp(down.seen, 4)
  assert.equal(up.celebrate, null)
})

test('broken input never makes a celebration', () => {
  for (const bad of [NaN, undefined, null, 0, -1, 1.5, '3x', Infinity, 1000]) {
    assert.equal(decideLevelUp(2, bad).celebrate, null, String(bad))
  }
  assert.deepEqual(decideLevelUp('junk', 3), { celebrate: null, seen: 3 }, 'a damaged memory is treated as never celebrated')
  assert.deepEqual(decideLevelUp(-4, 3), { celebrate: null, seen: 3 })
})

test('a student is not congratulated for levels they passed before this device saw them', () => {
  // new phone: first read says nothing, the next real level-up says something
  const first = decideLevelUp(null, levelFor(2100).level)       // 2100 XP is level 7
  assert.equal(first.celebrate, null)
  const later = decideLevelUp(first.seen, levelFor(2800).level) // 2800 XP is level 8
  assert.deepEqual(later.celebrate, { from: 7, to: 8 })
})

test('the memory is one number per account, on the device only, and survives nonsense', () => {
  const s = memory()
  assert.equal(readSeen(s, 'u1'), null)
  assert.equal(writeSeen(s, 'u1', 3), true)
  assert.equal(readSeen(s, 'u1'), 3)
  assert.equal(readSeen(s, 'u2'), null, 'another account on the same device has its own')
  assert.equal(s.data[seenKey('u1')], '3')
  assert.match(seenKey('u1'), /^ellt-level-seen:/)
  assert.equal(readSeen(memory({ [seenKey('u1')]: 'banana' }), 'u1'), null)
  assert.equal(readSeen(memory({ [seenKey('u1')]: '-2' }), 'u1'), null)
  assert.equal(readSeen(null, 'u1'), null, 'no storage')
  assert.equal(readSeen(s, ''), null, 'no account')
  assert.equal(writeSeen(null, 'u1', 3), false)
  assert.equal(writeSeen(s, 'u1', 'x'), false)
  const full = { getItem: () => null, setItem: () => { throw new Error('quota') } }
  assert.equal(writeSeen(full, 'u1', 3), false, 'a full or blocked storage does not break the page')
  const broken = { getItem: () => { throw new Error('blocked') }, setItem() {} }
  assert.equal(readSeen(broken, 'u1'), null)
})

test('the words name the new level and what the buddy got', () => {
  const two = levelUpWords(1, 2)
  assert.equal(two.headline, 'Level 2 · Explorer')
  assert.equal(two.line, 'New for your buddy: Explorer hat.')
  assert.deepEqual(two.wear && [two.wear.key, two.wear.id], ['gear', 'explorer'])

  const jump = levelUpWords(2, 4)
  assert.equal(jump.line, 'New for your buddy: Graduation cap and Super learner cape.')
  assert.equal(jump.wear.id, 'cape', 'the screen shows the newest one')

  assert.equal(levelUpWords(7, 8).line, 'New for your buddy: Starry night background.')
  assert.equal(levelUpWords(4, 5).line, 'New for your buddy: Gold fur.')
  assert.equal(levelUpWords(9, 10).headline, 'Level 10 · Legend')
})

test('past the last named level the screen still makes sense', () => {
  const past = levelUpWords(10, 11)
  assert.equal(past.headline, 'Level 11 · Legend')
  assert.equal(past.parts.length, 0)
  assert.equal(past.wear, null)
  assert.match(past.line, /every buddy part/)
})

test('lists read like a sentence', () => {
  assert.equal(listWords([]), '')
  assert.equal(listWords(['A']), 'A')
  assert.equal(listWords(['A', 'B']), 'A and B')
  assert.equal(listWords(['A', 'B', 'C']), 'A, B and C')
  assert.equal(listWords(undefined), '')
})
