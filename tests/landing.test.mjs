import test from 'node:test'
import assert from 'node:assert/strict'
import { showsLanding, isAuthCallback, checkTry, TRY_QUESTION, DAILY5_KINDS } from '../src/lib/landing.js'
import { CATEGORIES } from '../src/data/daily5.js'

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
