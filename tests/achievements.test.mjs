import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { achievements, factsFrom, stillToEarn, badgeWords, ALL_ACHIEVEMENTS, BADGE_ICONS, GROUPS } from '../src/lib/achievements.js'
import { INDEX } from '../src/lib/learn/engine.js'

// December 2026: Monday the 14th, Sunday the 20th. Day numbers above 31 are not used here; longer runs use the helper below.
const stamp = (dayOffset, hh = 12) => new Date(Date.UTC(2026, 11, 1 + dayOffset, hh)).toISOString()
const row = (over = {}) => ({ skill: 'reading', test_id: 'T1', score: 6, total: 10, completed_at: stamp(13), ...over })
const lessonRow = (id, over = {}) => row({ test_id: `game:learn:${id}`, score: 9, total: 9, answers: { game: true, type: 'lesson', concepts: {}, wrong: [] }, ...over })
const daily = (day, score = 5, over = {}) => row({ test_id: `game:daily5:2026-12-${String(day).padStart(2, '0')}`, score, total: 5, ...over })
const byId = (rows, opts) => Object.fromEntries(achievements(rows, opts).list.map(b => [b.id, b]))
const earnedIds = (rows, opts) => achievements(rows, opts).list.filter(b => b.earned).map(b => b.id)

const unit1 = INDEX.units[0]
const unit7 = INDEX.units.find(u => u.checkpoint)

test('every achievement is complete: a unique id, plain words, a known group and icon', () => {
  const ids = new Set(), titles = new Set()
  assert.ok(ALL_ACHIEVEMENTS.length >= 12)
  for (const b of ALL_ACHIEVEMENTS) {
    assert.match(b.id, /^[a-z0-9-]+$/, b.id)
    assert.ok(!ids.has(b.id), `${b.id} is listed twice`); ids.add(b.id)
    assert.ok(!titles.has(b.title), `${b.title} is used twice`); titles.add(b.title)
    assert.ok(b.title.length >= 3 && b.title.length <= 20, `${b.id}: a title that fits a phone`)
    assert.ok(b.text.endsWith('.') && b.text.length > 10, `${b.id}: says what to do`)
    assert.ok(b.done.endsWith('.') && b.done.length > 10, `${b.id}: says what was done`)
    assert.ok(GROUPS[b.group], `${b.id}: group ${b.group}`)
    assert.equal(b.tone, GROUPS[b.group].tone)
    assert.ok(BADGE_ICONS.includes(b.icon), `${b.id}: icon ${b.icon} is not one the screens draw`)
  }
})

test('the screen draws every icon the list uses (and no icon is drawn that nothing uses)', () => {
  const source = readFileSync(new URL('../src/components/game/Badge.jsx', import.meta.url), 'utf8')
  for (const name of BADGE_ICONS) assert.ok(new RegExp(`\\b${name}\\s*:`).test(source), `Badge.jsx has no drawing for "${name}"`)
  const used = new Set(ALL_ACHIEVEMENTS.map(b => b.icon))
  for (const name of BADGE_ICONS) assert.ok(used.has(name), `no achievement uses the "${name}" icon: remove it from BADGE_ICONS`)
})

test('nothing is earned before anything is done, and odd input does not break it', () => {
  for (const rows of [[], undefined, null, 'nope', [null, undefined, {}, 5]]) {
    const a = achievements(rows)
    assert.equal(a.earned, 0)
    assert.equal(a.total, ALL_ACHIEVEMENTS.length)
    for (const b of a.list) assert.ok(b.have === 0 && b.need >= 1, b.id)
  }
})

test('the first result earns "First step", whatever it is, but practice that only lives in the browser does not', () => {
  assert.deepEqual(earnedIds([row()]), ['first-step'])
  assert.deepEqual(earnedIds([row({ skill: 'listening', test_id: 'daily_challenge' })]), [])
  assert.deepEqual(earnedIds([row({ skill: 'vocab', test_id: 'vocab_daily' })]), [])
})

test('a lesson earns "First lesson"; a review, a challenge or a lesson that is not in the outline does not', () => {
  assert.ok(earnedIds([lessonRow(unit1.lessons[0].id)]).includes('first-lesson'))
  assert.ok(!earnedIds([lessonRow(`rev:${unit1.lessons[0].id}:1`)]).includes('first-lesson'), 'a review is not a lesson')
  assert.ok(!earnedIds([lessonRow(`${unit1.id}-c`)]).includes('first-lesson'), 'a challenge is not a lesson')
  assert.ok(!earnedIds([lessonRow('f9-l9')]).includes('first-lesson'), 'a lesson the course does not have does not count')
  assert.ok(earnedIds([lessonRow('f9-l9')]).includes('first-step'), 'but it was still a finished practice')
})

test('the Daily 5: finishing one earns a badge, and a perfect one earns another', () => {
  assert.deepEqual(earnedIds([daily(14, 4)]).sort(), ['daily-five', 'first-step'])
  assert.deepEqual(earnedIds([daily(14, 5)]).sort(), ['daily-five', 'first-step', 'perfect-daily'])
  const odd = row({ test_id: 'T-other', score: 5, total: 5 })
  assert.ok(!earnedIds([odd]).includes('perfect-daily'), 'a perfect score elsewhere is not a Daily 5')
})

test('"All four skills" counts reading, listening, writing and speaking practice, and shows how far along it is', () => {
  const rows = [row({ skill: 'reading', test_id: 'R1' }), row({ skill: 'listening', test_id: 'L1' }), row({ skill: 'reading', test_id: 'R2' })]
  const part = byId(rows)['all-skills']
  assert.equal(part.have, 2); assert.equal(part.need, 4); assert.equal(part.earned, false)
  const all = byId([...rows, row({ skill: 'writing', test_id: 'W1' }), row({ skill: 'speaking', test_id: 'S1' })])['all-skills']
  assert.equal(all.earned, true)
})

test('lessons, Daily 5s and DET practice do not count as one of the four skills', () => {
  const rows = [lessonRow(unit1.lessons[0].id), daily(14), row({ skill: 'writing', test_id: 'det:w1' }), row({ skill: 'speaking', test_id: 'det:s1' })]
  assert.equal(byId(rows)['all-skills'].have, 0)
  assert.equal(byId(rows)['first-det'].earned, true)
})

test('a mock test section earns "Mock test taker"; a plain practice does not', () => {
  assert.equal(byId([row()])['first-mock'].earned, false)
  assert.equal(byId([row({ is_mock: true, mock_test_id: 'm1' })])['first-mock'].earned, true)
})

test('days in a row: the longest run counts, and it stays earned after the streak breaks', () => {
  const run = n => Array.from({ length: n }, (_, i) => row({ test_id: `S${i}`, completed_at: stamp(i) }))
  const ids = n => earnedIds(run(n)).filter(id => id.startsWith('streak-'))
  assert.deepEqual(ids(2), [])
  assert.deepEqual(ids(3), ['streak-3'])
  assert.deepEqual(ids(7), ['streak-3', 'streak-7'])
  assert.deepEqual(ids(14), ['streak-3', 'streak-7', 'streak-14'])
  assert.deepEqual(ids(30), ['streak-3', 'streak-7', 'streak-14', 'streak-30'])
  // seven in a row, a long gap, then a single day: the week is still earned
  const broken = [...run(7), row({ test_id: 'later', completed_at: stamp(40) })]
  assert.ok(earnedIds(broken).includes('streak-7'))
  assert.equal(byId(broken)['streak-14'].have, 7, 'and the next one shows how far the best run got')
})

test('two results on one day are one day, and a gap of a day breaks the run', () => {
  const rows = [row({ test_id: 'a', completed_at: stamp(0, 8) }), row({ test_id: 'b', completed_at: stamp(0, 20) }), row({ test_id: 'c', completed_at: stamp(1) }), row({ test_id: 'd', completed_at: stamp(3) })]
  assert.equal(byId(rows)['streak-3'].have, 2)
})

test('days follow the student\'s clock: a late result for someone ahead of UTC is the next day', () => {
  const rows = [row({ test_id: 'a', completed_at: '2026-12-01T12:00:00Z' }), row({ test_id: 'b', completed_at: '2026-12-02T23:30:00Z' }), row({ test_id: 'c', completed_at: '2026-12-03T12:00:00Z' })]
  assert.equal(byId(rows, { tz: 0 })['streak-3'].earned, true)
  assert.equal(byId(rows, { tz: 60 })['streak-3'].earned, false, 'the late one moved to the 3rd, so the 2nd is empty')
})

test('"Five-day week" needs five days inside one Monday-to-Sunday week, not five in a row across two', () => {
  const day = d => row({ test_id: `D${d}`, completed_at: `2026-12-${String(d).padStart(2, '0')}T12:00:00Z` })
  const inOneWeek = [14, 15, 17, 18, 20].map(day)             // Mon Tue Thu Fri Sun
  assert.equal(byId(inOneWeek)['five-day-week'].earned, true)
  const acrossTwo = [17, 18, 19, 20, 21].map(day)             // Thu to Mon: five in a row, but 4 + 1
  const split = byId(acrossTwo)['five-day-week']
  assert.equal(split.earned, false)
  assert.equal(split.have, 4)
})

test('"Flawless lesson" needs every answer right the first time in a lesson of five or more questions', () => {
  const id = unit1.lessons[0].id
  assert.ok(earnedIds([lessonRow(id, { score: 9, total: 9 })]).includes('perfect-lesson'))
  assert.ok(!earnedIds([lessonRow(id, { score: 8, total: 9 })]).includes('perfect-lesson'))
  assert.ok(!earnedIds([lessonRow(id, { score: 3, total: 3 })]).includes('perfect-lesson'), 'too short to count')
  assert.ok(!earnedIds([lessonRow(`rev:${id}:1`, { score: 5, total: 5 })]).includes('perfect-lesson'), 'a review is not a lesson')
})

test('a perfect attempt is never lost when a weaker retake replaces it on screen', () => {
  const id = unit1.lessons[0].id
  const rows = [lessonRow(id, { score: 9, total: 9, completed_at: stamp(1) }), lessonRow(id, { score: 5, total: 9, completed_at: stamp(2) })]
  assert.ok(earnedIds(rows).includes('perfect-lesson'))
})

test('"Unit finished" needs every lesson of one unit, and shows the closest unit', () => {
  const ids = unit1.lessons.map(l => l.id)
  const some = byId(ids.slice(0, 3).map(id => lessonRow(id)))['unit-finished']
  assert.equal(some.earned, false); assert.equal(some.have, 3); assert.equal(some.need, unit1.lessons.length)
  assert.equal(byId(ids.map(id => lessonRow(id)))['unit-finished'].earned, true)
  // the Checkpoint unit is smaller: finishing it finishes a unit too
  assert.equal(byId(unit7.lessons.map(l => lessonRow(l.id)))['unit-finished'].earned, true)
  // lessons spread over two units do not add up to a finished one
  const spread = [INDEX.units[0].lessons[0], INDEX.units[0].lessons[1], INDEX.units[1].lessons[0], INDEX.units[1].lessons[1]]
  assert.equal(byId(spread.map(l => lessonRow(l.id)))['unit-finished'].earned, false)
})

test('passing a unit challenge earns "Unit mastered" (80%), and failing it does not', () => {
  const challenge = (unit, score, total = 10, over = {}) => row({ test_id: `game:learn:${unit}-c`, score, total, ...over })
  assert.equal(byId([challenge(unit1.id, 8)])['unit-mastered'].earned, true)
  assert.equal(byId([challenge(unit1.id, 7)])['unit-mastered'].earned, false)
  // a pass is kept even when a later, weaker attempt is the one shown
  assert.equal(byId([challenge(unit1.id, 9, 10, { completed_at: stamp(1) }), challenge(unit1.id, 3, 10, { completed_at: stamp(2) })])['unit-mastered'].earned, true)
})

test('the Checkpoint test earns "Section mastered", and not "Unit mastered"', () => {
  const pass = row({ test_id: `game:learn:${unit7.id}-c`, score: 17, total: 20 })
  const b = byId([pass])
  assert.equal(b['section-mastered'].earned, true)
  assert.equal(b['unit-mastered'].earned, false)
  assert.equal(byId([row({ test_id: `game:learn:${unit7.id}-c`, score: 15, total: 20 })])['section-mastered'].earned, false)
})

test('practices count each test once, however often it is retaken, and the milestones open at 10, 50 and 100', () => {
  const many = n => Array.from({ length: n }, (_, i) => row({ test_id: `P${i}`, completed_at: stamp(i % 20) }))
  const has = n => earnedIds(many(n)).filter(id => id.startsWith('practices-'))
  assert.deepEqual(has(9), [])
  assert.deepEqual(has(10), ['practices-10'])
  assert.deepEqual(has(50), ['practices-10', 'practices-50'])
  assert.deepEqual(has(100), ['practices-10', 'practices-50', 'practices-100'])
  const retakes = Array.from({ length: 30 }, (_, i) => row({ test_id: 'same', completed_at: stamp(i % 20, i % 20) }))
  assert.equal(byId(retakes)['practices-10'].have, 1, 'thirty tries at one test are one practice')
})

test('the same results always give the same achievements, whatever order they arrive in, and nothing is changed', () => {
  const rows = [lessonRow(unit1.lessons[0].id), daily(14, 5), row({ skill: 'writing', test_id: 'W1', completed_at: stamp(5) }), row({ skill: 'listening', test_id: 'L1', completed_at: stamp(6) })]
  const copy = JSON.parse(JSON.stringify(rows))
  const a = achievements(rows)
  assert.deepEqual(rows, copy)
  assert.deepEqual(achievements([...rows].reverse()), a)
  assert.deepEqual(achievements(JSON.parse(JSON.stringify(rows))), a)
})

test('"have" is never more than "need", so a progress bar can never overflow', () => {
  const many = Array.from({ length: 120 }, (_, i) => row({ test_id: `P${i}`, completed_at: stamp(i % 40) }))
  for (const b of achievements(many).list) assert.ok(b.have >= 0 && b.have <= b.need, `${b.id}: ${b.have} of ${b.need}`)
})

test('what is still to earn is listed with the closest first, and ties keep the fixed order', () => {
  const rows = [row({ test_id: 'a', completed_at: stamp(0) }), row({ test_id: 'b', completed_at: stamp(1) })]     // 2 of 3 days in a row, 2 of 10 practices
  const list = achievements(rows).list
  const next = stillToEarn(list)
  assert.equal(next.some(b => b.earned), false)
  assert.equal(next.length, list.length - list.filter(b => b.earned).length)
  assert.equal(next[0].id, 'streak-3', 'two of three is the closest')
  for (let i = 1; i < next.length; i++) assert.ok(next[i - 1].have / next[i - 1].need >= next[i].have / next[i].need)
  assert.deepEqual(stillToEarn([]), [])
})

test('the message for a new achievement names it, and several at once are one message', () => {
  const one = badgeWords(['first-step'])
  assert.equal(one.headline, 'First step')
  assert.equal(one.line, 'You finished your first practice.')
  assert.equal(one.badges.length, 1)
  const two = badgeWords(['first-step', 'first-lesson'])
  assert.equal(two.headline, '2 new achievements')
  assert.equal(two.line, 'First step and First lesson.')
  const three = badgeWords(['first-step', 'first-lesson', 'daily-five'])
  assert.equal(three.line, 'First step, First lesson and Daily 5 player.')
  assert.equal(badgeWords(['made-up', 'first-step']).badges.length, 1, 'an id that is not an achievement is left out')
  assert.equal(badgeWords(['made-up']), null)
  assert.equal(badgeWords([]), null)
  assert.equal(badgeWords(), null)
})

test('the facts behind the badges are plain counts', () => {
  const f = factsFrom([row(), daily(14, 5), lessonRow(unit1.lessons[0].id)])
  assert.equal(f.practices, 3)
  assert.equal(f.lessons, 1)
  assert.equal(f.daily5, 1)
  assert.equal(f.perfectDaily, 1)
  assert.equal(f.perfectLessons, 1)
  assert.equal(f.skills, 1)
})
