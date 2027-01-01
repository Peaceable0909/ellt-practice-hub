// The two small checks every handler in api/ makes first (src/lib/requestGuard.js): a body is read only up to a limit, and a request made
// by a page of another website is recognised. Plus the small in-memory brake (src/lib/rateLimit.js). Handler by handler, the way they are
// used is tested in apiHardening.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, declaredTooBig, readJson, readText, siteHosts } from '../src/lib/requestGuard.js'
import { createLimiter } from '../src/lib/rateLimit.js'

const post = (body, headers = {}, url = 'https://app.test/api/x') => new Request(url, { method: 'POST', body, headers })

/** A body that never ends: 1 KiB of "x" every time it is asked. It counts how often it was asked and whether the reader gave up on it. */
function endless(chunk = 1024) {
  const state = { pulled: 0, cancelled: false }
  const body = new ReadableStream({
    pull(controller) { state.pulled++; controller.enqueue(new Uint8Array(chunk).fill(120)) },
    cancel() { state.cancelled = true },
  })
  return { state, request: new Request('https://app.test/api/x', { method: 'POST', body, duplex: 'half' }) }
}

// ── reading a body, but never more than a limit ──────────────────────────────────────────────────────�

test('a body within the limit is read whole, as text and as JSON', async () => {
  assert.deepEqual(await readText(post('hello'), 100), { ok: true, text: 'hello' })
  assert.deepEqual(await readJson(post('{"a":[1,2],"b":"é"}'), 100), { ok: true, body: { a: [1, 2], b: 'é' } })
  assert.deepEqual(await readText(post('x'.repeat(100)), 100), { ok: true, text: 'x'.repeat(100) }, 'exactly at the limit is fine')
})

test('one byte over the limit is refused, and the limit counts bytes, not characters', async () => {
  assert.deepEqual(await readText(post('x'.repeat(101)), 100), { ok: false, reason: 'too_big' })
  assert.equal((await readText(post('é'.repeat(50)), 100)).ok, true, '50 letters of two bytes each are exactly 100 bytes')
  assert.deepEqual(await readText(post('é'.repeat(51)), 100), { ok: false, reason: 'too_big' }, '51 of them are 102 bytes, though only 51 characters')
  assert.deepEqual(await readText(post('\u{1F600}'.repeat(26)), 100), { ok: false, reason: 'too_big' }, 'four bytes each')
})

test('a body that says it is too big is refused without being read at all', async () => {
  const { state, request } = endless()
  const asked = new Request(request, { headers: { 'content-length': '5000000' } })
  assert.equal(declaredTooBig(asked, 1000), true)
  await new Promise(resolve => setTimeout(resolve, 5))
  const before = state.pulled     // a stream asks for its first chunk by itself, as soon as it is made
  assert.deepEqual(await readText(asked, 1000), { ok: false, reason: 'too_big' })
  assert.equal(state.pulled, before, 'not one more chunk was taken from the body')
  for (const value of ['1000', '10', '', 'abc', '-5']) assert.equal(declaredTooBig(post('x', { 'content-length': value }), 1000), false, `"${value}" does not say "too big"`)
})

test('a body that never ends is cut off at the limit, and the sender is told to stop', async () => {
  const { state, request } = endless()
  assert.deepEqual(await readText(request, 10 * 1024), { ok: false, reason: 'too_big' })
  assert.equal(state.cancelled, true, 'the body was cancelled, not left running')
  assert.ok(state.pulled >= 10 && state.pulled <= 16, `about 10 chunks were taken, not an endless number (${state.pulled})`)
})

test('a body that is not JSON, or is empty, is "bad_json"; the limit is checked first', async () => {
  assert.deepEqual(await readJson(post('not json'), 100), { ok: false, reason: 'bad_json' })
  assert.deepEqual(await readJson(post(''), 100), { ok: false, reason: 'bad_json' })
  assert.deepEqual(await readJson(post('{"a":'), 100), { ok: false, reason: 'bad_json' })
  assert.deepEqual(await readJson(post('x'.repeat(200)), 100), { ok: false, reason: 'too_big' })
  assert.deepEqual(await readJson(post('null'), 100), { ok: true, body: null }, 'valid JSON that holds nothing is the handler\'s to judge')
})

test('a request with no body reads as empty text; a body that breaks on the way is "unreadable"', async () => {
  assert.deepEqual(await readText(new Request('https://app.test/api/x'), 100), { ok: true, text: '' })
  const broken = new Request('https://app.test/api/x', {
    method: 'POST', duplex: 'half',
    body: new ReadableStream({ start(c) { c.enqueue(new TextEncoder().encode('{"a"')); c.error(new Error('connection lost')) } }),
  })
  assert.deepEqual(await readText(broken, 100), { ok: false, reason: 'unreadable' })
})

test('a stand-in that can only hand over its text (no stream) is limited in the same way', async () => {
  const fake = text => ({ headers: new Headers(), text: async () => text })
  assert.deepEqual(await readText(fake('abc'), 10), { ok: true, text: 'abc' })
  assert.deepEqual(await readText(fake('é'.repeat(6)), 10), { ok: false, reason: 'too_big' })
  assert.deepEqual(await readText({ headers: new Headers(), text: async () => { throw new Error('x') } }, 10), { ok: false, reason: 'unreadable' })
})

test('the text is decoded the way the platform does it (UTF-8, a broken byte becomes a replacement mark)', async () => {
  const bytes = new Uint8Array([0x68, 0x69, 0xff, 0x21])
  assert.equal((await readText(post(bytes), 100)).text, 'hi\uFFFD!')
  const viaRequest = await post(bytes).text()
  assert.equal((await readText(post(bytes), 100)).text, viaRequest, 'the same as req.text(), which the payment webhooks checked signatures against')
})

// ── was it a page of another website? ───────────────────────────────────────────────────────────�

const from = (headers, url = 'https://elltpulse.com/api/x') => new Request(url, { method: 'POST', headers })

test('a browser says where a request came from, and only the site itself is let through', () => {
  assert.equal(crossSite(from({ 'sec-fetch-site': 'same-origin' })), false)
  assert.equal(crossSite(from({ 'sec-fetch-site': 'none' })), false, 'something the person did directly')
  assert.equal(crossSite(from({ 'sec-fetch-site': 'cross-site' })), true)
  assert.equal(crossSite(from({ 'sec-fetch-site': 'Cross-Site' })), true, 'capital letters do not help')
  assert.equal(crossSite(from({ 'sec-fetch-site': 'same-site' })), true, 'a sister address such as www. is another site here')
  assert.equal(crossSite(from({ 'sec-fetch-site': 'something-new' })), true, 'a value nobody knows is not trusted')
})

test('older browsers send Origin with a POST, and it must be the site\'s own address', () => {
  assert.equal(crossSite(from({ origin: 'https://elltpulse.com' })), false)
  assert.equal(crossSite(from({ origin: 'https://evil.example' })), true)
  assert.equal(crossSite(from({ origin: 'https://elltpulse.com.evil.example' })), true)
  assert.equal(crossSite(from({ origin: 'https://elltpulse.com:8443' })), true, 'another port is another origin')
  assert.equal(crossSite(from({ origin: 'null' })), true, 'a sandboxed page')
  assert.equal(crossSite(from({ origin: 'not an address' })), true)
  assert.equal(crossSite(from({ origin: 'https://staging.example.org' }), ['staging.example.org']), false, 'an address the owner named (SITE_URL)')
  assert.equal(crossSite(from({ origin: 'https://evil.example' }), ['staging.example.org', '', undefined]), true)
})

test('when the browser does send Sec-Fetch-Site, that is the answer; Origin is only the fallback', () => {
  assert.equal(crossSite(from({ 'sec-fetch-site': 'same-origin', origin: 'https://elltpulse.com' })), false)
  assert.equal(crossSite(from({ 'sec-fetch-site': 'cross-site', origin: 'https://elltpulse.com' })), true)
})

test('a request with neither header is not from a web page (a server, a script, the daily job) and is left to its own password', () => {
  assert.equal(crossSite(from({})), false)
  assert.equal(crossSite(from({ authorization: 'Bearer abc' })), false)
  assert.equal(crossSite({ headers: new Headers(), url: 'https://elltpulse.com/api/x' }), false)
  assert.equal(crossSite({}), false, 'even a request with no headers at all')
})

test('SITE_URL names one more address that counts as the site', () => {
  assert.deepEqual(siteHosts({ SITE_URL: 'https://elltpulse.com' }), ['elltpulse.com'])
  assert.deepEqual(siteHosts({ SITE_URL: 'https://staging.example.org:8443/path' }), ['staging.example.org:8443'])
  assert.deepEqual(siteHosts({}), [])
  assert.deepEqual(siteHosts({ SITE_URL: 'not an address' }), [])
  assert.deepEqual(siteHosts(), [])
})

test('the two messages are plain words a person could read', () => {
  assert.match(TOO_BIG_MESSAGE, /too big/i)
  assert.match(CROSS_SITE_MESSAGE, /site itself/i)
})

// ── the small brake ──────────────────────────────────────────────────────────────────────────────�

test('a limiter lets through as many hits as it is told to, then says how long to wait', () => {
  const limiter = createLimiter({ windowMs: 60_000 })
  const t0 = 1_000_000
  for (let i = 0; i < 3; i++) assert.deepEqual(limiter.hit('ada', 3, t0 + i * 1000), { ok: true })
  assert.deepEqual(limiter.hit('ada', 3, t0 + 5000), { ok: false, retryAfter: 55 }, 'the first hit leaves the window 60 s after it was made')
  assert.deepEqual(limiter.hit('ada', 3, t0 + 59_999), { ok: false, retryAfter: 1 }, 'never "0 seconds"')
  assert.deepEqual(limiter.hit('ada', 3, t0 + 60_001), { ok: true }, 'the window slides: one place is free again')
  assert.equal(limiter.hit('ada', 3, t0 + 60_002).ok, false, 'and only one')
})

test('each key has its own count, and a refused hit does not count as a new one', () => {
  const limiter = createLimiter({ windowMs: 1000 })
  assert.equal(limiter.hit('ada', 1, 0).ok, true)
  assert.equal(limiter.hit('kofi', 1, 0).ok, true, 'someone else is not held up')
  for (let i = 1; i < 50; i++) assert.equal(limiter.hit('ada', 1, i).ok, false)
  assert.equal(limiter.hit('ada', 1, 1001).ok, true, 'hammering while refused did not extend the wait')
})

test('a flood of different keys cannot fill the memory: the least recently used are forgotten first', () => {
  const limiter = createLimiter({ windowMs: 60_000, maxKeys: 10 })
  for (let i = 0; i < 1000; i++) limiter.hit(`user-${i}`, 5, 1000 + i)
  assert.ok(limiter.size() <= 11, `at most about the limit is kept (${limiter.size()})`)
  // The newest keys are still counted...
  for (let i = 0; i < 5; i++) limiter.hit('user-999', 5, 5000)
  assert.equal(limiter.hit('user-999', 5, 5001).ok, false, 'a recent key is remembered')
  // ...and keys that are old enough to have left the window are dropped on the next sweep
  const fresh = createLimiter({ windowMs: 1000, maxKeys: 3 })
  for (let i = 0; i < 3; i++) fresh.hit(`k${i}`, 1, i)
  fresh.hit('k3', 1, 5000)
  assert.ok(fresh.size() <= 1, `the ones whose window is over are swept first (${fresh.size()})`)
})

test('a key that is used again moves to the back of the line', () => {
  const limiter = createLimiter({ windowMs: 60_000, maxKeys: 3 })
  limiter.hit('a', 1, 1); limiter.hit('b', 1, 2); limiter.hit('c', 1, 3)
  limiter.hit('a', 1, 4)          // refused, but "a" was just used
  limiter.hit('d', 1, 5)          // a fourth key: the one used longest ago ("b") goes
  assert.equal(limiter.hit('a', 1, 6).ok, false, '"a" is still remembered')
  assert.equal(limiter.hit('b', 1, 7).ok, true, '"b" was forgotten')
})
