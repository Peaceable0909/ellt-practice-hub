// Chat between friends in the weekly league: the rules (src/lib/chat.js). What the server does with them is in chatApi.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { CHAT_SQL } from '../src/lib/chatSql.js'
import {
  CHAT, CHAT_REPORT_REASONS, CHAT_REPORT_REASON_IDS, CHAT_RULES, blockedText, chatAdminView, chatFacts, cleanMessage, dayKeyOf, dayLabel, gate, gateText, isRepeat, pollDelay,
  readSnapshot, sharesContact, snapshotOf, threadMessages, tooFast, unreadOf, withDays,
} from '../src/lib/chat.js'
import { chatReady, friendsView, waitingMessages } from '../src/lib/friends.js'

const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const ME = uid(1), ZARA = uid(2), KOFI = uid(3), AMA = uid(4)
const NOW = Date.parse('2026-12-30T10:00:00Z')
const at = secondsAgo => new Date(NOW - secondsAgo * 1000).toISOString()

// ── what may be written ─────────────────────────────────────────────────────────────────────────

test('a message is tidied up: one line, single spaces, no hidden characters', () => {
  assert.deepEqual(cleanMessage('  Hello   there \n how are\tyou?  '), { ok: true, text: 'Hello there how are you?' })
  assert.equal(cleanMessage('Zero\u200bwidth\u202e and \u0007bell').text, 'Zerowidth and bell')
  assert.equal(cleanMessage('ｆｕｌｌ　ｗｉｄｔｈ').text, 'full width', 'wide letters are made ordinary first')
  assert.equal(cleanMessage('Well done! Keep going.').text, 'Well done! Keep going.')
})

test('an empty message, a message that is not text and a message that is too long are refused with a sentence to show', () => {
  for (const bad of ['', '   ', '\n\t', null, undefined, 42, {}, ['hi']]) {
    const out = cleanMessage(bad)
    assert.deepEqual([out.ok, out.reason], [false, 'empty'], JSON.stringify(bad))
    assert.match(out.message, /Write a message/)
  }
  assert.equal(cleanMessage('x'.repeat(CHAT.maxLength).replace(/xxxxxxxxxx/g, 'abcdefghij')).ok, true, 'exactly 300 is fine')
  const long = cleanMessage('abcdefghij'.repeat(30) + 'k')
  assert.deepEqual([long.ok, long.reason], [false, 'long'])
  assert.match(long.message, /at most 300/)
  assert.equal(CHAT.maxLength, 300)
})

test('length is counted in characters people see, not in bytes', () => {
  const accented = 'éa'.repeat(150)
  assert.equal(cleanMessage(accented).ok, true)
  assert.equal(cleanMessage(accented + 'é').ok, false)
  const faces = '\u{1F600}\u{1F603}'.repeat(150)
  assert.equal(cleanMessage(faces).ok, true, 'a character outside the basic range is one character')
  assert.equal(cleanMessage(faces + '\u{1F600}').ok, false)
})

test('the same character over and over is refused, a long word of different letters is not', () => {
  assert.equal(cleanMessage('aaaaaaaaaa').reason, 'repeat')
  assert.equal(cleanMessage('nooooooooo way').reason, undefined, 'nine in a row is only excited')
  assert.equal(cleanMessage('Floccinaucinihilipilification is a word').ok, true)
})

const FINE = [
  'Hello! Did you finish the reading test?', 'I scored 7.5 in IELTS and my friend got 8.0', 'Class starts at 10:30, see you there', 'Scunthorpe is a town in England',
  'The passage was about Essex and cocktails', 'I need to assess my writing', 'That is a classic bass guitar', 'Can we practise speaking tomorrow at 5pm?',
  'I got 455 points', 'It costs $100', 'Great job!', 'You are not stupid, keep going', 'There is a niggling doubt in my mind', 'It is flame retardant material',
  'My favourite word today is serendipity', 'I will kill the next question, watch me', 'The Oxford test has 4 parts', 'Meet me in the library at 3',
  'What is the date? 30/12/2026', 'See page 12 and 14 of unit 3', 'I like Instagram videos about English', 'I use Gmail every day', 'Thanks, see you later :)', 'ok',
  'Level 3 completed! 150 XP', 'I passed my bass exam', 'Mr.Smith said so', 'The cocoon opened', 'A cunning plan', 'Country roads', 'Let us study Unit 4 tonight',
  'Hello.Me too', 'I am 15 and you?', 'Call it a day', 'Which exam did you take, Oxford ELLT or IELTS?', 'Skype is old now', 'My grade was 90 out of 100 (very good)',
]
const BLOCK_WORDS = [
  'you are a f*cking idiot', 'what the fuuuck', 'sh1t', 'this is bullshit', 'f u c k', 's.h.i.t', 'a$$hole', 'you ass!', 'h0rny', 'fvck', 'send nudes', 'p0rn', 'kys',
  'go die', 'kill yourself', 'I will kill you', "I'll hurt you", 'sh*t', 'b!tch', 'whore', 'cunts', 'n1gga', 'retarded', 'wanker', 'FUCK', 'Fück', 'shiiit', 'you are a dumbass',
  'what a motherfucker', 'f**k', 'Shit.', '"fuck"', 'fuuuuuck you', 'S E X',
]
const BLOCK_CONTACT = [
  'call me on 08012345678', 'my number is +234 801 234 5678', 'it is 0801 234 5678', 'email me at someone@example.com', 'go to www.example.org', 'visit http://x.co',
  'check cool-site.com', 'add me on whatsapp', 'text me on telegram', 'my whatsapp is below', 'lets talk on discord', 'follow me @cool_guy', 'whatsapp me', 'name at gmail dot com',
  'DM me on Instagram', 'chat on snapchat', 'find me on facebook', 'my insta', 'telegram number', 'ring 08012345 now', 'https://example.com',
]

test('ordinary messages go through, including the words that only look like bad ones', () => {
  for (const text of FINE) {
    const out = cleanMessage(text)
    assert.ok(out.ok, `should be fine: ${text} (${out.reason})`)
  }
})

test('rude words are refused, even with look-alike letters, stars, spaced-out letters and extra letters', () => {
  for (const text of BLOCK_WORDS) {
    const out = cleanMessage(text)
    assert.deepEqual([text, out.ok, out.reason], [text, false, 'words'])
    assert.match(out.message, /not allowed/)
  }
})

test('phone numbers, email addresses, links, usernames and "move to another app" are refused', () => {
  for (const text of BLOCK_CONTACT) {
    const out = cleanMessage(text)
    assert.deepEqual([text, out.ok, out.reason], [text, false, 'contact'])
    assert.match(out.message, /phone numbers, email addresses, links or usernames/)
    assert.ok(sharesContact(text), text)
  }
})

test('numbers that are not phone numbers are fine: scores, dates, times and prices', () => {
  for (const text of ['Band 6.5 overall', 'on 12/01/2027 at 14:30', 'I paid 12,500 for it', 'Unit 12 exercise 3', 'it is 2026 now', 'Part 1 and Part 2 and Part 3', '1 2 3 4 5 6']) {
    assert.equal(sharesContact(text), false, text)
    assert.ok(cleanMessage(text).ok, text)
  }
  assert.equal(sharesContact('0801 234 5678'), true)
  assert.equal(sharesContact('call 1234567'), true, 'seven digits in a row is a number')
  assert.equal(sharesContact('call 123456'), false, 'six is not')
})

test('the word check never reads across two words, and a bare list of numbers is not read as letters', () => {
  assert.equal(blockedText('ab itching feet'), false, 'two words that together spell a rude one are still two words')
  assert.equal(blockedText('grass hit the glass'), false)
  assert.equal(blockedText('455 553 4455'), false, 'digits alone are digits')
  assert.equal(blockedText('assess assist assume passage massive'), false)
  assert.equal(blockedText('Shitake mushrooms'), false, 'only the whole word is checked')
  assert.equal(blockedText(''), false)
  assert.equal(blockedText(null), false)
  assert.equal(blockedText('you bitch'), true)
})

test('what is said is checked as it will be read, not as it was typed in capitals or with accents', () => {
  assert.equal(blockedText('FUCK'), true)
  assert.equal(blockedText('Fuck!!!'), true)
  assert.equal(blockedText('FÜCK'), true)
  assert.equal(blockedText('Hello, how are you today?'), false)
})

// ── who may chat ───────────────────────────────────────────────────────────────────────────────

test('two friends can chat only when both have switched it on and neither was turned off by the team', () => {
  const on = { enabled: true, banned: false }
  assert.deepEqual(gate(on, on), { ok: true })
  assert.deepEqual(gate(undefined, on), { ok: false, why: 'i_off' }, 'nobody has chat on until they choose it')
  assert.deepEqual(gate({ enabled: false, banned: false }, on), { ok: false, why: 'i_off' })
  assert.deepEqual(gate(on, undefined), { ok: false, why: 'they_off' })
  assert.deepEqual(gate(on, { enabled: false }), { ok: false, why: 'they_off' })
  assert.deepEqual(gate({ enabled: true, banned: true }, on), { ok: false, why: 'banned' })
  assert.deepEqual(gate(on, { enabled: true, banned: true }), { ok: false, why: 'they_off' }, 'a student the team turned chat off for is just "off" to others')
})

test('the sentences for a chat that cannot start are plain and use names, not pronouns', () => {
  assert.match(gateText('banned'), /ELLTPulse team turned chat off/)
  assert.match(gateText('i_off'), /Turn on chat/)
  assert.equal(gateText('they_off', 'Zara B'), 'Zara B has not turned on chat.')
  assert.match(gateText('not_friends'), /not friends/)
  assert.match(gateText('something else'), /cannot chat right now/)
})

test('"new message" is a message from the other student that is newer than the last time this student opened the chat', () => {
  const thread = { a: ME, b: ZARA, last_at: at(60), last_from: ZARA, a_seen: at(300), b_seen: at(10) }
  assert.equal(unreadOf(thread, ME), true)
  assert.equal(unreadOf(thread, ZARA), false, 'the one who wrote it has seen it')
  assert.equal(unreadOf({ ...thread, a_seen: at(30) }, ME), false, 'opened after it came')
  assert.equal(unreadOf({ ...thread, a_seen: null }, ME), true, 'never opened')
  assert.equal(unreadOf({ ...thread, last_from: ME }, ME), false, 'my own message is never new to me')
  assert.equal(unreadOf(thread, KOFI), false, 'a student who is not in the chat has nothing new')
  assert.equal(unreadOf(null, ME), false)
  assert.equal(unreadOf({ ...thread, a: ZARA, b: ME, a_seen: at(10), b_seen: null }, ME), true, 'from the other side of the pair as well')
})

const prefs = [
  { user_id: ME, enabled: true, banned: false }, { user_id: ZARA, enabled: true, banned: false }, { user_id: KOFI, enabled: false, banned: false }, { user_id: AMA, enabled: true, banned: true },
]
const threads = [
  { a: ME, b: ZARA, last_at: at(60), last_from: ZARA, a_seen: null, b_seen: at(60) },
  { a: KOFI, b: ME, last_at: at(50), last_from: KOFI, a_seen: at(50), b_seen: null },
  { a: AMA, b: ME, last_at: at(40), last_from: AMA, a_seen: at(40), b_seen: null },
]

test('the Friends tab learns, for each friend, whether chat is on and whether there is something new, and how many friends have written', () => {
  const facts = chatFacts({ meId: ME, prefs, threads, friends: [ZARA, KOFI, AMA] })
  assert.equal(facts.ready, true)
  assert.deepEqual([facts.on, facts.banned, facts.unread], [true, false, 1])
  assert.deepEqual(facts.who[ZARA], { chat: 'on', unread: true })
  assert.deepEqual(facts.who[KOFI], { chat: 'off', unread: false }, 'chat off for Kofi, so what Kofi wrote is not shown as new')
  assert.deepEqual(facts.who[AMA], { chat: 'off', unread: false }, 'turned off by the team looks the same as off')
})

test('when my own chat is off, nothing is new and nobody can be messaged', () => {
  const mine = chatFacts({ meId: ME, prefs: prefs.map(p => (p.user_id === ME ? { ...p, enabled: false } : p)), threads, friends: [ZARA] })
  assert.deepEqual([mine.on, mine.unread, mine.who[ZARA].unread], [false, 0, false])
  const none = chatFacts({ meId: ME, prefs: [], threads, friends: [ZARA] })
  assert.deepEqual([none.on, none.banned, none.unread], [false, false, 0], 'no row at all means off')
  const banned = chatFacts({ meId: ME, prefs: [{ user_id: ME, enabled: true, banned: true }, ...prefs.slice(1)], threads, friends: [ZARA] })
  assert.deepEqual([banned.on, banned.banned], [false, true], 'a ban beats a switch that was on')
  assert.deepEqual(chatFacts({}).who, {})
})

test('the friends view carries chat per friend and as a whole, and nothing about chat when it was not asked for', () => {
  const people = [
    { user_id: ME, pid: 'abcd2345', nickname: 'Me', avatar: null, tier: 1, week: '2026-12-28', week_xp: 5, xp_at: '2026-12-28T10:00:00Z', hidden: false },
    { user_id: ZARA, pid: 'zzzz2345', nickname: 'Zara B', avatar: null, tier: 1, week: '2026-12-28', week_xp: 9, xp_at: '2026-12-28T10:00:00Z', hidden: false },
    { user_id: KOFI, pid: 'kkkk2345', nickname: 'Kofi M', avatar: null, tier: 1, week: '2026-12-28', week_xp: 1, xp_at: '2026-12-28T10:00:00Z', hidden: false },
  ]
  const base = { me: people[0], people: people.slice(1), links: [{ a: ME, b: ZARA }, { a: ME, b: KOFI }].map(l => ({ ...l, created_at: '2026-12-29T10:00:00Z' })), week: '2026-12-28' }
  const plain = friendsView(base)
  assert.equal('chat' in plain, false)
  assert.ok(plain.board.every(r => !('chat' in r) && !('unread' in r)))
  const view = friendsView({ ...base, chat: chatFacts({ meId: ME, prefs, threads, friends: [ZARA, KOFI] }) })
  assert.deepEqual(view.chat, { ready: true, on: true, banned: false, unread: 1 })
  const row = pid => view.board.find(r => r.pid === pid)
  assert.deepEqual([row('zzzz2345').chat, row('zzzz2345').unread], ['on', true])
  assert.deepEqual([row('kkkk2345').chat, row('kkkk2345').unread], ['off', false])
  assert.equal('chat' in row('abcd2345'), false, 'no chat with yourself')
  assert.ok(!JSON.stringify(view).includes(ZARA), 'no account number leaves the server')
  assert.deepEqual(friendsView({ ...base, chat: { ready: false, why: 'off' } }).chat, { ready: false, why: 'off' })
  assert.deepEqual(friendsView({ ...base, chat: { ready: false } }).chat, { ready: false, why: 'missing' })
  assert.ok(friendsView({ ...base, chat: { ready: false } }).board.every(r => !('chat' in r)))
})

test('the screens can tell whether chat is open and how many friends wrote', () => {
  const full = { friends: { ready: true, requests: 0, chat: { ready: true, on: true, banned: false, unread: 3 } } }
  assert.equal(chatReady(full), true)
  assert.equal(waitingMessages(full), 3)
  assert.equal(waitingMessages({ friends: { ready: true, requests: 1, messages: 2 } }), 2, 'the short answer for the Today card')
  assert.equal(waitingMessages({ friends: { ready: true } }), 0)
  assert.equal(waitingMessages({ friends: { ready: false, messages: 9 } }), 0)
  assert.equal(chatReady({ friends: { ready: true, chat: { ready: false, why: 'off' } } }), false)
  assert.equal(chatReady({ friends: { ready: true } }), false)
  assert.equal(chatReady(null), false)
})

// ── what is shown ──────────────────────────────────────────────────────────────────────────────

test('a chat is shown oldest first, with who wrote each message, and only text', () => {
  const rows = [
    { id: 12, a: ME, b: ZARA, sender: ZARA, body: 'second', created_at: at(50) },
    { id: 11, a: ME, b: ZARA, sender: ME, body: 'first', created_at: at(60) },
    { id: 13, a: ME, b: ZARA, sender: ME, body: 'third', created_at: at(40) },
  ]
  const list = threadMessages(rows, ME)
  assert.deepEqual(list.map(m => [m.id, m.mine, m.text]), [[11, true, 'first'], [12, false, 'second'], [13, true, 'third']])
  assert.deepEqual(Object.keys(list[0]).sort(), ['at', 'id', 'mine', 'text'])
  assert.deepEqual(threadMessages(null, ME), [])
  assert.deepEqual(threadMessages([{ id: 1, sender: ME, body: null }], ME), [])
})

test('sending too fast and sending the same thing twice are caught from the last messages', () => {
  const mine = Array.from({ length: CHAT.perMinute }, (_, i) => ({ body: `m${i}`, created_at: at(5 + i * 3) }))
  assert.equal(tooFast(mine, NOW), true, 'twelve in the last minute')
  assert.equal(tooFast(mine.slice(1), NOW), false)
  assert.equal(tooFast([...mine.slice(1), { body: 'old', created_at: at(61) }], NOW), false, 'older than a minute does not count')
  assert.equal(tooFast([], NOW), false)
  assert.equal(isRepeat([{ body: 'Hello there', created_at: at(5) }], 'hello there', NOW), true, 'capitals do not make it new')
  assert.equal(isRepeat([{ body: 'Hello there', created_at: at(25) }], 'hello there', NOW), false, 'after a while it is fine to say it again')
  assert.equal(isRepeat([{ body: 'Hello there', created_at: at(5) }], 'hello again', NOW), false)
  assert.equal(isRepeat([], 'hi', NOW), false)
})

test('an open chat looks again soon while it is busy and less and less often while it is quiet', () => {
  assert.deepEqual([0, 1, 2, 3, 4, 99].map(pollDelay), [6000, 10000, 20000, 40000, 40000, 40000])
  assert.equal(pollDelay(-3), 6000)
  assert.equal(pollDelay('x'), 6000)
  assert.ok(CHAT.poll.every((ms, i) => i === 0 || ms > CHAT.poll[i - 1]), 'it only ever slows down')
  assert.ok(CHAT.poll[0] >= 5000, 'never faster than every five seconds')
  assert.ok(CHAT.burstGapMs < CHAT.poll[0], 'the brake never stops a page that is waiting its turn')
})

// ── reports ────────────────────────────────────────────────────────────────────────────────────

test('a report keeps a copy of the last messages, oldest first, with who wrote each, the two names, and no account numbers', () => {
  const rows = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, a: ME, b: ZARA, sender: i % 2 ? ME : ZARA, body: `message ${i + 1}`, created_at: at(100 - i) }))
  const copy = snapshotOf(rows.slice().reverse(), { reporterId: ME, names: { reporter: 'Me Myself', target: 'Zara B' } })
  assert.equal(copy.messages.length, CHAT.reportMessages)
  assert.equal(copy.messages[0].text, 'message 4')
  assert.equal(copy.messages.at(-1).text, 'message 15')
  assert.deepEqual(copy.messages.map(m => m.who).slice(0, 2), ['reporter', 'target'])
  assert.deepEqual(copy.names, { reporter: 'Me Myself', target: 'Zara B' })
  assert.ok(!JSON.stringify(copy).includes(ME) && !JSON.stringify(copy).includes(ZARA))
  assert.deepEqual(snapshotOf(null, {}).messages, [])
})

test('a copy kept in a report is read safely, whatever is in it', () => {
  assert.deepEqual(readSnapshot(null), { names: { reporter: '', target: '' }, messages: [] })
  assert.deepEqual(readSnapshot('text'), { names: { reporter: '', target: '' }, messages: [] })
  const odd = readSnapshot({ names: { reporter: 5, target: null }, messages: [{ who: 'someone', at: 7, text: 'hi' }, { text: 42 }, null, { who: 'reporter', at: '2026-12-30T10:00:00Z', text: 'y'.repeat(400) }] })
  assert.deepEqual(odd.names, { reporter: '5', target: '' })
  assert.equal(odd.messages.length, 2)
  assert.deepEqual(odd.messages[0], { who: 'target', at: '', text: 'hi' })
  assert.equal(odd.messages[1].text.length, CHAT.maxLength)
})

test('the owner sees open reports oldest first with league names, the reason in words, and the account behind each name', () => {
  const people = [
    { user_id: ME, pid: 'abcd2345', nickname: 'Me Myself', hidden: false },
    { user_id: ZARA, pid: 'zzzz2345', nickname: 'Zara B', hidden: true },
    { user_id: AMA, pid: 'aaaa2345', nickname: 'Ama K', hidden: false },
  ]
  const reports = [
    { id: 8, created_at: at(10), reporter: ME, target: ZARA, reason: 'sexual', snapshot: { names: { reporter: 'Me Myself', target: 'Zara B' }, messages: [{ who: 'target', at: at(20), text: 'hello' }] } },
    { id: 5, created_at: at(90), reporter: ZARA, target: KOFI, reason: 'made-up', snapshot: null },
  ]
  const view = chatAdminView({ reports, people, banned: [{ user_id: AMA }, { user_id: KOFI }] })
  assert.deepEqual(view.reports.map(r => r.id), [5, 8], 'the one waiting longest first')
  assert.equal(view.reports[0].reasonLabel, 'Something else', 'an unknown reason is shown as something else')
  assert.equal(view.reports[0].target.nickname, '(left the league)')
  assert.equal(view.reports[0].target.pid, null)
  assert.deepEqual([view.reports[1].reporter.userId, view.reports[1].target.nickname, view.reports[1].target.removed], [ME, 'Zara B', true])
  assert.equal(view.reports[1].reasonLabel, 'Sexual or not suitable')
  assert.deepEqual(view.reports[1].messages, [{ who: 'target', at: at(20), text: 'hello' }])
  assert.deepEqual(view.banned.map(b => b.nickname), ['Ama K'], 'only students who are still in the league are listed as turned off')
  assert.deepEqual(view.totals, { reports: 2, banned: 2 })
  assert.deepEqual(chatAdminView(), { reports: [], banned: [], totals: { reports: 0, banned: 0 } })
})

test('the reasons a student can give are a short fixed list, in words a student understands', () => {
  assert.deepEqual(CHAT_REPORT_REASON_IDS, ['rude', 'sexual', 'personal', 'spam', 'other'])
  assert.ok(CHAT_REPORT_REASONS.every(r => r.label.length > 5 && !/\p{Extended_Pictographic}/u.test(r.label)))
})

test('the rules a student agrees to are short, plain and name no pronouns', () => {
  assert.equal(CHAT_RULES.length, 4)
  for (const rule of CHAT_RULES) {
    assert.ok(rule.length < 140, rule)
    assert.ok(!/\p{Extended_Pictographic}/u.test(rule), rule)
    assert.ok(!/ he | she | his | her |himself|herself/i.test(` ${rule} `), rule)
  }
  assert.match(CHAT_RULES.join(' '), /personal details/)
})

// ── the SQL ────────────────────────────────────────────────────────────────────────────────────

test('the SQL the Admin screen copies is the SQL in the docs, and it keeps the chat tables private and in step with the rules', () => {
  const file = readFileSync(new URL('../docs/sql/chat.sql', import.meta.url), 'utf8')
  assert.ok(file.includes(CHAT_SQL), 'the screen and the docs must not drift apart')
  for (const t of ['chat_prefs', 'chat_messages', 'chat_threads', 'chat_reports']) {
    assert.match(CHAT_SQL, new RegExp(`alter table public\\.${t}\\s+enable row level security`), `${t}: row security on`)
    assert.match(CHAT_SQL, new RegExp(`revoke all on [^;]*public\\.${t}[^;]* from anon, authenticated`), `${t}: closed to browsers`)
    assert.match(CHAT_SQL, new RegExp(`create table if not exists public\\.${t}\\b`), `${t}: made only if missing`)
  }
  assert.match(CHAT_SQL, new RegExp(`char_length\\(body\\) between 1 and ${CHAT.maxLength}\\b`), 'the longest message is the same number')
  assert.match(CHAT_SQL, new RegExp(`offset ${CHAT.keep} limit 1`), 'the number of messages kept is the same number')
  assert.match(CHAT_SQL, /foreign key \(a, b\) references public\.friend_links \(a, b\) on delete cascade/, 'ending a friendship deletes the chat')
  assert.match(CHAT_SQL, /user_id\s+uuid primary key references public\.league_members \(user_id\) on delete cascade/, 'leaving the league resets chat to off')
  assert.match(CHAT_SQL, /enabled\s+boolean not null default false/, 'nobody has chat on until they choose it')
  assert.match(CHAT_SQL, /where status = 'open'/, 'one open report from one student about one person')
  assert.ok(!/drop table|truncate|alter table [^;]*drop/i.test(CHAT_SQL), 'running it again never removes a table or a column')
  const deletes = CHAT_SQL.match(/delete from [^\n]*/gi) || []
  assert.deepEqual(deletes, ['delete from public.chat_messages'], 'the one delete is the one inside the function that keeps the newest messages')
  assert.ok(!/@|email/i.test(CHAT_SQL.replace(/^--.*$/gm, '')), 'the chat tables hold no email address')
  assert.match(file, /AFTER the friends step/, 'the owner is told the order')
})

// ── the days between messages ─────────────────────────────────────────────────────────────────

test('the day a time falls on follows the viewer\'s clock: late in the evening in Lagos is already tomorrow in UTC terms, and the other way round', () => {
  const t = Date.parse('2026-12-30T23:30:00Z')
  assert.equal(dayKeyOf(t, 0), '2026-12-30')
  assert.equal(dayKeyOf(t, 60), '2026-12-31', 'one hour east: past midnight')
  assert.equal(dayKeyOf(t, -300), '2026-12-30', 'five hours west: still the evening')
  assert.equal(dayKeyOf(Date.parse('2026-12-30T00:30:00Z'), -60), '2026-12-29')
})

test('the line between days says Today, Yesterday, then the weekday and date, and the year only when it is not this year', () => {
  const now = Date.parse('2026-12-30T12:00:00Z')
  assert.equal(dayLabel(Date.parse('2026-12-30T01:00:00Z'), now, 0), 'Today')
  assert.equal(dayLabel(Date.parse('2026-12-29T23:00:00Z'), now, 0), 'Yesterday')
  assert.equal(dayLabel(Date.parse('2026-12-28T10:00:00Z'), now, 0), 'Monday 28 December')
  assert.equal(dayLabel(Date.parse('2026-01-05T10:00:00Z'), now, 0), 'Monday 5 January')
  assert.equal(dayLabel(Date.parse('2025-12-31T10:00:00Z'), now, 0), 'Wednesday 31 December 2025')
  assert.equal(dayLabel(Date.parse('2026-12-30T23:30:00Z'), Date.parse('2026-12-31T08:00:00Z'), 60), 'Today', 'the viewer\'s own midnight decides')
})

test('messages are drawn with one line for each new day, in order, and a message with no readable time just follows the one before it', () => {
  const now = Date.parse('2026-12-30T12:00:00Z')
  const m = (id, atText) => ({ id, mine: id % 2 === 0, text: `m${id}`, at: atText })
  const rows = withDays([m(1, '2026-12-28T09:00:00Z'), m(2, '2026-12-28T09:05:00Z'), m(3, '2026-12-30T08:00:00Z'), m(4, 'not a time'), m(5, '2026-12-30T09:00:00Z')], now, 0)
  assert.deepEqual(rows.map(r => (r.kind === 'day' ? `day:${r.label}` : `m${r.id}`)), ['day:Monday 28 December', 'm1', 'm2', 'day:Today', 'm3', 'm4', 'm5'])
  assert.deepEqual(withDays([], now, 0), [])
  assert.deepEqual(withDays(null, now, 0), [])
  assert.equal(withDays([m(1, '2026-12-30T09:00:00Z')], now, 0)[1].text, 'm1', 'the message keeps everything it had')
})
