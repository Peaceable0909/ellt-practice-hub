import test from 'node:test'
import assert from 'node:assert/strict'
import {
  INDEX, buildIndex, parseTestId, lessonTestId, challengeTestId, reviewTestId, fixTestId,
  progressFrom, pathState, conceptStats, weakConcepts, dueReviews, learnSummary,
  normalizeAnswer, isCorrect, modelAnswer, hashSeed, shuffleSeeded, optionsFor, wordBank,
  newRun, answerRun, nextRun, runProgress, summarizeRun, runRow, MAX_TRIES,
  challengeSet, reviewSet, fixSet, missedIds, richParts, verdict, answersOf, mergeLearnRows,
  challengeSize, challengeNeed, challengeName, challengeUnits, CHALLENGE_SIZE,
} from '../src/lib/learn/engine.js'
import { SECTIONS, CONCEPTS } from '../src/lib/learn/outline.js'
import { c, w, a, lesson } from '../src/lib/learn/build.js'
import { loadPending, addPending, removePending, pendingRows, flushPending, MAX_PENDING } from '../src/lib/learn/pending.js'

const at = (day, hh = 12) => `2026-03-${String(day).padStart(2, '0')}T${String(hh).padStart(2, '0')}:00:00Z`
const L = id => `game:learn:${id}`
const lessonRow = (id, day = 10, over = {}) => ({ skill: 'reading', test_id: L(id), score: 7, total: 8, completed_at: at(day), answers: { game: true, type: 'lesson', concepts: {}, wrong: [] }, ...over })
const challengeRow = (unit, score, day = 10, over = {}) => ({ skill: 'reading', test_id: L(`${unit}-c`), score, total: 10, completed_at: at(day), answers: { game: true, type: 'challenge' }, ...over })
const reviewRow = (lessonId, stage, day) => ({ skill: 'reading', test_id: reviewTestId(lessonId, stage), score: 4, total: 5, completed_at: at(day), answers: { game: true, type: 'review' } })
const firstLessons = n => INDEX.order.slice(0, n)

// ── ids ──────────────────────────────────────────────────────────────────────

test('test ids round-trip and anything else is not a Learn row', () => {
  assert.deepEqual(parseTestId(lessonTestId('f1-l2')), { kind: 'lesson', lesson: 'f1-l2' })
  assert.deepEqual(parseTestId(challengeTestId('f2')), { kind: 'challenge', unit: 'f2' })
  assert.deepEqual(parseTestId(reviewTestId('f3-l4', 2)), { kind: 'review', lesson: 'f3-l4', stage: 2 })
  assert.deepEqual(parseTestId(fixTestId('sv-agreement', '2026-03-10')), { kind: 'fix', concept: 'sv-agreement', day: '2026-03-10' })
  for (const junk of ['game:daily5:2026-03-10', 'game:learn:', 'game:learn:f1-x', 'game:learn:rev:f1-l1', 'game:learn:fix:x', 'R1', '', null, undefined, 42]) {
    assert.equal(parseTestId(junk), null, String(junk))
  }
})

test('the outline is a straight path: unique ids, "coming soon" units left out, every lesson teaches a known idea', () => {
  const idx = buildIndex()
  assert.equal(idx.units.length, 7)
  assert.equal(idx.order.length, 27)
  assert.equal(new Set(idx.order).size, idx.order.length)
  for (const id of idx.order) {
    const l = idx.lessons.get(id)
    assert.ok(CONCEPTS[l.concept], `${id} has a concept`)
    // a teaching lesson is the one its idea points back at; the Checkpoint's lessons only revisit ideas taught earlier
    if (!idx.byUnit.get(l.unit).checkpoint) assert.equal(CONCEPTS[l.concept].lesson, id, `${l.concept} points back at the lesson that teaches it`)
    else assert.notEqual(CONCEPTS[l.concept].lesson, id, `${id} revisits an idea taught earlier`)
    assert.ok(l.minutes >= 3 && l.minutes <= 10, `${id} minutes`)
  }
  const soon = SECTIONS.flatMap(s => s.units).filter(u => u.soon)
  assert.ok(soon.length + SECTIONS.filter(s => s.soon).length >= 3, 'later units and sections are shown as coming soon')
  for (const u of soon) assert.equal(idx.byUnit.has(u.id), false)
})

// ── a unit's challenge ───────────────────────────────────────────────────────

test('a challenge is ten questions unless the outline says otherwise, and the pass mark follows its size', () => {
  const f1 = INDEX.byUnit.get('f1')
  assert.equal(challengeSize(f1), CHALLENGE_SIZE)
  assert.equal(challengeNeed(f1), 8)
  assert.equal(challengeName(f1), 'Unit challenge')
  assert.deepEqual(challengeUnits(f1), ['f1'])
  for (const junk of [undefined, null, {}, { challenge: {} }, { challenge: { size: 0 } }, { challenge: { size: -4 } }, { challenge: { size: 2.5 } }, { challenge: { size: '20' } }]) {
    assert.equal(challengeSize(junk), CHALLENGE_SIZE, JSON.stringify(junk))
  }
  assert.equal(challengeNeed({ challenge: { size: 20 } }), 16)
  assert.equal(challengeNeed({ challenge: { size: 5 } }), 4)
  assert.deepEqual(challengeUnits(undefined), [])
})

test('the Checkpoint is flagged, named, and asks about the whole section', () => {
  const f7 = INDEX.byUnit.get('f7')
  assert.equal(f7.checkpoint, true)
  assert.ok(INDEX.units.filter(u => u.id !== 'f7').every(u => u.checkpoint === false))
  assert.equal(challengeSize(f7), 20)
  assert.equal(challengeNeed(f7), 16)
  assert.equal(challengeName(f7), 'Checkpoint test')
  assert.deepEqual(challengeUnits(f7), ['f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7'])
})

test('a pool of the whole section stays inside that section', () => {
  const idx = buildIndex([
    { id: 's1', units: [{ id: 'a1', title: 'A', lessons: [{ id: 'a1-l1', title: 'x', minutes: 5, concept: 'word-order' }], challenge: { id: 'a1-c', minutes: 5 } }] },
    { id: 's2', units: [
      { id: 'b1', title: 'B', lessons: [{ id: 'b1-l1', title: 'y', minutes: 5, concept: 'plurals' }], challenge: { id: 'b1-c', minutes: 5 } },
      { id: 'b2', title: 'C', checkpoint: true, lessons: [{ id: 'b2-l1', title: 'z', minutes: 5, concept: 'plurals' }], challenge: { id: 'b2-c', minutes: 9, size: 20, name: 'Checkpoint test', pool: 'section' } },
    ] },
  ])
  assert.deepEqual(challengeUnits(idx.byUnit.get('b2'), idx), ['b1', 'b2'])
  assert.deepEqual(challengeUnits(idx.byUnit.get('b1'), idx), ['b1'], 'an ordinary unit asks about itself only')
})

// ── progress and unlocking ───────────────────────────────────────────────────

test('a new student starts at lesson 1 and everything after it is locked', () => {
  const path = pathState(progressFrom([]))
  assert.equal(path.next.id, 'f1-l1')
  assert.equal(path.status['f1-l1'], 'next')
  for (const id of INDEX.order.slice(1)) assert.equal(path.status[id], 'locked', id)
  assert.equal(path.finished, false)
  assert.equal(path.units[0].state, 'current')
  assert.equal(path.units[1].state, 'locked')
})

test('finishing a lesson unlocks the next one, in order, and a unit opens only when the one before is complete', () => {
  let rows = [lessonRow('f1-l1')]
  let path = pathState(progressFrom(rows))
  assert.equal(path.status['f1-l1'], 'done')
  assert.equal(path.status['f1-l2'], 'next')
  assert.equal(path.status['f1-l3'], 'locked')

  rows = firstLessons(4).map(id => lessonRow(id))
  path = pathState(progressFrom(rows))
  assert.equal(path.units[0].state, 'complete')
  assert.equal(path.next.id, 'f2-l1')
  assert.equal(path.units[1].state, 'current')
  assert.equal(path.units[2].state, 'locked')
})

test('skipping ahead is impossible: a later lesson row does not unlock the ones before it', () => {
  const path = pathState(progressFrom([lessonRow('f1-l3')]))
  assert.equal(path.next.id, 'f1-l1', 'the first lesson not done is still next')
  assert.equal(path.status['f1-l2'], 'locked')
})

test('rows that are not Learn lessons are ignored, and so are lessons that do not exist', () => {
  const rows = [
    { skill: 'reading', test_id: 'R1', score: 9, total: 10, completed_at: at(10) },
    { skill: 'reading', test_id: 'game:daily5:2026-03-10', score: 5, total: 5, completed_at: at(10) },
    lessonRow('f9-l1'), lessonRow('f1-l9'),
  ]
  assert.equal(progressFrom(rows).done.size, 0)
})

test('finishing everything that exists ends the path (nothing is next)', () => {
  const path = pathState(progressFrom(INDEX.order.map(id => lessonRow(id))))
  assert.equal(path.finished, true)
  assert.equal(path.next, null)
  assert.ok(path.units.every(u => u.state === 'complete'))
})

test('doing a lesson again never un-finishes it, and the latest attempt is the one that counts', () => {
  const rows = [lessonRow('f1-l1', 12, { score: 3 }), lessonRow('f1-l1', 10, { score: 8 })]
  const p = progressFrom(rows)
  assert.ok(p.done.has('f1-l1'))
  assert.equal(p.lessons['f1-l1'].score, 3, 'latest attempt')
  assert.equal(p.lessons['f1-l1'].at, Date.parse(at(12)))
})

test('the challenge of the current unit is open from the start; later units stay locked until they are reached', () => {
  const p0 = pathState(progressFrom([]))
  assert.equal(p0.units[0].challenge, 'open')
  assert.equal(p0.units[1].challenge, 'locked')
  const p1 = pathState(progressFrom(firstLessons(4).map(id => lessonRow(id))))
  assert.equal(p1.units[0].challenge, 'open', 'a finished unit can still be taken as a mastery check')
  assert.equal(p1.units[1].challenge, 'open')
  assert.equal(p1.units[2].challenge, 'locked')
})

test('passing a unit challenge (8 of 10) counts every lesson of the unit as done: test-out', () => {
  const p = progressFrom([challengeRow('f1', 8)])
  assert.deepEqual([...p.done].sort(), ['f1-l1', 'f1-l2', 'f1-l3', 'f1-l4'])
  assert.deepEqual([...p.testedOut].sort(), ['f1-l1', 'f1-l2', 'f1-l3', 'f1-l4'])
  const path = pathState(p)
  assert.equal(path.next.id, 'f2-l1')
  assert.equal(path.units[0].challenge, 'passed')
  assert.equal(path.units[0].state, 'complete')
})

test('7 of 10 is not a pass, and a failed attempt marks nothing done but is remembered', () => {
  const p = progressFrom([challengeRow('f1', 7)])
  assert.equal(p.done.size, 0)
  const path = pathState(p)
  assert.equal(path.units[0].challenge, 'open')
  assert.deepEqual(path.units[0].lastChallenge, { score: 7, total: 10 })
})

test('a pass is never lost, whichever order the attempts arrive in', () => {
  const passed = challengeRow('f1', 9, 10), failed = challengeRow('f1', 4, 12)
  for (const rows of [[passed, failed], [failed, passed]]) {
    const p = progressFrom(rows)
    assert.equal(p.challenges.f1.passed, true)
    assert.equal(p.done.size, 4)
  }
})

test('the Checkpoint test is passed with 16 of 20, not 8 of 10 and not 15 of 20, and it counts the Checkpoint\'s lessons as done', () => {
  const row = (score, total = 20) => challengeRow('f7', score, 10, { total })
  assert.equal(progressFrom([row(16)]).challenges.f7.passed, true)
  assert.equal(progressFrom([row(20)]).challenges.f7.passed, true)
  assert.equal(progressFrom([row(15)]).challenges.f7.passed, false)
  assert.deepEqual([...progressFrom([row(17)]).done].sort(), ['f7-l1', 'f7-l2', 'f7-l3'], 'only the Checkpoint\'s own lessons: the earlier units are not passed for the student')
})

test('the Checkpoint opens only after unit 6, and its test is open from the day the unit is reached', () => {
  const before = pathState(progressFrom(INDEX.order.slice(0, 20).map(id => lessonRow(id))))
  const u7 = before.units.find(u => u.id === 'f7')
  assert.equal(u7.state, 'locked')
  assert.equal(u7.challenge, 'locked')
  const reached = pathState(progressFrom(INDEX.order.slice(0, 24).map(id => lessonRow(id))))
  assert.equal(reached.next.id, 'f7-l1')
  assert.equal(reached.units.find(u => u.id === 'f7').state, 'current')
  assert.equal(reached.units.find(u => u.id === 'f7').challenge, 'open')
  const all = pathState(progressFrom(INDEX.order.map(id => lessonRow(id))))
  assert.equal(all.finished, true)
})

test('a lesson taken for real is not marked as tested out', () => {
  const p = progressFrom([lessonRow('f1-l1'), challengeRow('f1', 10)])
  assert.deepEqual([...p.testedOut].sort(), ['f1-l2', 'f1-l3', 'f1-l4'])
})

test('rows whose answers come back as text from the database still work', () => {
  const r = lessonRow('f1-l1', 10, { answers: JSON.stringify({ wrong: ['f1-l1.2'], concepts: { 'word-order': [6, 8] } }) })
  assert.deepEqual(answersOf(r).wrong, ['f1-l1.2'])
  assert.deepEqual(progressFrom([r]).lessons['f1-l1'].wrong, ['f1-l1.2'])
  assert.deepEqual(answersOf({ answers: 'not json' }), {})
  assert.deepEqual(answersOf({ answers: [1, 2] }), {})
})

// ── concept scores and weak spots ────────────────────────────────────────────

const withConcepts = (id, day, concepts, over = {}) => lessonRow(id, day, { answers: { game: true, type: 'lesson', concepts, wrong: [] }, ...over })

test('a concept score looks at the most recent answers, so a recovery shows quickly', () => {
  const old = withConcepts('f1-l1', 1, { 'word-order': [2, 8] })                 // 25%
  assert.equal(conceptStats([old])['word-order'].pct, 0.25)
  const later = { skill: 'reading', test_id: fixTestId('word-order', '2026-03-05'), score: 6, total: 6, completed_at: at(5), answers: { game: true, type: 'fix', concepts: { 'word-order': [6, 6] } } }
  const s = conceptStats([old, later])['word-order']
  assert.deepEqual([s.right, s.total], [8, 14], 'the newer 6 plus the older row, because 6 is under the window of 10')
  const evenLater = { ...later, test_id: fixTestId('word-order', '2026-03-06'), completed_at: at(6) }
  const s2 = conceptStats([old, later, evenLater])['word-order']
  assert.deepEqual([s2.right, s2.total], [12, 12], 'twelve recent answers fill the window, so the old bad row is left out')
})

test('weak spots are ideas with enough answers and under 60% right, worst first', () => {
  const rows = [
    withConcepts('f1-l1', 1, { 'word-order': [3, 8], 'be-forms': [1, 4] }),    // 37%, but only 4 answers
    withConcepts('f1-l2', 2, { 'negatives': [6, 8], 'sv-agreement': [2, 8] }),  // 75% and 25%
  ]
  const weak = weakConcepts(conceptStats(rows))
  assert.deepEqual(weak.map(x => x.concept), ['sv-agreement', 'word-order'])
  assert.equal(weak[0].total, 8)
  assert.deepEqual(weakConcepts({ 'made-up': { right: 0, total: 9, pct: 0 } }), [], 'unknown ideas are never offered')
})

test('odd concept data cannot break the scores', () => {
  const rows = [withConcepts('f1-l1', 1, { 'word-order': [9, 3], 'be-forms': 'x', 'negatives': [1], 'sv-agreement': [-1, 4] })]
  assert.deepEqual(conceptStats(rows), {})
})

test('the summary offers weak spots only for ideas the student has met in a finished lesson', () => {
  const unmet = [challengeRow('f1', 3, 10, { answers: { game: true, concepts: { 'sv-agreement': [1, 8] } } })]
  assert.equal(learnSummary(unmet, { todayKey: '2026-03-10' }).weak.length, 0, 'sv-agreement belongs to f2-l1, which is not done')
  const met = [lessonRow('f1-l1', 10, { answers: { game: true, concepts: { 'word-order': [2, 8] } } })]
  assert.deepEqual(learnSummary(met, { todayKey: '2026-03-10' }).weak.map(x => x.concept), ['word-order'])
})

// ── spaced reviews ───────────────────────────────────────────────────────────

test('a finished lesson comes back for review 1, 3 and 7 days later', () => {
  const lessons = [lessonRow('f1-l1', 10)]
  const due = (rows, day) => dueReviews(progressFrom(rows), `2026-03-${day}`)
  assert.deepEqual(due(lessons, '10'), [])
  assert.deepEqual(due(lessons, '11'), [{ lesson: 'f1-l1', stage: 1, dueOn: '2026-03-11' }])
  const after1 = [...lessons, reviewRow('f1-l1', 1, 11)]
  assert.deepEqual(due(after1, '12'), [])
  assert.deepEqual(due(after1, '13'), [{ lesson: 'f1-l1', stage: 2, dueOn: '2026-03-13' }])
  const after2 = [...after1, reviewRow('f1-l1', 2, 13)]
  assert.deepEqual(due(after2, '16'), [])
  assert.deepEqual(due(after2, '17'), [{ lesson: 'f1-l1', stage: 3, dueOn: '2026-03-17' }])
  assert.deepEqual(due([...after2, reviewRow('f1-l1', 3, 17)], '30'), [], 'all three done')
})

test('a student who was away gets one review at a time, at least a day apart', () => {
  const rows = [lessonRow('f1-l1', 10)]
  const p = progressFrom(rows)
  assert.deepEqual(dueReviews(p, '2026-03-30').map(d => d.stage), [1])
  const caughtUp = progressFrom([...rows, reviewRow('f1-l1', 1, 30)])
  assert.deepEqual(dueReviews(caughtUp, '2026-03-30'), [], 'stage 2 is long overdue by the calendar, but not on the same day as stage 1')
  assert.deepEqual(dueReviews(caughtUp, '2026-03-31').map(d => d.stage), [2])
})

test('reviews show oldest first and at most two at a time', () => {
  const rows = [lessonRow('f1-l3', 3), lessonRow('f1-l1', 1), lessonRow('f1-l2', 2)]
  const due = dueReviews(progressFrom(rows), '2026-03-20')
  assert.deepEqual(due.map(d => d.lesson), ['f1-l1', 'f1-l2'])
  assert.equal(dueReviews(progressFrom(rows), '2026-03-20', 0, { limit: 5 }).length, 3)
})

test('review days follow the student\'s own clock', () => {
  const late = lessonRow('f1-l1', 10, { completed_at: '2026-03-10T23:30:00Z' })
  const p = progressFrom([late])
  assert.deepEqual(dueReviews(p, '2026-03-11', 0).map(d => d.lesson), ['f1-l1'], 'in UTC the lesson was on the 10th')
  assert.deepEqual(dueReviews(p, '2026-03-11', 120), [], 'two hours east it was already the 11th, so the review is due on the 12th')
  assert.deepEqual(dueReviews(p, '2026-03-12', 120).map(d => d.lesson), ['f1-l1'])
})

test('tested-out lessons are not reviewed (the student never took them)', () => {
  assert.deepEqual(dueReviews(progressFrom([challengeRow('f1', 10, 1)]), '2026-03-30'), [])
})

// ── marking ──────────────────────────────────────────────────────────────────

test('typed answers ignore capitals, extra spaces, quote styles and punctuation, but not spelling', () => {
  assert.equal(normalizeAnswer('  She   GOES. '), 'she goes')
  assert.equal(normalizeAnswer('Don’t'), "don't")
  assert.equal(normalizeAnswer(null), '')
  const ex = w('She ______ (go) to school.', ['goes'], 'why')
  assert.ok(isCorrect(ex, ' Goes. '))
  assert.equal(isCorrect(ex, 'go'), false)
  assert.equal(isCorrect(ex, ''), false)
  const two = w('I ______ here.', ["'m", 'am'], 'why')
  assert.ok(isCorrect(two, 'am') && isCorrect(two, '’m'))
})

test('a multiple-choice answer is right only if it is the option written first in the content', () => {
  const ex = c('Pick', ['right', 'wrong one', 'wrong two'], 'why')
  assert.ok(isCorrect(ex, 'right'))
  assert.equal(isCorrect(ex, 'wrong one'), false)
  assert.equal(isCorrect(ex, 0), false)
  assert.equal(modelAnswer(ex), 'right')
})

test('a built sentence is right when the words are in an accepted order', () => {
  const ex = a('Build it', ['I often play football.', 'Often I play football.'], 'why', ['does'])
  assert.ok(isCorrect(ex, ['I', 'often', 'play', 'football.']))
  assert.ok(isCorrect(ex, ['Often', 'I', 'play', 'football']))
  assert.equal(isCorrect(ex, ['I', 'play', 'often', 'football.']), false)
  assert.equal(isCorrect(ex, ['I', 'often', 'play', 'football.', 'does']), false, 'an extra word does not belong')
  assert.equal(modelAnswer(ex), 'I often play football.')
})

// ── shuffling ────────────────────────────────────────────────────────────────

test('a seeded shuffle is a permutation and holds still for the same seed', () => {
  const list = [1, 2, 3, 4, 5, 6, 7, 8, 9]
  const x = shuffleSeeded(list, 'seed')
  assert.deepEqual([...x].sort(), list)
  assert.deepEqual(shuffleSeeded(list, 'seed'), x)
  assert.notDeepEqual(shuffleSeeded(list, 'other seed'), x)
  assert.deepEqual(list, [1, 2, 3, 4, 5, 6, 7, 8, 9], 'the input is left alone')
  assert.equal(hashSeed('a'), hashSeed('a'))
  assert.notEqual(hashSeed('a'), hashSeed('b'))
})

test('the correct option does not always end up first, whatever the seed', () => {
  const ex = { ...c('Pick', ['right', 'b', 'c', 'd'], 'why'), id: 'x.1' }
  const places = new Set()
  for (let i = 0; i < 40; i++) {
    const opts = optionsFor(ex, `run${i}`)
    assert.deepEqual([...opts].sort(), ['b', 'c', 'd', 'right'])
    places.add(opts.indexOf('right'))
  }
  assert.ok(places.size >= 3, 'the right answer moves around')
})

test('a word bank is never handed over already in the right order', () => {
  for (let i = 0; i < 200; i++) {
    const ex = { ...a('Build', 'I like green tea', 'why'), id: `x.${i}` }
    const bank = wordBank(ex, `s${i}`).map(w => w.text)
    assert.deepEqual([...bank].sort(), ['I', 'green', 'like', 'tea'])
    assert.notDeepEqual(bank, ['I', 'like', 'green', 'tea'])
  }
  const withExtra = wordBank({ ...a('Build', 'She likes tea', 'why', ['do', 'liking']), id: 'e.1' }, 's')
  assert.equal(withExtra.length, 5)
  assert.deepEqual(new Set(withExtra.map(w => w.id)).size, 5, 'each tile has its own id, so repeated words can be told apart')
})

// ── a lesson being played ────────────────────────────────────────────────────

const ex3 = [1, 2, 3].map(n => ({ id: `t.${n}`, concept: n < 3 ? 'word-order' : 'be-forms' }))

test('a missed exercise comes back at the end until it is right, and the score is the first try', () => {
  let run = newRun(ex3.map(e => e.id))
  run = answerRun(run, true, 'x');   assert.equal(run.phase, 'feedback'); run = nextRun(run)
  run = answerRun(run, false, 'x');  assert.equal(run.last.again, true);  run = nextRun(run)     // t.2 missed
  run = answerRun(run, true, 'x');   run = nextRun(run)                                          // t.3
  assert.equal(run.phase, 'ask')
  assert.equal(run.queue[run.pos], 't.2', 'the missed one is asked again')
  run = answerRun(run, true, 'x');   assert.equal(run.last.again, false); run = nextRun(run)
  assert.equal(run.phase, 'done')
  const s = summarizeRun(run, ex3)
  assert.deepEqual([s.score, s.total], [2, 3])
  assert.deepEqual(s.wrong, ['t.2'])
  assert.deepEqual(s.concepts, { 'word-order': [1, 2], 'be-forms': [1, 1] })
})

test('after three misses the answer is shown and the lesson moves on, so nobody is stuck', () => {
  let run = newRun(['t.1'])
  for (let i = 1; i <= MAX_TRIES; i++) {
    run = answerRun(run, false, 'x')
    assert.equal(run.last.again, i < MAX_TRIES, `try ${i}`)
    run = nextRun(run)
  }
  assert.equal(run.phase, 'done')
  assert.equal(run.tries['t.1'], MAX_TRIES)
  assert.equal(summarizeRun(run, [ex3[0]]).score, 0)
})

test('in a challenge, review or weak-spot run nothing is asked twice', () => {
  let run = newRun(['t.1', 't.2'])
  run = nextRun(answerRun(run, false, 'x', { requeue: false }))
  run = nextRun(answerRun(run, true, 'x', { requeue: false }))
  assert.equal(run.phase, 'done')
  assert.deepEqual(run.queue, ['t.1', 't.2'])
})

test('the progress bar only moves forward, and an answer cannot be given twice', () => {
  let run = newRun(['t.1', 't.2'])
  const seen = [runProgress(run, 2)]
  run = answerRun(run, false, 'x'); seen.push(runProgress(run, 2)); run = nextRun(run)    // missed: no progress, it will come back
  run = answerRun(run, true, 'x');  seen.push(runProgress(run, 2)); run = nextRun(run)
  run = answerRun(run, true, 'x');  seen.push(runProgress(run, 2)); run = nextRun(run)
  assert.deepEqual(seen, [0, 0, 0.5, 1])
  assert.deepEqual(seen, [...seen].sort((x, y) => x - y))
  const again = answerRun(run, true, 'x')
  assert.equal(again, run, 'a finished run ignores further answers')
})

test('the saved row carries what the adaptive layer and the mentor need', () => {
  let run = newRun(ex3.map(e => e.id))
  for (const ok of [true, false, true]) run = nextRun(answerRun(run, ok, 'x', { requeue: false }))
  const row = runRow({ testId: lessonTestId('f1-l1'), title: 'Learn: Subject, verb, rest', type: 'lesson', exercises: ex3, run })
  assert.equal(row.skill, 'reading')
  assert.equal(row.test_id, 'game:learn:f1-l1')
  assert.deepEqual([row.score, row.total], [2, 3])
  assert.equal(row.answers.game, true)
  assert.equal(row.answers.type, 'lesson')
  assert.deepEqual(row.answers.wrong, ['t.2'])
  assert.deepEqual(Object.keys(row).sort(), ['answers', 'score', 'skill', 'test_id', 'test_title', 'total'], 'only fields the table has')
  const back = progressFrom([{ ...row, completed_at: at(10) }])
  assert.deepEqual([...back.done], ['f1-l1'], 'the row, read back, finishes that lesson')
  assert.deepEqual(back.lessons['f1-l1'].wrong, ['t.2'])
})

// ── choosing questions ───────────────────────────────────────────────────────

const mk = (id, concept, n, r) => lesson(id, concept, { intro: 'x', rules: [], tip: 'x' },
  Array.from({ length: n }, (_, i) => c(`core ${id} ${i}`, ['y', 'n'], 'because')),
  Array.from({ length: r }, (_, i) => c(`reserve ${id} ${i}`, ['y', 'n'], 'because')))
const four = ['a1', 'a2', 'a3', 'a4'].map(id => mk(id, 'word-order', 8, 6))

test('a unit challenge has ten different reserve questions, shared out across the lessons', () => {
  const set = challengeSet(four, 'seed')
  assert.equal(set.length, 10)
  assert.equal(new Set(set.map(e => e.id)).size, 10)
  assert.ok(set.every(e => /\.r\d+$/.test(e.id)), 'reserve questions only')
  const per = {}
  for (const e of set) per[e.id.split('.')[0]] = (per[e.id.split('.')[0]] || 0) + 1
  assert.ok(Object.values(per).every(n => n >= 2 && n <= 3), JSON.stringify(per))
})

test('a challenge of another size asks that many, and the lessons take turns so none is always left out', () => {
  const nine = ['n1', 'n2', 'n3', 'n4', 'n5', 'n6', 'n7', 'n8', 'n9'].map(id => mk(id, 'word-order', 8, 6))
  const set = challengeSet(nine, 'seed', 5)
  assert.equal(set.length, 5)
  assert.equal(new Set(set.map(e => e.id.split('.')[0])).size, 5, 'five lessons, one question each')
  const left = new Set(nine.map(l => l.id))
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']) for (const e of challengeSet(nine, seed, 5)) left.delete(e.id.split('.')[0])
  assert.equal(left.size, 0, `over a few tries every lesson gets a question; never asked: ${[...left]}`)
  // more questions than lessons: an equal share first, then a second round for some
  const two = challengeSet(nine, 'seed', 12)
  const per = {}
  for (const e of two) per[e.id.split('.')[0]] = (per[e.id.split('.')[0]] || 0) + 1
  assert.equal(two.length, 12)
  assert.ok(Object.values(per).every(n => n <= 2) && Object.keys(per).length === 9, JSON.stringify(per))
})

test('the same seed gives the same challenge and a new seed gives a new one', () => {
  assert.deepEqual(challengeSet(four, 'one').map(e => e.id), challengeSet(four, 'one').map(e => e.id))
  assert.notDeepEqual(challengeSet(four, 'one').map(e => e.id), challengeSet(four, 'two').map(e => e.id))
})

test('a challenge falls back to lesson questions when there are not enough reserve ones', () => {
  const thin = ['b1', 'b2'].map(id => mk(id, 'word-order', 8, 2))
  const set = challengeSet(thin, 's')
  assert.equal(set.length, 10)
  assert.equal(new Set(set.map(e => e.id)).size, 10)
})

test('a review leads with what the student missed, then fresh reserve questions', () => {
  const l = mk('a1', 'word-order', 8, 6)
  const set = reviewSet(l, ['a1.2', 'a1.5', 'a1.7'], 'seed')
  assert.equal(set.length, 5)
  const ids = set.map(e => e.id)
  assert.equal(ids.filter(id => ['a1.2', 'a1.5', 'a1.7'].includes(id)).length, 2, 'two of the missed ones')
  assert.equal(ids.filter(id => id.includes('.r')).length, 3)
  assert.equal(new Set(ids).size, 5)
  assert.equal(reviewSet(l, [], 'seed').filter(e => e.id.includes('.r')).length, 5, 'nothing missed: all reserve')
})

test('weak-spot practice draws only on the idea, prefers earlier misses, and never repeats a question', () => {
  const lessons = [mk('a1', 'word-order', 8, 6), mk('a2', 'negatives', 8, 6)]
  const mixed = lessons[0]
  mixed.reserve[0].concept = 'negatives'
  const set = fixSet('negatives', lessons, ['a2.1', 'a2.2', 'a2.3', 'a2.4'], 'seed')
  assert.equal(set.length, 6)
  assert.ok(set.every(e => e.concept === 'negatives'))
  assert.equal(new Set(set.map(e => e.id)).size, 6)
  assert.equal(set.filter(e => ['a2.1', 'a2.2', 'a2.3', 'a2.4'].includes(e.id)).length, 3, 'half the set is questions they missed before')
  assert.ok(fixSet('negatives', lessons, [], 'seed').length === 6)
  assert.deepEqual(fixSet('nothing', lessons, [], 'seed'), [])
})

test('missed exercise ids are collected from Learn rows only', () => {
  const rows = [lessonRow('f1-l1', 10, { answers: { wrong: ['f1-l1.2', 'f1-l1.4'] } }), { test_id: 'R1', answers: { wrong: ['zzz'] } }]
  assert.deepEqual(missedIds(rows).sort(), ['f1-l1.2', 'f1-l1.4'])
})

// ── small text helpers ───────────────────────────────────────────────────────

test('highlighted text is split into plain and emphasised pieces', () => {
  assert.deepEqual(richParts('She **plays** tennis.'), [{ text: 'She ', em: false }, { text: 'plays', em: true }, { text: ' tennis.', em: false }])
  assert.deepEqual(richParts('plain'), [{ text: 'plain', em: false }])
  assert.deepEqual(richParts('**all**'), [{ text: 'all', em: true }])
  assert.deepEqual(richParts(null), [])
  assert.deepEqual(richParts('<b>x</b> **y**').map(p => p.text), ['<b>x</b> ', 'y'], 'no markup is interpreted here')
})

test('the headline follows the first-try score', () => {
  assert.equal(verdict(9, 9), 'Perfect, first time!')
  assert.equal(verdict(8, 9), 'Great work')
  assert.equal(verdict(6, 9), 'Good progress')
  assert.equal(verdict(5, 9), 'Lesson done: now it will stick')
  assert.equal(verdict(1, 9), 'Lesson done: now it will stick')
  assert.equal(verdict(0, 0), 'Lesson done: now it will stick')
})

// ── lessons that could not be saved yet ──────────────────────────────────────

const memory = () => {
  const m = new Map()
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)) }, removeItem: k => { m.delete(k) }, m }
}
const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') }, removeItem() { throw new Error('blocked') } }
const pr = (id, over = {}) => ({ skill: 'reading', test_id: L(id), test_title: 't', score: 5, total: 8, answers: { game: true }, ...over })

test('a lesson that could not be saved is kept on the device and read back', () => {
  const s = memory()
  assert.deepEqual(loadPending(s, 'u1'), [])
  assert.equal(addPending(s, 'u1', pr('f1-l1'), at(10)), true)
  assert.equal(addPending(s, 'u1', pr('f1-l2'), at(11)), true)
  const list = loadPending(s, 'u1')
  assert.deepEqual(list.map(e => e.row.test_id), [L('f1-l1'), L('f1-l2')])
  assert.deepEqual(pendingRows(list).map(r => r.completed_at), [at(10), at(11)])
  assert.equal('completed_at' in list[0].row, false, 'the stored row is exactly what the database will get')
  assert.deepEqual(loadPending(s, 'someone-else'), [], 'kept per student')
})

test('a newer attempt at the same lesson replaces the waiting one, and the list is capped', () => {
  const s = memory()
  addPending(s, 'u1', pr('f1-l1', { score: 2 }), at(10))
  addPending(s, 'u1', pr('f1-l1', { score: 7 }), at(11))
  const list = loadPending(s, 'u1')
  assert.equal(list.length, 1)
  assert.equal(list[0].row.score, 7)
  for (let i = 0; i < MAX_PENDING + 10; i++) addPending(s, 'u1', pr(`f1-l${i + 1}`), at(12))
  assert.equal(loadPending(s, 'u1').length, MAX_PENDING)
})

test('damaged or foreign data in storage is ignored, and blocked storage never throws', () => {
  const s = memory()
  s.setItem('ellt-learn-pending:u1', '{not json')
  assert.deepEqual(loadPending(s, 'u1'), [])
  s.setItem('ellt-learn-pending:u1', JSON.stringify([{ row: { test_id: 'R1', score: 1, total: 2 }, at: at(1) }, { row: pr('f1-l1'), at: 'yesterday' }, null, { row: pr('f1-l2'), at: at(2) }]))
  assert.deepEqual(loadPending(s, 'u1').map(e => e.row.test_id), [L('f1-l2')], 'only well-formed Learn rows')
  assert.equal(addPending(blocked, 'u1', pr('f1-l1')), false)
  assert.deepEqual(loadPending(blocked, 'u1'), [])
  assert.equal(removePending(blocked, 'u1', { at: at(1), row: pr('f1-l1') }), false)
  assert.equal(addPending(null, 'u1', pr('f1-l1')), false)
  assert.equal(addPending(s, '', pr('f1-l1')), false)
})

test('uploading goes oldest first, stops at the first failure and keeps the rest', async () => {
  const s = memory()
  for (const [i, id] of ['f1-l1', 'f1-l2', 'f1-l3'].entries()) addPending(s, 'u1', pr(id), at(10 + i))
  const tried = [], told = []
  let calls = 0
  const save = async row => { tried.push(row.test_id); return ++calls !== 2 }          // the second upload fails
  const first = await flushPending({ storage: s, userId: 'u1', save, onSaved: r => told.push(r.test_id) })
  assert.deepEqual(first, { saved: 1, left: 2 })
  assert.deepEqual(tried, [L('f1-l1'), L('f1-l2')], 'it stopped at the failure and did not try the third')
  assert.deepEqual(told, [L('f1-l1')])
  const second = await flushPending({ storage: s, userId: 'u1', save: async () => true })
  assert.deepEqual(second, { saved: 2, left: 0 })
  assert.deepEqual(loadPending(s, 'u1'), [])
  assert.equal(s.m.has('ellt-learn-pending:u1'), false, 'the empty list is removed, not left as "[]"')
})

test('an upload that throws counts as a failure, not a crash', async () => {
  const s = memory()
  addPending(s, 'u1', pr('f1-l1'), at(10))
  const out = await flushPending({ storage: s, userId: 'u1', save: async () => { throw new Error('offline') } })
  assert.deepEqual(out, { saved: 0, left: 1 })
})

test('waiting lessons count as done on the path straight away', () => {
  const s = memory()
  addPending(s, 'u1', pr('f1-l1'), at(10))
  const rows = [...pendingRows(loadPending(s, 'u1'))]
  assert.equal(pathState(progressFrom(rows)).next.id, 'f1-l2')
})

// ── the Learn rows fetched on their own ──────────────────────────────────────


test('Learn rows that fell out of the newest-500 window are added back, once, newest first', () => {
  const recent = [
    { skill: 'listening', test_id: 'T1', completed_at: at(20) },
    lessonRow('f1-l2', 15),
  ]
  const learn = [lessonRow('f1-l2', 15), lessonRow('f1-l1', 2), { skill: 'reading', test_id: 'R1', completed_at: at(1) }]
  const merged = mergeLearnRows(recent, learn)
  assert.deepEqual(merged.map(r => r.test_id), ['T1', L('f1-l2'), L('f1-l1')], 'the duplicate is dropped, the exam row is not taken from this query')
  assert.equal(mergeLearnRows(recent, []), recent, 'nothing to add: the same list comes back')
  assert.deepEqual(mergeLearnRows(recent, [lessonRow('f1-l2', 15)]), recent)
  assert.equal(progressFrom(merged).done.size, 2, 'both lessons count again')
})
