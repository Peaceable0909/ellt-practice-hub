import test from 'node:test'
import assert from 'node:assert/strict'
import { INDEX, lessonTestId, challengeTestId, reviewTestId } from '../src/lib/learn/engine.js'
import { planFor } from '../src/lib/learn/plan.js'
import { GATE_OPEN, gateFrom, unitAccess } from '../src/lib/learn/access.js'
import { AD_LIMITS, AD_SECONDS, HOUSE_AD, adConfig, adsFrom, cleanAd, clampSeconds } from '../src/lib/learn/ads.js'
import {
  SEEN_PREFIX, seenKey, readSeen, writeSeen, addSeen, startedUnits,
  LOAD_WAIT_S, FAIL_WAIT_S, newBreak, needOf, tick, isDone, secondsLeft, onShown, onPaused, onAsked, onFailed, onEnded,
} from '../src/lib/learn/adBreak.js'

const TODAY = '2026-03-20'
const at = (day, hh = 12) => `2026-03-${String(day).padStart(2, '0')}T${String(hh).padStart(2, '0')}:00:00Z`
const lessonRow = (id, day = 10) => ({ skill: 'reading', test_id: lessonTestId(id), score: 7, total: 8, completed_at: at(day), answers: { game: true, type: 'lesson', concepts: {}, wrong: [] } })
const challengeRow = (unit, score, day = 12) => ({ skill: 'reading', test_id: challengeTestId(unit), score, total: 10, completed_at: at(day), answers: { game: true, type: 'challenge' } })
const reviewRow = (lesson, stage, day = 12) => ({ skill: 'reading', test_id: reviewTestId(lesson, stage), score: 4, total: 5, completed_at: at(day), answers: { game: true, type: 'review' } })
const finishedUnit1 = INDEX.byUnit.get('f1').lessons.map((l, i) => lessonRow(l.id, 10 + i))

const AD = Object.freeze(cleanAd({ title: 'Learn faster', text: 'A short message.', seconds: 8 }))
const ADS = Object.freeze({ enabled: false, unlocked: false, exempt: false, loading: false, ads: AD, seen: [] })     // ads on, payments off
const BOTH = Object.freeze({ ...ADS, enabled: true })                                                              // ads and payments both on
const plan = (kind, params, rows = [], gate = ADS) => planFor(kind, params, rows, { todayKey: TODAY, gate })

// ── the message ──────────────────────────────────────────────────────────────

test('the wait is a whole number of seconds between 3 and 30, and 8 when nothing sensible is given', () => {
  assert.deepEqual(AD_SECONDS, { min: 3, max: 30, fallback: 8 })
  for (const [given, want] of [[undefined, 8], [null, 8], ['', 8], ['abc', 8], [NaN, 8], ['5', 5], [12, 12], ['4.6', 5], ['1', 3], [0, 3], [-5, 3], ['99', 30], [1e9, 30], [' 10 ', 10]]) {
    assert.equal(clampSeconds(given), want, String(given))
  }
})

test('an ad is only what can be shown safely: words are plain, addresses are https or a file of this site, nothing else', () => {
  const ad = cleanAd({ seconds: 10, sponsor: ' Acme  Prep ', title: 'Band 7 <b>fast</b>', text: 'Line one.\nLine two.', alt: 'A smiling student', image: 'https://cdn.example.org/ad.jpg', video: '/promo/clip.mp4', link: 'https://example.org/join', house: false })
  assert.deepEqual(ad, { seconds: 10, sponsor: 'Acme Prep', title: 'Band 7 b fast /b', text: 'Line one. Line two.', alt: 'A smiling student', image: 'https://cdn.example.org/ad.jpg', video: '/promo/clip.mp4', link: 'https://example.org/join', house: false })
  for (const bad of ['http://cdn.example.org/ad.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', '//evil.example/ad.png', '/../secret.png', '/a/../b.png', 'https://user:pass@cdn.example.org/a.jpg', 'ftp://example.org/a.jpg', 'https://localhost/a.jpg', 'not a url', 'https://' + 'a'.repeat(600) + '.com/x.jpg']) {
    assert.equal(cleanAd({ title: 'x', image: bad }).image, null, `image ${bad.slice(0, 40)}`)
    assert.equal(cleanAd({ title: 'x', video: bad }).video, null, `video ${bad.slice(0, 40)}`)
  }
  for (const bad of ['/promo/page', 'http://example.org', 'javascript:1', 'mailto:a@b.co', 'example.org']) assert.equal(cleanAd({ title: 'x', link: bad }).link, null, `link ${bad}`)
  assert.equal(cleanAd({ title: 'x', house: 'true' }).house, false, 'only a real true marks the built-in message')
  assert.equal(cleanAd({ title: 'x'.repeat(500), text: 'y'.repeat(900), sponsor: 'z'.repeat(200) }).title.length, AD_LIMITS.title)
  assert.equal(cleanAd({ title: 'x', text: 'y'.repeat(900) }).text.length, AD_LIMITS.text)
  assert.equal(cleanAd({ title: 'x', sponsor: 'z'.repeat(200) }).sponsor.length, AD_LIMITS.sponsor)
  assert.equal(cleanAd({ title: 'x', seconds: 400 }).seconds, 30)
})

test('with nothing to show there is no ad: a link or a sponsor name alone is not an ad', () => {
  for (const nothing of [null, undefined, 'ad', 7, [], {}, { seconds: 8 }, { link: 'https://example.org' }, { sponsor: 'Acme' }, { image: 'http://insecure.example/a.jpg' }, { title: '   ', text: '\n' }]) {
    assert.equal(cleanAd(nothing), null, JSON.stringify(nothing))
    assert.equal(adsFrom(nothing), null)
  }
  assert.ok(cleanAd({ text: 'just words' }))
  assert.ok(cleanAd({ video: '/promo/a.mp4' }))
  assert.equal(adsFrom, cleanAd, 'the browser checks the server\'s answer with the same rules the server used')
})

// ── what the owner sets ──────────────────────────────────────────────────────

test('ads are off until ADS_ENABLED says yes, whatever else is set', () => {
  assert.deepEqual(adConfig({}), { enabled: false, custom: false, ad: null, seconds: 8, switchedOn: false, problems: [] })
  assert.deepEqual(adConfig(undefined).ad, null)
  const everything = { AD_IMAGE_URL: 'https://cdn.example.org/a.jpg', AD_TITLE: 'Hello', AD_LINK_URL: 'https://example.org', AD_SPONSOR: 'Acme', AD_ALT: 'Alt', AD_SECONDS: '10' }
  const waiting = adConfig(everything)
  assert.equal(waiting.enabled, false, 'a message can wait in the settings until the owner decides')
  assert.equal(waiting.ad, null)
  assert.equal(waiting.custom, true)
  for (const on of ['true', 'TRUE', ' true ', '1', 'on', 'Yes']) assert.equal(adConfig({ ADS_ENABLED: on }).enabled, true, on)
  for (const off of ['false', '0', 'off', 'no', 'FALSE']) {
    const c = adConfig({ ADS_ENABLED: off })
    assert.equal(c.enabled, false, off)
    assert.deepEqual(c.problems, [], `"${off}" is a clear no, not a mistake`)
  }
  const maybe = adConfig({ ADS_ENABLED: 'maybe' })
  assert.equal(maybe.enabled, false)
  assert.ok(maybe.problems.some(p => /ADS_ENABLED "maybe" is not true or false/.test(p)))
})

test('switched on with nothing of their own, students get the built-in ELLTPulse message, which says so', () => {
  const c = adConfig({ ADS_ENABLED: 'true' })
  assert.equal(c.enabled, true)
  assert.equal(c.custom, false)
  assert.equal(c.ad.house, true)
  assert.equal(c.ad.title, HOUSE_AD.title)
  assert.equal(c.ad.text, HOUSE_AD.text)
  assert.equal(c.ad.seconds, 8)
  assert.equal(c.ad.link, null)
  assert.deepEqual(c.problems, [])
  assert.ok(HOUSE_AD.title.length <= AD_LIMITS.title && HOUSE_AD.text.length <= AD_LIMITS.text, 'the built-in message obeys the same limits')
  assert.equal(adConfig({ ADS_ENABLED: 'true', AD_SECONDS: '12' }).ad.seconds, 12, 'the owner can still choose how long')
})

test('the owner\'s own message replaces the built-in one, and is checked piece by piece', () => {
  const c = adConfig({ ADS_ENABLED: 'true', AD_IMAGE_URL: 'https://cdn.example.org/a.jpg', AD_ALT: 'A student smiling', AD_TITLE: 'Speak with confidence', AD_TEXT: 'Free first class.', AD_LINK_URL: 'https://example.org/join', AD_SPONSOR: 'Acme Prep', AD_SECONDS: '12' })
  assert.deepEqual(c.problems, [])
  assert.equal(c.custom, true)
  assert.deepEqual(c.ad, { seconds: 12, sponsor: 'Acme Prep', title: 'Speak with confidence', text: 'Free first class.', alt: 'A student smiling', image: 'https://cdn.example.org/a.jpg', video: null, link: 'https://example.org/join', house: false })
  assert.equal(adConfig({ ADS_ENABLED: 'true', AD_TEXT: 'Words only.' }).custom, true, 'words alone are an ad')
  assert.equal(adConfig({ ADS_ENABLED: 'true', AD_VIDEO_URL: '/promo/unit.mp4', AD_ALT: 'x' }).ad.video, '/promo/unit.mp4')
})

test('every setting that cannot be used is named, and what cannot be used is left out', () => {
  const bad = adConfig({ ADS_ENABLED: 'true', AD_IMAGE_URL: 'http://cdn.example.org/a.jpg', AD_VIDEO_URL: 'javascript:alert(1)', AD_LINK_URL: 'example.org', AD_TITLE: 'Fine', AD_SECONDS: '99' })
  assert.equal(bad.ad.image, null)
  assert.equal(bad.ad.video, null)
  assert.equal(bad.ad.link, null)
  assert.equal(bad.ad.seconds, 30)
  for (const name of ['AD_IMAGE_URL', 'AD_VIDEO_URL', 'AD_LINK_URL', 'AD_SECONDS']) assert.ok(bad.problems.some(p => p.startsWith(name)), `${name} is named`)
  assert.ok(adConfig({ AD_SECONDS: 'soon' }).problems.some(p => /AD_SECONDS "soon" is not a number, so 8 is used/.test(p)))
  assert.deepEqual(adConfig({ AD_SECONDS: '5' }).problems, [])
  assert.ok(adConfig({ AD_TEXT: 'x'.repeat(300) }).problems.some(p => /AD_TEXT is longer than 240/.test(p)))
  assert.ok(adConfig({ AD_LINK_URL: 'https://example.org', AD_SPONSOR: 'Acme' }).problems.some(p => /only work with a picture, video or words/.test(p)), 'a link with nothing to show is explained')
  assert.ok(adConfig({ AD_IMAGE_URL: '/promo/a.jpg' }).problems.some(p => /AD_ALT/.test(p)), 'a picture without a description is flagged for screen readers')
  assert.deepEqual(adConfig({ AD_IMAGE_URL: '/promo/a.jpg', AD_ALT: 'A student' }).problems, [])
  // a bad picture with no words is not an ad of its own, so the built-in message is what would be shown
  const fallback = adConfig({ ADS_ENABLED: 'true', AD_IMAGE_URL: 'http://cdn.example.org/a.jpg' })
  assert.equal(fallback.custom, false)
  assert.equal(fallback.ad.house, true)
})

// ── the gate ─────────────────────────────────────────────────────────────────

test('the server\'s answer carries the ad, and a missing or unusable ad means no ads', () => {
  const g = gateFrom({ ok: true, enabled: false, unlocked: false, exempt: false, ads: { title: 'Hello', seconds: 5 } })
  assert.deepEqual(g, { enabled: false, unlocked: false, exempt: false, loading: false, ads: cleanAd({ title: 'Hello', seconds: 5 }) })
  assert.equal(gateFrom({ ok: true, enabled: true, unlocked: false, ads: { title: 'Hello' } }).enabled, true, 'payments and ads can both be on')
  assert.equal(gateFrom({ ok: true, enabled: false, exempt: true, ads: { title: 'Hello' } }).exempt, true, 'a mentor is told so even while payments are off')
  for (const bad of [undefined, null, {}, 'ad', 5, [], { seconds: 8 }, { image: 'http://x.example/a.png' }, { link: 'https://example.org' }]) {
    assert.deepEqual(gateFrom({ ok: true, enabled: false, ads: bad }), GATE_OPEN, `payments off, ads ${JSON.stringify(bad)}`)
    assert.equal('ads' in gateFrom({ ok: true, enabled: true, ads: bad }), false, `payments on, ads ${JSON.stringify(bad)}`)
  }
  assert.deepEqual(gateFrom({ enabled: false, ads: { title: 'Hello' } }), GATE_OPEN, 'an answer that is not "ok" is no answer')
  assert.deepEqual(gateFrom({ ok: false, ads: { title: 'Hello' } }), GATE_OPEN)
})

test('with ads on, every unit but the first asks for its ad once, and nothing else changes', () => {
  assert.equal(unitAccess(ADS, 'f1'), 'open', 'Unit 1 is free: there is no ad before it')
  assert.equal(unitAccess(ADS, 'f2'), 'ad')
  assert.equal(unitAccess(ADS, 'f3'), 'ad')
  assert.equal(unitAccess(ADS, 'f9'), 'ad', 'units added later come with their ad, with no change to this file')
  assert.equal(unitAccess({ ...ADS, seen: ['f2'] }, 'f2'), 'open', 'once watched, it is open')
  assert.equal(unitAccess({ ...ADS, seen: ['f2'] }, 'f3'), 'ad', 'each unit has its own ad')
  assert.equal(unitAccess({ ...ADS, seen: undefined }, 'f2'), 'ad')
  assert.equal(unitAccess({ ...ADS, unlocked: true }, 'f2'), 'open', 'someone who paid never sees an ad')
  assert.equal(unitAccess({ ...ADS, exempt: true }, 'f2'), 'open', 'a mentor never sees an ad')
  assert.equal(unitAccess({ ...ADS, loading: true }, 'f2'), 'checking')
  assert.equal(unitAccess({ ...ADS, loading: true }, 'f1'), 'open')
  assert.equal(unitAccess(GATE_OPEN, 'f2'), 'open', 'ads off, payments off: everything is open')
  assert.equal(unitAccess({ ...GATE_OPEN, seen: ['f1', 'f2'] }, 'f3'), 'open', 'having watched things changes nothing while ads are off')
  assert.equal(unitAccess({ enabled: true, unlocked: false, exempt: false, loading: false }, 'f2'), 'locked', 'payments on, ads off: the paywall as before')
})

test('when both are on, the ad is the way in without paying, and paying is the way past the ads', () => {
  assert.equal(unitAccess(BOTH, 'f2'), 'ad')
  assert.equal(unitAccess({ ...BOTH, seen: ['f2'] }, 'f2'), 'open')
  assert.equal(unitAccess({ ...BOTH, unlocked: true }, 'f2'), 'open')
})

// ── the route guard ──────────────────────────────────────────────────────────

test('the first lesson of a new unit sends the student to its ad, and says what to open afterwards', () => {
  const p = plan('lesson', { id: 'f2-l1' }, finishedUnit1)
  assert.equal(p.ok, false)
  assert.equal(p.reason, 'ad')
  assert.equal(p.unit.id, 'f2')
  assert.equal(p.lesson.id, 'f2-l1')
  assert.equal(p.next.id, 'f2-l1')
  const c = plan('challenge', { unit: 'f2' }, finishedUnit1)
  assert.equal(c.reason, 'ad', 'testing out of a unit starts with its ad too')
  assert.equal(c.unit.id, 'f2')
})

test('the order of the lessons is still enforced first: an ad is only asked for when the work could otherwise open', () => {
  assert.equal(plan('lesson', { id: 'f2-l2' }, finishedUnit1).reason, 'locked', 'the first lesson of the unit comes before the second')
  assert.equal(plan('lesson', { id: 'f3-l1' }, finishedUnit1).reason, 'locked')
  assert.equal(plan('lesson', { id: 'f3-l1' }).reason, 'locked', 'even for someone who has done nothing yet')
  assert.equal(plan('challenge', { unit: 'f3' }, finishedUnit1).reason, 'locked')
  assert.equal(plan('lesson', { id: 'f1-l1' }).ok, true, 'Unit 1 never asks for an ad')
  assert.equal(plan('challenge', { unit: 'f1' }).ok, true)
})

test('after the ad the same addresses open, and only that unit\'s', () => {
  const gate = { ...ADS, seen: ['f2'] }
  assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, gate).ok, true)
  assert.equal(plan('challenge', { unit: 'f2' }, finishedUnit1, gate).ok, true)
  const rows = [...finishedUnit1, ...INDEX.byUnit.get('f2').lessons.map((l, i) => lessonRow(l.id, 14 + i))]
  assert.equal(plan('lesson', { id: 'f3-l1' }, rows, gate).reason, 'ad', 'the next unit has its own ad')
  assert.equal(plan('lesson', { id: 'f3-l1' }, rows, { ...gate, seen: ['f2', 'f3'] }).ok, true)
})

test('work already finished is never taken back, and neither are reviews and weak-spot practice', () => {
  const rows = [...finishedUnit1, lessonRow('f2-l1', 14)]
  const again = plan('lesson', { id: 'f2-l1' }, rows)
  assert.equal(again.ok, true)
  assert.equal(again.practice, true, 'a replay is practice and saves nothing')
  assert.equal(plan('review', { lesson: 'f2-l1', stage: 1 }, rows).ok, true)
  assert.equal(plan('fix', { concept: INDEX.lessons.get('f1-l1').concept }, finishedUnit1).ok, true)
  const testedOut = [...finishedUnit1, challengeRow('f2', 9)]
  assert.equal(plan('lesson', { id: 'f2-l3' }, testedOut).ok, true, 'lessons covered by a passed challenge count as finished')
  assert.equal(plan('challenge', { unit: 'f2' }, testedOut).reason, 'passed', 'a pass is still a pass, with or without the ad')
})

test('while the server is being asked, a unit that is not free waits instead of opening for a moment', () => {
  const asking = { ...ADS, loading: true }
  assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, asking).reason, 'checking')
  assert.equal(plan('lesson', { id: 'f1-l1' }, [], asking).ok, true)
})

test('with both on, the guard sends the student to the ad, not to the paywall', () => {
  assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, BOTH).reason, 'ad')
  assert.equal(plan('lesson', { id: 'f2-l1' }, finishedUnit1, { ...BOTH, unlocked: true }).ok, true)
})

test('a gate never changes what an unknown address says', () => {
  for (const gate of [ADS, BOTH, { ...ADS, loading: true }]) {
    assert.equal(plan('lesson', { id: 'f9-l1' }, [], gate).reason, 'unknown')
    assert.equal(plan('challenge', { unit: 'f9' }, [], gate).reason, 'unknown')
    assert.equal(plan('lesson', { id: '__proto__' }, [], gate).reason, 'unknown')
  }
})

// ── what the student has already got past ────────────────────────────────────

test('the units whose ad was watched are kept on this device, one list per account, and read back safely', () => {
  const box = () => { const m = new Map(); return { m, getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, v) } } }
  assert.equal(SEEN_PREFIX, 'ellt-ads-seen:')
  assert.equal(seenKey('abc'), 'ellt-ads-seen:abc')
  const s = box()
  assert.deepEqual(readSeen(s, 'ada'), [])
  assert.equal(writeSeen(s, 'ada', ['f2', 'f3']), true)
  assert.deepEqual(readSeen(s, 'ada'), ['f2', 'f3'])
  assert.deepEqual(readSeen(s, 'kofi'), [], 'another account on the same device has its own list')
  assert.equal(s.m.get('ellt-ads-seen:ada'), '["f2","f3"]', 'nothing but unit names is stored')
  assert.deepEqual(addSeen(['f2'], 'f3'), ['f2', 'f3'])
  assert.deepEqual(addSeen(['f2'], 'f2'), ['f2'], 'no duplicates')
  assert.deepEqual(addSeen(undefined, 'f2'), ['f2'])
  assert.deepEqual(addSeen(['f2'], '<script>'), ['f2'], 'only unit names are accepted')
  // whatever else is in storage is not trusted
  for (const junk of ['not json', '{"a":1}', '"f2"', '5', 'null', '[1,2,{"x":1}]', '["__proto__","f2","../f3","F4",""]']) {
    s.setItem(seenKey('ada'), junk)
    assert.ok(Array.isArray(readSeen(s, 'ada')), junk)
    assert.ok(readSeen(s, 'ada').every(u => /^[a-z]\d{1,3}$/.test(u)), junk)
  }
  assert.deepEqual(readSeen(s, 'ada'), ['f2'])
  // a browser that blocks storage must not break the page
  const full = { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('quota') } }
  assert.deepEqual(readSeen(full, 'ada'), [])
  assert.equal(writeSeen(full, 'ada', ['f2']), false)
  assert.deepEqual(readSeen(null, 'ada'), [])
  assert.equal(writeSeen(null, 'ada', ['f2']), false)
  assert.deepEqual(readSeen(s, ''), [])
  assert.equal(writeSeen(s, null, ['f2']), false)
  assert.ok(addSeen(Array.from({ length: 150 }, (_, i) => `f${i}`), 'g1').length <= 100, 'the list cannot grow without limit')
})

test('a unit already under way never asks for the ad, on any device', () => {
  assert.deepEqual(startedUnits([]), [])
  assert.deepEqual(startedUnits(undefined), [])
  assert.deepEqual(startedUnits(finishedUnit1), ['f1'])
  assert.deepEqual(startedUnits([...finishedUnit1, lessonRow('f2-l1', 14)]).sort(), ['f1', 'f2'])
  assert.deepEqual(startedUnits([challengeRow('f2', 6)]), ['f2'], 'a tried challenge counts, passed or not')
  assert.deepEqual(startedUnits([reviewRow('f1-l1', 1)]), [], 'a review is of a lesson that was finished, so it adds nothing')
  assert.deepEqual(startedUnits([{ test_id: 'game:learn:f9-l1', completed_at: at(1) }, { test_id: 'reading-1' }, null, undefined]), [], 'rows that are not about this path are ignored')
  // with the result of that as the list of units they are past, the same student is not asked again
  const rows = [...finishedUnit1, lessonRow('f2-l1', 14)]
  const gate = { ...ADS, seen: startedUnits(rows) }
  assert.equal(unitAccess(gate, 'f2'), 'open')
  assert.equal(plan('lesson', { id: 'f2-l2' }, rows, gate).ok, true, 'they carry straight on with the next lesson')
  assert.equal(unitAccess(gate, 'f3'), 'ad')
})

// ── the countdown ────────────────────────────────────────────────────────────

/** Time passes in 0.25 s steps, as the page does. */
function run(s, seconds, visible = true) { for (let i = 0; i < Math.round(seconds * 4); i++) s = tick(s, 0.25, visible); return s }

test('a picture counts from the moment it appears, and the button opens when the seconds are up', () => {
  let s = newBreak(8)
  assert.equal(secondsLeft(s), 8)
  assert.equal(isDone(s), false)
  s = run(s, 3)
  assert.equal(s.got, 0, 'nothing counts while the picture is not up yet')
  s = onShown(s)
  s = run(s, 5)
  assert.equal(secondsLeft(s), 3)
  assert.equal(isDone(s), false)
  s = run(s, 3)
  assert.equal(isDone(s), true)
  assert.equal(secondsLeft(s), 0)
  assert.equal(tick(s, 5, true), s, 'once done it stays done')
})

test('time does not count while the tab is hidden, and a long gap counts as one second at most', () => {
  let s = onShown(newBreak(5))
  s = run(s, 10, false)
  assert.equal(s.got, 0, 'the student looked away: nothing counted')
  s = tick(s, 400, true)
  assert.equal(s.got, 1, 'a frozen tab coming back is one second, not four hundred')
  s = tick(s, -3, true)
  s = tick(s, NaN, true)
  s = tick(s, undefined, true)
  assert.equal(s.got, 1, 'nonsense time adds nothing')
  s = run(s, 20)
  assert.equal(isDone(s), true)
  assert.equal(s.got, 5, 'never more than needed')
})

test('a picture that never appears lets the student through after a short wait, so a broken ad never traps anyone', () => {
  let s = newBreak(8)
  assert.equal(LOAD_WAIT_S, 8)
  assert.equal(FAIL_WAIT_S, 3)
  s = run(s, LOAD_WAIT_S - 0.5)
  assert.equal(s.failed, false)
  s = run(s, 1)
  assert.equal(s.failed, true, 'it has been too long')
  assert.equal(needOf(s), 3)
  s = run(s, 3)
  assert.equal(isDone(s), true)
  // an error is the same, at once
  let e = onFailed(newBreak(8))
  assert.equal(needOf(e), 3)
  e = run(e, 3)
  assert.equal(isDone(e), true)
  // a short ad is not made longer by failing
  assert.equal(needOf(onFailed(newBreak(3))), 3)
  assert.equal(needOf(onFailed(newBreak(5))), 3)
  // a picture that turns up after the student was let through changes nothing
  assert.equal(onShown(onFailed(newBreak(8))).shown, false)
})

test('words with nothing to load count from the start', () => {
  const s = run(onShown(newBreak(3)), 3)
  assert.equal(isDone(s), true)
})

test('a video: nothing counts until the student taps play, then only while it plays', () => {
  let s = newBreak(8, { video: true })
  s = run(s, 60)
  assert.equal(s.failed, false, 'a student who has not tapped yet is not "waiting for the ad to load"')
  assert.equal(s.got, 0)
  s = onAsked(s)
  s = run(s, 4)
  assert.equal(s.failed, false)
  s = onShown(s)                         // it started playing
  s = run(s, 3)
  assert.equal(s.got, 3)
  s = onPaused(s)                        // paused, or buffering
  s = run(s, 60)
  assert.equal(s.got, 3, 'a paused video does not count')
  assert.equal(s.failed, false, 'and pausing is not a way to be let through')
  s = onShown(s)
  s = run(s, 5)
  assert.equal(isDone(s), true)
})

test('a video that will not start lets the student through, and one that ends early counts as watched', () => {
  let s = onAsked(newBreak(8, { video: true }))
  s = run(s, LOAD_WAIT_S + 1)
  assert.equal(s.failed, true, 'tapped, but nothing ever played')
  s = run(s, 3)
  assert.equal(isDone(s), true)
  const clip = onEnded(onShown(onAsked(newBreak(20, { video: true }))))        // a 5-second clip with 20 seconds asked for
  assert.equal(isDone(clip), true)
  assert.equal(secondsLeft(clip), 0)
  assert.equal(isDone(onEnded(onFailed(newBreak(20, { video: true })))), true)
})
