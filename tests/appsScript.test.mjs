import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

// Runs apps-script/Code.gs exactly as written, against stand-ins for the Google services it calls.
const SOURCE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8')

function load({ secret = 'S3CRET-value', props = {}, quota = 100, failWith = null, lockFails = false } = {}) {
  const sent = [], logs = []
  const store = { ...props }
  if (secret) store.SHARED_SECRET = secret
  const lock = { held: 0, waits: 0 }
  const properties = {
    getProperty: k => (k in store ? store[k] : null),
    setProperty: (k, v) => { store[k] = String(v) },
    deleteProperty: k => { delete store[k] },
    getProperties: () => ({ ...store }),
  }
  const ctx = {
    PropertiesService: { getScriptProperties: () => properties },
    LockService: { getScriptLock: () => ({
      waitLock() { lock.waits++; if (lockFails) throw new Error('Could not obtain lock'); lock.held++ },
      releaseLock() { lock.held-- },
    }) },
    ContentService: { MimeType: { JSON: 'JSON' }, createTextOutput(text) { return { text, mime: null, setMimeType(m) { this.mime = m; return this } } } },
    MailApp: {
      sendEmail(msg) { if (failWith) failWith(msg); sent.push(JSON.parse(JSON.stringify(msg))); quota-- },   // copied into this realm so deepEqual compares plain objects
      getRemainingDailyQuota: () => quota,
    },
    Session: { getEffectiveUser: () => ({ getEmail: () => 'owner@example.com' }) },
    Utilities: { getUuid: () => randomUUID() },
    Logger: { log: s => logs.push(String(s)) },
    console: { log() {} },
  }
  vm.createContext(ctx)
  vm.runInContext(SOURCE, ctx, { filename: 'Code.gs' })
  const post = body => JSON.parse(ctx.doPost({ postData: { contents: typeof body === 'string' ? body : JSON.stringify(body) } }).text)
  return { ctx, post, sent, store, logs, lock, quotaLeft: () => quota }
}

const msg = (to, extra = {}) => ({ to, subject: 'Day 6 of 30', html: '<p>Hello <b>there</b></p>', text: 'Hello there', ...extra })

test('opening the web address shows only that the script is alive', () => {
  const { ctx } = load()
  const out = ctx.doGet()
  assert.equal(out.mime, 'JSON')
  assert.deepEqual(JSON.parse(out.text), { ok: true, service: 'ellt-pulse-mailer', version: 3 })
  assert.ok(!out.text.includes('S3CRET'))
})

test('nothing is sent without the right secret, and the secret is never echoed', () => {
  const t = load()
  for (const body of [{ messages: [msg('a@example.com')] }, { secret: '', messages: [msg('a@example.com')] }, { secret: 'S3CRET-valuf', messages: [msg('a@example.com')] }, { secret: 'S3CRET-value-longer', messages: [msg('a@example.com')] }]) {
    const out = t.post(body)
    assert.deepEqual(out, { ok: false, error: 'unauthorized' })
  }
  assert.equal(t.sent.length, 0)
})

test('a script nobody has run setup() on refuses everything', () => {
  const t = load({ secret: null })
  assert.deepEqual(t.post({ secret: '', messages: [msg('a@example.com')] }), { ok: false, error: 'not_set_up' })
  assert.deepEqual(t.post({ secret: 'undefined', messages: [msg('a@example.com')] }), { ok: false, error: 'not_set_up' })
  assert.equal(t.sent.length, 0)
})

test('bad bodies are rejected without sending', () => {
  const t = load()
  assert.equal(t.post('not json').error, 'bad_json')
  assert.equal(t.post('null').error, 'bad_json')
  assert.equal(t.post({ secret: 'S3CRET-value', messages: [] }).error, 'no_messages')
  assert.equal(t.post({ secret: 'S3CRET-value', messages: Array.from({ length: 21 }, (_, i) => msg(`s${i}@example.com`)) }).error, 'too_many')
  assert.equal(t.sent.length, 0)
})

test('a batch is sent one message per person, with the name, reply address and plain text', () => {
  const t = load()
  const out = t.post({ secret: 'S3CRET-value', messages: [
    msg('amina@example.com', { name: 'Coach Ada via ELLTPulse', replyTo: 'ada@example.com' }),
    msg('kofi@example.com'),
  ] })
  assert.deepEqual([out.ok, out.version, out.sent, out.failed, out.duplicates, out.remaining], [true, 3, 2, 0, 0, 98])
  assert.deepEqual(out.results, [{ ok: true }, { ok: true }])
  assert.equal(t.sent.length, 2)
  assert.deepEqual(t.sent[0], { to: 'amina@example.com', subject: 'Day 6 of 30', body: 'Hello there', htmlBody: '<p>Hello <b>there</b></p>', name: 'Coach Ada via ELLTPulse', replyTo: 'ada@example.com' })
  assert.equal(t.sent[1].name, 'ELLTPulse', 'the default sender name is used when none is given')
  assert.equal(t.sent[1].replyTo, undefined)
  assert.ok(!JSON.stringify(out).includes('S3CRET'))
})

test('one bad address does not stop the rest, and each result says what happened', () => {
  const t = load()
  const out = t.post({ secret: 'S3CRET-value', messages: [msg('ok@example.com'), msg('not-an-address'), msg('a@b.c, d@e.fg'), msg(['x@example.com', 'y@example.com']), msg('fine@example.com'), { to: 'z@example.com', subject: '', html: '<p>x</p>' }] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, 'invalid_email', 'invalid_email', 'invalid_email', true, 'invalid_message'])
  assert.deepEqual([out.sent, out.failed], [2, 4])
  assert.deepEqual(t.sent.map(s => s.to), ['ok@example.com', 'fine@example.com'])
})

test('the first version of the request still works, and still reads as success', () => {
  const t = load()
  const out = t.post({ secret: 'S3CRET-value', to: ['amina@example.com'], subject: '📅 Day 3 of 30', html: '<div>Hi<br>there &amp; welcome</div>' })
  assert.equal(out.ok, true)
  assert.equal(out.error, undefined, 'an old caller treats any "error" field as a failure')
  assert.equal(t.sent.length, 1)
  assert.equal(t.sent[0].to, 'amina@example.com')
  assert.equal(t.sent[0].body, 'Hi\nthere & welcome', 'a plain-text version is made from the HTML when none is supplied')
})

test('it never sends more than the day\'s remaining quota', () => {
  const t = load({ quota: 2 })
  const out = t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com'), msg('b@example.com'), msg('c@example.com')] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, true, 'quota'])
  assert.deepEqual([out.sent, out.failed, out.remaining], [2, 1, 0])
  assert.equal(t.sent.length, 2)
})

test('when Google says the limit is reached, it stops trying', () => {
  let calls = 0
  const t = load({ failWith: () => { calls++; if (calls === 2) throw new Error('Service invoked too many times for one day: email.') } })
  const out = t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com'), msg('b@example.com'), msg('c@example.com'), msg('d@example.com')] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, 'quota', 'quota', 'quota'])
  assert.equal(calls, 2, 'no more attempts after the limit error')
})

test('any other sending error fails only that message', () => {
  const t = load({ failWith: m => { if (m.to === 'b@example.com') throw new Error('Invalid recipient: some internal detail') } })
  const out = t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com'), msg('b@example.com'), msg('c@example.com')] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, 'send_failed', true])
  assert.ok(!JSON.stringify(out).includes('internal detail'), 'error text from Google is not passed on')
})

test('line breaks cannot be smuggled into the subject, sender name or reply address', () => {
  const t = load()
  t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com', { subject: 'Hi\r\nBcc: boss@example.com', name: 'Eve"\r\n<evil@example.com>', replyTo: 'x@example.com\r\nBcc: y@example.com' })] })
  const m = t.sent[0]
  assert.ok(!/[\r\n]/.test(m.subject + m.name), 'no line breaks')
  assert.ok(!/[<>"@]/.test(m.name), 'no address characters in the display name')
  assert.equal(m.replyTo, undefined, 'an invalid reply address is dropped, not sent')
})

test('the sender name can be changed in Script Properties', () => {
  const t = load({ props: { SENDER_NAME: 'ELLTPulse Team' } })
  t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com')] })
  assert.equal(t.sent[0].name, 'ELLTPulse Team')
})

test('setup() makes a secret once, rotateSecret() replaces it, and the log says where to put it', () => {
  const t = load({ secret: null })
  t.ctx.setup()
  const first = t.store.SHARED_SECRET
  assert.match(first, /^[0-9a-f]{64}$/)
  assert.ok(t.logs[0].includes(first) && t.logs[0].includes('APPS_SCRIPT_SECRET'))
  t.ctx.setup()
  assert.equal(t.store.SHARED_SECRET, first, 'running setup again does not change a working secret')
  t.ctx.rotateSecret()
  assert.notEqual(t.store.SHARED_SECRET, first)
  assert.equal(t.post({ secret: first, messages: [msg('a@example.com')] }).error, 'unauthorized', 'the old secret stops working')
})

test('sendMeATest() emails the account that owns the script, and says which version it is', () => {
  const t = load()
  t.ctx.sendMeATest()
  assert.equal(t.sent[0].to, 'owner@example.com')
  assert.match(t.sent[0].body, /version 3/)
  assert.match(t.logs[0], /owner@example\.com/)
})

// ── a key stops the same email going out twice ───────────────────────────────

const keyed = (to, key, extra = {}) => msg(to, { key, ...extra })

test('a message with a key is sent once: the same key again is skipped, even in another request, and costs no quota', () => {
  const t = load()
  const first = t.post({ secret: 'S3CRET-value', messages: [keyed('amina@example.com', 'welcome:u1')] })
  assert.deepEqual([first.sent, first.duplicates, first.failed], [1, 0, 0])
  assert.deepEqual(first.results, [{ ok: true }])
  const second = t.post({ secret: 'S3CRET-value', messages: [keyed('amina@example.com', 'welcome:u1'), keyed('kofi@example.com', 'welcome:u2')] })
  assert.deepEqual(second.results, [{ ok: true, duplicate: true }, { ok: true }])
  assert.deepEqual([second.sent, second.duplicates, second.failed], [1, 1, 0])
  assert.deepEqual(t.sent.map(s => s.to), ['amina@example.com', 'kofi@example.com'], 'Amina was emailed once')
  assert.equal(t.quotaLeft(), 98, 'a skipped repeat uses none of the day\'s quota')
  assert.equal(second.remaining, 98)
})

test('the same key twice inside one request sends only the first', () => {
  const t = load()
  const out = t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k1'), keyed('b@example.com', 'k1'), keyed('c@example.com', 'k2')] })
  assert.deepEqual(out.results.map(r => (r.duplicate ? 'dup' : r.ok ? 'sent' : r.error)), ['sent', 'dup', 'sent'])
  assert.deepEqual(t.sent.map(s => s.to), ['a@example.com', 'c@example.com'])
})

test('messages without a key are never held back', () => {
  const t = load()
  t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com'), msg('a@example.com')] })
  t.post({ secret: 'S3CRET-value', messages: [msg('a@example.com')] })
  assert.equal(t.sent.length, 3)
  assert.ok(!Object.keys(t.store).some(k => k.startsWith('sent:')), 'nothing is remembered for them')
})

test('an email that did not go out gives its key back, so it can be tried again', () => {
  let failFor = 'b@example.com'
  const t = load({ failWith: m => { if (m.to === failFor) throw new Error('Invalid recipient: detail') } })
  const out = t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k-a'), keyed('b@example.com', 'k-b'), keyed('not-an-address', 'k-c'), { to: 'd@example.com', subject: '', html: '<p>x</p>', key: 'k-d' }] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, 'send_failed', 'invalid_email', 'invalid_message'])
  assert.deepEqual(Object.keys(t.store).filter(k => k.startsWith('sent:')), ['sent:k-a'], 'only the one that went out is remembered')
  failFor = ''
  const retry = t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k-a'), keyed('b@example.com', 'k-b')] })
  assert.deepEqual(retry.results.map(r => (r.duplicate ? 'dup' : r.ok ? 'sent' : r.error)), ['dup', 'sent'])
})

test('when the day\'s limit is reached the unsent keys are released', () => {
  const t = load({ quota: 1 })
  const out = t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k1'), keyed('b@example.com', 'k2')] })
  assert.deepEqual(out.results.map(r => r.ok || r.error), [true, 'quota'])
  assert.deepEqual(Object.keys(t.store).filter(k => k.startsWith('sent:')), ['sent:k1'])
})

test('a key is only remembered for three days, and old ones are cleared out once a day', () => {
  const day = 86400000
  const t = load({ props: {
    'sent:old': String(Date.now() - 4 * day),
    'sent:recent': String(Date.now() - 2 * day),
    KEYS_CLEANED_AT: String(Date.now() - 2 * day),
    SENDER_NAME: 'ELLTPulse Team',
  } })
  const out = t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'old'), keyed('b@example.com', 'recent')] })
  assert.deepEqual(out.results.map(r => (r.duplicate ? 'dup' : r.ok ? 'sent' : r.error)), ['sent', 'dup'], 'four days old is forgotten, two days old still counts')
  assert.ok(Number(t.store.KEYS_CLEANED_AT) > Date.now() - 60000, 'the clean-up was recorded')
  assert.equal(t.store.SHARED_SECRET, 'S3CRET-value', 'the secret is never touched by the clean-up')
  assert.equal(t.store.SENDER_NAME, 'ELLTPulse Team')
  // a stale key that nobody asks about is removed by the clean-up
  const u = load({ props: { 'sent:stale': String(Date.now() - 10 * day), KEYS_CLEANED_AT: String(Date.now() - 2 * day) } })
  u.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'fresh')] })
  assert.equal('sent:stale' in u.store, false)
  assert.ok('sent:fresh' in u.store)
  // and it does not run again the same day
  u.store['sent:stale2'] = String(Date.now() - 10 * day)
  u.post({ secret: 'S3CRET-value', messages: [keyed('b@example.com', 'fresh2')] })
  assert.ok('sent:stale2' in u.store, 'cleaned at most once a day')
})

test('keys that are not short plain labels are ignored, and the email is still sent', () => {
  const t = load()
  const bad = ['has space', 'x'.repeat(101), 'semi;colon', '', 42, { a: 1 }, null]
  const out = t.post({ secret: 'S3CRET-value', messages: bad.map((k, i) => msg(`s${i}@example.com`, { key: k })) })
  assert.equal(out.sent, bad.length)
  assert.ok(!Object.keys(t.store).some(k => k.startsWith('sent:')))
})

test('the lock is always released, and a lock that cannot be had does not stop the email', () => {
  const t = load()
  t.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k1')] })
  assert.deepEqual([t.lock.waits, t.lock.held], [1, 0])
  const noKeys = load()
  noKeys.post({ secret: 'S3CRET-value', messages: [msg('a@example.com')] })
  assert.equal(noKeys.lock.waits, 0, 'no keys, no lock')
  const stuck = load({ lockFails: true })
  const out = stuck.post({ secret: 'S3CRET-value', messages: [keyed('a@example.com', 'k1')] })
  assert.equal(out.sent, 1, 'a repeat is better than a lost email')
})

test('what the script remembers about a key is a time stamp, never an address or any email text', () => {
  const t = load()
  t.post({ secret: 'S3CRET-value', messages: [keyed('private.person@example.com', 'welcome:u1', { subject: 'Welcome Private Person' })] })
  const kept = JSON.stringify(Object.entries(t.store).filter(([k]) => k.startsWith('sent:')))
  assert.ok(!/private|Welcome Private|example\.com/.test(kept.replace('welcome:u1', '')))
})

test('the script only uses the narrow MailApp service (no permission to read the inbox)', () => {
  assert.ok(!/GmailApp|Gmail\.|DriveApp|SpreadsheetApp|UrlFetchApp/.test(SOURCE.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')))
  assert.ok(!/SHARED_SECRET\s*=\s*['"]/.test(SOURCE), 'the secret is not written in the code')
})
