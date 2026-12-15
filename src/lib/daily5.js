// The Daily 5: five questions, one from each category, the same for everyone on the same date.
// Pure code (no browser, no network, no clock): the screens pass the date in, so everything is testable.

import { BANK, CATEGORIES } from '../data/daily5.js'
import { DAILY5_PREFIX } from './game.js'
import { PER_DAY, isDateKey, prettyDate } from './daily5Days.js'

// Dates, streaks, the share text and the copy kept on the device live in daily5Days.js (no question bank needed there);
// they are repeated here so this file stays the one place to import the Daily 5 from.
export { CATEGORIES, PER_DAY }
export { PLAY_PREFIX, isDateKey, todayOnDevice, prettyDate, playedDays, dailyStreak, shareText, savePlay, loadPlay, playedOnDevice } from './daily5Days.js'
const DAY_MS = 86400000

// ── small deterministic helpers ──────────────────────────────────────────────

function hash(text) {   // FNV-1a, 32 bit
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) }
  return h >>> 0
}

function random(seed) {   // mulberry32: a seed in, a repeatable stream of numbers in [0, 1) out
  let a = seed >>> 0
  return () => {
    a = (a + 0x6D2B79F5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function shuffled(items, seedText) {
  const a = [...items]
  const next = random(hash(seedText))
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1))
    ;[a[i], a[j]] = [a[j], a[i]]
  }
  return a
}

// ── the bank, turned into questions ──────────────────────────────────────────
//
// The data file lists the correct answer first. Here it is placed at a position that cycles through A to D, so the
// answers are spread evenly, and the wrong answers are shuffled the same way every time for every student.

const OFFSET = { vocab: 0, words: 1, grammar: 2, fix: 3, read: 0 }

function build(cat, i, row) {
  const isRead = cat === 'read'
  const passage = isRead ? row[0] : null
  const [q, correct, w1, w2, w3, why] = isRead ? row.slice(1) : row
  const answer = (i + (OFFSET[cat] || 0)) % 4
  const options = shuffled([w1, w2, w3], `${cat}-${i}`)
  options.splice(answer, 0, correct)
  return { id: `${cat}-${String(i + 1).padStart(2, '0')}`, cat, passage, q, options, answer, why }
}

export const QUESTIONS = Object.fromEntries(CATEGORIES.map(c => [c.key, BANK[c.key].map((row, i) => build(c.key, i, row))]))

const BY_ID = new Map(Object.values(QUESTIONS).flat().map(q => [q.id, q]))
/** One question by its id (for example 'vocab-07'), or undefined. Used to review a finished Daily 5. */
export const questionById = id => BY_ID.get(id)

// ── which questions today ────────────────────────────────────────────────────

const dayNumber = key => Math.floor(Date.parse(`${key}T00:00:00Z`) / DAY_MS)

// Each category works through its questions in a shuffled order, then reshuffles for the next round. The first question
// of a new round is never the last one of the round before, so nothing repeats two days running.
function orderFor(cat, n, round) {
  const order = shuffled([...Array(n).keys()], `${cat}:${round}`)
  if (n >= 3) {
    const previousLast = shuffled([...Array(n).keys()], `${cat}:${round - 1}`)[n - 1]
    if (order[0] === previousLast) [order[0], order[1]] = [order[1], order[0]]
  }
  return order
}

/** The five questions for a date such as '2026-03-10'. */
export function questionsFor(dateKey) {
  if (!isDateKey(dateKey)) throw new RangeError('The Daily 5 needs a date written like 2026-03-10.')
  const d = dayNumber(dateKey)
  return CATEGORIES.map(c => {
    const list = QUESTIONS[c.key]
    const round = Math.floor(d / list.length)
    return list[orderFor(c.key, list.length, round)[d - round * list.length]]
  })
}

// ── marking, saving, sharing ─────────────────────────────────────────────────

/** `picks[i]` is the option number chosen for question i (or undefined). */
export function grade(questions, picks = []) {
  const ok = questions.map((q, i) => picks[i] === q.answer)
  return { ok, score: ok.filter(Boolean).length }
}

/** The row saved to the results table. Same shape as the other practice rows, kept apart from the exam scores by its test_id. */
export function resultRow(dateKey, questions, picks) {
  const { ok, score } = grade(questions, picks)
  return {
    skill: 'reading',
    test_id: `${DAILY5_PREFIX}${dateKey}`,
    test_title: `Daily 5, ${prettyDate(dateKey)}`,
    score,
    total: questions.length,
    answers: { game: true, type: 'daily5', ids: questions.map(q => q.id), ok },
  }
}
