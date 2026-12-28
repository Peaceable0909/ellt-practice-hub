// The weekly league's rules (src/lib/league.js): weeks, weekly XP, boards, the end of the week, and nicknames.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { LEAGUE_SQL } from '../src/lib/leagueSql.js'
import {
  LEAGUE, NAME_WORDS, REPORT_REASONS, REPORT_REASON_IDS, TIERS, WEEK_MS,
  blockedName, boardView, byRank, chunkEven, cleanNickname, demoteCount, nameKey, openTiers, ordinal, pickGroup, promoteCount, rankBoard,
  recapLine, settleWeek, shiftWeek, shuffled, suggestName, tierId, tierOf, timeLeftText, weekEnd, weekKey, weekStart, weeklyXp,
} from '../src/lib/league.js'

// ── weeks ─────────────────────────────────────────────────────────────────────────────────────────────────────────

test('a week runs from Monday 00:00 UTC to Sunday 23:59 UTC and is named by its Monday', () => {
  assert.equal(weekKey('2026-12-28T00:00:00Z'), '2026-12-28')       // a Monday, the very first moment
  assert.equal(weekKey('2026-12-28T10:30:00Z'), '2026-12-28')
  assert.equal(weekKey('2027-01-03T23:59:59Z'), '2026-12-28')       // the Sunday that closes it
  assert.equal(weekKey('2027-01-04T00:00:00Z'), '2027-01-04')       // and the next week begins at once
  assert.equal(weekKey('2026-12-27T23:59:59Z'), '2026-12-21')
  assert.equal(weekKey(Date.parse('2026-02-01T12:00:00Z')), '2026-01-26')   // a Sunday, across a month end
  assert.equal(weekKey(new Date('2028-03-01T00:00:00Z')), '2028-02-28')     // a leap year
  assert.equal(weekKey('not a time'), '')
  assert.equal(weekKey(NaN), '')
})

test('the start, the end and the neighbours of a week agree with each other', () => {
  const key = '2026-12-28'
  assert.equal(weekEnd(key) - weekStart(key), WEEK_MS)
  assert.equal(weekKey(weekEnd(key)), '2027-01-04')
  assert.equal(weekKey(weekEnd(key) - 1), key)
  assert.equal(shiftWeek(key, -1), '2026-12-21')
  assert.equal(shiftWeek(key, 1), '2027-01-04')
  assert.equal(shiftWeek(key, 0), key)
  assert.equal(shiftWeek(shiftWeek(key, 5), -5), key)
})

test('time left reads like a person would say it', () => {
  assert.equal(timeLeftText(2 * 86400000 + 4 * 3600000 + 5 * 60000), '2 days 4 hours')
  assert.equal(timeLeftText(86400000), '1 day')
  assert.equal(timeLeftText(5 * 3600000 + 10 * 60000), '5 hours 10 minutes')
  assert.equal(timeLeftText(3600000), '1 hour')
  assert.equal(timeLeftText(20 * 60000), '20 minutes')
  assert.equal(timeLeftText(30000), 'Ending now')
  assert.equal(timeLeftText(-5), 'Ending now')
  assert.equal(timeLeftText(NaN), 'Ending now')
})

test('ordinal numbers: 1st 2nd 3rd 4th, and the teens', () => {
  assert.deepEqual([1, 2, 3, 4, 10, 11, 12, 13, 21, 22, 23, 101, 111, 112].map(ordinal), ['1st', '2nd', '3rd', '4th', '10th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th', '112th'])
  assert.equal(ordinal('x'), '0th')
})

// ── weekly XP ─────────────────────────────────────────────────────────────────────────────────────────────────────

const row = (completed_at, extra = {}) => ({ skill: 'reading', test_id: `t-${completed_at}`, score: 5, total: 5, is_mock: false, completed_at, ...extra })

test('weekly XP counts only that week, with the level card\'s own rules', () => {
  const rows = [
    row('2026-12-27T23:59:59Z'),                 // the Sunday before: not this week
    row('2026-12-28T00:00:00Z'),                 // Monday 00:00: this week (10 for finishing + 2 x 5 right = 20)
    row('2027-01-03T23:59:59Z'),                 // the Sunday that closes the week: counts (20)
    row('2027-01-04T00:00:00Z'),                 // the next week: not this week
  ]
  assert.equal(weeklyXp(rows, '2026-12-28'), 40)
  assert.equal(weeklyXp(rows, '2027-01-04'), 20)
  assert.equal(weeklyXp(rows, '2026-12-21'), 20)
})

test('doing the same test again in the week does not add up, but a new week counts it again', () => {
  const again = [
    row('2026-12-29T09:00:00Z', { test_id: 'same', score: 3, total: 5 }),
    row('2026-12-30T09:00:00Z', { test_id: 'same', score: 5, total: 5 }),
  ]
  assert.equal(weeklyXp(again, '2026-12-28'), 20, 'only the latest attempt, like the level card')
  const nextWeek = [...again, row('2027-01-05T09:00:00Z', { test_id: 'same', score: 5, total: 5 })]
  assert.equal(weeklyXp(nextWeek, '2027-01-04'), 20)
})

test('one day can add at most the daily cap, so a made-up row cannot win the board', () => {
  const huge = n => row(`2026-12-29T0${n}:00:00Z`, { test_id: `big-${n}`, score: 200, total: 0 })   // 300 XP each, the most one row can give
  assert.equal(weeklyXp([huge(1), huge(2), huge(3)], '2026-12-28'), 900)
  assert.equal(weeklyXp([huge(1), huge(2), huge(3), huge(4)], '2026-12-28'), LEAGUE.dailyCap)
  const twoDays = [huge(1), huge(2), huge(3), huge(4), { ...huge(5), completed_at: '2026-12-30T05:00:00Z' }]
  assert.equal(weeklyXp(twoDays, '2026-12-28'), LEAGUE.dailyCap + 300)
})

test('practice that only lives in the browser, broken rows and nonsense input earn nothing', () => {
  const rows = [
    row('2026-12-29T09:00:00Z', { test_id: 'daily_challenge' }),
    row('2026-12-29T09:00:00Z', { test_id: 'vocab_daily' }),
    row('soon'), null, undefined, {}, { completed_at: 5 },
  ]
  assert.equal(weeklyXp(rows, '2026-12-28'), 0)
  assert.equal(weeklyXp(null, '2026-12-28'), 0)
  assert.equal(weeklyXp([row('2026-12-29T09:00:00Z')], 'nonsense'), 0)
})

// ── leagues and how many move ────────────────────────────────────────────────────────────────────────────────────

test('a new league opens for every 15 students, up to seven', () => {
  assert.deepEqual([0, 1, 14, 15, 29, 30, 44, 45, 89, 90, 104, 105, 500].map(openTiers), [1, 1, 1, 1, 1, 2, 2, 3, 5, 6, 6, 7, 7])
  assert.equal(TIERS.length, 7)
  assert.deepEqual(TIERS.map(t => t.id), [1, 2, 3, 4, 5, 6, 7])
  assert.equal(new Set(TIERS.map(t => t.name)).size, 7)
  assert.equal(tierOf(1).name, 'Bronze')
  assert.equal(tierOf(99).name, 'Diamond', 'a league that does not exist is the highest one')
  assert.equal(tierOf(0).name, 'Bronze')
  assert.equal(tierId('x'), 1)
})

test('about a third move up and a sixth move down, never more than 10 and 5', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 6, 7, 9, 12, 30, 45].map(promoteCount), [0, 1, 1, 1, 2, 2, 3, 3, 4, 10, 10])
  assert.deepEqual([0, 3, 5, 6, 11, 12, 29, 30, 31, 60].map(demoteCount), [0, 0, 0, 1, 1, 2, 4, 5, 5, 5])
})

// ── boards ────────────────────────────────────────────────────────────────────────────────────────────────────────

const member = (id, xp, extra = {}) => ({ user_id: `u-${id}`, pid: `p${String(id).padStart(3, '0')}`, tier: 1, grp: 1, week_xp: xp, xp_at: '2026-12-29T10:00:00Z', idle: 0, hidden: false, ...extra })

test('a board is ordered by XP, then by who got there first, then by a fixed tie-break', () => {
  const rows = [
    member(1, 100, { xp_at: '2026-12-30T10:00:00Z' }),
    member(2, 250),
    member(3, 100, { xp_at: '2026-12-29T09:00:00Z' }),
    member(4, 100, { xp_at: '2026-12-29T09:00:00Z' }),
    member(5, 0),
  ]
  assert.deepEqual(rankBoard(rows, { tier: 1, open: 1 }).map(r => r.member.user_id), ['u-2', 'u-3', 'u-4', 'u-1', 'u-5'])
  assert.deepEqual([...rows].reverse().sort(byRank).map(m => m.user_id), ['u-2', 'u-3', 'u-4', 'u-1', 'u-5'], 'the same order whatever order the rows arrive in')
})

test('on a full board the top ten earn a move up and the bottom five a move down', () => {
  const rows = Array.from({ length: 30 }, (_, i) => member(i + 1, 300 - i * 5))   // 300 down to 155
  const out = rankBoard(rows, { tier: 2, open: 3 })
  assert.equal(out.length, 30)
  assert.deepEqual(out.map(r => r.rank), Array.from({ length: 30 }, (_, i) => i + 1))
  assert.equal(out.filter(r => r.move === 'up').length, 10)
  assert.equal(out.filter(r => r.move === 'down').length, 5)
  assert.ok(out.slice(0, 10).every(r => r.move === 'up'))
  assert.ok(out.slice(25).every(r => r.move === 'down'))
  assert.ok(out.slice(10, 25).every(r => r.move === 'stay'))
  assert.ok(out.every(r => r.of === 30))
})

test('nobody moves down from the first league or up from the top one', () => {
  const rows = Array.from({ length: 30 }, (_, i) => member(i + 1, 300 - i * 5))
  assert.equal(rankBoard(rows, { tier: 1, open: 3 }).filter(r => r.move === 'down').length, 0)
  assert.equal(rankBoard(rows, { tier: 3, open: 3 }).filter(r => r.move === 'up').length, 0)
  assert.equal(rankBoard(rows, { tier: 1, open: 1 }).filter(r => r.move !== 'stay').length, 0, 'with one league open the ranking still counts but nobody changes league')
})

test('moving up needs a real week of practice: the minimum XP', () => {
  const rows = [member(1, LEAGUE.minToMove - 1), member(2, LEAGUE.minToMove), member(3, 10)]
  const out = rankBoard(rows, { tier: 1, open: 2 })
  assert.deepEqual(out.map(r => r.move), ['up', 'stay', 'stay'], 'only one of three can move up (a third of a board of three)')
  const short = rankBoard([member(1, 20), member(2, 10), member(3, 5)], { tier: 1, open: 2 })
  assert.equal(short[0].move, 'stay')
  assert.equal(short[0].need, LEAGUE.minToMove - 20, 'the screen can say how much is missing')
  assert.equal(short[1].need, 0)
})

test('a week with no XP at all moves a student down (when the board has at least three people), but never from the first league', () => {
  const rows = [member(1, 400), member(2, 120), member(3, 0)]
  assert.equal(rankBoard(rows, { tier: 2, open: 3 })[2].move, 'down')
  assert.equal(rankBoard(rows, { tier: 1, open: 3 })[2].move, 'stay')
  assert.equal(rankBoard([member(1, 400), member(2, 0)], { tier: 2, open: 3 })[1].move, 'stay', 'two people: one quiet week is not a drop')
})

// ── groups ────────────────────────────────────────────────────────────────────────────────────────────────────────

test('boards are split as evenly as possible', () => {
  const sizes = n => chunkEven(Array.from({ length: n }, (_, i) => i)).map(g => g.length)
  assert.deepEqual(sizes(0), [])
  assert.deepEqual(sizes(1), [1])
  assert.deepEqual(sizes(30), [30])
  assert.deepEqual(sizes(31), [16, 15])
  assert.deepEqual(sizes(61), [21, 20, 20])
  assert.deepEqual(sizes(90), [30, 30, 30])
  assert.deepEqual(chunkEven([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]].length === 3 ? [[1, 2], [3, 4], [5]] : [])
  assert.deepEqual(chunkEven(null), [])
})

test('the shuffle is a fixed mix: the same people and week give the same boards, whatever the input order', () => {
  const people = Array.from({ length: 20 }, (_, i) => `u-${i}`)
  const a = shuffled(people, '2026-12-28:1')
  assert.deepEqual(a, shuffled([...people].reverse(), '2026-12-28:1'))
  assert.deepEqual([...a].sort(), [...people].sort(), 'nobody is lost or doubled')
  assert.notDeepEqual(a, shuffled(people, '2027-01-04:1'), 'a different week mixes differently')
  assert.notDeepEqual(a, people)
})

test('a new student joins the fullest board that still has room', () => {
  assert.equal(pickGroup([]), 1)
  assert.equal(pickGroup([null, null]), 1, 'people who are resting are on no board')
  assert.equal(pickGroup([1, 1, 2]), 1)
  assert.equal(pickGroup([1, 2, 2]), 2)
  assert.equal(pickGroup([1, 2]), 1, 'a tie goes to the lower number')
  assert.equal(pickGroup([...Array(30).fill(1), 2]), 2, 'a full board is skipped')
  assert.equal(pickGroup([...Array(30).fill(1), ...Array(30).fill(2)]), 3, 'when every board is full, a new one starts')
  assert.equal(pickGroup([...Array(3).fill(1), ...Array(3).fill(2)], 3), 3)
})

// ── the end of the week ───────────────────────────────────────────────────────────────────────────────────────────

const settle = (members, extra = {}) => settleWeek(members, { week: '2027-01-04', closing: '2026-12-28', open: 1, ...extra })
const byUser = res => Object.fromEntries(res.moves.map(m => [m.user_id, m]))

test('the first weeks: with one league open nobody changes league, but everyone is ranked and told', () => {
  const members = Array.from({ length: 12 }, (_, i) => member(i + 1, 400 - i * 30))
  const res = settle(members)
  assert.equal(res.moves.length, 12)
  assert.equal(res.open, 1)
  const by = byUser(res)
  assert.ok(Object.values(by).every(m => m.tier === 1 && m.grp === 1 && m.idle === 0))
  assert.deepEqual(by['u-1'].last_week, { week: '2026-12-28', rank: 1, of: 12, xp: 400, from: 1, to: 1, move: 'stay' })
  assert.equal(by['u-12'].last_week.rank, 12)
  assert.deepEqual(res.summary, { people: 12, playing: 12, resting: 0, up: 0, down: 0, boards: 1 })
})

test('when a second league is open the top of the board moves up to it', () => {
  const members = Array.from({ length: 30 }, (_, i) => member(i + 1, 500 - i * 10))
  const res = settle(members, { open: 2 })
  const by = byUser(res)
  const up = Object.values(by).filter(m => m.tier === 2)
  assert.equal(up.length, 10, 'the top ten of thirty')
  assert.ok(up.every(m => ['u-1', 'u-2', 'u-3', 'u-4', 'u-5', 'u-6', 'u-7', 'u-8', 'u-9', 'u-10'].includes(m.user_id)))
  assert.equal(by['u-1'].last_week.move, 'up')
  assert.equal(by['u-1'].last_week.to, 2)
  assert.equal(by['u-11'].tier, 1)
  assert.equal(res.open, 2, 'thirty students keep two leagues open')
  assert.deepEqual(new Set(up.map(m => m.grp)), new Set([1]), 'ten people make one board')
})

test('the people who move down go to the league below, and everyone with no XP goes with them', () => {
  // 30 people in league 2: 22 who practised (600 down to 180) and 8 who did nothing
  const members = [
    ...Array.from({ length: 22 }, (_, i) => member(i + 1, 600 - i * 20, { tier: 2 })),
    ...Array.from({ length: 8 }, (_, i) => member(23 + i, 0, { tier: 2 })),
  ]
  const res = settle(members, { open: 3 })
  const by = byUser(res)
  const down = Object.values(by).filter(m => m.tier === 1).map(m => m.user_id).sort()
  assert.equal(down.length, 8, 'the bottom five, and the three more who earned nothing at all')
  assert.deepEqual(down, Array.from({ length: 8 }, (_, i) => `u-${23 + i}`).sort())
  assert.ok(down.every(id => by[id].last_week.move === 'down' && by[id].last_week.from === 2 && by[id].last_week.to === 1))
  assert.equal(by['u-1'].last_week.move, 'up')
  assert.equal(by['u-1'].tier, 2, 'only two leagues stay open for this many students, so the winner stays in the top one')
  assert.equal(res.open, openTiers(res.summary.playing))
})

test('a league can grow: with enough students the winners really do move up a league', () => {
  const members = Array.from({ length: 45 }, (_, i) => member(i + 1, 500 - i * 8, { grp: 1 + (i % 2) }))   // two boards of 23 and 22, all in Bronze
  const res = settle(members, { open: 3 })
  assert.equal(res.open, 3)
  const by = byUser(res)
  const silver = Object.values(by).filter(m => m.tier === 2)
  assert.ok(silver.length >= 14 && silver.length <= 16, `a third of each board moves up (got ${silver.length})`)
  assert.ok(silver.every(m => m.last_week.move === 'up'))
})

test('nobody is lost, doubled or left on a board that is too big', () => {
  const members = Array.from({ length: 95 }, (_, i) => member(i + 1, (i * 37) % 400, { tier: 1 + (i % 3), grp: 1 + (i % 4) }))
  const res = settle(members, { open: 4 })
  assert.equal(res.moves.length, 95)
  assert.equal(new Set(res.moves.map(m => m.user_id)).size, 95)
  const sizes = {}
  for (const m of res.moves) if (m.grp) sizes[`${m.tier}:${m.grp}`] = (sizes[`${m.tier}:${m.grp}`] || 0) + 1
  assert.ok(Object.values(sizes).every(n => n <= LEAGUE.groupSize))
  for (const m of res.moves) assert.ok(m.tier >= 1 && m.tier <= res.open)
  assert.equal(res.open, openTiers(res.summary.playing))
})

test('a league with 31 students on one board becomes two even boards', () => {
  const members = Array.from({ length: 31 }, (_, i) => member(i + 1, 100 + i))
  const res = settle(members)
  const sizes = {}
  for (const m of res.moves) sizes[m.grp] = (sizes[m.grp] || 0) + 1
  assert.deepEqual(sizes, { 1: 16, 2: 15 })
})

test('someone with no XP for two weeks in a row is left off the boards until they practise again', () => {
  const members = [member(1, 300), member(2, 200), member(3, 0, { idle: 0 }), member(4, 0, { idle: 1 }), member(5, 0, { idle: 5 })]
  const res = settle(members)
  const by = byUser(res)
  assert.equal(by['u-3'].idle, 1)
  assert.equal(by['u-3'].grp, 1, 'one quiet week keeps your place')
  assert.equal(by['u-4'].idle, 2)
  assert.equal(by['u-4'].grp, null, 'the second quiet week sets you aside')
  assert.equal(by['u-5'].grp, null)
  assert.equal(by['u-1'].idle, 0)
  assert.equal(res.summary.resting, 2)
  assert.equal(res.summary.playing, 3)
  const back = settle([member(4, 80, { idle: 7, grp: null })])
  assert.equal(back.moves[0].idle, 0)
  assert.equal(back.moves[0].grp, 1, 'XP in the week puts someone back on a board')
})

test('the number of open leagues follows the people who are playing, and nobody stays above it', () => {
  const members = [member(1, 300, { tier: 4 }), member(2, 200, { tier: 3 }), member(3, 100, { tier: 1 })]
  const res = settle(members, { open: 5 })
  assert.equal(res.open, 1)
  assert.ok(res.moves.every(m => m.tier === 1))
})

test('people who were removed are left out, and the result does not depend on the order of the list', () => {
  const members = [member(1, 300), member(2, 200), member(3, 100, { hidden: true })]
  const a = settle(members)
  const b = settle([...members].reverse())
  assert.equal(a.moves.length, 2)
  assert.deepEqual(a.moves.map(m => m.user_id).sort(), ['u-1', 'u-2'])
  assert.deepEqual([...a.moves].sort((x, y) => x.user_id.localeCompare(y.user_id)), [...b.moves].sort((x, y) => x.user_id.localeCompare(y.user_id)))
  assert.deepEqual(settle([]).moves, [])
  assert.deepEqual(settleWeek(null, { week: '2027-01-04' }).moves, [])
})

test('what last week did is said in one sentence', () => {
  assert.equal(recapLine({ week: '2026-12-28', rank: 3, of: 24, xp: 300, from: 1, to: 2, move: 'up' }), 'Last week you finished 3rd of 24 and moved up to Silver.')
  assert.equal(recapLine({ rank: 20, of: 24, xp: 0, from: 3, to: 2, move: 'down' }), 'Last week you finished 20th of 24 and moved down to Silver.')
  assert.equal(recapLine({ rank: 1, of: 8, xp: 90, from: 1, to: 1, move: 'stay' }), 'Last week you finished 1st of 8 in Bronze.')
  assert.equal(recapLine(null), '')
  assert.equal(recapLine({}), '')
})

// ── nicknames ─────────────────────────────────────────────────────────────────────────────────────────────────────

const ok = name => cleanNickname(name).ok
const why = name => cleanNickname(name).reason

test('a good nickname is accepted and tidied', () => {
  assert.deepEqual(cleanNickname('  Amina   K '), { ok: true, name: 'Amina K', key: 'aminak' })
  assert.equal(cleanNickname('Brave Husky 42').name, 'Brave Husky 42')
  assert.ok(ok('Zoë Ng') && ok('Ọlá Sàn') && ok('Tunde_99') && ok('Mary-Jane') && ok('Ann'))
  assert.equal(cleanNickname('ＡＢＣ').name, 'ABC', 'wide letters are turned into ordinary ones')
})

test('a nickname has to be the right size and made of ordinary characters', () => {
  assert.equal(why('ab'), 'short')
  assert.equal(why(''), 'short')
  assert.equal(why(null), 'short')
  assert.equal(why(42), 'short')
  assert.equal(why('x'.repeat(17)), 'long')
  assert.ok(ok('abcdefghijklmnop'), 'sixteen characters is the most')
  assert.equal(why('Ada!'), 'chars')
  assert.equal(why('Ada@home'), 'chars')
  assert.equal(why('Ada.com'), 'chars', 'a dot cannot make a web address')
  assert.equal(why('Бob'), 'chars', 'look-alike letters from other alphabets cannot be used to copy someone else\'s name')
  assert.equal(why('Ada 😀'), 'chars')
  assert.equal(why('-Ada'), 'edges')
  assert.equal(why('Ada_'), 'edges')
  assert.equal(why('123'), 'letters')
  assert.equal(why('12 345'), 'digits')
  assert.equal(why('A 12'), 'letters')
  assert.equal(why('Ada 1 2 3 4 5'), 'digits')
  assert.equal(why('0803 555 1212'), 'digits', 'no phone numbers')
  assert.equal(why('Ada 12345'), 'digits')
  assert.ok(ok('Ada 2026'))
  assert.equal(why('Yessss'), 'repeat')
  assert.ok(ok('Yesss'))
})

test('rude words, letters swapped for signs, and spelled-out letters are blocked', () => {
  for (const n of ['fuck', 'FUCK you', 'fuuuuck', 'sh1t', 'sh1thead', 'a55', 'Ass', 'B00bs', 'f u c k', 's h i t', 'f_u_c_k', 'bi7ch', 'Cunt', 'p0rn', 'Nazi', 'Hitler Fan', 'SEXY girl', 'slut', 'Dick', 'wanker', 'ni99er', 'Fuck3r', 'what a bitch']) assert.ok(!ok(n), `${n} is not allowed`)
  assert.ok(blockedName('f u c k'))
  assert.ok(!blockedName('Ada Obi'))
})

test('ordinary names that contain a rude word inside them are allowed (the Scunthorpe problem)', () => {
  const fine = ['Shittu', 'Shittima', 'Cassandra', 'Bassey', 'Hassan', 'Jessica', 'Assumpta', 'Assistant', 'Class', 'Grass', 'Nazir', 'Nazia', 'Kikelomo', 'Pornchai', 'Titi', 'Titilayo', 'Titus', 'Bob', 'As Bright',
    'Therapist', 'Fagge', 'Wankhede', 'Grape', 'Janus', 'Essex', 'Sexton', 'Dickson', 'Dickens', 'Hancock', 'Peacock', 'Cockburn', 'Penistone', 'Arsenal', 'Fapohunda', 'Parse', 'Compass', 'Embassy', 'Mass']
  for (const n of fine) assert.ok(ok(n), `${n} is a real name or word and must be allowed`)
})

test('a nickname cannot pretend to be the site, its staff, or a place to contact someone', () => {
  for (const n of ['Admin', 'Admin Ada', 'The Moderator', 'ELLTPulse', 'Ellt Pulse Team', 'Official', 'Mentor Sam', 'Teacher Bola', 'Support', 'Staff Joy', 'WhatsApp me', 'Whats App', 'Telegram Ada', 'Insta gram', 'www ada', 'http ada']) assert.ok(!ok(n), `${n} is not allowed`)
  assert.ok(ok('Ellt Hunter'), 'liking the exam is fine')
})

test('two names that look the same to a person count as the same name', () => {
  assert.equal(nameKey('Amina K'), nameKey('amina_k'))
  assert.equal(nameKey('Amina-K'), nameKey('AMINAK'))
  assert.notEqual(nameKey('Amina K'), nameKey('Amina L'))
  assert.equal(nameKey(null), '')
})

test('every suggested name is one the checks accept', () => {
  assert.equal(suggestName(() => 0), 'Swift Husky 10')
  assert.equal(suggestName(() => 0.999999), 'Jolly Crane 99')
  const rand = (() => { let n = 0; return () => (n = (n * 7 + 0.137) % 1) })()
  const seen = new Set()
  for (let i = 0; i < 300; i++) seen.add(suggestName(rand))
  assert.ok(seen.size > 30)
  const { adjectives, animals } = NAME_WORDS
  for (const a of adjectives) for (const b of animals) for (const n of [10, 42, 99]) {
    const name = `${a} ${b} ${n}`
    assert.ok(ok(name), `${name} must pass`)
    assert.ok([...name].length <= LEAGUE.nameMax, `${name} fits`)
  }
})

test('the reasons for reporting a name are a short fixed list', () => {
  assert.deepEqual(REPORT_REASON_IDS, ['rude', 'staff', 'personal', 'other'])
  assert.equal(new Set(REPORT_REASONS.map(r => r.label)).size, REPORT_REASONS.length)
})

// ── what a board shows ────────────────────────────────────────────────────────────────────────────────────────────

const boardRow = (n, extra = {}) => ({ user_id: `u${n}`, pid: `pid${n}`, nickname: `Student ${n}`, nick_key: `student${n}`, avatar: { buddy: 'cat' }, tier: 1, grp: 1, week_xp: 0, xp_at: `2026-12-28T0${n}:00:00Z`, hidden: false, name_changed_at: null, last_week: null, ...extra })

test('a board view holds only what the screen needs: ranks, nicknames, buddies and XP, and the student\'s own place', () => {
  const members = [boardRow(1, { week_xp: 120 }), boardRow(2, { week_xp: 300 }), boardRow(3, { week_xp: 0 }), boardRow(4, { week_xp: 60 })]
  const ranked = rankBoard(members, { tier: 1, open: 2 })
  const view = boardView({ member: members[0], ranked, week: '2026-12-28', open: 2, now: Date.parse('2026-12-30T12:00:00Z'), avatarOf: a => ({ ...a, shown: true }) })
  assert.deepEqual(view.week, { key: '2026-12-28', endsAt: Date.parse('2027-01-04T00:00:00Z'), now: Date.parse('2026-12-30T12:00:00Z') })
  assert.equal(view.open, 2)
  assert.deepEqual(view.rules, { size: 30, promoteMax: 10, demoteMax: 5, minToMove: 50, perTier: 15 })
  assert.deepEqual(view.board.map(r => [r.rank, r.nickname, r.xp, r.you]), [[1, 'Student 2', 300, false], [2, 'Student 1', 120, true], [3, 'Student 4', 60, false], [4, 'Student 3', 0, false]])
  assert.deepEqual(view.board[0].avatar, { buddy: 'cat', shown: true })
  assert.equal(view.me.rank, 2)
  assert.equal(view.me.of, 4)
  assert.equal(view.me.xp, 120)
  assert.equal(view.me.tierName, 'Bronze')
  assert.equal(view.me.resting, false)
  assert.equal(view.me.renameAt, 0)
  assert.equal(view.me.lastWeek, null)
  for (const r of view.board) assert.deepEqual(Object.keys(r).sort(), ['avatar', 'move', 'nickname', 'pid', 'rank', 'xp', 'you'])
  const text = JSON.stringify(view)
  for (const hidden of ['user_id', 'u1', 'nick_key', 'xp_at', 'hidden']) assert.ok(!text.includes(hidden), `${hidden} is not shown`)
})

test('a board view for someone resting has no place, and says when a name can be changed again', () => {
  const me = boardRow(9, { grp: null, week_xp: 0, name_changed_at: '2026-12-29T00:00:00Z' })
  const view = boardView({ member: me, ranked: [], week: '2026-12-28', open: 1, now: Date.parse('2026-12-30T00:00:00Z') })
  assert.equal(view.me.resting, true)
  assert.equal(view.me.rank, null)
  assert.equal(view.me.of, 0)
  assert.deepEqual(view.board, [])
  assert.equal(view.me.renameAt, Date.parse('2027-01-05T00:00:00Z'))
  const later = boardView({ member: me, ranked: [], week: '2026-12-28', now: Date.parse('2027-01-06T00:00:00Z') })
  assert.equal(later.me.renameAt, 0, 'once a week has passed the name can be changed')
})

test('what last week did to a student is told in one sentence on the view', () => {
  const me = boardRow(1, { last_week: { week: '2026-12-21', rank: 3, of: 20, xp: 410, from: 1, to: 2, move: 'up' } })
  const view = boardView({ member: me, ranked: rankBoard([me], { tier: 1, open: 2 }), week: '2026-12-28', open: 2 })
  assert.equal(view.me.lastWeek.text, 'Last week you finished 3rd of 20 and moved up to Silver.')
  assert.equal(view.me.lastWeek.rank, 3)
  assert.equal(recapLine({ rank: 20, of: 20, from: 3, to: 2 }), 'Last week you finished 20th of 20 and moved down to Silver.')
  assert.equal(recapLine({ rank: 7, of: 12, from: 2, to: 2 }), 'Last week you finished 7th of 12 in Silver.')
  assert.equal(recapLine(null), '')
})

// ── the database setup ────────────────────────────────────────────────────────────────────────────────────────────

test('the SQL the Admin screen copies is the SQL in the docs, and it keeps the league private', () => {
  const file = readFileSync(new URL('../docs/sql/league.sql', import.meta.url), 'utf8')
  assert.ok(file.includes(LEAGUE_SQL), 'the screen and the docs must not drift apart')
  for (const t of ['league_state', 'league_members', 'league_reports']) {
    assert.match(LEAGUE_SQL, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `${t}: row security on`)
    assert.match(LEAGUE_SQL, new RegExp(`revoke all on [^;]*public\\.${t}[^;]* from anon, authenticated`), `${t}: closed to browsers`)
  }
  assert.match(LEAGUE_SQL, /revoke all on function public\.league_apply_week\(text, int, jsonb\) from public, anon, authenticated/)
  assert.match(LEAGUE_SQL, /grant execute on function public\.league_apply_week\(text, int, jsonb\) to service_role/)
  assert.match(LEAGUE_SQL, /on delete cascade/, 'deleting an account takes the league rows with it')
  assert.ok(!/delete from|drop table|truncate/i.test(LEAGUE_SQL), 'running it again never removes anything')
  assert.ok(!/@|user_email|email/i.test(LEAGUE_SQL.replace(/^--.*$/gm, '')), 'the league tables hold no email address')
})
