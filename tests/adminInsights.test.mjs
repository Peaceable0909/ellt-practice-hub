import test from 'node:test'
import assert from 'node:assert/strict'
import {
  AUDIENCES, GROUPS, GROUP_SETS, WINDOW_DAYS, accountRow, audienceRows, buildActivity, buildOverview, describeRow, groupCampaigns, isGroup, kindOf,
  listUsers, mailable, statsByUser, timeAgo,
} from '../src/lib/adminInsights.js'

const NOW = Date.parse('2026-12-28T12:00:00Z')
const at = (daysAgo, hour = 10) => new Date(Date.parse('2026-12-28T00:00:00Z') - daysAgo * 86400000 + hour * 3600000).toISOString()
const staff = new Set(['coach@example.com'])

const user = (n, email, daysAgo, extra = {}) => ({
  id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, email, created_at: at(daysAgo), email_confirmed_at: at(daysAgo),
  user_metadata: { full_name: email.split('@')[0] }, app_metadata: {}, ...extra,
})
const COACH = user(1, 'coach@example.com', 100)
const AMINA = user(2, 'amina@example.com', 40, { app_metadata: { unlocks: { learn: { at: at(30), provider: 'stripe', ref: 'ch_1', amount: 15, currency: 'USD' } } } })
const KOFI = user(3, 'kofi@example.com', 12)
const NEWBIE = user(4, 'newbie@example.com', 6)
const FRESH = user(5, 'fresh@example.com', 0, { created_at: at(0, 1), last_sign_in_at: at(0, 1) })
const GHOST = user(6, 'ghost@example.com', 5, { email_confirmed_at: null })
const ROSA = user(7, 'rosa@example.com', 3, { app_metadata: { email_off: '2026-12-26' }, last_sign_in_at: at(1) })
const TUNDE = user(8, 'tunde@example.com', 70, { banned_until: '2099-01-01T00:00:00Z' })
const GIFTED = user(9, 'gifted@example.com', 20, { app_metadata: { unlocks: { learn: { at: at(5), provider: 'mentor', by: 'x' } } } })
const users = [COACH, AMINA, KOFI, NEWBIE, FRESH, GHOST, ROSA, TUNDE, GIFTED]

const row = (u, daysAgo, over = {}) => ({ user_id: u.id, skill: 'listening', test_id: `T-${Math.random()}`, test_title: 'A test', score: 8, total: 10, completed_at: at(daysAgo), ...over })
const rows = [
  row(AMINA, 0),
  row(AMINA, 1, { skill: 'reading', test_id: 'game:learn:u1:l2', test_title: 'Unit 1 lesson 2' }),
  row(AMINA, 2, { skill: 'reading', test_id: 'game:daily5:2026-12-26' }),
  row(AMINA, 3, { skill: 'reading', test_id: 'det:rc:s1' }),
  row(KOFI, 9, { skill: 'reading', score: 6 }),
  row(ROSA, 1, { skill: 'writing', score: null, total: null, band_score: 6 }),
  row(COACH, 0, { skill: 'speaking' }),                                    // staff practice is never counted
  row(AMINA, 0, { test_id: 'daily_challenge', skill: 'reading' }),         // never saved to the account: ignored
]
const schedules = [{ user_id: AMINA.id, email_reminders: true }, { user_id: KOFI.id, email_reminders: false }, { user_id: COACH.id, email_reminders: true }]

// ── kinds and words ──────────────────────────────────────────────────────────

test('every saved row is one kind: a Learn lesson, a game, DET practice, or the skill of a test', () => {
  assert.equal(kindOf({ test_id: 'game:learn:u1:l2', skill: 'reading' }), 'learn')
  assert.equal(kindOf({ test_id: 'game:daily5:x', skill: 'reading' }), 'game')
  assert.equal(kindOf({ test_id: 'det:rc:s1', skill: 'reading' }), 'det')
  assert.equal(kindOf({ test_id: 'T-1', skill: 'speaking' }), 'speaking')
  assert.equal(kindOf({ test_id: 'T-1', skill: 'nonsense' }), 'other')
  assert.equal(kindOf(null), 'other')
})

test('a row is described in plain words with its score', () => {
  assert.deepEqual(describeRow({ test_id: 'T', skill: 'writing', band_score: 6.5, test_title: 'Task 2' }), { kind: 'writing', what: 'a Writing test', title: 'Task 2', score: 'Band 6.5' })
  assert.equal(describeRow({ test_id: 'T', skill: 'reading', score: 7, total: 10 }).score, '7/10')
  assert.equal(describeRow({ test_id: 'T', skill: 'reading' }).score, '')
  assert.equal(describeRow({ test_id: 'game:learn:a', skill: 'reading' }).what, 'a Learn lesson')
  assert.ok(describeRow({ test_id: 'T', skill: 'reading', test_title: 'x'.repeat(500) }).title.length <= 70)
})

test('time ago reads like a person would say it', () => {
  assert.equal(timeAgo(NOW - 5000, NOW), 'just now')
  assert.equal(timeAgo(NOW - 5 * 60000, NOW), '5 min ago')
  assert.equal(timeAgo(NOW - 59 * 60000, NOW), '59 min ago')
  assert.equal(timeAgo(NOW - 3600000, NOW), '1 hour ago')
  assert.equal(timeAgo(NOW - 5 * 3600000, NOW), '5 hours ago')
  assert.equal(timeAgo(new Date(NOW - 86400000).toISOString(), NOW), '1 day ago')
  assert.equal(timeAgo(NOW - 12 * 86400000, NOW), '12 days ago')
  assert.equal(timeAgo(NOW - 65 * 86400000, NOW), '2 months ago')
  assert.equal(timeAgo(NOW - 800 * 86400000, NOW), '2 years ago')
  assert.equal(timeAgo('nonsense', NOW), '')
  assert.equal(timeAgo(NOW + 99999, NOW), 'just now', 'a clock a little ahead never says "in the future"')
})

// ── one account ──────────────────────────────────────────────────────────────

test('an account row says who someone is, whether they can be reached and what they did', () => {
  const stats = statsByUser(rows, 0)
  const a = accountRow(AMINA, { now: NOW, staff, stat: stats.get(AMINA.id) })
  assert.equal(a.name, 'amina')
  assert.equal(a.joinedDays, 40)
  assert.equal(a.attempts, 4, 'the daily challenge is never saved to the account, so it is not counted')
  assert.equal(a.daysSinceActive, 0)
  assert.equal(a.course, 'paid')
  assert.equal(a.confirmed, true)
  assert.equal(a.blocked, false)
  assert.equal(a.staff, false)
  assert.equal(accountRow(GIFTED, { now: NOW, staff }).course, 'gift')
  assert.equal(accountRow(TUNDE, { now: NOW, staff }).blocked, true)
  assert.equal(accountRow(ROSA, { now: NOW, staff }).emailOff, true)
  assert.equal(accountRow(GHOST, { now: NOW, staff }).confirmed, false)
  assert.equal(accountRow(COACH, { now: NOW, staff }).staff, true)
  const none = accountRow(KOFI, { now: NOW, staff })
  assert.deepEqual([none.practised, none.attempts, none.daysSinceActive, none.lastActiveAt], [false, 0, null, null])
})

test('an account with no name shows the start of its address, and odd metadata cannot break the row', () => {
  const r = accountRow({ id: 'x', email: 'someone@example.com', created_at: at(2), user_metadata: 'oops', app_metadata: [] }, { now: NOW })
  assert.equal(r.name, 'someone')
  assert.equal(r.joinedDays, 2)
  assert.equal(accountRow({ id: 'y' }, { now: NOW }).name, 'Unknown')
})

test('only a confirmed, working, unblocked, subscribed address can be mailed', () => {
  const r = u => accountRow(u, { now: NOW, staff })
  assert.equal(mailable(r(AMINA)), true)
  assert.equal(mailable(r(GHOST)), false)
  assert.equal(mailable(r(TUNDE)), false)
  assert.equal(mailable(r(ROSA)), false)
  assert.equal(mailable({ ...r(AMINA), email: 'not an address' }), false)
})

// ── the overview ─────────────────────────────────────────────────────────────

const overview = () => buildOverview({ users, rows, schedules, now: NOW, tz: 0, staff })

test('the overview counts people, newcomers, who practised and what they did, leaving staff out of every learner number', () => {
  const { kpi } = overview()
  assert.equal(kpi.accounts, 9)
  assert.equal(kpi.learners, 8)
  assert.equal(kpi.staff, 1)
  assert.deepEqual([kpi.confirmed, kpi.unconfirmed, kpi.blocked], [7, 1, 1])
  assert.deepEqual(kpi.new, { today: 1, week: 4, month: 6 })
  assert.deepEqual(kpi.active, { today: 1, week: 2, month: 3 })
  assert.deepEqual(kpi.attempts, { today: 1, week: 5, month: 6 })
  assert.deepEqual(kpi.ai, { week: 1, month: 1 })
  assert.equal(kpi.notStarted, 2)
  assert.equal(kpi.quiet, 2)
  assert.equal(kpi.activation, 33, 'of the 6 people who joined in the last 30 days, 2 have started')
  assert.deepEqual(kpi.course, { paid: 1, gift: 1 })
  assert.equal(kpi.emailOff, 1)
  assert.equal(kpi.withPlan, 2, 'a mentor\'s plan is not counted')
  assert.equal(kpi.remindersOn, 1)
})

test('the overview has one point for each of the last 30 days, ending today, and the points add up', () => {
  const o = overview()
  assert.equal(o.series.length, WINDOW_DAYS)
  assert.equal(o.series.at(-1).day, '2026-12-28')
  assert.equal(o.series[0].day, '2026-11-29')
  assert.equal(o.series.reduce((n, d) => n + d.signups, 0), o.kpi.new.month)
  assert.equal(o.series.reduce((n, d) => n + d.attempts, 0), o.kpi.attempts.month)
  assert.equal(o.series.at(-1).signups, 1)
  assert.equal(o.series.at(-1).active, 1)
})

test('the overview breaks practice down by kind and lists the newest people and the latest practice', () => {
  const o = overview()
  assert.deepEqual(o.kinds.map(k => [k.kind, k.attempts, k.users]), [['learn', 1, 1], ['game', 1, 1], ['listening', 1, 1], ['reading', 1, 1], ['writing', 1, 1], ['det', 1, 1]])
  assert.deepEqual(o.newest.map(p => p.name).slice(0, 4), ['fresh', 'rosa', 'ghost', 'newbie'], 'newest first, staff left out')
  assert.ok(o.newest.length <= 8)
  assert.equal(o.newest.find(p => p.name === 'rosa').practised, true)
  assert.equal(o.newest.find(p => p.name === 'newbie').practised, false)
  assert.equal(o.latest[0].name, 'amina')
  assert.ok(o.latest.every(l => l.name !== 'coach'))
  assert.ok(o.latest.every((l, i, a) => i === 0 || a[i - 1].at >= l.at), 'newest first')
  assert.equal(o.latest.find(l => l.kind === 'writing').score, 'Band 6')
})

test('"today" is the viewer\'s today: someone far east of UTC sees a later day', () => {
  const late = Date.parse('2026-12-28T23:30:00Z')
  const east = buildOverview({ users, rows, now: late, tz: 120, staff })     // 01:30 on the 29th
  assert.equal(east.series.at(-1).day, '2026-12-29')
  const west = buildOverview({ users, rows, now: late, tz: 0, staff })
  assert.equal(west.series.at(-1).day, '2026-12-28')
})

test('an empty site gives zeros, not errors', () => {
  const o = buildOverview({ users: [], rows: [], now: NOW, tz: 0 })
  assert.equal(o.kpi.accounts, 0)
  assert.equal(o.kpi.activation, null)
  assert.deepEqual(o.kinds, [])
  assert.deepEqual(o.newest, [])
  assert.equal(o.series.length, WINDOW_DAYS)
})

// ── the lists ────────────────────────────────────────────────────────────────

const everyone = () => {
  const stats = statsByUser(rows, 0)
  return users.map(u => accountRow(u, { now: NOW, staff, stat: stats.get(u.id) || null }))
}

test('the groups are what they say, and nobody on the staff list is in a learner group', () => {
  const list = everyone()
  const names = key => listUsers(list, { filter: key, per: 100 }).rows.map(r => r.name).sort()
  assert.deepEqual(names('new7'), ['fresh', 'ghost', 'newbie', 'rosa'])
  assert.deepEqual(names('new30'), ['fresh', 'ghost', 'gifted', 'kofi', 'newbie', 'rosa'])
  assert.deepEqual(names('active7'), ['amina', 'rosa'])
  assert.deepEqual(names('notstarted'), ['gifted', 'newbie'], 'a person who joined today has not had a chance to start, and an unconfirmed person cannot')
  assert.deepEqual(names('quiet'), ['kofi', 'tunde'])
  assert.deepEqual(names('unconfirmed'), ['ghost'])
  assert.deepEqual(names('course'), ['amina', 'gifted'])
  assert.deepEqual(names('blocked'), ['tunde'])
  assert.deepEqual(names('staff'), ['coach'])
  assert.equal(names('all').length, 9)
  assert.equal(names('nonsense').length, 9, 'an unknown group means everyone')
})

// A small world just for the groups that look at the exam date, the plan and what people practised.
const dayAt = n => new Date(Date.parse('2026-12-28T00:00:00Z') + n * 86400000).toISOString().slice(0, 10)
const withExam = (n, email, inDays, extra = {}) => user(n, email, 20, { user_metadata: { full_name: email.split('@')[0], exam: { type: 'IELTS', date: typeof inDays === 'string' ? inDays : dayAt(inDays) } }, ...extra })
const E0 = withExam(20, 'today@example.com', 0)
const E7 = withExam(21, 'week@example.com', 7)
const E8 = withExam(22, 'eight@example.com', 8)
const E30 = withExam(23, 'month@example.com', 30)
const E31 = withExam(24, 'later@example.com', 31)
const PAST3 = withExam(25, 'past3@example.com', -3)
const PAST31 = withExam(26, 'past31@example.com', -31)
const SILLY = withExam(27, 'silly@example.com', 'soon')                                       // not a date: the same as no date
const NOEXAM = user(28, 'noexam@example.com', 20)
const UNCONF = user(29, 'unconf@example.com', 20, { email_confirmed_at: null })
const COACHEX = { ...withExam(30, 'coach@example.com', 3) }                                  // staff are in no learner group
const examWorld = [E0, E7, E8, E30, E31, PAST3, PAST31, SILLY, NOEXAM, UNCONF, COACHEX]

test('the exam groups use the date a person typed in, count whole days, and leave out staff, bad dates and unconfirmed people', () => {
  const list = examWorld.map(u => accountRow(u, { now: NOW, staff }))
  const names = key => listUsers(list, { filter: key, per: 100 }).rows.map(r => r.name).sort()
  assert.deepEqual(names('exam7'), ['today', 'week'], 'today and exactly seven days ahead are both "in 7 days"')
  assert.deepEqual(names('exam30'), ['eight', 'month', 'today', 'week'], 'the 30-day group holds the 7-day group too')
  assert.deepEqual(names('examdone'), ['past3'], 'an exam that was a month ago is no longer "just passed"')
  assert.deepEqual(names('noexam'), ['noexam', 'silly'], 'only people who have no usable date, and who confirmed their address: a date that is far away or long past is still a date')
  assert.equal(accountRow(E7, { now: NOW, staff }).examDays, 7)
  assert.equal(accountRow(PAST3, { now: NOW, staff }).examDays, -3)
  assert.equal(accountRow(SILLY, { now: NOW, staff }).examDate, null)
  assert.equal(accountRow(NOEXAM, { now: NOW, staff }).examDays, null)
  assert.ok(!names('exam30').includes('coach'), 'a staff account with an exam date is in no exam group')
  assert.equal(listUsers(list, { filter: 'exam7' }).counts.exam7, 2, 'the Overview\'s "Exam this week" tile and this list agree')
})

test('"exam in 30 days" is by the viewer\'s own day', () => {
  const exam = accountRow(E8, { now: Date.parse('2026-12-28T23:30:00Z'), tz: 120, staff })       // already the 29th for them: 7 days to go
  assert.equal(exam.examDays, 7)
})

test('the plan groups need the plans to have been read: unknown is neither with a plan nor without one', () => {
  const some = u => accountRow(u, { now: NOW, staff, hasPlan: true })
  const none = u => accountRow(u, { now: NOW, staff, hasPlan: false })
  const unknown = u => accountRow(u, { now: NOW, staff })
  const list = [some(KOFI), none(NEWBIE), none(GHOST), unknown(FRESH), some(COACH)]
  const names = key => listUsers(list, { filter: key, per: 100 }).rows.map(r => r.name).sort()
  assert.deepEqual(names('hasplan'), ['kofi'], 'staff are left out')
  assert.deepEqual(names('noplan'), ['newbie'], 'an unconfirmed person is left out, and so is someone whose plan could not be read')
  assert.equal(unknown(FRESH).hasPlan, null)
})

test('the practice groups count Learn lessons, writing and speaking, and the days someone practised', () => {
  const day = (u, n, over = {}) => row(u, n, over)
  const w = [
    day(KOFI, 0, { test_id: 'game:learn:u1:l1' }), day(KOFI, 1, { test_id: 'game:learn:u1:l2' }),
    day(NEWBIE, 0, { skill: 'writing' }), day(NEWBIE, 2, { skill: 'speaking' }),
    ...[0, 1, 2, 3, 4].map(n => day(AMINA, n)),                                               // five different days
    ...[0, 0, 0, 0, 0, 0].map(() => day(FRESH, 0)),                                            // many tries, one day
  ]
  const stats = statsByUser(w, 0)
  const list = users.map(u => accountRow(u, { now: NOW, staff, stat: stats.get(u.id) || null }))
  const names = key => listUsers(list, { filter: key, per: 100 }).rows.map(r => r.name).sort()
  assert.deepEqual(names('learn'), ['kofi'])
  assert.deepEqual(names('ai'), ['newbie'])
  assert.deepEqual(names('regulars'), ['amina'], 'five days count, six tries on one day do not')
  assert.equal(stats.get(KOFI.id).learn, 2)
  assert.equal(stats.get(NEWBIE.id).ai, 2)
})

test('every group on the list belongs to one of the named kinds, and every audience is a group', () => {
  const sets = new Set(GROUP_SETS.map(g => g.key))
  for (const g of GROUPS) assert.ok(sets.has(g.set), `${g.key} has no kind`)
  for (const a of AUDIENCES) { assert.ok(sets.has(a.set), `${a.key} has no kind`); assert.ok(isGroup(a.key), `${a.key} is not a group`) }
  assert.equal(new Set(GROUPS.map(g => g.key)).size, GROUPS.length, 'no key is used twice')
  assert.ok(AUDIENCES.every(a => a.hint.length > 20), 'each audience says in a sentence who it is')
})

test('searching matches a name, an address or the start of an id, and the group sizes come with the page', () => {
  const list = everyone()
  assert.deepEqual(listUsers(list, { q: 'KOFI' }).rows.map(r => r.name), ['kofi'])
  assert.deepEqual(listUsers(list, { q: 'example.com' }).total, 9)
  assert.deepEqual(listUsers(list, { q: AMINA.id.toUpperCase() }).rows.map(r => r.name), ['amina'], 'an id pasted from a link finds the person')
  assert.equal(listUsers(list, { q: 'nobody-like-this' }).total, 0)
  const page = listUsers(list, { filter: 'new7' })
  assert.equal(page.counts.all, 9)
  assert.equal(page.counts.new7, 4)
  assert.equal(page.counts.staff, 1)
  assert.equal(page.counts.emailoff, 1, 'the "Emails off" tile on the Overview opens a list with the same number in it')
  assert.deepEqual(listUsers(list, { filter: 'emailoff' }).rows.map(r => r.name), ['rosa'])
})

test('lists are sorted and cut into pages that never run past the end', () => {
  const list = everyone()
  assert.deepEqual(listUsers(list, { sort: 'joined', per: 5 }).rows.map(r => r.name), ['fresh', 'rosa', 'ghost', 'newbie', 'kofi'])
  assert.deepEqual(listUsers(list, { sort: 'name', per: 5 }).rows.map(r => r.name), ['amina', 'coach', 'fresh', 'ghost', 'gifted'])
  const byActive = listUsers(list, { sort: 'active', per: 5 }).rows
  assert.ok(byActive.slice(0, 4).every(r => r.lastActiveAt), 'people who practised come first')
  assert.ok(byActive.every((r, i, a) => i === 0 || !r.lastActiveAt || Date.parse(a[i - 1].lastActiveAt) >= Date.parse(r.lastActiveAt)), 'most recent first')
  const p2 = listUsers(list, { sort: 'name', per: 5, page: 2 })
  assert.equal(p2.page, 2)
  assert.equal(p2.pages, 2)
  assert.equal(p2.rows.length, 4)
  assert.equal(listUsers(list, { per: 5, page: 99 }).page, 2, 'a page past the end is the last page')
  assert.equal(listUsers(list, { per: 5, page: -4 }).page, 1)
  assert.equal(listUsers(list, { per: 5000 }).rows.length, 9, 'a page is at most 100 people')
  assert.equal(listUsers([], {}).pages, 1)
})

test('an audience is a group of people who can be written to, and the unreachable are told apart from the reachable', () => {
  const list = everyone()
  const count = key => audienceRows(list, key).filter(mailable).length
  assert.deepEqual(AUDIENCES.map(a => [a.key, audienceRows(list, a.key).length, count(a.key)]), [
    ['all', 9, 6], ['new7', 4, 2], ['notstarted', 2, 2], ['active7', 2, 1], ['quiet', 2, 1],
    ['regulars', 0, 0], ['learn', 1, 1], ['ai', 1, 0], ['exam7', 0, 0], ['exam30', 0, 0], ['examdone', 0, 0], ['noexam', 7, 5],
    ['hasplan', 0, 0], ['noplan', 0, 0], ['course', 2, 2],
  ])
  assert.deepEqual(audienceRows(list, 'staff'), [], 'only the listed audiences can be aimed at')
  assert.deepEqual(audienceRows(list, 'blocked'), [])
  assert.ok(GROUPS.length > AUDIENCES.length)
})

// ── the feed ─────────────────────────────────────────────────────────────────

test('the feed mixes joining, signing in and practising, newest first, without staff', () => {
  const feed = buildActivity({ users, rows, staff, now: NOW })
  assert.ok(feed.events.every((ev, i, a) => i === 0 || a[i - 1].at >= ev.at))
  assert.ok(feed.events.every(ev => ev.name !== 'coach'))
  assert.equal(feed.events.filter(ev => ev.type === 'signup').length, 8)
  assert.deepEqual(feed.events.filter(ev => ev.type === 'signin').map(ev => ev.name), ['rosa'], 'a sign-in right after joining is not news; a later one is')
  const practice = feed.events.filter(ev => ev.type === 'practice')
  assert.equal(practice.length, 6)
  assert.ok(practice.every(ev => ev.what && 'score' in ev))
  assert.equal(feed.next, null)
  const withStaff = buildActivity({ users, rows, staff, includeStaff: true, now: NOW })
  assert.ok(withStaff.events.some(ev => ev.name === 'coach'))
})

test('the feed pages back in time with "before" and says when there is more', () => {
  const first = buildActivity({ users, rows, staff, limit: 5, now: NOW })
  assert.equal(first.events.length, 5)
  assert.equal(first.next, first.events[4].at)
  const second = buildActivity({ users, rows, staff, limit: 5, before: first.next, now: NOW })
  assert.ok(second.events.every(ev => ev.at < first.next))
  const seen = new Set(first.events.map(ev => `${ev.type}${ev.userId}${ev.at}`))
  assert.ok(second.events.every(ev => !seen.has(`${ev.type}${ev.userId}${ev.at}`)), 'no event shows twice')
})

// ── the email history ────────────────────────────────────────────────────────

test('sending batches of one email become one line per campaign, newest first', () => {
  const log = [
    { at: '2026-12-27T10:00:00Z', admin: 'a@x.com', kind: 'email', detail: { campaign: 'c1', subject: 'Hello', audience: 'all', sent: 25, failed: 1, skipped: 2 } },
    { at: '2026-12-27T10:01:00Z', admin: 'a@x.com', kind: 'email', detail: { campaign: 'c1', subject: 'Hello', audience: 'all', sent: 10, failed: 0, skipped: 0 } },
    { at: '2026-12-28T09:00:00Z', admin: 'a@x.com', kind: 'email', detail: { campaign: 'c2', subject: 'News', audience: 'new7', sent: 3, failed: 0, skipped: 0 } },
    { at: '2026-12-28T09:30:00Z', admin: 'a@x.com', kind: 'block', detail: {} },
    { at: '2026-12-28T09:40:00Z', admin: 'a@x.com', kind: 'email', detail: 'not an object' },
  ]
  const out = groupCampaigns(log)
  assert.deepEqual(out.map(c => [c.campaign, c.sent, c.failed, c.skipped]), [['c2', 3, 0, 0], ['c1', 35, 1, 2]])
  assert.equal(out[1].firstAt, '2026-12-27T10:00:00Z')
  assert.equal(out[1].lastAt, '2026-12-27T10:01:00Z')
})
