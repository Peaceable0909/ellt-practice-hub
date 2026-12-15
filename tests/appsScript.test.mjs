import test from 'node:test'
import assert from 'node:assert/strict'
import vm from 'node:vm'
import { readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

// Runs apps-script/Code.gs exactly as written, against stand-ins for the Google services it calls.
const SOURCE = readFileSync(new URL('../apps-script/Code.gs', import.meta.url), 'utf8')

function load({ secret = 'S3CRET-value', props = {}, quota = 100, failWith = null } = {}) {
  const sent = [], logs = []
  const store = { ...props }
  if (secret) store.SHARED_SECRET = secret
  const ctx = {
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in store ? store[k] : null), setProperty: (k, v) => { store[k] = v } }) },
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
  return { ctx, post, sent, store, logs, quotaLeft: () => quota }
}

const msg = (to, extra = {}) => ({ to, subject: 'Day 6 of 30', html: '<p>Hello <b>there</b></p>', text: 'Hello there', ...extra })

test('opening the web address shows only that the script is alive', () => {
  const { ctx } = load()
  const out = ctx.doGet()
  assert.equal(out.mime, 'JSON')
  assert.deepEqual(JSON.parse(out.text), { ok: true, service: 'ellt-pulse-mailer', version: 2 })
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
  assert.deepEqual([out.ok, out.version, out.sent, out.failed, out.remaining], [true, 2, 2, 0, 98])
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

test('sendMeATest() emails the account that owns the script', () => {
  const t = load()
  t.ctx.sendMeATest()
  assert.equal(t.sent[0].to, 'owner@example.com')
  assert.match(t.logs[0], /owner@example\.com/)
})

test('the script only uses the narrow MailApp service (no permission to read the inbox)', () => {
  assert.ok(!/GmailApp|Gmail\.|DriveApp|SpreadsheetApp|UrlFetchApp/.test(SOURCE.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')))
  assert.ok(!/SHARED_SECRET\s*=\s*['"]/.test(SOURCE), 'the secret is not written in the code')
})
