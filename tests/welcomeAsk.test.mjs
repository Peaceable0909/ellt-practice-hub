import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { shouldAskForWelcome, NEW_DAYS } from '../src/lib/welcomeAsk.js'
import { WELCOME_DAYS } from '../src/lib/email/lifecycle.js'

const NOW = Date.UTC(2026, 11, 21, 9, 0)
const DAY = 86400000
const user = (over = {}) => ({ id: 'u1', email: 'a@example.com', email_confirmed_at: new Date(NOW - DAY).toISOString(), created_at: new Date(NOW - DAY).toISOString(), app_metadata: {}, ...over })

test('the app only asks about a confirmed account made in the last seven days', () => {
  assert.equal(shouldAskForWelcome(user(), NOW), true)
  assert.equal(shouldAskForWelcome(user({ created_at: new Date(NOW - 7 * DAY).toISOString() }), NOW), true, 'the seventh day still counts')
  assert.equal(shouldAskForWelcome(user({ created_at: new Date(NOW - 8 * DAY).toISOString() }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ email_confirmed_at: null }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ email_confirmed_at: null, confirmed_at: '2026-12-20T00:00:00Z' }), NOW), true, 'either confirmation field counts')
})

test('it does not ask again once the account has been welcomed or has opted out, or when the account looks wrong', () => {
  assert.equal(shouldAskForWelcome(user({ app_metadata: { welcomed: '2026-12-20' } }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ app_metadata: { email_off: '2026-12-20' } }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ created_at: undefined }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ created_at: 'soon' }), NOW), false)
  assert.equal(shouldAskForWelcome(user({ created_at: new Date(NOW + 3 * DAY).toISOString() }), NOW), false, 'a date in the future is not a new account')
  for (const none of [null, undefined, {}, { id: '' }]) assert.equal(shouldAskForWelcome(none, NOW), false)
})

test('the app and the server agree on what "new" means', () => {
  assert.equal(NEW_DAYS, WELCOME_DAYS)
})

test('the app really makes the call, and keeps nothing in the browser to do it', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /useWelcomeEmail\(isPasswordRecovery \? null : session\?\.user\)/, 'App.jsx asks, and not during a password reset')
  const hook = readFileSync(new URL('../src/lib/useWelcomeEmail.js', import.meta.url), 'utf8')
  assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(hook), 'nothing is stored in the browser')
  assert.match(hook, /fetch\('\/api\/email'/)
  assert.match(hook, /action: 'welcome'/)
})
