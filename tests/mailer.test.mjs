import test from 'node:test'
import assert from 'node:assert/strict'
import { sendMail, sendMailBudgeted, allowanceHint, GROUP, PARALLEL, PROBLEM_TEXT } from '../src/lib/mailer.js'

const URL_ = 'https://script.test/exec'
const json = body => new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } })
const msgs = n => Array.from({ length: n }, (_, i) => ({ to: `s${i}@example.com`, subject: `Subject ${i}`, html: `<p>${i}</p>`, text: `${i}` }))

// A stand-in for the deployed script, in its newest (3), second (2) or original (1) form.
function fakeScript({ version = 3, quota = 1000, secret = 'right', invalid = [], down = false, throws = false } = {}) {
  const calls = [], delivered = [], keys = new Set()
  async function fetchImpl(url, init) {
    const b = JSON.parse(init.body)
    calls.push(b)
    if (throws) throw new TypeError('network down')
    if (down) return new Response('<html>Bad gateway</html>', { status: 502 })
    if (b.secret !== secret) return json({ error: version >= 2 ? 'unauthorized' : 'Unauthorized' })
    if (version === 1) {
      if (!Array.isArray(b.to)) return json({ error: "TypeError: Cannot read properties of undefined (reading 'join')" })
      delivered.push(b.to[0]); return json({ success: true })
    }
    const results = []
    let sent = 0, duplicates = 0
    for (const m of b.messages) {
      if (version >= 3 && m.key && keys.has(m.key)) { duplicates++; results.push({ ok: true, duplicate: true }); continue }
      if (invalid.includes(m.to)) results.push({ ok: false, error: 'invalid_email' })
      else if (quota < 1) results.push({ ok: false, error: 'quota' })
      else { quota--; sent++; delivered.push(m.to); results.push({ ok: true }); if (version >= 3 && m.key) keys.add(m.key) }
    }
    return json({ ok: true, version, sent, failed: results.length - sent - duplicates, ...(version >= 3 ? { duplicates } : {}), remaining: quota, results })
  }
  return { fetchImpl, calls, delivered }
}
const run = (script, messages, secret = 'right') => sendMail({ url: URL_, secret, messages, fetchImpl: script.fetchImpl })

test('25 messages go out as 3 calls, not 25', async () => {
  const s = fakeScript()
  const r = await run(s, msgs(25))
  assert.deepEqual([r.sent, r.failed, r.problem, r.remaining], [25, [], null, 975])
  assert.deepEqual(s.calls.map(c => c.messages.length).sort((a, b) => b - a), [10, 10, 5])
  assert.equal(GROUP, 10); assert.ok(PARALLEL >= 2)
  assert.equal(s.delivered.length, 25)
  assert.ok(s.calls.every(c => c.secret === 'right'))
})

test('nothing to send makes no calls', async () => {
  const s = fakeScript()
  assert.deepEqual(await run(s, []), { sent: 0, duplicates: 0, failed: [], remaining: null, problem: null })
  assert.equal(s.calls.length, 0)
})

test('a key travels with its message, and "already sent" counts as accepted but is reported', async () => {
  const s = fakeScript()
  const m = key => ({ ...msgs(1)[0], key })
  const first = await run(s, [m('welcome:abc'), m('welcome:def')])
  assert.deepEqual([first.sent, first.duplicates, first.failed], [2, 0, []])
  assert.deepEqual(s.calls[0].messages.map(x => x.key), ['welcome:abc', 'welcome:def'])
  const again = await run(s, [m('welcome:abc'), m('welcome:new')])
  assert.deepEqual([again.sent, again.duplicates, again.failed, again.problem], [2, 1, [], null])
  assert.equal(s.delivered.length, 3, 'the repeat was not delivered again')
})

test('an older script ignores keys, and nothing breaks', async () => {
  const s = fakeScript({ version: 2 })
  const m = { ...msgs(1)[0], key: 'welcome:abc' }
  const r = await run(s, [m, m])
  assert.deepEqual([r.sent, r.duplicates, r.failed], [2, 0, []])
})

test('one message also carries the fields the original script reads', async () => {
  const s = fakeScript()
  await run(s, msgs(1))
  assert.deepEqual(s.calls[0].to, ['s0@example.com'])
  assert.equal(s.calls[0].subject, 'Subject 0')
  assert.equal(s.calls[0].html, '<p>0</p>')
  assert.equal(s.calls[0].messages.length, 1)
})

test('a wrong secret is reported once and later groups are not tried', async () => {
  const s = fakeScript({ secret: 'something-else' })
  const r = await run(s, msgs(60))
  assert.equal(r.problem, 'unauthorized')
  assert.equal(r.sent, 0)
  assert.equal(r.failed.length, 60)
  assert.ok(s.calls.length <= PARALLEL, `made ${s.calls.length} calls`)
  assert.ok(PROBLEM_TEXT.unauthorized.includes('APPS_SCRIPT_SECRET'))
})

test('Google\'s daily limit: what fits is sent, the rest is reported, and it stops', async () => {
  const s = fakeScript({ quota: 15 })
  const r = await run(s, msgs(25))
  assert.equal(r.problem, 'quota')
  assert.equal(r.sent, 15)
  assert.equal(r.failed.length, 10)
  assert.equal(r.remaining, 0)
  assert.deepEqual(new Set(r.failed.map(i => `s${i}@example.com`)).size, 10)
  assert.ok(r.failed.every(i => !s.delivered.includes(`s${i}@example.com`)), 'failed means not delivered')
})

test('single bad addresses fail alone and are named by position', async () => {
  const s = fakeScript({ invalid: ['s3@example.com', 's14@example.com'] })
  const r = await run(s, msgs(20))
  assert.deepEqual([r.sent, r.failed, r.problem], [18, [3, 14], null])
})

test('an original (version 1) script keeps working, one message at a time', async () => {
  const s = fakeScript({ version: 1 })
  const r = await run(s, msgs(3))
  assert.deepEqual([r.sent, r.failed, r.problem, r.remaining], [3, [], null, null])
  assert.deepEqual(s.delivered.sort(), ['s0@example.com', 's1@example.com', 's2@example.com'])
  const single = fakeScript({ version: 1 })
  assert.equal((await run(single, msgs(1))).sent, 1)
  assert.equal(single.calls.length, 1, 'a lone message needs no second try')
})

test('an original script with a wrong secret is still recognised as that', async () => {
  const r = await run(fakeScript({ version: 1, secret: 'x' }), msgs(2))
  assert.deepEqual([r.sent, r.problem], [0, 'unauthorized'])
})

test('a script that is down or unreachable never throws, it reports', async () => {
  const a = await run(fakeScript({ down: true }), msgs(4))
  assert.deepEqual([a.sent, a.failed.length, a.problem], [0, 4, 'unreachable'])
  const b = await run(fakeScript({ throws: true }), msgs(4))
  assert.deepEqual([b.sent, b.failed.length, b.problem], [0, 4, 'unreachable'])
})

test('the secret never appears in what comes back', async () => {
  const r = await run(fakeScript({ secret: 'hunter2-secret' }), msgs(12), 'hunter2-secret')
  assert.ok(!JSON.stringify(r).includes('hunter2'))
})

// ── budgeted sending: come-back notes and summaries must leave room for everything else ──

const budgeted = (script, messages, reserve) => sendMailBudgeted({ url: URL_, secret: 'right', messages, reserve, fetchImpl: script.fetchImpl })

test('budgeted: with plenty of allowance everything goes, one probe message first and then groups, one at a time', async () => {
  const s = fakeScript({ quota: 500 })
  const r = await budgeted(s, msgs(25), 20)
  assert.deepEqual([r.sent, r.failed, r.skipped, r.problem, r.remaining], [25, [], 0, null, 475])
  assert.deepEqual(s.calls.map(c => c.messages.length), [1, 10, 10, 4])
  assert.deepEqual(s.delivered, msgs(25).map(m => m.to), 'in the order given')
})

test('budgeted: it stops before the allowance falls to the reserve, and says how many it left alone', async () => {
  const s = fakeScript({ quota: 35 })
  const r = await budgeted(s, msgs(40), 20)
  assert.equal(r.sent, 15)
  assert.equal(r.remaining, 20, 'exactly the reserve is left')
  assert.equal(r.skipped, 25)
  assert.deepEqual(r.failed, [])
  assert.equal(r.problem, null, 'holding back is not a failure')
  assert.deepEqual(s.delivered, msgs(15).map(m => m.to), 'the first ones in the list are the ones sent')
  assert.deepEqual(s.calls.map(c => c.messages.length), [1, 10, 4])
})

test('budgeted: when the allowance is already at the reserve only the probe goes out', async () => {
  const s = fakeScript({ quota: 21 })
  const r = await budgeted(s, msgs(10), 20)
  assert.deepEqual([r.sent, r.skipped, r.remaining], [1, 9, 20])
  assert.equal(s.calls.length, 1)
})

test('budgeted: a problem that will not go away stops everything after it', async () => {
  const s = fakeScript({ secret: 'other' })
  const r = await budgeted(s, msgs(30), 20)
  assert.deepEqual([r.sent, r.problem, r.skipped], [0, 'unauthorized', 29])
  assert.equal(s.calls.length, 1, 'no point hammering a script that says no')
  assert.deepEqual(r.failed, [0])
})

test('budgeted: failures are reported by position in the original list', async () => {
  const s = fakeScript({ quota: 500, invalid: ['s12@example.com', 's3@example.com'] })
  const r = await budgeted(s, msgs(25), 20)
  assert.deepEqual([r.sent, r.failed], [23, [3, 12]])
  assert.equal(r.skipped, 0)
})

test('budgeted: an old script that cannot report its allowance is sent to in full, and nothing to send makes no calls', async () => {
  const old = fakeScript({ version: 1 })
  const r = await budgeted(old, msgs(12), 20)
  assert.deepEqual([r.sent, r.skipped, r.remaining], [12, 0, null])
  const none = fakeScript()
  assert.deepEqual(await budgeted(none, [], 20), { sent: 0, duplicates: 0, failed: [], remaining: null, problem: null, skipped: 0 })
  assert.equal(none.calls.length, 0)
})

test('budgeted: repeats that the script recognises count as sent and use none of the allowance', async () => {
  const s = fakeScript({ quota: 500 })
  const withKeys = Array.from({ length: 12 }, (_, i) => ({ ...msgs(12)[i], key: `lifecycle:nudge:2026-12-21:${i}` }))
  const first = await budgeted(s, withKeys, 20)
  assert.deepEqual([first.sent, first.duplicates], [12, 0])
  const again = await budgeted(s, withKeys, 20)
  assert.deepEqual([again.sent, again.duplicates, again.failed], [12, 12, []])
  assert.equal(s.delivered.length, 12)
})

test('budgeted: a single message is just sent, with no probe', async () => {
  const s = fakeScript()
  const r = await budgeted(s, msgs(1), 20)
  assert.deepEqual([r.sent, r.skipped], [1, 0])
  assert.deepEqual(s.calls.map(c => c.messages.length), [1])
})

// ── the hint about today's allowance ─────────────────────────────────────────

test('the allowance hint remembers what the script said, for half an hour only', async () => {
  allowanceHint.forget()
  assert.equal(allowanceHint.isBelow(25), false, 'unknown is not low')
  await run(fakeScript({ quota: 30 }), msgs(10))
  assert.equal(allowanceHint.remaining, 20)
  assert.equal(allowanceHint.isBelow(25), true)
  assert.equal(allowanceHint.isBelow(19), false)
  assert.equal(allowanceHint.isBelow(25, Date.now() + 29 * 60000), true, 'still fresh after 29 minutes')
  assert.equal(allowanceHint.isBelow(25, Date.now() + 31 * 60000), false, 'an old answer is ignored, so a new day is never held back')
  allowanceHint.note(NaN); allowanceHint.note(undefined); allowanceHint.note('7')
  assert.equal(allowanceHint.remaining, 20, 'anything that is not a number is ignored')
  allowanceHint.forget()
  assert.equal(allowanceHint.remaining, null)
})

test('a script that does not report its allowance leaves the hint unknown', async () => {
  allowanceHint.forget()
  await run(fakeScript({ version: 1 }), msgs(2))
  assert.equal(allowanceHint.remaining, null)
})
