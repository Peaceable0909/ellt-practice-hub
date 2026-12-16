import test from 'node:test'
import assert from 'node:assert/strict'
import {
  showsLanding, isAuthCallback, checkTry, TRY_QUESTION, DAILY5_KINDS,
  stackCoverage, stackScale, REVIEW_DAYS_SHOWN, CHALLENGE_QUESTIONS, BUDDY_UNLOCKS, EXAMPLE_XP, EXAMPLE_STREAK, EXAMPLE_BUDDY, MARQUEE,
} from '../src/lib/landing.js'
import { CATEGORIES } from '../src/data/daily5.js'
import { REVIEW_DAYS, CHALLENGE_SIZE, MAX_TRIES } from '../src/lib/learn/engine.js'
import { PARTS, PART_KEYS, readAvatar, isUnlocked, lockedParts } from '../src/lib/avatar.js'
import { levelFor, LEVEL_NAMES } from '../src/lib/game.js'

// ── who sees the home page ───────────────────────────────────────────────────

test('the bare home address shows the home page', () => {
  assert.equal(showsLanding({ pathname: '/' }), true)
  assert.equal(showsLanding({ pathname: '/', search: '', hash: '' }), true)
  assert.equal(showsLanding({ pathname: '//' }), true)
  assert.equal(showsLanding(), true)
})

test('campaign links and page anchors still show the home page', () => {
  assert.equal(showsLanding({ pathname: '/', search: '?utm_source=whatsapp&utm_campaign=may' }), true)
  assert.equal(showsLanding({ pathname: '/', hash: '#faq' }), true)
})

test('every other address keeps the sign-in screen, so sign-in and sign-up links still work', () => {
  assert.equal(showsLanding({ pathname: '/today' }), false)
  assert.equal(showsLanding({ pathname: '/today', search: '?signup=1' }), false)
  assert.equal(showsLanding({ pathname: '/learn' }), false)
  assert.equal(showsLanding({ pathname: '/mentor' }), false)
})

test('sign-in callbacks on the home address reach the app, not the home page', () => {
  // password reset and email confirmation (implicit flow)
  assert.equal(showsLanding({ pathname: '/', hash: '#access_token=abc&refresh_token=def&type=recovery' }), false)
  assert.equal(showsLanding({ pathname: '/', hash: '#access_token=abc&type=signup' }), false)
  // Google or email links that came back with an error, such as an expired link
  assert.equal(showsLanding({ pathname: '/', hash: '#error=access_denied&error_code=otp_expired&error_description=Link+expired' }), false)
  // the code flow
  assert.equal(showsLanding({ pathname: '/', search: '?code=1234abcd' }), false)
  assert.equal(showsLanding({ pathname: '/', search: '?error=access_denied&error_description=x' }), false)
  assert.equal(showsLanding({ pathname: '/', search: '?token_hash=abc&type=recovery' }), false)
})

test('the old /#admin link goes to the mentor tools, not the home page', () => {
  assert.equal(showsLanding({ pathname: '/', hash: '#admin' }), false)
})

test('isAuthCallback reads both the hash and the query, and survives odd input', () => {
  assert.equal(isAuthCallback('', '#type=recovery'), true)
  assert.equal(isAuthCallback('?code=x', ''), true)
  assert.equal(isAuthCallback('?ref=friend', '#pricing'), false)
  assert.equal(isAuthCallback(undefined, undefined), false)
  assert.equal(isAuthCallback(null, null), false)
  assert.equal(isAuthCallback('?%E0%A4%A', '#%E0%A4%A'), false)
})

// ── the question visitors can try ────────────────────────────────────────────

test('the try-it question has exactly one right answer, and a reason either way', () => {
  const right = TRY_QUESTION.options.filter((_, i) => checkTry(i).ok)
  assert.equal(right.length, 1)
  assert.equal(TRY_QUESTION.options[TRY_QUESTION.answer], 'goes')
  assert.ok(checkTry(TRY_QUESTION.answer).text.length > 10)
  assert.ok(checkTry(0).text.length > 10)
  assert.notEqual(checkTry(0).text, checkTry(TRY_QUESTION.answer).text)
})

test('the home page lists the same kinds of question as the Daily 5', () => {
  assert.deepEqual(DAILY5_KINDS, CATEGORIES.map(c => c.label))
})

// ── the scroll-stacked skill cards ───────────────────────────────────────────

test('a stacked card is untouched until the next card reaches it, then fully covered once that card has settled', () => {
  // numbers are pixels from the top of the window: the card rests at 100 and is 400 tall; the next rests at 120
  assert.equal(stackCoverage(700, 100, 400, 120), 0)   // the next card is still far below
  assert.equal(stackCoverage(500, 100, 400, 120), 0)   // its top edge has just reached this card's bottom edge
  assert.equal(stackCoverage(120, 100, 400, 120), 1)   // it has come to rest on top
  assert.equal(stackCoverage(60, 100, 400, 120), 1)    // and never goes past 1
  const half = stackCoverage(310, 100, 400, 120)
  assert.ok(half > 0.45 && half < 0.55, `half way is about 0.5, got ${half}`)
})

test('stackCoverage grows steadily and copes with odd input', () => {
  let last = -1
  for (let top = 520; top >= 100; top -= 20) {
    const c = stackCoverage(top, 100, 400, 120)
    assert.ok(c >= last, 'never goes backwards while the next card rises')
    last = c
  }
  assert.equal(stackCoverage(300, 100, 0, 120), 0)          // a card with no height has nothing to cover
  assert.equal(stackCoverage(Number.NaN, 100, 400, 120), 0)
})

test('covered cards shrink a little, and later cards in the pile shrink less', () => {
  assert.equal(stackScale(0, 0), 1)
  assert.equal(stackScale(1, 0, 0.92, 0.02), 0.92)
  assert.ok(Math.abs(stackScale(1, 2, 0.92, 0.02) - 0.96) < 1e-9)
  assert.ok(stackScale(0.5, 0) > stackScale(1, 0))
  assert.equal(stackScale(5, 0), stackScale(1, 0))           // coverage is held between 0 and 1
  assert.equal(stackScale(1, 99), 1)                         // a card never grows past its own size
})

// ── what the home page says about the app ────────────────────────────────────

test('the lesson path quotes the real review days, the real challenge size and the real number of tries', () => {
  assert.deepEqual(REVIEW_DAYS_SHOWN, REVIEW_DAYS)
  assert.equal(CHALLENGE_QUESTIONS, CHALLENGE_SIZE)
  assert.equal(MAX_TRIES, 3, 'the page says a missed question is asked again "up to three tries"')
})

test('the unlock list matches the buddy parts that really need a level', () => {
  const real = []
  for (const key of PART_KEYS) for (const part of PARTS[key]) if (part.level) real.push({ level: part.level, part: key, id: part.id, label: part.label })
  const shown = BUDDY_UNLOCKS.map(u => ({ ...u, label: undefined })).sort((a, b) => a.level - b.level)
  assert.deepEqual(shown, real.map(u => ({ ...u, label: undefined })).sort((a, b) => a.level - b.level))
  for (const u of BUDDY_UNLOCKS) {
    assert.ok(u.label.length > 2)
    assert.ok(PARTS[u.part].some(p => p.id === u.id), `${u.part} ${u.id} exists`)
  }
})

test('the example card is a real level, and its buddy only wears what that level unlocks', () => {
  const lvl = levelFor(EXAMPLE_XP)
  assert.equal(lvl.name, LEVEL_NAMES[lvl.level - 1])
  assert.ok(lvl.level >= 2, 'a level worth showing')
  assert.ok(EXAMPLE_STREAK > 0)
  assert.deepEqual(readAvatar(EXAMPLE_BUDDY), { ...EXAMPLE_BUDDY }, 'every part of the example buddy is a real one')
  assert.deepEqual(lockedParts(EXAMPLE_BUDDY, lvl.level), [], 'the example buddy is not wearing anything its level has not unlocked')
  for (const u of BUDDY_UNLOCKS) assert.equal(isUnlocked(PARTS[u.part].find(p => p.id === u.id), u.level), true)
})

test('the strip under the headline has no empty or repeated items', () => {
  assert.ok(MARQUEE.length >= 6)
  assert.equal(new Set(MARQUEE).size, MARQUEE.length)
  assert.ok(MARQUEE.every(m => typeof m === 'string' && m.trim() === m && m.length > 2))
})
