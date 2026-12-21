import test from 'node:test'
import assert from 'node:assert/strict'
import { sendMail, GROUP, PARALLEL, PROBLEM_TEXT } from '../src/lib/mailer.js'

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
