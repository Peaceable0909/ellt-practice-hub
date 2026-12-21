import test from 'node:test'
import assert from 'node:assert/strict'
import { welcomeEmail, comeBackEmail, weeklySummaryEmail, practisedLine, sampleWelcome, sampleComeBack, sampleWeekly } from '../src/lib/email/lifecycleTemplates.js'
import { longDay, rangeLabel, countOf, numberWord } from '../src/lib/email/when.js'

const ORIGIN = 'https://elltpulse.com'
const UNSUB = `${ORIGIN}/api/email?a=off&u=5f3c0c3e-0a52-4e0d-9b8e-2b5ab2f7a111&t=abcDEF123_-xyz`
const base = { name: 'Amina Yusuf', origin: ORIGIN, unsubscribeUrl: UNSUB }
const WEEK = { from: '2026-12-14', to: '2026-12-20', daysActive: 4, items: 9, xp: 180, lastXp: 120, streak: 3, focus: null, kinds: { learn: 4, daily5: 3, listening: 1, reading: 1, writing: 0, speaking: 0, mock: 0, det: 0 } }

/** Every email the new system can send, with a label. */
function everything(extra = {}) {
  const out = [['welcome', welcomeEmail({ ...base, ...extra })], ['welcome, no name', welcomeEmail({ ...base, ...extra, name: '' })]]
  for (const variant of ['return', 'start']) {
    for (const stage of [1, 2, 3]) {
      out.push([`${variant} ${stage}`, comeBackEmail({ ...base, ...extra, variant, stage, idle: [0, 3, 7, 14][stage], lastDay: '2026-12-18', lastKind: 'Reading practice' })])
    }
  }
  out.push(['weekly', weeklySummaryEmail({ ...base, ...extra, week: WEEK })])
  out.push(['weekly focus', weeklySummaryEmail({ ...base, ...extra, week: { ...WEEK, focus: 'speaking' } })])
  out.push(['weekly first week', weeklySummaryEmail({ ...base, ...extra, week: { ...WEEK, daysActive: 1, xp: 20, lastXp: 0, streak: 1, items: 1, kinds: { reading: 1 } } })])
  return out
}

const EMOJI = /[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}\u{1F1E6}-\u{1F1FF}\u2190-\u21FF\u2600-\u27BF\u2B00-\u2BFF]/u
const visible = html => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ')

// ── house style ──────────────────────────────────────────────────────────────

test('professional: no emojis or symbols, no exclamation marks, no leaked placeholders, in every email', () => {
  for (const [label, m] of everything()) {
    for (const [part, s] of [['subject', m.subject], ['text', m.text], ['html', m.html]]) {
      assert.ok(!EMOJI.test(s), `${label} ${part} has an emoji or symbol`)
      assert.ok(!/undefined|NaN|\[object|null|\{\{|\}\}/.test(part === 'html' ? visible(s) : s), `${label} ${part} leaks a placeholder`)
    }
    assert.ok(!/!/.test(m.subject + m.text + visible(m.html)), `${label}: the tone stays calm, with no exclamation marks`)
    assert.ok(m.subject.length <= 70, `${label}: subject is ${m.subject.length} characters`)
    assert.ok(!/\b[A-Z]{4,}\b/.test(m.subject.replace('ELLTPulse', '').replace('ELLT', '').replace('IELTS', '')), `${label}: no shouting in the subject`)
  }
})

test('no pressure, no guilt: none of the words that make an email feel like a telling-off', () => {
  const banned = /\b(hurry|urgent|urgently|last chance|act now|don't miss|do not miss|falling behind|fall behind|lazy|disappointed|you failed|wasting|waste of|miss you|abandon)/i
  for (const [label, m] of everything()) assert.ok(!banned.test(m.text), `${label}: ${(m.text.match(banned) || [])[0]}`)
})

test('every email is a complete page with a plain-text twin that carries the same message and links', () => {
  for (const [label, m] of everything()) {
    assert.match(m.html, /^<!DOCTYPE html>/, label)
    assert.ok(m.html.includes('lang="en"') && m.html.includes('</html>'), label)
    assert.ok(m.text.length > 200, `${label}: the text version is real`)
    assert.ok(m.text.includes(UNSUB), `${label}: the text version has the unsubscribe link`)
    assert.match(m.text, /https:\/\/elltpulse\.com\/(today|learn)/, `${label}: and a way back to the site`)
    assert.ok(!/<[a-z][^>]*>/i.test(m.text), `${label}: no HTML in the text version`)
    assert.ok(/^[^\s].*\n/.test(m.text) && !/\n{3,}/.test(m.text) && !/\s$/.test(m.text), `${label}: tidy text`)
  }
})

test('the unsubscribe link is in every email as a real, escaped https link', () => {
  for (const [label, m] of everything()) {
    assert.ok(m.html.includes(`href="${UNSUB.replace(/&/g, '&amp;')}"`), `${label}: escaped in the HTML`)
    assert.ok(visible(m.html).includes('Unsubscribe from progress emails'), label)
  }
  for (const [label, m] of everything({ unsubscribeUrl: '' })) {
    assert.ok(!/unsubscribe/i.test(m.html + m.text), `${label}: no link, no mention`)
  }
})

test('replying is only offered when a reply reaches someone', () => {
  for (const [label, m] of everything({ replyable: true })) assert.match(m.text, /Just reply to this email/, label)
  for (const [label, m] of everything({ replyable: false })) assert.ok(!/reply/i.test(m.text), label)
})

test('links come from the site address, and without one there are no buttons, links or images', () => {
  for (const [label, m] of everything()) {
    const hrefs = [...m.html.matchAll(/href="([^"]*)"/g)].map(x => x[1].replace(/&amp;/g, '&'))
    assert.ok(hrefs.length >= 2, label)
    for (const h of hrefs) assert.ok(h.startsWith(`${ORIGIN}/`), `${label}: ${h}`)
    assert.ok(m.html.includes(`src="${ORIGIN}/brand/mascot-email.png"`), label)
  }
  for (const [label, m] of everything({ origin: '', unsubscribeUrl: '' })) {
    assert.ok(!/href=/.test(m.html), `${label}: no links`)
    assert.ok(!/<img/.test(m.html), `${label}: no image`)
    assert.ok(!/https?:\/\//.test(m.text), `${label}: no addresses in the text`)
  }
})

test('what a person typed is never put into the page as markup', () => {
  const evil = '<img src=x onerror=alert(1)> "quoted" & <b>Eve</b>'
  for (const [label, m] of everything({ name: evil })) {
    assert.ok(!/<img src=x|onerror|<b>Eve/.test(m.html), `${label}`)
  }
  const m = comeBackEmail({ ...base, name: 'Ada', lastDay: '2026-12-18', lastKind: '<script>alert(1)</script>' })
  assert.ok(!m.html.includes('<script>alert'), 'the words about the last session are escaped too')
  assert.ok(m.html.includes('&lt;script&gt;'))
})

// ── the welcome ──────────────────────────────────────────────────────────────

test('the welcome greets by first name, says it is free to start, and gives three real first steps', () => {
  const m = welcomeEmail(base)
  assert.equal(m.subject, 'Welcome to ELLTPulse, Amina')
  assert.match(m.text, /^Welcome, Amina\n/)
  assert.match(m.text, /free to start/)
  for (const w of ['Learn path', 'Listening, Reading, Writing or Speaking', 'study plan', 'Daily 5']) assert.ok(m.text.includes(w), w)
  assert.equal([...m.html.matchAll(/line-height:32px;font-weight:800;text-align:center;">(\d)</g)].map(x => x[1]).join(''), '123', 'three numbered steps')
  assert.ok(m.html.includes(`href="${ORIGIN}/today"`) && m.html.includes('Start practising'))
  assert.match(m.text, /The ELLTPulse team/)
  assert.match(m.text, /You are getting this once/)
})

test('the welcome copes with having no name', () => {
  for (const name of ['', null, undefined, '   ', '!!!']) {
    const m = welcomeEmail({ ...base, name })
    assert.equal(m.subject, 'Welcome to ELLTPulse')
    assert.match(m.text, /^Welcome\n/)
  }
})

// ── the come-back notes ──────────────────────────────────────────────────────

test('a student who has practised: three notes, each with its own words, and only the first two carry a study tip', () => {
  const mail = stage => comeBackEmail({ ...base, variant: 'return', stage, lastDay: '2026-12-18', lastKind: 'Reading practice' })
  const [a, b, c] = [1, 2, 3].map(mail)
  assert.equal(a.subject, 'A short session today keeps your progress going')
  assert.equal(b.subject, 'Ready to pick up where you left off?')
  assert.equal(c.subject, 'Your ELLTPulse progress is saved')
  assert.equal(new Set([a.subject, b.subject, c.subject]).size, 3)
  for (const m of [a, b, c]) assert.ok(m.text.includes('Your last session was Reading practice on Friday 18 December.'))
  assert.match(a.text, /it has been three days/); assert.match(b.text, /it has been a week/); assert.match(c.text, /Hi Amina, your progress is saved/)
  assert.match(b.text, /weekly goal of 3, 5 or 7 practice days/)
  assert.ok(a.text.includes('Study tip:') && b.text.includes('Study tip:') && !c.text.includes('Study tip:'))
  assert.match(c.text, /We will not send any more reminders for now/, 'the last note says it is the last')
  assert.match(a.text, /have not practised for three days/); assert.match(b.text, /for a week/); assert.match(c.text, /for two weeks/)
  assert.match(a.text, /Continue practising: https:\/\/elltpulse\.com\/today/)
})

test('without a known last session the note still reads well', () => {
  const m = comeBackEmail({ ...base, variant: 'return', stage: 1 })
  assert.ok(!/Your last session was/.test(m.text))
  assert.match(m.text, /Everything you have done so far is saved in your account\./)
  assert.ok(!/null|undefined/.test(m.text))
  const bad = comeBackEmail({ ...base, variant: 'return', stage: 1, lastDay: 'not a day', lastKind: 'Reading practice' })
  assert.ok(!/Your last session was/.test(bad.text), 'a kind without a real day is not printed')
})

test('a student who joined and never began: an invitation, never "your last session"', () => {
  const mail = (stage, idle) => comeBackEmail({ ...base, variant: 'start', stage, idle })
  const [a, b, c] = [mail(1, 3), mail(2, 7), mail(3, 14)]
  assert.match(a.text, /You joined ELLTPulse three days ago and have not started yet/)
  assert.ok(a.text.includes('Take a Learn lesson') && a.text.includes('Play the Daily 5') && a.text.includes('Try a practice test'))
  assert.match(a.text, /Start my first lesson: https:\/\/elltpulse\.com\/learn/)
  assert.match(b.text, /Not sure where to start|simple way to begin/)
  assert.ok(b.text.includes('I want to build my English') && b.text.includes('I am preparing for an exam') && b.text.includes('I only have a few minutes'))
  assert.match(c.text, /You created your ELLTPulse account two weeks ago/)
  assert.match(c.text, /We will not send any more reminders for now/)
  for (const m of [a, b, c]) { assert.ok(!/last session/i.test(m.text), 'nothing about a session they never had'); assert.match(m.text, /have not started yet/) }
  assert.match(a.text, /created an ELLTPulse account three days ago/)
})

test('unknown stages and variants fall back to the gentlest note', () => {
  const m = comeBackEmail({ ...base, variant: 'what', stage: 9 })
  assert.equal(m.subject, 'A short session today keeps your progress going')
})

// ── the weekly summary ───────────────────────────────────────────────────────

test('the weekly summary shows the real numbers, compares with the week before and names the week', () => {
  const m = weeklySummaryEmail({ ...base, week: WEEK })
  assert.equal(m.subject, 'Your week on ELLTPulse: 4 days of practice')
  assert.match(m.text, /Monday 14 December to Sunday 20 December/)
  assert.match(m.text, /Days practised: 4 +Lessons and tests: 9 +XP earned: 180/)
  assert.match(m.text, /You completed 4 Learn lessons, 3 Daily 5 games, 1 Listening test and 1 Reading test\./)
  assert.match(m.text, /You earned 180 XP, compared with 120 XP the week before\./)
  assert.match(m.text, /You finished the week on a 3-day streak\./)
  assert.match(m.text, /Next step: A solid week/)
  assert.ok(m.html.includes('>180<') && m.html.includes('>9<') && m.html.includes('>4<'), 'the tiles show the numbers')
})

test('numbers that are not known or not worth saying are left out, never guessed', () => {
  const m = weeklySummaryEmail({ ...base, week: { ...WEEK, daysActive: 1, items: 1, xp: 0, lastXp: 0, streak: 1, kinds: { reading: 1 } } })
  assert.equal(m.subject, 'Your week on ELLTPulse: 1 day of practice')
  assert.ok(!/You earned/.test(m.text), 'no XP line when none was earned')
  assert.ok(!/streak/.test(m.text), 'a streak of one is not a streak')
  assert.match(m.text, /You completed 1 Reading test\./)
  assert.match(m.text, /Day practised: 1/)
  const first = weeklySummaryEmail({ ...base, week: { ...WEEK, lastXp: 0 } })
  assert.match(first.text, /You earned 180 XP\./); assert.ok(!/compared with/.test(first.text))
  for (const week of [undefined, null, {}, { daysActive: 'x', xp: NaN, kinds: null }]) {
    const w = weeklySummaryEmail({ ...base, week })
    assert.ok(!/NaN|undefined|null/.test(w.text + visible(w.html)), JSON.stringify(week))
  }
})

test('the next step fits the week', () => {
  const step = week => weeklySummaryEmail({ ...base, week: { ...WEEK, focus: null, ...week } }).text.match(/Next step: (.*)/)[1]
  assert.match(step({ daysActive: 6 }), /^Excellent consistency/)
  assert.match(step({ daysActive: 5 }), /^Excellent consistency/)
  assert.match(step({ daysActive: 4 }), /^A solid week/)
  assert.match(step({ daysActive: 3 }), /^A solid week/)
  assert.match(step({ daysActive: 2 }), /^A good start/)
  assert.match(step({ daysActive: 1 }), /^A good start/)
  assert.match(step({ daysActive: 6, focus: 'writing' }), /^You did not take a Writing practice test this week/, 'a skipped skill comes first')
})

test('the list of what was practised reads like a sentence', () => {
  assert.equal(practisedLine({ learn: 1 }), '1 Learn lesson')
  assert.equal(practisedLine({ learn: 2, daily5: 1 }), '2 Learn lessons and 1 Daily 5 game')
  assert.equal(practisedLine({ learn: 2, daily5: 1, speaking: 3, mock: 1, det: 2 }), '2 Learn lessons, 1 Daily 5 game, 3 Speaking tests, 1 mock test and 2 DET practice sessions')
  assert.equal(practisedLine({}), ''); assert.equal(practisedLine(null), ''); assert.equal(practisedLine({ learn: 0 }), '')
})

// ── samples for the mentor's buttons ─────────────────────────────────────────

test('samples are clearly marked, use made-up details and still carry a working unsubscribe link', () => {
  for (const m of [sampleWelcome(base), sampleComeBack(base), sampleComeBack({ ...base, variant: 'start', stage: 2 }), sampleWeekly(base)]) {
    assert.match(m.subject, /^\[Sample\] /)
    assert.ok(m.html.includes('Sample email') && m.html.includes('made-up details'))
    assert.ok(m.text.includes(UNSUB))
    assert.ok(!EMOJI.test(m.subject + m.text + m.html))
  }
  assert.match(sampleWeekly(base).text, /Speaking practice test/, 'the sample shows the focus step')
  assert.ok(!welcomeEmail(base).html.includes('Sample email'), 'real emails never say sample')
})

// ── dates in words ───────────────────────────────────────────────────────────

test('dates and counts in plain words', () => {
  assert.equal(longDay('2026-12-21'), 'Monday 21 December')
  assert.equal(longDay('2027-01-03'), 'Sunday 3 January')
  for (const bad of ['', null, undefined, 'x', '2026-13-01', '2026-02-30x']) assert.equal(longDay(bad), '', String(bad))
  assert.equal(rangeLabel('2026-12-14', '2026-12-20'), '14 to 20 December')
  assert.equal(rangeLabel('2026-12-28', '2027-01-03'), '28 December to 3 January')
  assert.equal(rangeLabel('2026-12-28', 'nope'), '')
  assert.equal(countOf(1, 'day'), '1 day'); assert.equal(countOf(0, 'day'), '0 days'); assert.equal(countOf(2, 'person', 'people'), '2 people')
  assert.equal(numberWord(3), 'three'); assert.equal(numberWord(14), '14')
})
