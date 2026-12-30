// What the chat screens show (src/components/League/Chat.jsx, the Message button in Person.jsx, the Chat tab in index.jsx and the line on the Today
// card): drawn to HTML inside Node, once for each state. What the server may put in an answer is tested in chatApi.test.mjs; the real clicking, typing
// and waiting are checked in a browser. This file is about what a student reads and can press, and that nothing else is drawn.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderPage, visibleText, loadModule } from './helpers/render.mjs'
import { boardView, rankBoard } from '../src/lib/league.js'
import { friendsView, markedRead, waitingMessages } from '../src/lib/friends.js'
import { CHAT, CHAT_REPORT_REASONS, CHAT_RULES, chatFacts } from '../src/lib/chat.js'

const SCREEN = 'src/components/League/index.jsx'
const CHATUI = 'src/components/League/Chat.jsx'
const PERSON = 'src/components/League/Person.jsx'
const CARD = 'src/components/League/Card.jsx'
const WEEK = '2026-12-28'
const NOW = Date.parse('2026-12-30T12:00:00Z')
const BUDDY = { v: 1, buddy: 'cat', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime' }
const ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789'
const uid = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const pidOf = n => `abcdef${ALPHABET[n % 31]}${ALPHABET[Math.floor(n / 31) % 31]}`

const mem = (n, name, xp, extra = {}) => ({
  user_id: uid(n), pid: pidOf(n), nickname: name, nick_key: name.toLowerCase(), avatar: BUDDY, tier: 1, grp: 1, week: WEEK, week_xp: xp,
  xp_at: `2026-12-28T0${n}:00:00Z`, hidden: false, name_changed_at: null, last_week: null, ...extra,
})
const ADA = mem(1, 'Ada Star', 120)
const ZARA = mem(2, 'Zara B', 300)
const KOFI = mem(3, 'Kofi M', 40)
const TUNDE = mem(4, 'Tunde', 0)
const PEOPLE = [ZARA, KOFI, TUNDE]

/** The Friends part of an answer, with the chat facts the server works out (Zara and Tunde have chat on, Zara wrote to the student, Kofi has it off). */
const facts = (over = {}) => chatFacts({
  meId: uid(1), friends: [uid(2), uid(3), uid(4)],
  prefs: [{ user_id: uid(1), enabled: true, banned: false }, { user_id: uid(2), enabled: true, banned: false }, { user_id: uid(4), enabled: true, banned: false }],
  threads: [{ a: uid(1), b: uid(2), last_at: '2026-12-30T11:00:00Z', last_from: uid(2), a_seen: '2026-12-29T00:00:00Z', b_seen: '2026-12-30T11:00:00Z' }],
  ...over,
})
const links = [{ a: uid(1), b: uid(2) }, { a: uid(1), b: uid(3) }, { a: uid(1), b: uid(4) }]
const viewOf = (chat = facts(), extra = {}) => friendsView({ me: ADA, week: WEEK, people: PEOPLE, links, chat, ...extra })
function answerFor(friends = viewOf()) {
  const ranked = rankBoard([ADA, ZARA, KOFI], { tier: 1, open: 1 })
  return { ok: true, ready: true, ...boardView({ member: ADA, ranked, week: WEEK, open: 1, now: NOW }), ...(friends ? { friends } : {}) }
}
const noop = async () => ({ ok: true })
const CHATP = { pid: '', open() {}, back() {}, set: noop, seen() {} }
const draw = (props, extra = {}) => renderPage(SCREEN, { named: 'LeagueScreen', route: '/league', props: { now: NOW, avatar: BUDDY, onFriend: noop, chat: CHATP, ...props }, ...extra })
const text = async props => visibleText(await draw(props))
const ui = (named, props) => renderPage(CHATUI, { named, props })
const face = (p, extra = {}) => ({ pid: p.pid, nickname: p.nickname, avatar: BUDDY, tier: 1, xp: p.week_xp, ...extra })

const msg = (id, mine, textOf, at = '2026-12-30T10:00:00Z') => ({ id, mine, text: textOf, at })
const thread = (over = {}) => ({
  status: 'ready', who: { pid: ZARA.pid, nickname: 'Zara B', avatar: BUDDY }, messages: [], last: 0, can: true, why: '', text: '', send: async () => ({ ok: true }), retry() {}, ...over,
})
const ZARA_ROW = { pid: ZARA.pid, nickname: 'Zara B', avatar: BUDDY, tier: 1, xp: 300, chat: 'on', unread: true }
const convo = (over = {}, props = {}) => ui('Conversation', { friend: ZARA_ROW, thread: thread(over), onBack() {}, onPerson() {}, onReport: noop, now: NOW, ...props })

// ── the tabs ──────────────────────────────────────────────────────────────────────────────────

test('when chat is ready there are three tabs, and the count on Chat is how many friends wrote to the student', async () => {
  const html = await draw({ status: 'ready', data: answerFor() })
  const t = visibleText(html)
  assert.equal([...html.matchAll(/role="tab"/g)].length, 3)
  assert.match(t, /League Friends Chat 1/)
  assert.ok(html.includes('aria-label=", 1 friend has written to you"'))
  assert.ok(/id="lg-tab-chat"[^>]*tabindex="-1"/.test(html), 'only the selected tab is in the tab order')
  const two = viewOf(facts({ threads: [
    { a: uid(1), b: uid(2), last_at: '2026-12-30T11:00:00Z', last_from: uid(2), a_seen: null, b_seen: null },
    { a: uid(1), b: uid(4), last_at: '2026-12-30T11:30:00Z', last_from: uid(4), a_seen: null, b_seen: null },
  ] }))
  assert.ok((await draw({ status: 'ready', data: answerFor(two) })).includes('aria-label=", 2 friends have written to you"'))
  const none = await draw({ status: 'ready', data: answerFor(viewOf(facts({ threads: [] }))) })
  assert.ok(none.includes('id="lg-tab-chat"') && !none.includes('have written to you') && !none.includes('has written to you'), 'the tab stays, the count goes')
})

test('without chat (the step not run, paused by the owner, or a page that cannot act) there are two tabs and no word of chat', async () => {
  for (const props of [
    { status: 'ready', data: answerFor(viewOf(null)) },                                          // an answer from before chat
    { status: 'ready', data: answerFor(viewOf({ ready: false, why: 'missing' })) },              // the tables are not there yet
    { status: 'ready', data: answerFor(viewOf({ ready: false, why: 'off' })) },                  // CHAT=off
    { status: 'ready', data: answerFor(), chat: null },                                          // a page that cannot act on chat
  ]) {
    const html = await draw(props)
    assert.equal([...html.matchAll(/role="tab"/g)].length, 2, JSON.stringify(props.data.friends.chat))
    assert.ok(!/lg-tab-chat/.test(html) && !/Chat with your friends/.test(html))
  }
  // asking for the Chat tab anyway (an old link) shows the league
  const t = await text({ status: 'ready', data: answerFor(viewOf({ ready: false, why: 'missing' })), tab: 'chat' })
  assert.ok(t.includes("This week's board") && !t.includes('Chat rules'))
})

// ── before chat is on ─────────────────────────────────────────────────────────────────────────

test('with chat off the tab explains what chat is, with the rules, and offers one button to turn it on', async () => {
  const html = await draw({ status: 'ready', data: answerFor(viewOf(facts({ prefs: [] }))), tab: 'chat' })
  const t = visibleText(html)
  assert.match(html, /id="lg-tab-chat"[^>]*aria-selected="true"|aria-selected="true"[^>]*id="lg-tab-chat"/)
  assert.ok(html.includes('aria-labelledby="lg-tab-chat"'))
  for (const w of ['Chat with your friends', 'Chat is off until you turn it on', 'Only your friends can write to you', `up to ${CHAT.maxLength} characters`, 'No pictures, files or links',
    `newest ${CHAT.keep} messages for each friend`, 'deleted when you remove the friend, leave the league or delete your account', 'The ELLTPulse team does not read your chats',
    `copy of the last ${CHAT.reportMessages} messages`, 'not end-to-end encrypted', 'Turn on chat', 'By turning on chat you agree to the chat rules', 'Chat rules']) assert.ok(t.includes(w), w)
  for (const rule of CHAT_RULES) assert.ok(t.includes(rule), rule)
  assert.ok(html.includes('>Turn on chat</button>'))
  assert.ok(!html.includes('data-testid="chat-list"') && !html.includes('role="switch"'), 'no list of chats, no switch, while chat is off')
})

test('a student the team turned chat off for is told so, with where to write, and gets no way to turn it on', async () => {
  const html = await draw({ status: 'ready', data: answerFor(viewOf(facts({ prefs: [{ user_id: uid(1), enabled: false, banned: true }] }))), tab: 'chat' })
  const t = visibleText(html)
  assert.ok(t.includes('Chat is turned off for your account') && t.includes('Help page'))
  assert.ok(!html.includes('Turn on chat') && !html.includes('role="switch"') && !html.includes('data-testid="chat-list"'))
})

// ── the list of chats ─────────────────────────────────────────────────────────────────────────

test('with chat on, the friends who have chat on are buttons (the ones who wrote first), and the others are named as not on chat yet', async () => {
  const html = await draw({ status: 'ready', data: answerFor(), tab: 'chat' })
  const t = visibleText(html)
  assert.ok(html.includes('data-testid="chat-list"') && t.includes('Your chats'))
  const buttons = [...html.matchAll(/<button type="button" class="lg-who"[^>]*aria-label="([^"]+)"/g)].map(m => m[1])
  assert.deepEqual(buttons, ['Open the chat with Zara B, new message', 'Open the chat with Tunde'], 'the friend who wrote comes first; Kofi has chat off')
  assert.ok(t.includes('New message') && html.includes('class="lg-dot"'))
  assert.ok(/Friends who have not turned on chat Kofi M Has not turned on chat/.test(t))
  assert.ok(!/<button[^>]*class="lg-who"[^>]*>(?:(?!<\/button>)[\s\S])*Kofi M/.test(html), 'Kofi cannot be opened')
  assert.ok(!t.includes('Chat is off until you turn it on'))
})

test('when nobody has turned chat on, and when there are no friends at all, the list says what to do next', async () => {
  const quiet = await text({ status: 'ready', data: answerFor(viewOf(facts({ prefs: [{ user_id: uid(1), enabled: true }] }))), tab: 'chat' })
  assert.ok(quiet.includes('None of your friends has turned on chat yet') && quiet.includes('Friends who have not turned on chat'))
  const alone = await draw({ status: 'ready', data: answerFor(viewOf(facts({ friends: [] }), { links: [] })), tab: 'chat' })
  assert.ok(visibleText(alone).includes('You have no friends to chat with yet'))
  assert.ok(alone.includes('Add a friend</button>'))
})

test('the right side of the tab has the rules and a switch that says chat is on and what turning it off does', async () => {
  const html = await draw({ status: 'ready', data: answerFor(), tab: 'chat' })
  const t = visibleText(html)
  assert.ok(html.includes('data-testid="chat-rules"') && html.includes('data-testid="chat-setting"'))
  assert.match(html, /<input type="checkbox" role="switch" checked=""/)
  assert.ok(t.includes('Chat is on') && t.includes('nobody can write to you or see your chats') && t.includes('Break the rules and the ELLTPulse team can turn chat off for your account'))
})

// ── one conversation ──────────────────────────────────────────────────────────────────────────

test('a conversation shows the messages oldest first, each marked as yours or theirs for screen readers, with the day and the time', async () => {
  const messages = [
    msg(1, false, 'Hello Ada', '2026-12-29T09:00:00Z'), msg(2, true, 'Hello Zara, how are you?', '2026-12-29T09:05:00Z'),
    msg(3, false, 'I practised the Daily 5 today', '2026-12-30T08:00:00Z'),
  ]
  const html = await convo({ messages })
  const t = visibleText(html)
  assert.ok(/<ul[^>]*role="log"[^>]*aria-live="polite"[^>]*>/.test(html) || /<ul[^>]*aria-live="polite"[^>]*role="log"[^>]*>/.test(html), 'a live log')
  assert.ok(html.includes('aria-label="Messages with Zara B"') && html.includes('tabindex="0"'), 'the scrolling list can be reached with the keyboard')
  assert.deepEqual([...html.matchAll(/class="lg-msg (mine|theirs)"/g)].map(m => m[1]), ['theirs', 'mine', 'theirs'])
  assert.ok(t.includes('Yesterday') && t.includes('Today'), 'a line for each day')
  assert.ok(t.indexOf('Hello Ada') < t.indexOf('Hello Zara, how are you?') && t.indexOf('Hello Zara, how are you?') < t.indexOf('I practised the Daily 5 today'))
  assert.ok(t.includes('You: Hello Zara, how are you?') && t.includes('Zara B: Hello Ada'), 'who said it, for a screen reader')
  assert.equal([...html.matchAll(/<time datetime="/gi)].length, 3)
  assert.ok(/\d{1,2}:\d{2}/.test(t), 'the time of day')
})

test('what a message says is drawn as text, never as markup', async () => {
  const html = await convo({ messages: [msg(1, false, '<img src=x onerror=alert(1)> and <b>bold</b>')] })
  assert.ok(!html.includes('<img src=x') && !html.includes('<b>bold</b>'))
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
})

test('the box for writing is labelled, holds at most 300 characters, says what is not allowed, and sends with a button that is off while it is empty', async () => {
  const html = await convo({ messages: [msg(1, false, 'Hi')] })
  const t = visibleText(html)
  assert.ok(html.includes('<label class="lg-sr" for="lg-msg">Message to Zara B</label>'))
  assert.match(html, /<input id="lg-msg"[^>]*maxLength="300"|<input id="lg-msg"[^>]*maxlength="300"/i)
  assert.ok(html.includes('enterkeyhint="send"') || html.includes('enterKeyHint="send"'))
  assert.ok(html.includes('autoComplete="off"') || html.includes('autocomplete="off"'))
  assert.ok(/<button type="submit" class="duo-btn duo-btn-green lg-send"[^>]*disabled=""[^>]*aria-label="Send message"|<button type="submit"[^>]*aria-label="Send message"[^>]*disabled=""/.test(html), 'the send button is off until something is typed')
  assert.ok(t.includes('Text only. No links, phone numbers or email addresses.'))
})

test('an empty chat invites the first message, and the report flag is there only once the friend has written something', async () => {
  const empty = await convo({})
  assert.ok(visibleText(empty).includes('No messages yet. Say hello to Zara B.'))
  assert.ok(!empty.includes('Report messages from'), 'nothing to report yet')
  const mine = await convo({ messages: [msg(1, true, 'Hi Zara')] })
  assert.ok(!mine.includes('Report messages from'), 'only the student\'s own words so far')
  const theirs = await convo({ messages: [msg(1, false, 'Hi Ada')] })
  assert.ok(theirs.includes('aria-label="Report messages from Zara B"'))
  assert.ok(theirs.includes('aria-label="Back to your chats"'))
  assert.match(theirs, /<button type="button" class="lg-who"[^>]*aria-haspopup="dialog"/, 'the name opens the person window (block, remove, report name)')
})

test('when two friends cannot chat the box is replaced by the reason, and what was already said stays readable', async () => {
  const off = await convo({ can: false, why: 'they_off', text: 'Zara B has not turned on chat.', messages: [msg(1, false, 'See you')] })
  const t = visibleText(off)
  assert.ok(t.includes('Zara B has not turned on chat.') && t.includes('When they turn it on, your messages appear here again.') && t.includes('See you'))
  assert.ok(!off.includes('id="lg-msg"') && !off.includes('lg-send') && !off.includes('Report messages from'), 'no way to write while it cannot work')
  const banned = visibleText(await convo({ can: false, why: 'banned', text: 'The ELLTPulse team turned chat off for your account. Write to us from the Help page if you think this is a mistake.' }))
  assert.ok(banned.includes('turned chat off for your account') && !banned.includes('appear here again'))
})

test('while the chat opens, when it fails and when chat is paused, the student is told, and a failed chat can be tried again', async () => {
  assert.ok(visibleText(await convo({ status: 'loading' })).includes('Opening your chat...'))
  const failed = await convo({ status: 'failed' })
  assert.ok(visibleText(failed).includes('Could not open the chat. Check your connection and try again.') && failed.includes('>Try again</button>'))
  assert.ok(visibleText(await convo({ status: 'off' })).includes('Chat is not open right now. Please try again later.'))
  for (const status of ['loading', 'failed', 'off']) assert.ok(!(await convo({ status })).includes('id="lg-msg"'), `no box while ${status}`)
})

test('a chat with someone who is no longer a friend is closed with a way back, and a chat opened from the address is named by the friend\'s own row', async () => {
  const view = viewOf()
  const gone = await renderPage(CHATUI, { named: 'ChatMain', props: { view, pid: pidOf(9), onOpen() {}, onBack() {}, onSet: noop } })
  assert.ok(visibleText(gone).includes('You are not friends any more') && gone.includes('>Back to your chats</button>'))
  const open = await renderPage(CHATUI, { named: 'ChatMain', props: { view, pid: ZARA.pid, onOpen() {}, onBack() {}, onSet: noop, onPerson() {} } })
  assert.ok(visibleText(open).includes('Zara B') && open.includes('aria-label="Chat with Zara B"'))
})

// ── reporting ─────────────────────────────────────────────────────────────────────────────────

test('the report window lists the fixed reasons, says what the team receives and that the friend is not told, and sends only when one is chosen', async () => {
  const html = await ui('ReportChatDialog', { nickname: 'Zara B', onSend: noop, onClose() {} })
  const t = visibleText(html)
  assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('aria-labelledby="lg-creport-title"'))
  for (const r of CHAT_REPORT_REASONS) assert.ok(t.includes(r.label), r.label)
  assert.equal([...html.matchAll(/type="radio"/g)].length, CHAT_REPORT_REASONS.length)
  assert.ok(t.includes(`copy of the last ${CHAT.reportMessages} messages`) && t.includes('Zara B is not told who reported them'))
  assert.ok(/<button type="button" class="duo-btn duo-btn-green"[^>]*disabled=""[^>]*>Send report<\/button>/.test(html), 'off until a reason is chosen')
})

// ── the Message button ────────────────────────────────────────────────────────────────────────

test('the person window has a Message button for a friend when chat is open, first, and none for anyone else or when chat is not open', async () => {
  const view = viewOf()
  const sheet = (person, extra = {}) => renderPage(PERSON, { props: { person, view, onFriend: noop, onReport: () => {}, onClose: () => {}, ...extra } })
  const friend = await sheet(face(ZARA), { onMessage() {} })
  assert.ok(/<button type="button" class="duo-btn duo-btn-green" data-autofocus=""[^>]*>[\s\S]*?Message<\/button>/.test(friend), 'Message takes the focus')
  assert.equal([...friend.matchAll(/data-autofocus=""/g)].length, 1, 'only one button takes the focus')
  assert.ok(friend.indexOf('>Message</button>') > 0 && friend.indexOf('Message</button>') < friend.indexOf('Remove friend'))
  assert.ok(!(await sheet(face(ZARA))).includes('Message</button>'), 'chat not open: no button')
  assert.ok(!(await sheet(face(mem(9, 'Stranger', 5)), { onMessage() {} })).includes('Message</button>'), 'not a friend: no button')
  assert.ok(visibleText(await sheet(face(ZARA))).includes('Remove friend'))
})

// ── the card on Today, and the Friends tab ────────────────────────────────────────────────────

test('on Today the card says how many friends wrote to the student and opens the Chat tab; a waiting request takes the link, and with nothing it is as before', async () => {
  const base = answerFor(null)
  const card = data => renderPage(CARD, { named: 'LeagueCardView', props: { status: 'ready', data, now: NOW } })
  const one = await card({ ...base, friends: { ready: true, requests: 0, messages: 1 } })
  assert.match(visibleText(one), /1 friend has written to you/)
  assert.ok(one.includes('href="/league?tab=chat"') && one.includes('data-testid="league-card-messages"'))
  const three = await card({ ...base, friends: { ready: true, requests: 0, messages: 3 } })
  assert.match(visibleText(three), /3 friends have written to you/)
  const both = await card({ ...base, friends: { ready: true, requests: 2, messages: 1 } })
  assert.ok(both.includes('href="/league?tab=friends"') && /2 friend requests are waiting/.test(visibleText(both)) && /1 friend has written to you/.test(visibleText(both)))
  for (const friends of [{ ready: true, requests: 0, messages: 0 }, { ready: true, requests: 0 }, { ready: false, why: 'missing' }, undefined]) {
    const html = await card({ ...base, ...(friends ? { friends } : {}) })
    assert.ok(html.includes('href="/league"') && !/written to you/.test(visibleText(html)), JSON.stringify(friends))
  }
  // the full answer of the League page says the same thing as the short one
  assert.equal(waitingMessages({ friends: viewOf() }), 1)
  assert.equal(waitingMessages({ friends: { ready: true, messages: 4 } }), 4)
  assert.equal(waitingMessages({ friends: { ready: false } }), 0)
})

test('on the Friends tab a friend who wrote to the student says so', async () => {
  const t = await text({ status: 'ready', data: answerFor(), tab: 'friends' })
  assert.match(t, /Zara B Bronze league, new message/)
  assert.ok(!/Kofi M Bronze league, new message/.test(t))
})

test('opening a chat clears its mark and the counts, and changes nothing else', () => {
  const view = viewOf()
  assert.equal(view.chat.unread, 1)
  const read = markedRead(view, ZARA.pid)
  assert.equal(read.board.find(r => r.pid === ZARA.pid).unread, false)
  assert.equal(read.chat.unread, 0)
  assert.deepEqual(read.board.find(r => r.pid === TUNDE.pid), view.board.find(r => r.pid === TUNDE.pid))
  assert.equal(markedRead(read, ZARA.pid), read, 'nothing to clear: the same view')
  assert.equal(markedRead(view, pidOf(9)), view)
  assert.equal(markedRead(null, ZARA.pid), null)
  assert.deepEqual(markedRead({ ready: true, requests: 1, messages: 2 }, ZARA.pid), { ready: true, requests: 1, messages: 2 }, 'a short answer has no list to clear')
})

// ── all of it, together ───────────────────────────────────────────────────────────────────────

test('no chat screen draws an emoji, a stray code word, an id or an address, and none says he or she', async () => {
  const states = [
    draw({ status: 'ready', data: answerFor() }),
    draw({ status: 'ready', data: answerFor(), tab: 'chat' }),
    draw({ status: 'ready', data: answerFor(viewOf(facts({ prefs: [] }))), tab: 'chat' }),
    draw({ status: 'ready', data: answerFor(viewOf(facts({ prefs: [{ user_id: uid(1), banned: true }] }))), tab: 'chat' }),
    draw({ status: 'ready', data: answerFor(viewOf(facts({ friends: [] }), { links: [] })), tab: 'chat' }),
    convo({ messages: [msg(1, false, 'Hello'), msg(2, true, 'Hi there')] }), convo({}), convo({ can: false, why: 'they_off', text: 'Zara B has not turned on chat.' }), convo({ status: 'failed' }),
    ui('ReportChatDialog', { nickname: 'Zara B', onSend: noop, onClose() {} }), ui('ChatBanned', {}), ui('ChatRules', {}),
    renderPage(CARD, { named: 'LeagueCardView', props: { status: 'ready', data: { ...answerFor(null), friends: { ready: true, requests: 1, messages: 2 } }, now: NOW } }),
  ]
  for (const html of await Promise.all(states)) {
    const t = visibleText(html)
    assert.ok(!/\p{Extended_Pictographic}/u.test(t), `emoji in: ${t.slice(0, 80)}`)
    assert.ok(!/undefined|NaN|\[object|\bnull\b/.test(t), `a code word in: ${t.slice(0, 120)}`)
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/.test(html), 'no account id in the page')
    assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(html), 'no address in the page')
    assert.ok(!/ he | she | his | her |himself|herself/i.test(` ${t} `), 'no pronouns: names are used')
  }
})

test('the chat files hold no emoji, keep nothing on the device, and name every dialog, list and region for screen readers', () => {
  const source = readFileSync(CHATUI, 'utf8')
  const api = readFileSync('src/lib/chatApi.js', 'utf8')
  for (const [file, text] of [[CHATUI, source], ['src/lib/chatApi.js', api], ['src/lib/chat.js', readFileSync('src/lib/chat.js', 'utf8')]]) assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${file} has an emoji`)
  assert.ok(/role="dialog"/.test(source) && /aria-modal="true"/.test(source) && /useModal\(root, onClose\)/.test(source))
  assert.ok(/role="log"/.test(source) && /aria-live="polite"/.test(source))
  assert.ok(!/localStorage|sessionStorage|document\.cookie|indexedDB/.test(source + api), 'messages live in memory only')
  assert.ok(/CHAT\.idleStopMs/.test(api) && /visibilityState/.test(api) && /pollDelay/.test(api), 'looking for new messages backs off, stops while hidden and when nobody is there')
  const index = readFileSync(SCREEN, 'utf8')
  assert.ok(/tab=chat|'chat'/.test(index) && /get\('chat'\)/.test(index), 'the tab and the open chat are part of the address')
})

// ── the browser side ──────────────────────────────────────────────────────────────────────────

const ENV = { VITE_SUPABASE_URL: 'https://sb.example', VITE_SUPABASE_ANON_KEY: 'anon' }

test('new messages are added to the chat once each and in order, whatever order or how many times the server sends them', async () => {
  const { mergeMessages } = await loadModule('src/lib/chatApi.js', ENV)
  const have = [msg(1, false, 'a'), msg(2, true, 'b')]
  assert.deepEqual(mergeMessages(have, [msg(3, false, 'c')]).map(m => m.id), [1, 2, 3])
  assert.equal(mergeMessages(have, [msg(2, true, 'b')]), have, 'nothing new: the very same list')
  assert.deepEqual(mergeMessages(have, [msg(5, false, 'e'), msg(3, false, 'c'), msg(3, false, 'c')]).map(m => m.id), [1, 2, 3, 5])
  assert.equal(mergeMessages(have, [null, { text: 'no id' }, { id: 'x' }]), have, 'only real messages count')
  assert.equal(mergeMessages(have, undefined), have)
  assert.deepEqual(mergeMessages([], [msg(2, true, 'b'), msg(1, false, 'a')]).map(m => m.id), [1, 2])
})

test('a chat call with nobody signed in is refused on the device, without asking the server; with someone it goes to the chat endpoint', async () => {
  const mod = await loadModule('src/lib/chatApi.js', ENV)
  const real = globalThis.fetch
  let asked = 0
  globalThis.fetch = async () => { asked++; return new Response('{}') }
  try {
    const out = await mod.callChat('thread', { pid: 'abcdefgh' })
    assert.deepEqual([out.ok, out.status, out.error], [false, 401, 'unauthorized'])
    assert.equal(asked, 0)
  } finally { globalThis.fetch = real }
  const source = readFileSync('src/lib/chatApi.js', 'utf8')
  assert.ok(source.includes("callApi('/api/chat', action, params)"), 'the chat endpoint, with the same way of asking as the league')
})
