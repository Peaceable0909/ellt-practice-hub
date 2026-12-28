import test from 'node:test'
import assert from 'node:assert/strict'
import { announcementEmail, validButtonPath, cleanButtonLabel, BUTTON_PAGES } from '../src/lib/email/announcement.js'

const ORIGIN = 'https://elltpulse.com'
const UNSUB = `${ORIGIN}/api/email?a=off&u=00000000-0000-4000-8000-000000000002&t=${'a'.repeat(32)}`
const visible = html => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|&zwnj;/g, ' ').replace(/\s+/g, ' ')

test('the person\'s first name goes where {name} was typed, and the subject is the headline', () => {
  const m = announcementEmail({ subject: 'A new unit is here', message: 'Hi {name}, Unit 8 is open.\n\nSee you inside.', name: 'Amina Yusuf', origin: ORIGIN, unsubscribeUrl: UNSUB })
  assert.equal(m.subject, 'A new unit is here')
  assert.ok(visible(m.html).includes('Hi Amina, Unit 8 is open.'))
  assert.ok(m.text.includes('Hi Amina, Unit 8 is open.'))
  assert.ok(announcementEmail({ subject: 's', message: 'Hello {NAME}', name: '', origin: ORIGIN }).text.includes('Hello there'), 'no name: "there"')
})

test('everything a person typed is escaped, so a message cannot add markup or scripts', () => {
  const m = announcementEmail({
    subject: '<script>alert(1)</script> & more', message: 'x <img src=x onerror=alert(1)> {name}', name: '<b>Eve</b>', origin: ORIGIN, unsubscribeUrl: UNSUB,
    button: { label: '"><script>', path: '/today' },
  })
  assert.ok(!/<script/i.test(m.html))
  assert.ok(!/<img src=x/i.test(m.html))
  assert.ok(m.html.includes('&lt;script&gt;'))
})

test('every announcement says why it was sent and carries a signed way to stop it', () => {
  const m = announcementEmail({ subject: 'News', message: 'Hello', name: 'A', origin: ORIGIN, unsubscribeUrl: UNSUB, replyable: true })
  const seen = visible(m.html)
  assert.ok(seen.includes('because you have an ELLTPulse account'))
  assert.ok(seen.includes('Unsubscribe from progress emails and news'))
  assert.ok(m.html.includes(`href="${UNSUB.replace(/&/g, '&amp;')}"`))
  assert.ok(m.text.includes(`Unsubscribe from progress emails and news: ${UNSUB}`))
  assert.ok(seen.includes('Just reply to this email'))
  assert.ok(!announcementEmail({ subject: 'News', message: 'Hello', origin: ORIGIN, unsubscribeUrl: UNSUB }).html.includes('Just reply'), 'replies are only promised when they reach someone')
  assert.ok(!announcementEmail({ subject: 'News', message: 'Hello', origin: ORIGIN }).html.includes('Unsubscribe'), 'no signed link, no pretend link')
})

test('a button can open a page of the site and nothing else', () => {
  const ok = announcementEmail({ subject: 's', message: 'm', origin: ORIGIN, button: { label: 'Open Learn', path: '/learn' } })
  assert.ok(ok.html.includes(`href="${ORIGIN}/learn"`))
  assert.ok(visible(ok.html).includes('Open Learn'))
  assert.ok(ok.text.includes(`Open Learn: ${ORIGIN}/learn`))
  for (const bad of ['https://evil.example/x', '//evil.example', '/a//b', '/../x', 'javascript:alert(1)', '/ok" onclick="x', '', null, '/x y']) {
    assert.equal(validButtonPath(bad), false, String(bad))
    assert.ok(!announcementEmail({ subject: 's', message: 'm', origin: ORIGIN, button: { label: 'Go', path: bad } }).html.includes('evil.example'), String(bad))
  }
  assert.ok(!announcementEmail({ subject: 's', message: 'm', origin: ORIGIN, button: { label: '   ', path: '/learn' } }).html.includes(`${ORIGIN}/learn`), 'a button needs words')
  assert.ok(!announcementEmail({ subject: 's', message: 'm', origin: '', button: { label: 'Go', path: '/learn' } }).html.includes('/learn'), 'without a site address there is no button')
  assert.equal(cleanButtonLabel('  Open   the\n app '), 'Open the app')
  assert.equal(cleanButtonLabel('x'.repeat(100)).length, 40)
  assert.ok(BUTTON_PAGES.every(p => validButtonPath(p.path)))
})

test('a test is marked as a test in the subject and at the top', () => {
  const m = announcementEmail({ subject: 'News', message: 'Hi {name}', name: 'Ola', origin: ORIGIN, test: true })
  assert.equal(m.subject, '[Test] News')
  assert.ok(visible(m.html).includes('This is a test. Only you received it.'))
  assert.equal(announcementEmail({ subject: 'News', message: 'x', origin: ORIGIN }).subject, 'News')
})

test('the house style holds: no emojis and no pictograms', () => {
  const m = announcementEmail({ subject: 'News', message: 'Hello {name}', name: 'A', origin: ORIGIN, unsubscribeUrl: UNSUB, button: { label: 'Open', path: '/today' }, replyable: true })
  assert.ok(!/\p{Extended_Pictographic}/u.test(m.html + m.text))
})
