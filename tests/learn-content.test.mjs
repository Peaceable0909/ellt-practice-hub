import test from 'node:test'
import assert from 'node:assert/strict'
import { loadUnit, loadAllUnits, unitOf, UNIT_IDS } from '../src/data/learn/index.js'
import { SECTIONS, CONCEPTS } from '../src/lib/learn/outline.js'
import { INDEX, isCorrect, normalizeAnswer, wordBank, optionsFor, challengeSet, reviewSet, fixSet, richParts, challengeSize, challengeUnits, MOST_LESSON_QUESTIONS } from '../src/lib/learn/engine.js'
import { perfectXp } from '../src/lib/game.js'

// These tests read every lesson the way a student meets it. They cannot judge whether the English is right (a teacher has to),
// but they stop the mistakes a machine can see: a missing reason, an answer that is not among the options, a built sentence the
// student could not build, a lesson that is too thin to feed reviews and the unit challenge.

const units = await loadAllUnits()
const lessons = units.flatMap(u => u.lessons)
const everyExercise = lessons.flatMap(l => [...l.exercises, ...l.reserve].map(ex => ({ ex, lesson: l })))
const BLANK = '______'
const words = text => normalizeAnswer(text).split(' ').filter(Boolean)
const teachStrings = t => [t.intro, t.tip, ...t.rules.flatMap(r => [r.head, ...r.eg])]

test('every unit in the outline has its lessons written, in the same order, and nothing else is in the files', async () => {
  const written = SECTIONS.flatMap(s => s.units).filter(u => !u.soon)
  assert.deepEqual(UNIT_IDS, written.map(u => u.id))
  for (const outline of written) {
    const content = units.find(u => u.id === outline.id)
    assert.ok(content, `unit ${outline.id} has a content file`)
    assert.deepEqual(content.lessons.map(l => l.id), outline.lessons.map(l => l.id), `${outline.id}: lessons match the outline`)
    for (const l of outline.lessons) assert.equal(content.lessons.find(x => x.id === l.id).concept, l.concept, `${l.id}: same main idea in the outline and the lesson`)
  }
  assert.equal(await loadUnit('f9'), null)
  assert.deepEqual(units, await Promise.all(UNIT_IDS.map(loadUnit)))
})

test('lesson, challenge and review ids belong to the unit they say', () => {
  assert.equal(unitOf('f2-l3'), 'f2')
  assert.equal(unitOf('f3-c'), 'f3')
  assert.equal(unitOf('f2'), null)
  assert.equal(unitOf(null), null)
  for (const id of INDEX.order) assert.ok(UNIT_IDS.includes(unitOf(id)), id)
})

test('each lesson has a short teach card: an intro, one to three rules with examples, and a tip', () => {
  for (const l of lessons) {
    const t = l.teach
    assert.ok(typeof t.intro === 'string' && t.intro.length >= 40 && t.intro.length <= 260, `${l.id} intro`)
    assert.ok(t.rules.length >= 1 && t.rules.length <= 3, `${l.id} rule count`)
    for (const r of t.rules) {
      assert.ok(typeof r.head === 'string' && r.head.length >= 8 && r.head.length <= 140, `${l.id} rule head: ${r.head}`)
      assert.ok(r.eg.length >= 1 && r.eg.length <= 3 && r.eg.every(e => typeof e === 'string' && e.length >= 6), `${l.id} examples for "${r.head}"`)
    }
    assert.ok(typeof t.tip === 'string' && t.tip.length >= 20 && t.tip.length <= 260, `${l.id} tip`)
    const all = teachStrings(t)
    for (const s of all) assert.equal((s.match(/\*\*/g) || []).length % 2, 0, `${l.id}: unbalanced ** in: ${s}`)
    assert.ok(all.join(' ').length <= 1100, `${l.id}: the teach card is short enough to read in a minute`)
    // highlights have to survive the renderer: no text is lost
    for (const s of all) assert.equal(richParts(s).map(p => p.text).join(''), s.replaceAll('**', ''), s)
  }
})

test('"up to N XP" on the Today card is true: no lesson asks more than that, and the biggest asks exactly that many', () => {
  const most = Math.max(...lessons.map(l => l.exercises.length))
  assert.equal(most, MOST_LESSON_QUESTIONS, 'change MOST_LESSON_QUESTIONS in src/lib/learn/engine.js (the card quotes the XP of a perfect lesson of that size)')
  assert.equal(perfectXp('lesson', MOST_LESSON_QUESTIONS), 38)
})

test('each lesson has 8 to 10 exercises, at least 5 in reserve, both a typed and a built-sentence exercise, and ends by producing English', () => {
  for (const l of lessons) {
    assert.ok(l.exercises.length >= 8 && l.exercises.length <= 10, `${l.id} core: ${l.exercises.length}`)
    assert.ok(l.reserve.length >= 5 && l.reserve.length <= 8, `${l.id} reserve: ${l.reserve.length}`)
    const last = l.exercises.at(-1)
    assert.ok(last.type === 'type' || last.type === 'arrange', `${l.id} ends with a production exercise, not ${last.type}`)
    const types = new Set([...l.exercises, ...l.reserve].map(e => e.type))
    for (const t of ['choose', 'type', 'arrange']) assert.ok(types.has(t), `${l.id} uses ${t}`)
    assert.ok(l.exercises.filter(e => e.type === 'choose').length >= 5, `${l.id} has plenty of choices before the production exercises`)
  }
})

test('exercise ids are unique and follow the lesson they belong to', () => {
  const seen = new Set()
  for (const { ex, lesson } of everyExercise) {
    assert.ok(!seen.has(ex.id), `duplicate id ${ex.id}`)
    seen.add(ex.id)
    assert.match(ex.id, new RegExp(`^${lesson.id}\\.r?\\d+$`))
  }
  for (const l of lessons) {
    assert.ok(l.exercises.every(e => !e.id.includes('.r')), `${l.id}: core ids have no r`)
    assert.ok(l.reserve.every(e => e.id.includes('.r')), `${l.id}: reserve ids have an r`)
  }
})

test('every exercise has a known idea, a reason that explains, and clean text', () => {
  for (const { ex } of everyExercise) {
    assert.ok(CONCEPTS[ex.concept], `${ex.id}: unknown idea ${ex.concept}`)
    assert.ok(typeof ex.why === 'string' && ex.why.length >= 15 && ex.why.length <= 260, `${ex.id}: reason length ${ex.why?.length}`)
    assert.match(ex.why, /[.?!]["')]?$/, `${ex.id}: the reason is a finished sentence`)
    assert.ok(typeof ex.q === 'string' && ex.q.length >= 8 && ex.q.length <= 160, `${ex.id}: stem`)
    for (const s of [ex.q, ex.why, ...(ex.options || []), ...(ex.answers || []), ...(ex.extra || [])]) {
      assert.equal(s, s.trim(), `${ex.id}: stray space around "${s}"`)
      assert.ok(!/\s{2,}/.test(s), `${ex.id}: double space in "${s}"`)
      assert.ok(!/[<>{}]/.test(s), `${ex.id}: markup characters in "${s}"`)
    }
    assert.ok((ex.q.match(/______/g) || []).length <= 1, `${ex.id}: at most one blank`)
    assert.ok(!ex.q.includes('_____ ') || ex.q.includes(BLANK), `${ex.id}: a blank is exactly six underscores`)
  }
})

test('multiple choice: three or four different options, and the first is the right one', () => {
  for (const { ex } of everyExercise.filter(x => x.ex.type === 'choose')) {
    assert.ok(Array.isArray(ex.options) && ex.options.length >= 3 && ex.options.length <= 4, `${ex.id}: ${ex.options?.length} options`)
    assert.ok(ex.options.every(o => typeof o === 'string' && o.length > 0 && o.length <= 80), `${ex.id}: option text`)
    const keys = ex.options.map(o => o.toLowerCase().replace(/\s+/g, ' '))
    assert.equal(new Set(keys).size, keys.length, `${ex.id}: two options are the same`)
    assert.ok(isCorrect(ex, ex.options[0]), ex.id)
    for (const wrong of ex.options.slice(1)) assert.equal(isCorrect(ex, wrong), false, `${ex.id}: ${wrong}`)
    const shown = optionsFor(ex, 'a-seed')
    assert.deepEqual([...shown].sort(), [...ex.options].sort(), `${ex.id}: shuffling keeps the options`)
  }
})

test('typed answers: one blank in the stem, and every accepted answer is marked right', () => {
  const typed = everyExercise.filter(x => x.ex.type === 'type')
  assert.ok(typed.length >= 12)
  for (const { ex } of typed) {
    assert.equal((ex.q.match(/______/g) || []).length, 1, `${ex.id}: a typed exercise has one blank`)
    assert.ok(Array.isArray(ex.answers) && ex.answers.length >= 1 && ex.answers.length <= 3, `${ex.id}: answers`)
    for (const ans of ex.answers) {
      assert.ok(normalizeAnswer(ans).length > 0 && normalizeAnswer(ans).split(' ').length <= 3, `${ex.id}: a short answer`)
      assert.ok(isCorrect(ex, ans), `${ex.id}: ${ans}`)
      assert.ok(isCorrect(ex, ` ${ans.toUpperCase()}. `), `${ex.id}: capitals and punctuation are forgiven`)
    }
  }
})

test('built sentences: three to ten words, every accepted order uses the same words, and extra words do not belong', () => {
  const built = everyExercise.filter(x => x.ex.type === 'arrange')
  assert.ok(built.length >= 12)
  for (const { ex } of built) {
    const main = ex.answers[0].split(/\s+/)
    assert.ok(main.length >= 4 && main.length <= 10, `${ex.id}: ${main.length} words`)
    const sorted = list => list.slice().sort().join(' ')
    for (const alt of ex.answers) {
      assert.equal(sorted(words(alt)), sorted(words(ex.answers[0])), `${ex.id}: "${alt}" is not made of the same words as "${ex.answers[0]}"`)
      assert.ok(isCorrect(ex, alt.split(/\s+/)), `${ex.id}: "${alt}" cannot be built from the tiles`)
    }
    assert.equal(new Set(ex.answers.map(normalizeAnswer)).size, ex.answers.length, `${ex.id}: the same answer twice`)
    const own = new Set(words(ex.answers[0]))
    assert.equal(new Set(ex.extra.map(normalizeAnswer)).size, ex.extra.length, `${ex.id}: extra words repeat`)
    for (const e of ex.extra) assert.ok(!own.has(normalizeAnswer(e)), `${ex.id}: the extra word "${e}" is in the sentence`)
    assert.ok(ex.extra.length <= 3, `${ex.id}: too many extra words`)
    for (const seed of ['a', 'b', 'c', 'd']) {
      const bank = wordBank(ex, seed)
      assert.equal(bank.length, main.length + ex.extra.length)
      assert.equal(isCorrect(ex, bank.map(t => t.text)), false, `${ex.id}: the tiles must not arrive solved`)
    }
  }
})

test('no question is asked twice inside a unit', () => {
  for (const unit of units) {
    const seen = new Map()
    for (const l of unit.lessons) for (const ex of [...l.exercises, ...l.reserve]) {
      const key = ex.type === 'choose' ? `${ex.q}|${[...ex.options].sort().join('/')}` : `${ex.q}|${ex.answers[0]}`
      const norm = key.toLowerCase()
      assert.ok(!seen.has(norm), `${ex.id} repeats ${seen.get(norm)}`)
      seen.set(norm, ex.id)
    }
  }
})

test('every idea has enough questions to practise (a weak-spot set needs six), and the lesson that teaches it exists', () => {
  for (const [concept, info] of Object.entries(CONCEPTS)) {
    const pool = everyExercise.filter(x => x.ex.concept === concept)
    assert.ok(pool.length >= 8, `${concept}: only ${pool.length} questions`)
    assert.ok(lessons.some(l => l.id === info.lesson), `${concept}: its lesson ${info.lesson} exists`)
    assert.ok(fixSet(concept, lessons, [], 'seed').length === 6, concept)
  }
})

const checkpointIds = new Set(SECTIONS.flatMap(s => s.units).filter(u => u.checkpoint).map(u => u.id))
const teaching = lessons.filter(l => !checkpointIds.has(l.id.split('-')[0]))

test('a lesson stays on its idea: at most three ideas appear in it, and its own idea is the main one', () => {
  for (const l of teaching) {
    const counts = {}
    for (const ex of [...l.exercises, ...l.reserve]) counts[ex.concept] = (counts[ex.concept] || 0) + 1
    assert.ok(Object.keys(counts).length <= 3, `${l.id}: ${JSON.stringify(counts)}`)
    const top = Object.entries(counts).sort((x, y) => y[1] - x[1])[0][0]
    assert.equal(top, l.concept, `${l.id}: most exercises are about ${l.concept}`)
  }
})

test('every unit can build its challenge, and every lesson its review, from questions the lesson did not just show', () => {
  for (const unit of units) {
    const entry = INDEX.byUnit.get(unit.id)
    const size = challengeSize(entry)
    // a challenge asks about the lessons of its own unit, or of the whole section when the outline says so (the Checkpoint's test)
    const pool = challengeUnits(entry).flatMap(id => units.find(u => u.id === id).lessons)
    const set = challengeSet(pool, 'seed', size)
    assert.equal(set.length, size)
    assert.equal(new Set(set.map(e => e.id)).size, size)
    assert.ok(set.every(e => e.id.includes('.r')), `${unit.id}: challenge questions are all from reserve`)
    const lessonsHit = new Set(set.map(e => e.id.split('.')[0]))
    assert.equal(lessonsHit.size, Math.min(size, pool.length), `${unit.id}: the challenge covers every lesson it can (one question from each lesson before any lesson gives a second)`)
    for (const l of unit.lessons) {
      const review = reviewSet(l, [], 'seed')
      assert.equal(review.length, 5)
      assert.ok(review.every(e => e.id.includes('.r')), `${l.id}: a review with nothing missed uses reserve questions only`)
    }
  }
})

// ── the Checkpoint ───────────────────────────────────────────────────────────────────────────────────────────────

/** The units each lesson of the Checkpoint revisits. The lesson's own intro says the same ("A mixed review of units 1 and 2"). */
const REVIEWS = { 'f7-l1': ['f1', 'f2'], 'f7-l2': ['f3', 'f4'], 'f7-l3': ['f5', 'f6'] }
const unitOfIdea = concept => CONCEPTS[concept].lesson.split('-')[0]

test('the Checkpoint is mixed practice: each lesson revisits the ideas of two units, once in the lesson and once in reserve', () => {
  const checkpoint = units.find(u => checkpointIds.has(u.id))
  assert.ok(checkpoint, 'the outline has a checkpoint unit')
  assert.deepEqual(checkpoint.lessons.map(l => l.id), Object.keys(REVIEWS))
  for (const l of checkpoint.lessons) {
    const wanted = Object.entries(CONCEPTS).filter(([concept]) => REVIEWS[l.id].includes(unitOfIdea(concept))).map(([concept]) => concept).sort()
    assert.equal(wanted.length, 8, `${l.id}: two units teach eight ideas`)
    const core = new Set(l.exercises.map(e => e.concept)), reserve = new Set(l.reserve.map(e => e.concept))
    assert.deepEqual([...core].sort(), wanted, `${l.id}: the lesson asks about all eight ideas, and nothing else`)
    assert.deepEqual([...reserve].sort(), wanted, `${l.id}: so does its reserve, which feeds the reviews and the Checkpoint test`)
    assert.ok(wanted.includes(l.concept), `${l.id}: its main idea is one of them`)
    assert.ok(l.exercises.length >= 8 && l.reserve.length >= 5)
    for (const text of [l.teach.intro]) assert.ok(text.includes(`units ${REVIEWS[l.id][0].slice(1)} and ${REVIEWS[l.id][1].slice(1)}`), `${l.id}: the intro says which units it revisits`)
  }
})

test('nothing in the Checkpoint repeats a question from the units it revisits, because weak-spot practice mixes them all', () => {
  const key = ex => (ex.type === 'choose' ? `${ex.q}|${ex.options[0]}` : `${ex.q}|${ex.answers[0]}`).toLowerCase().replace(/[^a-z0-9'| ]+/g, ' ').replace(/\s+/g, ' ').trim()
  const others = new Map()
  for (const { ex, lesson } of everyExercise) if (!checkpointIds.has(lesson.id.split('-')[0])) others.set(key(ex), ex.id)
  for (const { ex, lesson } of everyExercise) {
    if (!checkpointIds.has(lesson.id.split('-')[0])) continue
    assert.ok(!others.has(key(ex)), `${ex.id} is the same question as ${others.get(key(ex))}`)
  }
})

test('the Checkpoint test asks twenty questions about the whole section, each from a different lesson, and a new try asks different ones', () => {
  const entry = INDEX.byUnit.get([...checkpointIds][0])
  assert.equal(challengeSize(entry), 20)
  const ids = challengeUnits(entry)
  assert.deepEqual(ids, INDEX.units.filter(u => u.section === entry.section).map(u => u.id), 'every unit of the section')
  const pool = ids.flatMap(id => units.find(u => u.id === id).lessons)
  const first = challengeSet(pool, 'try-1', 20), second = challengeSet(pool, 'try-2', 20)
  assert.equal(first.length, 20)
  assert.equal(new Set(first.map(e => e.id.split('.')[0])).size, 20, 'one question from each of twenty different lessons')
  const overlap = first.filter(e => second.some(x => x.id === e.id)).length
  assert.ok(overlap <= 8, `a second try shares only ${overlap} of its twenty questions with the first`)
  const seen = new Set()
  for (const seed of ['a', 'b', 'c', 'd', 'e', 'f']) for (const e of challengeSet(pool, seed, 20)) seen.add(e.id.split('.')[0])
  assert.equal(seen.size, pool.length, 'over a few tries every lesson of the section gets asked about')
})
