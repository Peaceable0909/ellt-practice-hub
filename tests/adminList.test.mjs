import test from 'node:test'
import assert from 'node:assert/strict'
import { parseEmails, adminEmails, adminLevel, adminListSource } from '../src/lib/adminList.js'
import { mentorEmails, isMentorUser, DEFAULT_MENTOR } from '../src/lib/mentorList.js'

const me = (email, confirmed = true) => ({ email, confirmed })

test('a list of addresses is split on commas, semicolons and spaces, lower-cased, without repeats', () => {
  assert.deepEqual(parseEmails(' A@x.com, b@x.com;a@X.com  c@x.com ,, '), ['a@x.com', 'b@x.com', 'c@x.com'])
  assert.deepEqual(parseEmails(''), [])
  assert.deepEqual(parseEmails(undefined), [])
  assert.deepEqual(adminEmails({ ADMIN_EMAILS: 'Boss@Example.com' }), ['boss@example.com'])
  assert.deepEqual(adminEmails({}), [])
})

test('an address listed in ADMIN_EMAILS is an owner, in any letter case, once it is confirmed', () => {
  const env = { ADMIN_EMAILS: 'boss@example.com' }
  assert.equal(adminLevel(me('Boss@Example.com'), env, []), 'owner')
  assert.equal(adminLevel(me('boss@example.com', false), env, []), null, 'an unconfirmed address is nobody')
  assert.equal(adminLevel(me(''), env, []), null)
  assert.equal(adminLevel(null, env, []), null)
  assert.equal(adminLevel(undefined, env, []), null)
})

test('once ADMIN_EMAILS is set, a mentor who is not on it has no access at all', () => {
  const env = { ADMIN_EMAILS: 'boss@example.com', MENTOR_EMAILS: 'coach@example.com' }
  assert.equal(adminLevel(me('coach@example.com'), env, mentorEmails(env)), null)
  assert.equal(adminLevel(me('stranger@example.com'), env, mentorEmails(env)), null)
})

test('until ADMIN_EMAILS is set, a mentor can look but is only a viewer', () => {
  const env = { MENTOR_EMAILS: 'coach@example.com' }
  assert.equal(adminLevel(me('coach@example.com'), env, mentorEmails(env)), 'viewer')
  assert.equal(adminLevel(me('coach@example.com', false), env, mentorEmails(env)), null)
  assert.equal(adminLevel(me('stranger@example.com'), env, mentorEmails(env)), null)
  assert.equal(adminLevel(me(DEFAULT_MENTOR), {}, mentorEmails({})), 'viewer', 'the address the app has always used still gets in')
  assert.equal(adminLevel(me('coach@example.com'), { ...env, ADMIN_EMAILS: '  ' }, mentorEmails(env)), 'viewer', 'a blank setting counts as not set')
})

test('an admin is always a mentor too, so staff are never charged or sent the students\' progress emails', () => {
  const env = { ADMIN_EMAILS: 'boss@example.com', MENTOR_EMAILS: 'coach@example.com' }
  assert.deepEqual(mentorEmails(env).sort(), ['boss@example.com', 'coach@example.com'])
  assert.equal(isMentorUser(me('boss@example.com'), env), true)
  assert.equal(isMentorUser(me('boss@example.com', false), env), false)
  assert.deepEqual(mentorEmails({ ADMIN_EMAILS: 'coach@example.com', MENTOR_EMAILS: 'coach@example.com' }), ['coach@example.com'], 'no repeats')
  assert.deepEqual(mentorEmails({}), [DEFAULT_MENTOR], 'with nothing set it is the old default')
})

test('the System screen is told where the list comes from', () => {
  assert.equal(adminListSource({ ADMIN_EMAILS: 'a@x.com' }), 'ADMIN_EMAILS')
  assert.equal(adminListSource({}), 'the mentor list')
})
