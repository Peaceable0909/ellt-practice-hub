// The home page for visitors who are not signed in (src/components/Landing.jsx). Pure code so it can be tested.

// Links that sign-in emails and Google bring people back with. Supabase puts them in the address as
// #access_token=...&type=recovery, #error=access_denied... or ?code=... and the app has to handle them, not the home page.
export const HASH_KEYS = ['access_token', 'refresh_token', 'token_hash', 'type', 'error', 'error_code', 'error_description']
export const QUERY_KEYS = ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description']

function keysOf(text) {
  try { return new Set(new URLSearchParams(String(text || '').replace(/^[#?]/, '')).keys()) } catch { return new Set() }
}

/** True when the address is a sign-in callback (confirm email, reset password, Google, or one of their errors). */
export function isAuthCallback(search = '', hash = '') {
  const inHash = keysOf(hash)
  const inQuery = keysOf(search)
  return HASH_KEYS.some(k => inHash.has(k)) || QUERY_KEYS.some(k => inQuery.has(k))
}

/**
 * Whether a signed-out visitor sees the home page here (instead of the sign-in screen).
 * Only the bare home address does, so /today and /today?signup=1 still open sign-in and sign-up,
 * and the legacy /#admin link and every sign-in callback still reach the app.
 */
export function showsLanding({ pathname = '/', search = '', hash = '' } = {}) {
  if (String(pathname).replace(/\/+$/, '') !== '') return false
  if (String(hash).replace(/^#/, '') === 'admin') return false
  return !isAuthCallback(search, hash)
}

// The five kinds of question in the Daily 5 (the same list as CATEGORIES in src/data/daily5.js; a test keeps them equal)
export const DAILY5_KINDS = ['Vocabulary', 'Word choice', 'Grammar', 'Fix the sentence', 'Reading']

// The one question a visitor can try on the home page. Original wording, one right answer, a reason for each outcome.
export const TRY_QUESTION = {
  prompt: 'Choose the word that fits.',
  before: 'She',
  after: 'to work by bus every day.',
  options: ['go', 'goes', 'going'],
  answer: 1,
  right: 'Correct! With he, she and it, the verb ends in -s.',
  wrong: 'Not quite. After he, she or it, the verb ends in -s.',
}

/** The reaction to a choice: whether it was right, and the reason to show. */
export function checkTry(choice, q = TRY_QUESTION) {
  const ok = choice === q.answer
  return { ok, text: ok ? q.right : q.wrong }
}

// ── the scroll-stacked skill cards (src/components/landing/ScrollStack.jsx) ──────────────────────────────────────

/**
 * How much of a stacked card the next one covers: 0 while the next card's top edge is still at or below the stacked card's
 * bottom edge, 1 once the next card has reached its own resting place. Every number is in pixels from the top of the window.
 */
export function stackCoverage(nextTop, stuckTop, height, nextStuckTop) {
  const from = stuckTop + height
  const span = from - nextStuckTop
  if (!(span > 0)) return 0
  const c = (from - nextTop) / span
  return !Number.isFinite(c) || c < 0 ? 0 : c > 1 ? 1 : c
}

/** The scale a covered card shrinks to. Cards further down the pile shrink less, so the pile looks layered. */
export function stackScale(coverage, index, baseScale = 0.92, itemScale = 0.02) {
  const target = Math.min(1, Math.max(0, baseScale + index * itemScale))
  return 1 - Math.min(1, Math.max(0, coverage)) * (1 - target)
}

// ── what the page says about the app (a test holds each of these to the real numbers in the app) ────────────────

// A lesson: a rule, exercises with a reason after every answer, missed ones asked again, reviews, then a unit challenge.
// REVIEW_DAYS and CHALLENGE_SIZE in src/lib/learn/engine.js are the source of truth.
export const REVIEW_DAYS_SHOWN = [1, 3, 7]
export const CHALLENGE_QUESTIONS = 10

// Buddy parts that need a level (the `level` of each part in src/lib/avatar.js; a test keeps this list equal to it)
export const BUDDY_UNLOCKS = [
  { level: 2,  part: 'gear', id: 'explorer', label: 'Explorer hat' },
  { level: 3,  part: 'gear', id: 'gradcap',  label: 'Graduation cap' },
  { level: 4,  part: 'gear', id: 'cape',     label: 'Super learner cape' },
  { level: 5,  part: 'fur',  id: 'gold',     label: 'Gold fur' },
  { level: 6,  part: 'gear', id: 'crown',    label: 'Crown' },
  { level: 7,  part: 'gear', id: 'laurel',   label: 'Laurel wreath' },
  { level: 8,  part: 'bg',   id: 'galaxy',   label: 'Starry night' },
  { level: 9,  part: 'gear', id: 'wizard',   label: 'Wizard hat' },
  { level: 10, part: 'gear', id: 'halo',     label: 'Golden halo' },
]

// The example buddy card. The level and its name come from levelFor() in src/lib/game.js, so they follow the real rules.
export const EXAMPLE_XP = 2340
export const EXAMPLE_STREAK = 12
export const EXAMPLE_BUDDY = Object.freeze({ v: 1, buddy: 'husky', fur: 'blue', face: 'wink', gear: 'crown', bg: 'midnight' })

// The moving strip under the hero: parts of the exam, and things the app really has
export const MARQUEE = [
  'Listening', 'Reading', 'Writing', 'Speaking', 'Read and Complete', 'Listen and Type', 'Read Aloud', 'Fill in the Blanks',
  'Interactive Reading', 'Daily 5', 'Full mock test', 'AI feedback',
]
