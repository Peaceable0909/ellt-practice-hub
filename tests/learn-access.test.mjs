import test from 'node:test'
import assert from 'node:assert/strict'
import { INDEX, lessonTestId, challengeTestId, reviewTestId, fixTestId } from '../src/lib/learn/engine.js'
import { planFor } from '../src/lib/learn/plan.js'
import { FREE_UNITS, GATE_OPEN, gateFrom, unitAccess, readUnlock, unlockOf, formatPrice, GRANT_PROVIDERS } from '../src/lib/learn/access.js'

const TODAY = '2026-03-20'
const at = (day, hh = 12) => `2026-03-${String(day).padStart(2, '0')}T${String(hh).padStart(2, '0')}:00:00Z`
const lessonRow = (id, day = 10, over = {}) => ({ skill: 'reading', test_id: lessonTestId(id), score: 7, total: 8, completed_at: at(day), answers: { game: true, type: 'lesson', concepts: {}, wrong: [] }, ...over })
const challengeRow = (unit, score, day = 12) => ({ skill: 'reading', test_id: challengeTestId(unit), score, total: 10, completed_at: at(day), answers: { game: true, type: 'challenge' } })
const unit1 = INDEX.byUnit.get('f1').lessons.map(l => l.id)
const finishedUnit1 = unit1.map((id, i) => lessonRow(id, 10 + i))

const PAY = Object.freeze({ enabled: true, unlocked: false, exempt: false, loading: false })        // payments on, this student has not paid
const PAID = Object.freeze({ enabled: true, unlocked: true, exempt: false, loading: false })
const MENTOR = Object.freeze({ enabled: true, unlocked: false, exempt: true, loading: false })
const ASKING = Object.freeze({ enabled: false, unlocked: false, exempt: false, loading: true })     // the server has not answered yet
const plan = (kind, params, rows = [], gate = PAY) => planFor(kind, params, rows, { todayKey: TODAY, gate })

// ── the rule ─────────────────────────────────────────────────────────────────

test('Unit 1 is the free unit, and the free list is the only thing that decides it', () => {
  assert.deepEqual(FREE_UNITS, ['f1'])
  assert.equal(INDEX.units[0].id, 'f1', 'the first unit of the path is the free one')
  assert.equal(INDEX.byUnit.get('f1').n, 1, 'the screens and docs say "Unit 1 is free": change that wording in the same pull request as the free list')
  assert.equal(unitAccess(PAY, 'f1'), 'open')
  assert.equal(unitAccess(PAY, 'f2'), 'locked')
  assert.equal(unitAccess(PAY, 'f3'), 'locked')
  assert.equal(unitAccess(PAY, 'f9'), 'locked', 'units added later are behind the unlock too, with no change to this file')
  assert.equal(unitAccess(PAY, 'f2', ['f1', 'f2']), 'open', 'the free list is a parameter, so a different offer is a one-line change')
})

test('nobody is held back unless payments are on and this student has neither paid nor been given access', () => {
  assert.equal(unitAccess(GATE_OPEN, 'f2'), 'open', 'payments off: everything is open')
  assert.equal(unitAccess(undefined, 'f2'), 'open')
  assert.equal(unitAccess(null, 'f2'), 'open')
  assert.equal(unitAccess(PAID, 'f2'), 'open')
  assert.equal(unitAccess(MENTOR, 'f2'), 'open', 'a mentor is never charged')
  assert.equal(unitAccess(ASKING, 'f2'), 'checking', 'before the server answers it is neither open nor locked')
  assert.equal(unitAccess(ASKING, 'f1'), 'open', 'the free unit never waits for anything')
  assert.equal(unitAccess({ ...ASKING, unlocked: true }, 'f2'), 'open', 'a paid student is not made to wait, even while the server is being asked')
})

test('the server\'s answer opens the gate only when it plainly says payments are on', () => {
  assert.deepEqual(gateFrom({ ok: true, enabled: true, unlocked: false }), { enabled: true, unlocked: false, exempt: false, loading: false })
  assert.deepEqual(gateFrom({ ok: true, enabled: true, unlocked: true, exempt: false }), { enabled: true, unlocked: true, exempt: false, loading: false })
  assert.deepEqual(gateFrom({ ok: true, enabled: true, exempt: true }), { enabled: true, unlocked: false, exempt: true, loading: false })
  for (const bad of [undefined, null, {}, 'yes', 1, [], { ok: false, enabled: true }, { ok: true, enabled: 'true' }, { ok: true, enabled: 1 }, { ok: true, enabled: false }, { enabled: true }]) {
    assert.deepEqual(gateFrom(bad), GATE_OPEN, `fails open for ${JSON.stringify(bad)}`)
  }
  assert.equal(Object.isFrozen(GATE_OPEN), true)
})

// ── the route guard ──────────────────────────────────────────────────────────

test('with payments off, the route guard behaves exactly as before', () => {
  for (const gate of [GATE_OPEN, undefined]) {
    const p = planFor('lesson', { id: 'f2-l1' }, finishedUnit1, { todayKey: TODAY, ...(gate ? { gate } : {}) })
    assert.equal(p.ok, true)
    assert.equal(p.testId, 'game:learn:f2-l1')
  }
  assert.equal(planFor('lesson', { id: 'f3-l1' }, finishedUnit1, { todayKey: TODAY }).reason, 'locked', 'the order of lessons is still enforced')
})

test('every lesson of Unit 1 opens without paying, in order', () => {
  assert.equal(plan('lesson', { id: 'f1-l1' }).ok, true)
  assert.equal(plan('lesson', { id: 'f1-l2' }, [lessonRow('f1-l1')]).ok, true)
  assert.equal(plan('lesson', { id: 'f1-l3' }).reason, 'locked', 'free does not mean skipping ahead')
  assert.equal(plan('challenge', { unit: 'f1' }).ok, true, 'the Unit 1 challenge is free too')
})

test('the first lesson after Unit 1 asks for the unlock, and says where to go instead', () => {
  const p = plan('lesson', { id: 'f2-l1' }, finishedUnit1)
  assert.equal(p.ok, false)
  assert.equal(p.reason, 'paywall')
  assert.equal(p.unit.id, 'f2')
  assert.equal(p.lesson.id, 'f2-l1')
  assert.equal(p.next.id, 'f2-l1', 'the lesson they would go to once unlocked')
})

test('typing the address of a later lesson changes nothing: it is held back for the unlock, not for the order', () => {
  assert.equal(plan('lesson', { id: 'f3-l2' }, finishedUnit1).reason, 'paywall')
  assert.equal(plan('lesson', { id: 'f3-l2' }).reason, 'paywall', 'even for someone who has done nothing yet')
  assert.equal(plan('challenge', { unit: 'f2' }, finishedUnit1).reason, 'paywall', 'testing out of a paid unit is part of the paid course')
  assert.equal(plan('challenge', { unit: 'f3' }).reason, 'paywall')
})

test('after paying, or when a mentor opened the course, the same addresses open', () => {
  for (const gate of [PAID, MENTOR]) {
    assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, gate).ok, true)
    assert.equal(plan('challenge', { unit: 'f2' }, finishedUnit1, gate).ok, true)
    assert.equal(plan('lesson', { id: 'f3-l1' }, finishedUnit1, gate).reason, 'locked', 'paying does not skip the order of the lessons')
  }
})

test('while the server is being asked, a paid unit waits instead of opening for a moment', () => {
  assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, ASKING).reason, 'checking')
  assert.equal(plan('challenge', { unit: 'f2' }, finishedUnit1, ASKING).reason, 'checking')
  assert.equal(plan('lesson', { id: 'f1-l1' }, [], ASKING).ok, true, 'Unit 1 is not slowed down by it')
})

test('work a student already finished is never taken back, whatever happens to the gate', () => {
  const rows = [...finishedUnit1, lessonRow('f2-l1', 14), lessonRow('f2-l2', 15)]     // done while payments were off
  const again = plan('lesson', { id: 'f2-l1' }, rows)
  assert.equal(again.ok, true)
  assert.equal(again.practice, true, 'a replay is practice and saves nothing')
  assert.equal(plan('lesson', { id: 'f2-l3' }, rows).reason, 'paywall', 'only the new work is held back')

  const testedOut = [...finishedUnit1, challengeRow('f2', 9)]
  assert.equal(plan('lesson', { id: 'f2-l3' }, testedOut).ok, true, 'lessons covered by a passed challenge count as finished')
  assert.equal(plan('challenge', { unit: 'f2' }, testedOut).reason, 'passed', 'a pass is still a pass')
})

test('reviews and weak-spot practice built on finished work stay open', () => {
  const rows = [...finishedUnit1, lessonRow('f2-l1', 14)]
  assert.equal(plan('review', { lesson: 'f2-l1', stage: 1 }, rows).ok, true)
  assert.equal(plan('review', { lesson: 'f2-l2', stage: 1 }, rows).reason, 'needs-lesson', 'a review still needs its lesson first')
  const concept = INDEX.lessons.get('f1-l1').concept
  assert.ok(concept)
  assert.equal(plan('fix', { concept }, finishedUnit1).ok, true)
})

test('a gate never changes what an unknown address says', () => {
  for (const gate of [PAY, PAID, ASKING, GATE_OPEN]) {
    assert.equal(plan('lesson', { id: 'f9-l1' }, [], gate).reason, 'unknown')
    assert.equal(plan('challenge', { unit: 'f9' }, [], gate).reason, 'unknown')
    assert.equal(plan('lesson', { id: '__proto__' }, [], gate).reason, 'unknown')
  }
})

// ── the record on the account ────────────────────────────────────────────────

test('the unlock record is read only in its known shapes', () => {
  assert.deepEqual(GRANT_PROVIDERS, ['stripe', 'paystack', 'flutterwave', 'mentor'])
  const paid = { at: '2026-12-01T10:00:00Z', provider: 'stripe', ref: 'cs_test_a1B2c3', amount: 1, currency: 'USD' }
  assert.deepEqual(readUnlock(paid), { at: '2026-12-01T10:00:00.000Z', provider: 'stripe', ref: 'cs_test_a1B2c3', amount: 1, currency: 'USD' })
  assert.deepEqual(readUnlock({ at: '2026-12-01T10:00:00Z', provider: 'paystack', ref: 'ell_abc-123' }), { at: '2026-12-01T10:00:00.000Z', provider: 'paystack', ref: 'ell_abc-123' })
  const flw = { at: '2026-12-01T10:00:00Z', provider: 'flutterwave', ref: 'ellf_0123456789abcdef0123456789abcdef_0123456789abcdef', amount: 500, currency: 'NGN' }
  assert.deepEqual(readUnlock(flw), { ...flw, at: '2026-12-01T10:00:00.000Z' }, 'a Flutterwave payment is read like any other')
  assert.deepEqual(readUnlock({ at: '2026-12-01T10:00:00Z', provider: 'mentor', by: 'someone', ref: 'x', amount: 5 }), { at: '2026-12-01T10:00:00.000Z', provider: 'mentor' }, 'a gift carries no payment details')
  for (const bad of [null, undefined, 'yes', 7, true, [], {}, { provider: 'stripe' }, { at: 'tomorrow', provider: 'stripe' }, { at: '2026-12-01', provider: 'bitcoin' }, { at: '2026-12-01', provider: '__proto__' }, { at: 5, provider: 'stripe' }]) {
    assert.equal(readUnlock(bad), null, JSON.stringify(bad))
  }
  assert.deepEqual(readUnlock({ at: '2026-12-01', provider: 'stripe', ref: '<script>', amount: -3, currency: 'usd' }), { at: '2026-12-01T00:00:00.000Z', provider: 'stripe' }, 'unusable details are dropped, the unlock stays')
})

test('the unlock is found on a Supabase user in app_metadata, and nowhere a student can type into', () => {
  const grant = { at: '2026-12-01T10:00:00Z', provider: 'stripe', ref: 'cs_test_1' }
  assert.equal(unlockOf({ app_metadata: { unlocks: { learn: grant } } }).provider, 'stripe')
  assert.equal(unlockOf({ user_metadata: { unlocks: { learn: grant } } }), null, 'user_metadata is writable by the student, so it never counts')
  assert.equal(unlockOf({ user_metadata: { unlocks: { learn: grant } }, app_metadata: {} }), null)
  assert.equal(unlockOf({ app_metadata: { unlocks: null } }), null)
  assert.equal(unlockOf(null), null)
  assert.equal(unlockOf({}), null)
})

test('the price is written the way a student reads it', () => {
  assert.equal(formatPrice({ amount: 1, currency: 'USD' }), '$1')
  assert.equal(formatPrice({ amount: 1.5, currency: 'usd' }), '$1.50')
  assert.match(formatPrice({ amount: 500, currency: 'NGN' }), /^NGN\s?500$|^₦500$/)
  assert.equal(formatPrice({ amount: 0, currency: 'USD' }), '')
  assert.equal(formatPrice({ amount: -1, currency: 'USD' }), '')
  assert.equal(formatPrice({ amount: 'x', currency: 'USD' }), '')
  assert.equal(formatPrice({ amount: 1, currency: 'dollars' }), '')
  assert.equal(formatPrice(null), '')
  assert.equal(formatPrice({ amount: 1, currency: 'ZZZ' }).includes('1'), true)
})
