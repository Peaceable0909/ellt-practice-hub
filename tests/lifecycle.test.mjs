import test from 'node:test'
import assert from 'node:assert/strict'
import { enabledKinds, toPerson, welcomeDecision, remindedToday, nudgesDue, weekStats, weeklyDue, lifecycleDue, rowKind, kindWords, validEmail, NUDGE_DAYS, LOOKBACK_DAYS, WELCOME_DAYS } from '../src/lib/email/lifecycle.js'
import { weekXp } from '../src/lib/game.js'
import { dayKey, shiftDay } from '../src/lib/mentorInsights.js'

// A Monday morning, the time the job runs (06:30 UTC). The day before it is Sunday 20 December 2026.
const MON = Date.UTC(2026, 11, 21, 6, 30)
const TODAY = dayKey(MON, 0)
const DAY = 86400000
const at = (daysAgo, hour = 12) => new Date(Date.UTC(2026, 11, 21 - daysAgo, hour)).toISOString()

let n = 0
const person = (over = {}) => { n++; return { id: `u${n}`, email: `student${n}@example.com`, confirmed: true, createdAt: at(60), name: `Student ${n}`, off: false, welcomed: false, ...over } }
const row = (user, daysAgo, over = {}) => ({ user_id: user.id, skill: 'reading', test_id: `R${daysAgo}-${Math.random()}`, score: 5, total: 10, completed_at: at(daysAgo), ...over })
const by = (people, rows) => { const m = new Map(); for (const p of people) m.set(p.id, []); for (const r of rows) m.get(r.user_id)?.push(r); return m }
const due = (people, rows = [], { scheds = [], now = MON, mentors = new Set(), max } = {}) =>
  nudgesDue({ people, rowsBy: by(people, rows), schedBy: new Map(scheds.map(s => [s.user_id, s])), now, mentors, ...(max ? { max } : {}) })
const weekly = (people, rows = [], { scheds = [], now = MON, mentors = new Set(), max } = {}) =>
  weeklyDue({ people, rowsBy: by(people, rows), schedBy: new Map(scheds.map(s => [s.user_id, s])), now, mentors, ...(max ? { max } : {}) })

// ── switches ─────────────────────────────────────────────────────────────────

test('LIFECYCLE_EMAILS: empty or "on" means all three, "off" none, a list picks, a typo switches that one off', () => {
  const all = ['nudge', 'weekly', 'welcome']
  for (const v of [undefined, '', '  ', 'on', 'ON', 'all', 'true', '1']) assert.deepEqual([...enabledKinds({ LIFECYCLE_EMAILS: v })].sort(), all, String(v))
  for (const v of ['off', 'OFF', 'false', 'none', '0', 'no']) assert.equal(enabledKinds({ LIFECYCLE_EMAILS: v }).size, 0, v)
  assert.deepEqual([...enabledKinds({ LIFECYCLE_EMAILS: 'welcome, weekly' })].sort(), ['weekly', 'welcome'])
  assert.deepEqual([...enabledKinds({ LIFECYCLE_EMAILS: 'Nudge+Weekly' })].sort(), ['nudge', 'weekly'])
  assert.deepEqual([...enabledKinds({ LIFECYCLE_EMAILS: 'welcome and weekly' })].sort(), ['weekly', 'welcome'])
  assert.equal(enabledKinds({ LIFECYCLE_EMAILS: 'welcom' }).size, 0, 'a misspelt word switches nothing on')
  assert.equal(enabledKinds().size, 3)
})

test('an account record becomes a person, with the two flags only the server can write', () => {
  const p = toPerson({ id: 'a', email: ' Amina@Example.com ', email_confirmed_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z', user_metadata: { full_name: 'Amina Yusuf' }, app_metadata: { email_off: '2026-12-10', welcomed: '2026-12-02' } })
  assert.deepEqual(p, { id: 'a', email: 'Amina@Example.com', confirmed: true, createdAt: '2026-12-01T00:00:00Z', name: 'Amina Yusuf', off: true, welcomed: true })
  assert.equal(toPerson({ id: 'b', email: 'b@example.com', confirmed_at: '2026-12-01' }).confirmed, true, 'either confirmation field counts')
  assert.equal(toPerson({ id: 'c', email: 'c@example.com' }).confirmed, false)
  assert.equal(toPerson({ id: 'd', user_metadata: { name: 'Via Google' } }).name, 'Via Google')
  assert.deepEqual(toPerson(), { id: '', email: '', confirmed: false, createdAt: null, name: '', off: false, welcomed: false })
})

// ── the welcome ──────────────────────────────────────────────────────────────

test('the welcome is for a confirmed, brand-new person who has not started', () => {
  const fresh = person({ createdAt: at(1) })
  assert.deepEqual(welcomeDecision({ person: fresh, now: MON }), { ok: true })
  const why = (over, extra = {}) => welcomeDecision({ person: { ...fresh, ...over }, now: MON, ...extra }).reason
  assert.equal(why({ confirmed: false }), 'unconfirmed')
  assert.equal(why({ welcomed: true }), 'already')
  assert.equal(why({ off: true }), 'opted_out')
  assert.equal(why({ email: '' }), 'no_email')
  assert.equal(why({ email: 'not an address' }), 'no_email')
  assert.equal(why({}, { hasResults: true }), 'started')
  assert.equal(why({}, { mentors: new Set([fresh.email.toLowerCase()]) }), 'mentor')
  assert.equal(why({ createdAt: null }), 'not_new')
  assert.equal(why({ createdAt: 'yesterday-ish' }), 'not_new')
})

test('"new" means joined in the last seven days, so switching the feature on welcomes nobody late', () => {
  const edge = ms => welcomeDecision({ person: person({ createdAt: new Date(MON - ms).toISOString() }), now: MON }).ok
  assert.equal(WELCOME_DAYS, 7)
  assert.equal(edge(0), true)
  assert.equal(edge(7 * DAY), true)
  assert.equal(edge(7 * DAY + 1), false)
  assert.equal(edge(30 * DAY), false, 'an old account is never welcomed')
  assert.equal(edge(-2 * 3600000), true, 'a clock a little ahead is tolerated')
  assert.equal(edge(-3 * DAY), false, 'but not days ahead')
})

test('a welcome is checked before anything else about the person can matter', () => {
  const mentors = new Set(['boss@example.com'])
  assert.equal(welcomeDecision({ person: person({ email: 'Boss@Example.com', createdAt: at(0) }), now: MON, mentors }).reason, 'mentor', 'the mentor list ignores capital letters')
})

// ── who gets the daily plan reminder ─────────────────────────────────────────

test('remindedToday matches the reminder job: reminders on, a valid address and a plan that is running', () => {
  const sched = (over = {}) => ({ user_id: 'x', user_email: 'x@example.com', period: '1_month', start_date: dayKey(MON - 5 * DAY, 0), email_reminders: true, completed_sessions: {}, ...over })
  assert.equal(remindedToday(sched(), MON), true)
  assert.equal(remindedToday(sched({ email_reminders: false }), MON), false)
  assert.equal(remindedToday(sched({ email_reminders: null }), MON), false, 'the reminder job only picks "true"')
  assert.equal(remindedToday(sched({ user_email: null }), MON), false)
  assert.equal(remindedToday(sched({ start_date: dayKey(MON - 40 * DAY, 0) }), MON), false, 'plan finished')
  assert.equal(remindedToday(sched({ start_date: dayKey(MON + 2 * DAY, 0) }), MON), false, 'plan not started')
  assert.equal(remindedToday(null, MON), false)
})

// ── come-back notes ──────────────────────────────────────────────────────────

test('a student who has practised is written to on the exact day their pause reaches 3, 7 and 14 days, and on no other day', () => {
  assert.deepEqual(NUDGE_DAYS, [3, 7, 14])
  const out = {}
  for (let idle = 0; idle <= 20; idle++) {
    const p = person()
    out[idle] = due([p], [row(p, idle, { test_id: 'x' })])      // last practised `idle` days before the day the job runs
  }
  for (let idle = 0; idle <= 20; idle++) {
    const hit = out[idle]
    if (NUDGE_DAYS.includes(idle)) { assert.equal(hit.length, 1, `day ${idle}`); assert.equal(hit[0].stage, NUDGE_DAYS.indexOf(idle) + 1); assert.equal(hit[0].variant, 'return'); assert.equal(hit[0].idle, idle) }
    else assert.equal(hit.length, 0, `no note on day ${idle}`)
  }
})

test('the note says what the student last did, and when', () => {
  const p = person()
  const [hit] = due([p], [row(p, 3, { skill: 'listening', test_id: 'L9' }), row(p, 9, { skill: 'writing', test_id: 'W1' })])
  assert.equal(hit.lastDay, shiftDay(TODAY, -3))
  assert.equal(hit.lastKind, 'Listening practice')
  const kinds = [
    [{ test_id: 'game:learn:f1-l1' }, 'a Learn lesson'], [{ test_id: 'game:daily5:2026-12-19' }, 'the Daily 5'], [{ test_id: 'det:read-select:1' }, 'Duolingo English Test practice'],
    [{ test_id: 'M', is_mock: true, mock_test_id: 'm1' }, 'a mock test'], [{ skill: 'speaking', test_id: 'S1' }, 'Speaking practice'],
  ]
  for (const [over, words] of kinds) { const q = person(); assert.equal(due([q], [row(q, 3, over)])[0].lastKind, words, JSON.stringify(over)) }
  assert.equal(kindWords('nothing'), 'a practice session')
})

test('a student who joined and never practised is written to 3, 7 and 14 days after joining (variant "start")', () => {
  for (const age of [3, 7, 14]) {
    const p = person({ createdAt: at(age) })            // joined `age` days before the job runs
    const [hit] = due([p])
    assert.deepEqual([hit.variant, hit.stage, hit.idle, hit.lastDay, hit.lastKind], ['start', NUDGE_DAYS.indexOf(age) + 1, age, null, null], `age ${age}`)
  }
  for (const age of [0, 1, 2, 4, 5, 6, 8, 13, 15, 40]) assert.equal(due([person({ createdAt: at(age) })]).length, 0, `no note ${age} days after joining`)
})

test('nobody is chased for ever: after two weeks without practice there are no more notes', () => {
  const p = person()
  for (const idle of [15, 16, 21, 30, 60]) assert.equal(due([p], [row(p, idle)]).length, 0, `${idle} days`)
  assert.equal(due([p], []).length, 0, 'an old account with no practice in the window is left alone')
  assert.ok(LOOKBACK_DAYS > Math.max(...NUDGE_DAYS), 'the job reads far enough back to see the last day that matters')
})

test('practice that only lives on the device does not count as practice, a ticked-off plan session does', () => {
  const p = person({ createdAt: at(3) })
  assert.equal(due([p], [row(p, 0, { test_id: 'daily_challenge' }), row(p, 0, { test_id: 'vocab_daily' })])[0].variant, 'start', 'only device-only practice: treated as not started')
  const q = person({ createdAt: at(30) })
  // email_reminders is neither "true" (no daily reminder goes out) nor "false" (they have not switched study emails off), so the student is reachable
  const sched = { user_id: q.id, user_email: q.email, period: '1_month', start_date: dayKey(MON - 30 * DAY, 0), email_reminders: null, completed_sessions: { day_2_morning: at(3) } }
  const [hit] = due([q], [], { scheds: [sched] })
  assert.deepEqual([hit.variant, hit.idle, hit.lastKind], ['return', 3, 'a plan session'])
})

test('never chosen: unconfirmed, unsubscribed, mentors, people who switched plan emails off, people with an invalid address', () => {
  const ok = person()
  const bad = [
    person({ confirmed: false }), person({ off: true }), person({ email: 'broken' }), person({ email: '' }),
    person({ email: 'Coach@Example.com' }), person(),
  ]
  const rows = [ok, ...bad].map(p => row(p, 3))
  const sched = { user_id: bad[5].id, user_email: bad[5].email, period: '1_month', start_date: dayKey(MON - 40 * DAY, 0), email_reminders: false, completed_sessions: {} }
  const got = due([ok, ...bad], rows, { scheds: [sched], mentors: new Set(['coach@example.com']) })
  assert.deepEqual(got.map(g => g.userId), [ok.id])
})

test('a student who gets the daily plan reminder this morning gets no come-back note: one study email a day', () => {
  const p = person(), q = person()
  const running = { user_id: p.id, user_email: p.email, period: '1_month', start_date: dayKey(MON - 5 * DAY, 0), email_reminders: true, completed_sessions: {} }
  const finished = { user_id: q.id, user_email: q.email, period: '1_month', start_date: dayKey(MON - 60 * DAY, 0), email_reminders: true, completed_sessions: {} }
  const got = due([p, q], [row(p, 3), row(q, 3)], { scheds: [running, finished] })
  assert.deepEqual(got.map(g => g.userId), [q.id], 'a finished plan sends no reminder, so the note can go')
})

test('there is a brake: at most `max` notes, the freshest pauses and the earliest stages first', () => {
  const people = Array.from({ length: 12 }, () => person())
  const rows = people.map((p, i) => row(p, i < 6 ? 3 : 7))        // six at 3 days idle, six at 7 days idle
  assert.equal(due(people, rows, { max: 5 }).length, 5)
  assert.ok(due(people, rows, { max: 5 }).every(h => h.stage === 1), 'the first-stage notes win')
  assert.equal(due(people, rows).length, 12)
  const same = due(people, rows).map(h => h.userId)
  assert.deepEqual(same, due(people, rows).map(h => h.userId), 'a stable order')
})

test('a result dated in the future (a phone with the wrong clock) is ignored', () => {
  const p = person({ createdAt: at(3) })
  const [hit] = due([p], [row(p, -3)])
  assert.equal(hit.variant, 'start')
})

test('each student appears once, however many results they have', () => {
  const p = person()
  const got = due([p], [row(p, 3), row(p, 3, { test_id: 'b' }), row(p, 4), row(p, 12)])
  assert.equal(got.length, 1)
})

// ── the weekly summary ───────────────────────────────────────────────────────

test('weekly summaries are for Mondays only, and cover the Monday-to-Sunday week that just ended', () => {
  const p = person()
  const rows = [row(p, 2)]   // Saturday 19 December
  assert.equal(weekly([p], rows, { now: MON }).length, 1)
  for (const d of [1, 2, 3, 4, 5, 6]) assert.equal(weekly([p], rows, { now: MON + d * DAY }).length, 0, `day +${d}`)
  const [hit] = weekly([p], rows)
  assert.deepEqual([hit.week.from, hit.week.to], ['2026-12-14', '2026-12-20'])
})

test('a student who did nothing last week gets no summary (they are in the come-back flow)', () => {
  const p = person()
  assert.equal(weekly([p], []).length, 0)
  assert.equal(weekly([p], [row(p, 9)]).length, 0, 'practice the week before does not count')
  assert.equal(weekly([p], [row(p, 0)]).length, 0, 'nor does practice today, which belongs to the new week')
  assert.equal(weekly([p], [row(p, 7)]).length, 1, 'Monday 14 December is the first day of last week')
})

test('summaries obey the same rules about who may be emailed, and one study email a day', () => {
  const ok = person(), off = person({ off: true }), unconfirmed = person({ confirmed: false }), coach = person({ email: 'coach@example.com' }), remind = person()
  const sched = { user_id: remind.id, user_email: remind.email, period: '1_month', start_date: dayKey(MON - 5 * DAY, 0), email_reminders: true, completed_sessions: {} }
  const people = [ok, off, unconfirmed, coach, remind]
  const got = weekly(people, people.map(p => row(p, 2)), { scheds: [sched], mentors: new Set(['coach@example.com']) })
  assert.deepEqual(got.map(g => g.userId), [ok.id])
})

test('weekStats counts days, lessons and tests, XP, streak and what was practised', () => {
  const p = person()
  const rows = [
    row(p, 1, { test_id: 'game:learn:f1-l1', score: 5, total: 5 }), row(p, 2, { test_id: 'game:learn:f1-l2' }), row(p, 2, { test_id: 'game:daily5:2026-12-19', score: 4, total: 5 }),
    row(p, 3, { skill: 'listening', test_id: 'L1' }), row(p, 4, { test_id: 'det:x:1', skill: 'speaking' }),
    row(p, 5, { test_id: 'M', is_mock: true, mock_test_id: 'm1', skill: 'reading' }),
    row(p, 5, { test_id: 'daily_challenge' }),          // device only: not counted at all
    row(p, 9, { test_id: 'older' }),                    // the week before
  ]
  const w = weekStats(rows, null, '2026-12-20')
  assert.deepEqual([w.from, w.to, w.daysActive, w.items], ['2026-12-14', '2026-12-20', 5, 6])
  assert.deepEqual(w.kinds, { learn: 2, daily5: 1, det: 1, mock: 1, listening: 1, reading: 0, writing: 0, speaking: 0, other: 0 })
  assert.equal(w.xp, weekXp(rows, '2026-12-20', 0), 'the same XP the app shows')
  assert.equal(w.lastXp, weekXp(rows, '2026-12-13', 0))
  assert.equal(w.streak, 5, 'Sunday back to Wednesday, five days in a row')
  const run = weekStats([1, 2, 3].map(d => row(p, d, { test_id: `s${d}` })), null, '2026-12-20')
  assert.equal(run.streak, 3, 'Friday, Saturday and Sunday, counted back from the last day of the week')
})

test('a retaken test counts once, the way XP does everywhere else', () => {
  const p = person()
  const w = weekStats([row(p, 3, { test_id: 'same' }), row(p, 2, { test_id: 'same' })], null, '2026-12-20')
  assert.equal(w.items, 1)
  assert.equal(w.daysActive, 2, 'but both days were days of practice')
})

test('the focus skill is only named for students who take ELLT practice tests and skipped one skill this week', () => {
  const p = person()
  const skills = ['listening', 'reading', 'writing', 'speaking']
  const tests = (list, d = 2) => list.map((skill, i) => row(p, d, { skill, test_id: `${skill}-${i}` }))
  assert.equal(weekStats(tests(['listening', 'reading', 'writing']), null, '2026-12-20').focus, 'speaking')
  assert.equal(weekStats(tests(skills), null, '2026-12-20').focus, null, 'all four were practised')
  assert.equal(weekStats(tests(['reading']), null, '2026-12-20').focus, null, 'one test is too little to say anything about skills')
  const learnOnly = [row(p, 2, { test_id: 'game:learn:f1-l1' }), row(p, 3, { test_id: 'game:learn:f1-l2' }), row(p, 4, { test_id: 'game:daily5:x' })]
  assert.equal(weekStats(learnOnly, null, '2026-12-20').focus, null, 'lessons and games are not skill tests')
  const earlier = [...tests(['listening', 'reading'], 9), ...tests(['writing'], 2)]
  assert.equal(weekStats(earlier, null, '2026-12-20').focus, 'listening', 'two earlier tests count towards "takes ELLT tests"')
})

test('summaries are capped and ordered by how much was practised', () => {
  const people = Array.from({ length: 6 }, () => person())
  const rows = people.flatMap((p, i) => Array.from({ length: i + 1 }, (_, k) => row(p, 1 + k, { test_id: `t${k}` })))
  const got = weekly(people, rows, { max: 3 })
  assert.deepEqual(got.map(g => g.week.daysActive), [6, 5, 4])
})

test('row kinds', () => {
  assert.equal(rowKind({ test_id: 'game:learn:a1-l1' }), 'learn')
  assert.equal(rowKind({ test_id: 'game:daily5:2026-12-01' }), 'daily5')
  assert.equal(rowKind({ test_id: 'game:other' }), 'other')
  assert.equal(rowKind({ test_id: 'det:x' }), 'det')
  assert.equal(rowKind({ skill: 'writing', test_id: 'W', is_mock: true }), 'mock')
  assert.equal(rowKind({ skill: 'writing', test_id: 'W' }), 'writing')
  assert.equal(rowKind({ skill: 'dancing', test_id: 'W' }), 'other')
  assert.equal(rowKind(null), 'other')
})

test('addresses are checked the same way the reminder job checks them', () => {
  for (const ok of ['a@b.co', 'first.last+tag@example.org']) assert.equal(validEmail(ok), true, ok)
  for (const bad of ['', 'a', 'a@b', 'a b@c.de', 'a@b.c,d@e.fg', '<a@b.cd>', null, undefined, 42, 'x'.repeat(250) + '@b.cd']) assert.equal(validEmail(bad), false, String(bad))
})

// ── one morning, all kinds ───────────────────────────────────────────────────

const morning = (people, rows = [], opts = {}) => {
  const { scheds = [], now = MON, mentors = new Set(), kinds, maxNudges, maxWeekly } = opts
  return lifecycleDue({ people, rowsBy: by(people, rows), schedBy: new Map(scheds.map(s => [s.user_id, s])), now, mentors, ...(kinds ? { kinds } : {}), ...(maxNudges ? { maxNudges } : {}), ...(maxWeekly ? { maxWeekly } : {}) })
}

test('a come-back note beats the weekly summary: on a Monday a student gets one study email, not two', () => {
  const paused = person(), steady = person()
  // paused: last practised on Friday (3 days before Monday) = last week, so a summary is due AND the 3-day note is due.
  const rows = [row(paused, 3), row(steady, 1), row(steady, 2)]
  const { nudges, weekly: week } = morning([paused, steady], rows)
  assert.deepEqual(nudges.map(n => n.userId), [paused.id])
  assert.deepEqual(week.map(w => w.userId), [steady.id])
})

test('the kinds that are switched off are not chosen', () => {
  const paused = person(), steady = person()
  const rows = [row(paused, 3), row(steady, 1)]
  const only = k => morning([paused, steady], rows, { kinds: new Set(k) })
  assert.deepEqual([only(['nudge']).nudges.length, only(['nudge']).weekly.length], [1, 0])
  assert.deepEqual([only(['weekly']).nudges.length, only(['weekly']).weekly.length], [0, 2], 'with come-back notes off, the paused student still gets their summary')
  assert.deepEqual([only(['welcome']).nudges.length, only(['welcome']).weekly.length], [0, 0], 'the welcome is sent on demand, not by the morning job')
  assert.deepEqual([only([]).nudges.length, only([]).weekly.length], [0, 0])
})

test('the weekly cap is applied after the come-back exclusion, so a cut-off never lets anyone in twice', () => {
  const people = Array.from({ length: 6 }, () => person())
  const rows = people.flatMap((p, i) => [row(p, 1 + (i % 2)), ...(i === 0 ? [row(p, 3)] : [])])
  const got = morning(people, rows, { maxWeekly: 3 })
  const all = [...got.nudges, ...got.weekly].map(x => x.userId)
  assert.equal(new Set(all).size, all.length)
  assert.ok(got.weekly.length <= 3)
})

test('on a day that is not a Monday only come-back notes can be due', () => {
  const p = person(), q = person()
  const got = morning([p, q], [row(p, 3), row(q, 1)], { now: MON + DAY })       // Tuesday: p has been idle for 4 days, q for 2
  assert.deepEqual([got.nudges.length, got.weekly.length], [0, 0])
  const sat = morning([p, q], [row(p, 2), row(q, 1)], { now: MON - 2 * DAY })   // Saturday
  assert.equal(sat.weekly.length, 0)
})
