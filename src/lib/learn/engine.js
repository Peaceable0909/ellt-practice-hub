// The rules of Learn: progress, unlocking, marking, concept scores and reviews (docs/LEARN.md).
//
// Everything is worked out from the result rows a student already has, so it can be recomputed at any time and cannot get out of
// step with the database. Pure functions: no network, no browser, no clock (callers pass `todayKey` and `tz`, the minutes east of UTC).

import { dayKey, shiftDay } from '../mentorInsights.js'
import { LEARN_PREFIX, LEARN_PASS } from '../game.js'
import { SECTIONS, CONCEPTS } from './outline.js'

export const MAX_TRIES = 3            // a missed exercise is asked again, up to this many tries, then the answer is shown
export const REVIEW_DAYS = [1, 3, 7]  // a finished lesson comes back for review this many days later
export const CHALLENGE_SIZE = 10      // questions in a unit challenge, unless the outline says otherwise (the Checkpoint's test is longer)
export const REVIEW_SIZE = 5
export const FIX_SIZE = 6
export const CONCEPT_WINDOW = 10      // a concept score looks at the most recent answers, at least this many
export const WEAK_BELOW = 0.6
export const WEAK_MIN = 5
export const MAX_REVIEWS_SHOWN = 2
export const MOST_LESSON_QUESTIONS = 9  // the most core exercises any lesson asks: the Today card says "up to N XP" from it (a content test holds it to the real lessons)

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0)

// ── a unit's challenge ───────────────────────────────────────────────────────

/** How many questions a unit's challenge asks: CHALLENGE_SIZE, unless the outline gives the challenge its own `size`. */
export const challengeSize = unit => {
  const n = unit?.challenge?.size
  return Number.isInteger(n) && n > 0 ? n : CHALLENGE_SIZE
}

/** How many of them have to be right to pass: the same share as everywhere else (LEARN_PASS). */
export const challengeNeed = unit => Math.ceil(challengeSize(unit) * LEARN_PASS - 1e-9)

/** What the screens call it: "Unit challenge", or the name the outline gives it ("Checkpoint test"). */
export const challengeName = unit => unit?.challenge?.name || 'Unit challenge'

/** The units whose text the challenge needs: its own, or every unit of its section when the outline says `pool: 'section'`. */
export function challengeUnits(unit, index = INDEX) {
  if (!unit) return []
  return unit.challenge?.pool === 'section' ? index.units.filter(u => u.section === unit.section).map(u => u.id) : [unit.id]
}
const stampOf = r => { const t = Date.parse(r?.completed_at); return Number.isFinite(t) ? t : 0 }

// ── ids ──────────────────────────────────────────────────────────────────────

export const lessonTestId = id => `${LEARN_PREFIX}${id}`
export const challengeTestId = unit => `${LEARN_PREFIX}${unit}-c`
export const reviewTestId = (lesson, stage) => `${LEARN_PREFIX}rev:${lesson}:${stage}`
export const fixTestId = (concept, day) => `${LEARN_PREFIX}fix:${concept}:${day}`

/** What a saved test_id means: { kind: 'lesson' | 'challenge' | 'review' | 'fix', ... }, or null for anything else. */
export function parseTestId(testId) {
  if (typeof testId !== 'string' || !testId.startsWith(LEARN_PREFIX)) return null
  const rest = testId.slice(LEARN_PREFIX.length)
  let m
  if ((m = /^rev:([a-z]\d+-l\d+):(\d+)$/.exec(rest))) return { kind: 'review', lesson: m[1], stage: Number(m[2]) }
  if ((m = /^fix:([a-z][a-z0-9-]*):(\d{4}-\d{2}-\d{2})$/.exec(rest))) return { kind: 'fix', concept: m[1], day: m[2] }
  if ((m = /^([a-z]\d+)-c$/.exec(rest))) return { kind: 'challenge', unit: m[1] }
  if (/^[a-z]\d+-l\d+$/.test(rest)) return { kind: 'lesson', lesson: rest }
  return null
}

// ── the outline, flattened ───────────────────────────────────────────────────

/** Units that exist (not "coming soon"), in path order, with lookups by id. */
export function buildIndex(sections = SECTIONS) {
  const units = [], lessons = new Map(), order = []
  for (const s of sections) {
    for (const u of s.units || []) {
      if (u.soon || !u.lessons?.length) continue
      const unit = { id: u.id, title: u.title, blurb: u.blurb, section: s.id, n: units.length + 1, challenge: u.challenge, checkpoint: !!u.checkpoint, lessons: [] }
      u.lessons.forEach((l, i) => {
        const entry = { ...l, unit: u.id, n: i + 1 }
        unit.lessons.push(entry)
        lessons.set(l.id, entry)
        order.push(l.id)
      })
      units.push(unit)
    }
  }
  return { units, lessons, order, byUnit: new Map(units.map(u => [u.id, u])) }
}
export const INDEX = buildIndex()

// ── reading saved rows ───────────────────────────────────────────────────────

/** `answers` comes back from the database as an object (older rows may hold text). */
export function answersOf(r) {
  let a = r?.answers
  if (typeof a === 'string') { try { a = JSON.parse(a) } catch { a = null } }
  return a && typeof a === 'object' && !Array.isArray(a) ? a : {}
}

const passes = r => num(r?.total) > 0 && num(r?.score) / num(r?.total) >= LEARN_PASS

/** The Learn rows among `rows`, one per test (the latest attempt), the same rule XP uses. */
function latestLearn(rows) {
  const latest = new Map()
  for (const r of rows || []) {
    if (!parseTestId(r?.test_id)) continue
    const hit = latest.get(r.test_id)
    if (!hit || stampOf(r) >= stampOf(hit)) latest.set(r.test_id, r)
  }
  return latest
}

/**
 * Where a student stands.
 *  lessons[id]    the latest attempt of each finished lesson: { score, total, at, wrong }
 *  challenges[id] by unit: { passed (any attempt passed), score, total, at } of the latest attempt
 *  reviews[id]    by lesson: { [stage]: at }
 *  done           lesson ids that count as done (finished, or covered by a passed unit challenge)
 *  testedOut      the part of `done` that was never taken as a lesson
 */
export function progressFrom(rows = [], index = INDEX) {
  const lessons = {}, challenges = {}, reviews = {}
  for (const r of latestLearn(rows).values()) {
    const id = parseTestId(r.test_id), at = stampOf(r)
    if (id.kind === 'lesson' && index.lessons.has(id.lesson)) {
      const a = answersOf(r)
      lessons[id.lesson] = { score: num(r.score), total: num(r.total), at, wrong: Array.isArray(a.wrong) ? a.wrong.filter(x => typeof x === 'string') : [] }
    } else if (id.kind === 'challenge' && index.byUnit.has(id.unit)) {
      challenges[id.unit] = { passed: false, score: num(r.score), total: num(r.total), at }
    } else if (id.kind === 'review' && index.lessons.has(id.lesson)) {
      ;(reviews[id.lesson] ||= {})[id.stage] = at
    }
  }
  // A pass is never lost: it is read from every attempt, not only the latest (another device may have saved a later, weaker one)
  for (const r of rows || []) {
    const id = parseTestId(r?.test_id)
    if (id?.kind === 'challenge' && index.byUnit.has(id.unit) && passes(r)) {
      challenges[id.unit] = { ...(challenges[id.unit] || { score: num(r.score), total: num(r.total), at: stampOf(r) }), passed: true }
    }
  }
  const done = new Set(), testedOut = new Set()
  for (const unit of index.units) {
    for (const l of unit.lessons) {
      if (lessons[l.id]) done.add(l.id)
      else if (challenges[unit.id]?.passed) { done.add(l.id); testedOut.add(l.id) }
    }
  }
  return { lessons, challenges, reviews, done, testedOut }
}

/**
 * The path: each lesson is 'done', 'next' (the first one not done) or 'locked'; each unit is 'complete', 'current' or 'locked',
 * with its challenge 'passed', 'open' or 'locked'. The challenge of the current (or a complete) unit is always open, which is
 * how a student tests out of what they already know.
 */
export function pathState(progress, index = INDEX) {
  const status = {}
  let next = null
  for (const id of index.order) {
    if (progress.done.has(id)) status[id] = 'done'
    else if (!next) { next = index.lessons.get(id); status[id] = 'next' }
    else status[id] = 'locked'
  }
  const units = index.units.map(u => {
    const doneCount = u.lessons.filter(l => status[l.id] === 'done').length
    const complete = doneCount === u.lessons.length
    const current = !complete && next?.unit === u.id
    const ch = progress.challenges[u.id]
    return {
      id: u.id,
      state: complete ? 'complete' : current ? 'current' : 'locked',
      doneCount, total: u.lessons.length,
      challenge: ch?.passed ? 'passed' : complete || current ? 'open' : 'locked',
      lastChallenge: ch ? { score: ch.score, total: ch.total } : null,
    }
  })
  return { status, next, units, finished: !next }
}

// ── concept scores, weak spots and reviews ───────────────────────────────────

/**
 * How each idea is going: the share of the most recent answers (at least `window` of them) that were right first time,
 * across lessons, challenges, reviews and weak-spot practice. Recent answers dominate, so an idea recovers once it goes well.
 */
export function conceptStats(rows = [], { window = CONCEPT_WINDOW } = {}) {
  const events = new Map()
  for (const r of latestLearn(rows).values()) {
    const concepts = answersOf(r).concepts
    if (!concepts || typeof concepts !== 'object') continue
    const at = stampOf(r)
    for (const [concept, v] of Object.entries(concepts)) {
      if (!Array.isArray(v)) continue
      const asked = Math.floor(num(v[1])), right = Math.floor(num(v[0]))
      if (asked < 1 || right < 0 || right > asked) continue
      if (!events.has(concept)) events.set(concept, [])
      events.get(concept).push({ at, right, asked })
    }
  }
  const out = {}
  for (const [concept, list] of events) {
    list.sort((x, y) => y.at - x.at)
    let right = 0, total = 0
    for (const e of list) { right += e.right; total += e.asked; if (total >= window) break }
    out[concept] = { right, total, pct: right / total }
  }
  return out
}

/** Ideas that keep going wrong, worst first. */
export function weakConcepts(stats, { min = WEAK_MIN, below = WEAK_BELOW, known = CONCEPTS } = {}) {
  return Object.entries(stats || {})
    .filter(([concept, s]) => known[concept] && s.total >= min && s.pct < below)
    .map(([concept, s]) => ({ concept, ...s }))
    .sort((x, y) => x.pct - y.pct || y.total - x.total)
}

/**
 * Reviews that are due: each finished lesson comes back 1, 3 and 7 days after it was done. Reviews of one lesson are at least a
 * day apart, so a student who was away is not hit with all three at once. Oldest first, at most `limit`.
 */
export function dueReviews(progress, todayKey, tz = 0, { limit = MAX_REVIEWS_SHOWN, index = INDEX } = {}) {
  const due = []
  for (const id of index.order) {
    const row = progress.lessons[id]
    if (!row) continue
    const reviews = progress.reviews[id] || {}
    const stage = REVIEW_DAYS.map((_, i) => i + 1).find(s => !reviews[s])
    if (!stage) continue
    const base = dayKey(row.at, tz)
    if (!base) continue
    const last = Object.values(reviews).map(at => dayKey(at, tz)).filter(Boolean).sort().pop()
    let dueOn = shiftDay(base, REVIEW_DAYS[stage - 1])
    if (last && shiftDay(last, 1) > dueOn) dueOn = shiftDay(last, 1)
    if (dueOn <= todayKey) due.push({ lesson: id, stage, dueOn })
  }
  due.sort((x, y) => (x.dueOn < y.dueOn ? -1 : x.dueOn > y.dueOn ? 1 : index.order.indexOf(x.lesson) - index.order.indexOf(y.lesson)))
  return due.slice(0, limit)
}

/**
 * The student's newest results plus their Learn rows, which are fetched on their own (the newest-500 window would otherwise
 * push old lessons out and the path would forget them). A row that is in both is kept once. Newest first.
 */
export function mergeLearnRows(rows = [], learn = []) {
  const key = r => `${r?.test_id}|${r?.completed_at}`
  const have = new Set(rows.map(key))
  const extra = learn.filter(r => parseTestId(r?.test_id) && !have.has(key(r)))
  return extra.length ? [...rows, ...extra].sort((a, b) => stampOf(b) - stampOf(a)) : rows
}

/** Everything the Learn page and the Today card need, in one call. */
export function learnSummary(rows = [], { todayKey, tz = 0, index = INDEX } = {}) {
  const progress = progressFrom(rows, index)
  const path = pathState(progress, index)
  const lessonCount = index.order.length
  const doneCount = path.units.reduce((n, u) => n + u.doneCount, 0)
  const reviews = todayKey ? dueReviews(progress, todayKey, tz, { index }) : []
  const weak = weakConcepts(conceptStats(rows)).filter(w => {
    const lesson = CONCEPTS[w.concept]?.lesson
    return lesson && progress.done.has(lesson)          // only ideas the student has actually met
  })
  return { progress, path, next: path.next, lessonCount, doneCount, reviews, weak, finished: path.finished }
}

// ── marking ──────────────────────────────────────────────────────────────────

/** Lower-case, straight quotes, no punctuation, single spaces: "She goes." and "she  goes" are the same answer. */
export const normalizeAnswer = s => String(s ?? '')
  .toLowerCase()
  .replace(/[‘’ʼ`´]/g, "'")
  .replace(/[.,!?;:"“”]/g, '')
  .replace(/\s+/g, ' ')
  .trim()

/** The accepted answers of a typed or built exercise. */
export const acceptedAnswers = ex => (ex?.answers || []).map(normalizeAnswer).filter(Boolean)

/**
 * Is `response` right? choose: the option's text. type: the text typed. arrange: the words in the order they were placed.
 */
export function isCorrect(ex, response) {
  if (!ex) return false
  if (ex.type === 'choose') return typeof response === 'string' && response === ex.options?.[0]
  if (ex.type === 'type') return acceptedAnswers(ex).includes(normalizeAnswer(response))
  if (ex.type === 'arrange') {
    const text = Array.isArray(response) ? response.join(' ') : String(response ?? '')
    return acceptedAnswers(ex).includes(normalizeAnswer(text))
  }
  return false
}

/** The answer to show a student who missed it. */
export function modelAnswer(ex) {
  if (!ex) return ''
  return ex.type === 'choose' ? ex.options?.[0] ?? '' : ex.answers?.[0] ?? ''
}

// ── shuffling that holds still ───────────────────────────────────────────────

export function hashSeed(text) {
  let h = 2166136261
  for (const ch of String(text)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) }
  return h >>> 0
}

function rng(seed) {
  let s = (typeof seed === 'number' ? seed : hashSeed(seed)) >>> 0
  return () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = s
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** A shuffled copy. The same seed always gives the same order. */
export function shuffleSeeded(list, seed) {
  const out = [...list], next = rng(seed)
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}

/** The options of a choose exercise in a shuffled order (the correct one is written first in the content). */
export const optionsFor = (ex, seed) => shuffleSeeded(ex.options, `${seed}|${ex.id}`)

/** The word bank of an arrange exercise: the words of the first accepted answer plus the extras, never in the right order. */
export function wordBank(ex, seed) {
  const right = String(ex.answers?.[0] ?? '').split(/\s+/).filter(Boolean)
  const all = [...right, ...(ex.extra || [])].map((text, i) => ({ id: i, text }))
  let bank = shuffleSeeded(all, `${seed}|${ex.id}`)
  const same = () => bank.length > 1 && bank.slice(0, right.length).every((w, i) => w.text === right[i])
  if (same()) bank = [...bank.slice(1), bank[0]]
  return bank
}

// ── a lesson being played ────────────────────────────────────────────────────
//
// `ids` are the exercises in the order they are asked. A missed one goes to the back of the line (lessons only) until it is right
// or MAX_TRIES is used up. `first` remembers whether each was right on the first try: that, not the tries, is the score.

export const newRun = ids => ({ queue: [...ids], pos: 0, tries: {}, first: {}, got: {}, phase: 'ask', last: null })

export function answerRun(run, ok, response, { requeue = true } = {}) {
  if (run.phase !== 'ask') return run
  const id = run.queue[run.pos]
  const tries = (run.tries[id] || 0) + 1
  const exhausted = !ok && tries >= MAX_TRIES
  const again = !ok && requeue && !exhausted
  return {
    ...run,
    tries: { ...run.tries, [id]: tries },
    first: id in run.first ? run.first : { ...run.first, [id]: !!ok },
    got: again ? run.got : { ...run.got, [id]: true },
    queue: again ? [...run.queue, id] : run.queue,
    phase: 'feedback',
    last: { id, ok: !!ok, response, again, tries },
  }
}

export function nextRun(run) {
  if (run.phase !== 'feedback') return run
  if (run.pos + 1 >= run.queue.length) return { ...run, phase: 'done', last: null }
  return { ...run, pos: run.pos + 1, phase: 'ask', last: null }
}

/** 0 to 1, never goes backwards: an exercise counts once it is right, or finished with. */
export const runProgress = (run, total) => (total > 0 ? Math.min(1, Object.keys(run.got).length / total) : 0)

/** First-try score of a finished run, the ids missed, and how each concept went. */
export function summarizeRun(run, exercises) {
  const concepts = {}, wrong = []
  let score = 0
  for (const ex of exercises) {
    const right = run.first[ex.id] === true
    if (right) score++
    else wrong.push(ex.id)
    const c = ex.concept
    if (c) { concepts[c] = concepts[c] || [0, 0]; concepts[c][0] += right ? 1 : 0; concepts[c][1] += 1 }
  }
  return { score, total: exercises.length, wrong, concepts }
}

/** The row that is saved when a run ends. `type` is 'lesson', 'challenge', 'review' or 'fix'. */
export function runRow({ testId, title, type, exercises, run, extra = {} }) {
  const s = summarizeRun(run, exercises)
  return {
    skill: 'reading',
    test_id: testId,
    test_title: title,
    score: s.score,
    total: s.total,
    answers: { game: true, type, concepts: s.concepts, wrong: s.wrong, ...extra },
  }
}

// ── choosing questions for challenges, reviews and weak-spot practice ────────

const byId = list => { const seen = new Set(); return list.filter(x => (seen.has(x.id) ? false : (seen.add(x.id), true))) }

/**
 * A unit challenge: reserve questions, an equal share from each lesson, mixed. The seed decides which ones.
 * The lessons take turns in an order the seed decides too, so when a test asks about fewer lessons than there are (the Checkpoint's
 * test draws on a whole section) it is not always the same lessons that are left out, and when the share cannot be equal it is not
 * always the same lessons that get the extra question.
 */
export function challengeSet(lessons, seed, n = CHALLENGE_SIZE) {
  const lines = shuffleSeeded(lessons, `${seed}|turns`).map(l => shuffleSeeded(l.reserve || [], `${seed}|${l.id}`))
  const picked = []
  for (let round = 0; picked.length < n; round++) {
    let took = false
    for (const line of lines) {
      if (line[round] && picked.length < n) { picked.push(line[round]); took = true }
    }
    if (!took) break
  }
  if (picked.length < n) {
    // not enough reserve questions: top up with lesson questions
    const spare = shuffleSeeded(lessons.flatMap(l => l.exercises || []), `${seed}|top-up`)
    for (const ex of spare) if (picked.length < n) picked.push(ex)
  }
  return shuffleSeeded(byId(picked), `${seed}|order`)
}

/** A spaced review: what this student missed in the lesson first, then reserve questions, then the rest. */
export function reviewSet(lesson, wrongIds = [], seed, n = REVIEW_SIZE) {
  const core = lesson.exercises || [], reserve = lesson.reserve || []
  const missed = core.filter(e => wrongIds.includes(e.id))
  const picked = [
    ...shuffleSeeded(missed, `${seed}|missed`).slice(0, 2),
    ...shuffleSeeded(reserve, `${seed}|reserve`),
    ...shuffleSeeded(core, `${seed}|core`),
  ]
  return shuffleSeeded(byId(picked).slice(0, n), `${seed}|order`)
}

/** Weak-spot practice: questions about one idea from every lesson that has them, the student's earlier misses first. */
export function fixSet(concept, lessons, wrongIds = [], seed, n = FIX_SIZE) {
  const pool = byId(lessons.flatMap(l => [...(l.exercises || []), ...(l.reserve || [])]).filter(e => e.concept === concept))
  const missed = pool.filter(e => wrongIds.includes(e.id))
  const rest = pool.filter(e => !wrongIds.includes(e.id))
  const picked = [
    ...shuffleSeeded(missed, `${seed}|missed`).slice(0, Math.ceil(n / 2)),
    ...shuffleSeeded(rest, `${seed}|rest`),
    ...shuffleSeeded(missed, `${seed}|missed-more`),
  ]
  return shuffleSeeded(byId(picked).slice(0, n), `${seed}|order`)
}

/** Exercise ids a student missed on the first try, across the Learn rows that have them. */
export function missedIds(rows = []) {
  const out = new Set()
  for (const r of latestLearn(rows).values()) for (const id of answersOf(r).wrong || []) if (typeof id === 'string') out.add(id)
  return [...out]
}

// ── text with highlights ─────────────────────────────────────────────────────

/** "She **plays** tennis." becomes [{ text: 'She ' }, { text: 'plays', em: true }, { text: ' tennis.' }]. */
export function richParts(text) {
  return String(text ?? '').split('**').map((part, i) => ({ text: part, em: i % 2 === 1 })).filter(part => part.text !== '')
}

// ── headlines ────────────────────────────────────────────────────────────────

/** A short headline for a finished run. */
export function verdict(score, total) {
  const pct = total > 0 ? score / total : 0
  if (total > 0 && score === total) return 'Perfect, first time!'
  if (pct >= 0.8) return 'Great work'
  if (pct >= 0.6) return 'Good progress'
  return 'Lesson done: now it will stick'
}
