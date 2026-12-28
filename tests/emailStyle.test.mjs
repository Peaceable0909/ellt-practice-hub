// One rule over every email ELLTPulse can send: no emojis, no pictograms, no dingbat symbols. The lifecycle emails have their own
// wider checks in lifecycleEmails.test.mjs; this file is the safety net for the whole mail system, including the sign-up emails
// Supabase sends (docs/emails), the text the Apps Script puts in its own test email, and the template source files themselves,
// so a pictogram cannot sneak in through a new template or a copied sentence.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { mentorMessage, dailyReminder, sampleReminder } from '../src/lib/email/templates.js'
import { authTemplates } from '../src/lib/email/authTemplates.js'
import { welcomeEmail, comeBackEmail, weeklySummaryEmail, sampleWelcome, sampleComeBack, sampleWeekly } from '../src/lib/email/lifecycleTemplates.js'
import { digestEmail } from '../src/lib/email/digest.js'

// Emoji and pictograph blocks, variation selectors, joiners, keycaps, flags, arrows, dingbats and the misc-symbol blocks.
// The middle dot (U+00B7) is ordinary punctuation and is allowed.
const SYMBOLS = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}\u2190-\u21FF\u2600-\u27BF\u2B00-\u2BFF]/u
const found = s => (String(s).match(new RegExp(SYMBOLS.source, 'gu')) || []).join(' ')

const ORIGIN = 'https://elltpulse.com'
const UNSUB = `${ORIGIN}/api/email?a=off&u=abc&t=def`
const slots = [
  { label: 'Morning', time: '09:00', title: 'Listening + Reading', tasks: ['Listening Test', 'Reading Passage'], minutes: 120 },
  { label: 'Evening', time: '19:00', title: 'Writing + Speaking', tasks: [], minutes: 0 },
]
const rem = over => dailyReminder({ name: 'Amina', dayNum: 6, totalDays: 30, period: '1_month', slots, streak: 5, daysPracticed: 6, sessionsDone: 9, weekXp: 126, origin: ORIGIN, ...over })

/** Every kind of email the site can build, as [label, { subject, html, text }]. */
function allEmails() {
  const out = [
    ['sample reminder', sampleReminder({ name: 'Amina', origin: ORIGIN })],
    ['sample reminder, no site address', sampleReminder({ name: 'Amina' })],
    ['mentor message', mentorMessage({ subject: 'Well done this week', message: 'Keep going.\n\nSee you Monday.', name: 'Amina', origin: ORIGIN })],
    ['mentor message, test', mentorMessage({ subject: 'Hello', message: 'A test.', name: 'Amina', origin: ORIGIN, test: true })],
    ['welcome', welcomeEmail({ name: 'Amina', origin: ORIGIN, unsubscribeUrl: UNSUB, replyable: true })],
    ['sample welcome', sampleWelcome({ origin: ORIGIN, unsubscribeUrl: UNSUB })],
    ['sample weekly', sampleWeekly({ origin: ORIGIN, unsubscribeUrl: UNSUB })],
    ['weekly', weeklySummaryEmail({ name: 'Amina', origin: ORIGIN, unsubscribeUrl: UNSUB, week: { from: '2026-12-14', to: '2026-12-20', daysActive: 7, items: 21, xp: 640, lastXp: 300, streak: 12, kinds: { learn: 9, daily5: 7, mock: 2, det: 3 } } })],
  ]
  // The owner's morning summary: a busy day, a quiet one, with and without emails waiting, and as a test.
  const day = { yesterday: { day: '2026-12-27', signups: 3, active: 5, attempts: 12 }, week: { signups: 14, active: 31 }, look: { quiet: [{ id: 'a', name: 'Amina Bello', lastDay: '2026-12-10' }], stuck: [], nearExam: [] }, recent: [{ id: 'b', name: 'Kofi Mensah', joinedAt: '2026-12-27T08:00:00Z', confirmed: true, practised: false }], examSoon: [{ id: 'c', name: 'Chidi Okeke', examDate: '2026-12-30', days: 2 }] }
  const waiting = [{ subject: 'Unit 8 is open', at: '2026-12-28T18:00:00.000Z', status: 'pending', people: 33, sent: 0, note: '' }, { subject: 'Went out', at: '2026-12-27T09:00:00.000Z', status: 'done', people: 12, sent: 12, note: '' }]
  out.push(['morning summary', digestEmail({ name: 'Amina Bello', data: day, scheduled: waiting, origin: ORIGIN, offUrl: UNSUB })])
  out.push(['morning summary, quiet day', digestEmail({ name: '', data: {}, origin: ORIGIN })])
  out.push(['morning summary, test', digestEmail({ name: 'Amina', data: day, origin: ORIGIN, offUrl: UNSUB, test: true })])
  // The daily plan reminder in each of its moods: first day, middle, high progress, final day, no activity known, a streak of 1 and 0.
  for (const [label, over] of [
    ['day 1', { dayNum: 1 }], ['halfway', { dayNum: 15 }], ['75 percent', { dayNum: 23 }], ['final day', { dayNum: 30 }],
    ['streak unknown', { streak: null, weekXp: null }], ['streak of 1', { streak: 1 }], ['no streak', { streak: 0, weekXp: 0 }],
    ['no sessions', { slots: [] }], ['no period', { period: '' }],
  ]) out.push([`daily reminder, ${label}`, rem(over)])
  for (const variant of ['return', 'start']) for (const stage of [1, 2, 3]) {
    out.push([`come-back ${variant} ${stage}`, comeBackEmail({ name: 'Amina', variant, stage, lastDay: '2026-12-18', lastKind: 'Reading practice', origin: ORIGIN, unsubscribeUrl: UNSUB })])
    out.push([`sample come-back ${variant} ${stage}`, sampleComeBack({ variant, stage, origin: ORIGIN, unsubscribeUrl: UNSUB })])
  }
  return out
}

test('no email the site can build contains an emoji or pictogram, in the subject, the page or the plain text', () => {
  const emails = allEmails()
  assert.ok(emails.length >= 28, 'every kind is covered')
  for (const [label, m] of emails) {
    assert.equal(found(m.subject), '', `${label} subject`)
    assert.equal(found(m.html), '', `${label} html`)
    assert.equal(found(m.text), '', `${label} text`)
  }
})

test('the sign-up emails sent by Supabase have none either', () => {
  for (const t of authTemplates()) {
    assert.equal(found(t.subject), '', `${t.file} subject`)
    assert.equal(found(t.html), '', `${t.file} html`)
  }
  const dir = new URL('../docs/emails/', import.meta.url)
  const files = readdirSync(dir).filter(f => f.endsWith('.html'))
  assert.ok(files.length >= 6)
  for (const f of files) assert.equal(found(readFileSync(new URL(f, dir), 'utf8')), '', `docs/emails/${f}`)
})

test('the mailer script and the email source files are free of them too, so none can be copied in', () => {
  const root = new URL('../', import.meta.url)
  const files = [
    ...readdirSync(new URL('src/lib/email/', root)).filter(f => f.endsWith('.js')).map(f => `src/lib/email/${f}`),
    'src/lib/mailer.js', 'apps-script/Code.gs', 'api/send-reminder.js', 'api/mentor.js',
  ]
  for (const extra of ['api/email.js', 'api/send-lifecycle.js']) { try { readFileSync(new URL(extra, root)); files.push(extra) } catch { /* not built yet in older checkouts */ } }
  for (const f of files) assert.equal(found(readFileSync(new URL(f, root), 'utf8')), '', f)
})

test('the checker itself works: it spots emojis, flags, keycaps, arrows and dingbats and lets ordinary punctuation through', () => {
  for (const bad of ['\u{1F525}', '\u26A1', '\u2705', '\u2B50', '\u{1F1F3}\u{1F1EC}', '1\uFE0F\u20E3', '\u2192', '\u2764\uFE0F', '\u2714', '\u2709']) assert.notEqual(found(`x ${bad} y`), '', JSON.stringify(bad))
  for (const ok of ['Day 6 of 30: your sessions are at 09:00', 'Listening \u00B7 Reading', 'It\u2019s a plan \u2013 and a good one \u2014 really', 'Caf\u00E9 na\u00EFve', 'Strength \u00D7 2 = 4', '50% done & 3 > 2']) assert.equal(found(ok), '', ok)
})
