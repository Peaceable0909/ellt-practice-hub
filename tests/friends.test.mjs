// Friends in the weekly league: the rules (src/lib/friends.js). What the server does with them is in friendsApi.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { FRIENDS_SQL } from '../src/lib/friendsSql.js'
import {
  FRIENDS, TARGET_HELP, friendCode, friendsReady, friendsView, pairOf, readTarget, relationOf, resultText, waitingRequests,
} from '../src/lib/friends.js'
import { validPid } from '../src/lib/league.js'

const WEEK = '2026-12-28'
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const pidOf = n => `abcdef${ALPHABET[n % 31]}${ALPHABET[Math.floor(n / 31) % 31]}`   // a different, valid public id for every n
const person = (n, extra = {}) => ({
  user_id: uid(n), pid: pidOf(n), nickname: `Friend ${n}`, avatar: null, tier: 1, week: WEEK, week_xp: 0, xp_at: '2026-12-28T10:00:00.000Z', hidden: false, ...extra,
})
const ME = person(1, { nickname: 'Me Myself', week_xp: 40 })

test('a friend code is the public id in two halves, and only an id gets one', () => {
  assert.equal(friendCode('abcd2345'), 'abcd 2345')
  assert.equal(friendCode('abcd234'), '')
  assert.equal(friendCode('ABCD2345'), '')
  assert.equal(friendCode(null), '')
  assert.ok(validPid('abcd2345'))
  assert.ok(!validPid('abcd0345'), 'no zero')
  assert.ok(!validPid('abcdi345'), 'no letter i')
})

test('what is typed in "Add a friend" is read as a code or as a league name, with spaces, dashes and capitals ignored', () => {
  assert.deepEqual(readTarget('abcd2345'), { ok: true, pid: 'abcd2345', key: 'abcd2345' })
  assert.deepEqual(readTarget('  ABCD 2345 '), { ok: true, pid: 'abcd2345', key: 'abcd2345' })
  assert.deepEqual(readTarget('abcd-2345'), { ok: true, pid: 'abcd2345', key: 'abcd2345' })
  assert.deepEqual(readTarget('Brave Husky 42'), { ok: true, pid: '', key: 'bravehusky42' })
  assert.deepEqual(readTarget('brave_husky-42'), { ok: true, pid: '', key: 'bravehusky42' })
  // an eight-letter name looks like a code too: the server tries the code first and then the name
  const both = readTarget('Chidinma')
  assert.equal(both.ok, true)
  assert.equal(both.key, 'chidinma')
  assert.equal(both.pid, '', 'i is not in the code alphabet, so this one is only a name')
  assert.equal(readTarget('Mamamaka').pid, 'mamamaka')
  assert.equal(readTarget('Mamamaka').key, 'mamamaka')
})

test('nonsense typed in "Add a friend" is refused with one plain instruction', () => {
  for (const bad of ['', '   ', 'a', '?', 'x'.repeat(41), '<script>alert(1)</script>', 'a,b', 'name.with.dots', 'a(b)', '你好吗', null, undefined, 42, {}, []]) {
    const got = readTarget(bad)
    assert.equal(got.ok, false, JSON.stringify(bad))
    assert.equal(got.message, TARGET_HELP)
  }
  assert.match(TARGET_HELP, /friend code/)
})

test('the two accounts of a friendship are always put in the same order, so one pair is one row', () => {
  const a = uid(5), b = uid(9)
  assert.deepEqual(pairOf(a, b), [a, b])
  assert.deepEqual(pairOf(b, a), [a, b])
  assert.deepEqual(pairOf(a.toUpperCase(), b), [a, b], 'capitals do not make a different account')
})

test('the Friends tab lists me and my friends ranked by this week\'s XP, with the code, the counts and nothing about who anyone is', () => {
  const view = friendsView({
    me: ME,
    people: [person(2, { week_xp: 90, tier: 3 }), person(3, { week_xp: 10 }), person(4, { week_xp: 40, xp_at: '2026-12-28T09:00:00.000Z' })],
    links: [{ a: uid(1), b: uid(2) }, { a: uid(3), b: uid(1) }, { a: uid(1), b: uid(4) }],
    week: WEEK,
  })
  assert.equal(view.ready, true)
  assert.equal(view.code, ME.pid)
  assert.equal(view.count, 3)
  assert.deepEqual(view.board.map(r => [r.rank, r.nickname, r.xp, r.you]), [
    [1, 'Friend 2', 90, false],
    [2, 'Friend 4', 40, false],        // level on XP with me: whoever got there first is ahead
    [3, 'Me Myself', 40, true],
    [4, 'Friend 3', 10, false],
  ])
  assert.equal(view.board[0].tier, 3)
  assert.deepEqual(Object.keys(view.board[0]).sort(), ['avatar', 'nickname', 'pid', 'rank', 'tier', 'xp', 'you'])
  assert.ok(!/00000000-0000|user_id|email/.test(JSON.stringify(view)), 'no account number anywhere')
})

test('a friend whose row is from an older week counts as zero, and a friend the owner removed is left out until they are back', () => {
  const view = friendsView({
    me: ME,
    people: [person(2, { week: '2026-12-21', week_xp: 500 }), person(3, { hidden: true, week_xp: 70 }), person(4, { week_xp: 5 })],
    links: [{ a: uid(1), b: uid(2) }, { a: uid(1), b: uid(3) }, { a: uid(1), b: uid(4) }],
    week: WEEK,
  })
  assert.deepEqual(view.board.map(r => [r.nickname, r.xp]), [['Me Myself', 40], ['Friend 4', 5], ['Friend 2', 0]])
  assert.equal(view.count, 2)
})

test('a friend who left the league (so is not in the list of people) simply is not shown', () => {
  const view = friendsView({ me: ME, people: [], links: [{ a: uid(1), b: uid(2) }], week: WEEK })
  assert.deepEqual(view.board.map(r => r.nickname), ['Me Myself'])
  assert.equal(view.count, 0)
})

test('requests waiting for me, requests I sent and students I blocked are listed newest first, and a block shows no league', () => {
  const view = friendsView({
    me: ME,
    people: [person(2), person(3), person(4), person(5), person(6, { hidden: true })],
    incoming: [{ from_user: uid(2), created_at: '2026-12-29T08:00:00Z' }, { from_user: uid(3), created_at: '2026-12-30T08:00:00Z' }, { from_user: uid(6), created_at: '2026-12-30T09:00:00Z' }],
    outgoing: [{ to_user: uid(4), created_at: '2026-12-29T00:00:00Z' }],
    blocks: [{ blocked: uid(5), created_at: '2026-12-29T01:00:00Z' }],
    week: WEEK, requestsOn: false,
  })
  assert.deepEqual(view.incoming.map(r => r.nickname), ['Friend 3', 'Friend 2'], 'a removed student is not shown')
  assert.equal(view.requests, 2)
  assert.deepEqual(view.outgoing.map(r => r.nickname), ['Friend 4'])
  assert.deepEqual(view.blocked.map(r => r.nickname), ['Friend 5'])
  assert.deepEqual(Object.keys(view.blocked[0]).sort(), ['at', 'avatar', 'nickname', 'pid'])
  assert.equal(view.requestsOn, false)
  assert.equal(friendsView({ me: ME, week: WEEK }).requestsOn, true, 'on unless it was switched off')
})

test('only the newest 50 waiting requests are shown, and the count is of what is shown', () => {
  const people = Array.from({ length: 60 }, (_, i) => person(100 + i))
  const incoming = people.map((p, i) => ({ from_user: p.user_id, created_at: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }))
  const view = friendsView({ me: ME, people, incoming, week: WEEK })
  assert.equal(view.incoming.length, FRIENDS.maxIncoming)
  assert.equal(view.requests, FRIENDS.maxIncoming)
  assert.equal(view.incoming[0].nickname, 'Friend 159')
})

test('the buddy picture goes through the function the caller gives, so only a known buddy is ever shown', () => {
  const view = friendsView({ me: ME, people: [person(2, { avatar: { hack: '<img onerror=x>' } })], links: [{ a: uid(1), b: uid(2) }], week: WEEK, avatarOf: () => ({ ok: true }) })
  assert.ok(view.board.every(r => JSON.stringify(r.avatar) === '{"ok":true}'))
})

test('a student sees how they relate to anyone on a screen: self, friend, asked me, I asked, blocked or nobody', () => {
  const view = friendsView({
    me: ME,
    people: [person(2), person(3), person(4), person(5)],
    links: [{ a: uid(1), b: uid(2) }], incoming: [{ from_user: uid(3), created_at: '2026-12-30T00:00:00Z' }],
    outgoing: [{ to_user: uid(4), created_at: '2026-12-30T00:00:00Z' }], blocks: [{ blocked: uid(5), created_at: '2026-12-30T00:00:00Z' }], week: WEEK,
  })
  assert.equal(relationOf(view, ME.pid), 'self')
  assert.equal(relationOf(view, person(2).pid), 'friend')
  assert.equal(relationOf(view, person(3).pid), 'incoming')
  assert.equal(relationOf(view, person(4).pid), 'outgoing')
  assert.equal(relationOf(view, person(5).pid), 'blocked')
  assert.equal(relationOf(view, 'zzzzzzzz'), 'none')
  assert.equal(relationOf(view, 'nonsense'), 'none')
  assert.equal(relationOf(null, ME.pid), 'none')
  assert.equal(relationOf({ ready: false }, ME.pid), 'none')
})

test('every thing a student does is answered in one plain sentence with the other student\'s name, and no emoji', () => {
  for (const r of ['sent', 'already_sent', 'accepted', 'already_friends', 'declined', 'cancelled', 'removed', 'blocked', 'unblocked']) {
    const text = resultText(r, 'Ada')
    assert.ok(text.includes('Ada'), r)
    assert.ok(/[.]$/.test(text), r)
    assert.ok(!/\p{Extended_Pictographic}/u.test(text), r)
  }
  assert.equal(resultText('settings', 'Ada'), 'Saved.')
  assert.equal(resultText('mystery', 'Ada'), 'Done.')
})

test('screens ask the answer of the server whether friends are open and how many requests wait', () => {
  assert.equal(friendsReady({ friends: { ready: true } }), true)
  assert.equal(friendsReady({ friends: { ready: false } }), false)
  assert.equal(friendsReady({}), false)
  assert.equal(friendsReady(null), false)
  assert.equal(waitingRequests({ friends: { ready: true, requests: 3 } }), 3)
  assert.equal(waitingRequests({ friends: { ready: true } }), 0)
  assert.equal(waitingRequests({ friends: { ready: false, requests: 9 } }), 0)
  assert.equal(waitingRequests(undefined), 0)
})

test('the SQL the Admin screen copies is the SQL in the docs, and it keeps the friends tables private', () => {
  const file = readFileSync(new URL('../docs/sql/friends.sql', import.meta.url), 'utf8')
  assert.ok(file.includes(FRIENDS_SQL), 'the screen and the docs must not drift apart')
  for (const t of ['friend_links', 'friend_requests', 'friend_blocks', 'friend_prefs']) {
    assert.match(FRIENDS_SQL, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `${t}: row security on`)
    assert.match(FRIENDS_SQL, new RegExp(`revoke all on [^;]*public\\.${t}[^;]* from anon, authenticated`), `${t}: closed to browsers`)
    assert.match(FRIENDS_SQL, new RegExp(`create table if not exists public\\.${t}\\b`), `${t}: made only if missing`)
  }
  assert.match(FRIENDS_SQL, /check \(a < b\)/, 'one pair is one row')
  assert.match(FRIENDS_SQL, /references public\.league_members \(user_id\) on delete cascade/, 'leaving the league takes the friend rows with it')
  assert.match(FRIENDS_SQL, /blocked\s+uuid not null references auth\.users \(id\) on delete cascade/, 'a block outlives the blocked student leaving the league')
  assert.ok(!/delete from|drop table|truncate/i.test(FRIENDS_SQL), 'running it again never removes anything')
  assert.ok(!/@|email/i.test(FRIENDS_SQL.replace(/^--.*$/gm, '')), 'the friends tables hold no email address')
  assert.match(file, /AFTER the weekly league step/, 'the owner is told the order')
})
