// What the friends screens show (src/components/League/Friends.jsx, Person.jsx, and the tabs in index.jsx): drawn to HTML inside Node, once for each state.
// What the server may put in an answer is tested in friendsApi.test.mjs; this file is about what a student reads and can press, and that nothing else is drawn.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderPage, visibleText } from './helpers/render.mjs'
import { boardView, rankBoard } from '../src/lib/league.js'
import { friendsLine, friendsView, relationOf } from '../src/lib/friends.js'

const SCREEN = 'src/components/League/index.jsx'
const FRIENDS = 'src/components/League/Friends.jsx'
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
const BISI = mem(5, 'Bisi', 80)
const EMEKA = mem(6, 'Emeka', 10)
const PEOPLE = [ZARA, KOFI, TUNDE, BISI, EMEKA]
const at = n => `2026-12-29T0${n}:00:00Z`

/** The Friends part of an answer, built with the same rules the server uses. */
const viewOf = (opts = {}) => friendsView({ me: ADA, week: WEEK, people: PEOPLE, ...opts })
/** The whole answer for a member: the league board and the friends part. */
function answerFor(friends = viewOf(), { me = ADA, others = [ZARA, KOFI, TUNDE] } = {}) {
  const ranked = rankBoard([me, ...others], { tier: me.tier, open: 1 })
  return { ok: true, ready: true, ...boardView({ member: me, ranked, week: WEEK, open: 1, now: NOW }), ...(friends ? { friends } : {}) }
}
const noop = async () => ({ ok: true })
const draw = (props, extra = {}) => renderPage(SCREEN, { named: 'LeagueScreen', route: '/league', props: { now: NOW, avatar: BUDDY, onFriend: noop, ...props }, ...extra })
const text = async props => visibleText(await draw(props))
const sheet = async (person, view) => renderPage(PERSON, { props: { person, view, onFriend: noop, onReport: () => {}, onClose: () => {} } })
const face = (p, extra = {}) => ({ pid: p.pid, nickname: p.nickname, avatar: BUDDY, tier: 1, xp: p.week_xp, ...extra })

const FULL = viewOf({
  links: [{ a: uid(1), b: uid(2) }, { a: uid(1), b: uid(3) }],
  incoming: [{ from_user: uid(5), to_user: uid(1), created_at: at(2) }],
  outgoing: [{ from_user: uid(1), to_user: uid(4), created_at: at(3) }],
  blocks: [{ blocker: uid(1), blocked: uid(6), created_at: at(4) }],
})

// ── the tabs and the names on the league board ──────────────────────────────────────────────────

test('when friends are ready the page has two tabs, the League one is selected, and names on the board can be pressed', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), onReport: () => {} })
  const t = visibleText(html)
  assert.ok(html.includes('role="tablist"'))
  assert.equal([...html.matchAll(/role="tab"/g)].length, 2)
  assert.match(html, /id="lg-tab-league"[^>]*aria-selected="true"|aria-selected="true"[^>]*id="lg-tab-league"/)
  assert.match(html, /id="lg-tab-friends"[^>]*aria-selected="false"|aria-selected="false"[^>]*id="lg-tab-friends"/)
  assert.ok(/id="lg-tab-friends"[^>]*tabindex="-1"/.test(html), 'only the selected tab is in the tab order')
  assert.ok(/id="lg-tab-league"[^>]*tabindex="0"/.test(html))
  assert.ok(html.includes('id="lg-main"') && html.includes('role="tabpanel"') && html.includes('aria-labelledby="lg-tab-league"'), 'the panel belongs to the selected tab')
  assert.match(t, /League Friends 1/, 'Friends shows the one request waiting')
  assert.ok(html.includes('aria-label=", 1 request waiting"'))
  // the board: the others are buttons that open a window, the student\'s own row is not
  assert.equal([...html.matchAll(/<button type="button" class="lg-who"/g)].length, 3, 'one name button for each of the others')
  assert.ok(!/<button[^>]*class="lg-who"[^>]*>(?:(?!<\/button>)[\s\S])*Ada Star/.test(html), 'no button on your own row')
  assert.ok(html.includes('aria-haspopup="dialog"'))
  assert.match(t, /Tap a name to add a friend, block or report\./)
  assert.match(t, /Tap the flag next to it to report it/, 'the flag for reports is still there')
  assert.equal([...html.matchAll(/class="lg-flag"/g)].length, 3)
})

test('a request count of two is worded for screen readers, and no count is drawn when nobody is waiting', async () => {
  const two = viewOf({ incoming: [{ from_user: uid(5), to_user: uid(1), created_at: at(2) }, { from_user: uid(6), to_user: uid(1), created_at: at(3) }] })
  const html = await draw({ status: 'ready', data: answerFor(two) })
  assert.ok(html.includes('aria-label=", 2 requests waiting"'))
  const none = await draw({ status: 'ready', data: answerFor(viewOf()) })
  assert.ok(!none.includes('requests waiting') && !none.includes('request waiting'))
  assert.ok(none.includes('role="tablist"'), 'the tabs are there even when no request is waiting')
})

test('without the friends step, or without a way to act, there are no tabs, no name buttons and no talk of friends', async () => {
  for (const props of [
    { status: 'ready', data: answerFor(null) },                                              // the answer holds no friends part
    { status: 'ready', data: answerFor({ ready: false, why: 'missing' }) },                  // the tables are not there yet
    { status: 'ready', data: answerFor(FULL), onFriend: undefined },                         // a screen that cannot act
    { status: 'ready', data: answerFor(null), tab: 'friends' },                              // a friends address with nothing behind it
    { status: 'ready', data: answerFor({ ready: true, requests: 2 }), tab: 'friends' },      // the short answer the Today card asks for: a count and no board
  ]) {
    const html = await draw(props)
    const t = visibleText(html)
    assert.ok(!html.includes('role="tablist"'), JSON.stringify(props).slice(0, 60))
    assert.ok(!html.includes('class="lg-who"') || !html.includes('<button type="button" class="lg-who"'), 'no name buttons')
    assert.ok(!/Tap a name to add a friend/.test(t))
    assert.ok(!html.includes('data-testid="friends-board"'))
    assert.match(t, /This week's board/, 'the league itself is drawn as before')
  }
})

test('the League tab keeps What\'s on the right: how it works, the league name and leaving', async () => {
  const t = await text({ status: 'ready', data: answerFor(FULL) })
  assert.match(t, /How it works/)
  assert.match(t, /Your league name/)
  assert.match(t, /Leave the league/)
  assert.ok(!/Friends this week|Add a friend|Your friend code/.test(t), 'friends things are on the Friends tab only')
})

// ── the Friends tab ─────────────────────────────────────────────────────────────────────────────

test('the Friends tab ranks the student and their friends, says what it takes to pass the next one, and shows the league of each', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends' })
  const t = visibleText(html)
  assert.match(html, /id="lg-tab-friends"[^>]*aria-selected="true"|aria-selected="true"[^>]*id="lg-tab-friends"/)
  assert.ok(html.includes('aria-labelledby="lg-tab-friends"'), 'the panel belongs to the Friends tab')
  assert.match(t, /Friends this week/)
  const order = [...html.matchAll(/class="lg-name"><span class="lg-sr">([^<]*)<\/span>([^<]*)/g)].map(m => `${m[1].trim()} ${m[2]}`)
  assert.deepEqual(order, ['1st: Zara B', '2nd: Ada Star', '3rd: Kofi M'])
  assert.equal([...html.matchAll(/class="lg-you"/g)].length, 1)
  assert.equal([...html.matchAll(/Bronze league/g)].length >= 3, true, 'the league of each one is written under the name')
  assert.match(t, /You are 2nd of 3 this week\. Earn 181 more XP to pass Zara B\./)
  assert.ok(!html.includes('class="lg-flag"'), 'friends are not reported from this board: Report is in their window')
  assert.ok(html.includes('data-testid="friends-board"'))
  assert.ok(!/How it works|Leave the league/.test(t), 'the League side column is not drawn here')
  assert.ok(!/No friends yet/.test(t))
})

test('with no friends the board explains itself and points to adding one', async () => {
  const t = await text({ status: 'ready', data: answerFor(viewOf()), tab: 'friends' })
  assert.match(t, /No friends yet\. Add a friend with their friend code or league name, or tap a name on the league board\./)
  assert.match(t, /only your friends can see this board/)
  assert.ok(!/You are \d+(st|nd|rd|th) of/.test(t), 'no standing line without anyone to compare with')
  assert.ok(!/Friend requests|Waiting for an answer|Blocked students/.test(t), 'no empty cards')
})

test('requests waiting are listed with Accept and Decline, requests sent with Take back, and blocked students with Unblock', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends' })
  const t = visibleText(html)
  assert.match(t, /Friend requests 1/)
  assert.ok(html.includes('aria-label="Accept Bisi"') && html.includes('aria-label="Decline Bisi"'))
  assert.ok(html.includes('aria-label="1 request waiting"'))
  assert.match(t, /Waiting for an answer Tunde Request sent/)
  assert.ok(html.includes('aria-label="Take back the request to Tunde"'))
  assert.match(t, /Blocked students Blocked students cannot send you requests\. They are not told\. Emeka Unblock/)
  assert.ok(html.includes('aria-label="Unblock Emeka"'))
  // a blocked student\'s league and XP are not kept, so none is drawn for them
  const blocked = html.slice(html.indexOf('data-testid="friend-blocked"'))
  assert.ok(!/Bronze league|XP/.test(visibleText(blocked)))
  // each name in these lists opens the same window as on the board
  assert.equal([...html.matchAll(/<button type="button" class="lg-who"/g)].length, 5, 'two friends, one asker, one asked and one blocked student; not the student\'s own row')
})

test('adding a friend: a labelled box that takes a code or a name, a button that is off until the box holds something usable, and a plain hint', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends' })
  const t = visibleText(html)
  assert.match(t, /Add a friend Type their friend code or their exact league name\. They get a request and choose whether to accept\./)
  assert.ok(html.includes('<label class="lg-field" for="lg-add">Friend code or league name</label>'))
  assert.ok(/<input id="lg-add"[^>]*maxLength="40"|<input id="lg-add"[^>]*maxlength="40"/.test(html))
  assert.ok(html.includes('aria-describedby="lg-add-hint"'))
  assert.ok(/<button type="submit"[^>]*disabled[^>]*>/.test(html) && /Send request/.test(t), 'nothing typed: the button is off')
  assert.match(t, /Ask your friend for the code on their Friends tab\./)
  assert.ok(html.includes('autoCapitalize="none"') || html.includes('autocapitalize="none"'))
})

test('a shared link puts the code in the box and says to check it, and never sends it by itself', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends', prefill: pidOf(9) })
  assert.ok(html.includes(`value="${pidOf(9)}"`))
  assert.match(visibleText(html), /A friend shared this code with you\. Check it, then send the request\./)
  assert.ok(!/<button type="submit"[^>]*disabled/.test(html), 'a good code can be sent')
  const bad = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends', prefill: '' })
  assert.ok(!/A friend shared this code/.test(visibleText(bad)))
})

test('the friend code is shown in two halves, spoken letter by letter, and is called what it is: not a password', async () => {
  const html = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends' })
  const t = visibleText(html)
  const code = pidOf(1)
  assert.ok(html.includes(`${code.slice(0, 4)} ${code.slice(4)}`))
  assert.ok(html.includes(`Your friend code is ${code.split('').join(' ')}`))
  assert.match(t, /It is not a password: it only lets them send you a request\./)
  assert.match(t, /Copy code/)
  assert.ok(html.includes('translate="no"'), 'a translator leaves the code alone')
})

test('the switch for friend requests tells the truth about what it does, and shows its state', async () => {
  const on = await draw({ status: 'ready', data: answerFor(FULL), tab: 'friends' })
  assert.match(visibleText(on), /Who can add you Let other students send me friend requests When this is off nobody can find you to add you\. Your friends stay, and you can still add other students\./)
  assert.ok(/<input type="checkbox" role="switch" checked=""/.test(on))
  const off = await draw({ status: 'ready', data: answerFor(viewOf({ requestsOn: false })), tab: 'friends' })
  assert.ok(/<input type="checkbox" role="switch"(?![^>]*checked)/.test(off), 'off when the server says requests are off')
})

test('at the limit of pending requests the box says so', async () => {
  const many = Array.from({ length: 20 }, (_, i) => ({ from_user: uid(1), to_user: uid(i + 20), created_at: at(1) }))
  const people = [...PEOPLE, ...Array.from({ length: 20 }, (_, i) => mem(i + 20, `Student ${i + 20}`, 0))]
  const view = friendsView({ me: ADA, week: WEEK, people, outgoing: many })
  const t = await text({ status: 'ready', data: answerFor(view), tab: 'friends' })
  assert.match(t, /You have 20 requests waiting\. Wait for answers, or take some back\./)
})

// ── the window about one student ────────────────────────────────────────────────────────────────

test('the window for a student you have no link with offers Add friend, Block and Report name', async () => {
  const html = await sheet(face(KOFI), viewOf())
  const t = visibleText(html)
  assert.ok(html.includes('role="dialog"') && html.includes('aria-modal="true"') && html.includes('aria-labelledby="lg-person-title"'))
  assert.match(t, /Kofi M Bronze league, 40 XP this week/)
  assert.match(t, /Add Kofi M as a friend to see each other on a private friends board\./)
  assert.match(t, /Add friend/)
  assert.match(t, /Block/)
  assert.match(t, /Report name/)
  assert.match(t, /Close/)
  assert.ok(html.includes('data-autofocus'), 'focus has somewhere to start')
  assert.ok(!/Remove friend|Take back request|Accept|Decline|Unblock/.test(t))
})

test('the window says who they are to you, and offers only what makes sense', async () => {
  const cases = [
    ['a friend', face(ZARA), /You and Zara B are friends\. You see each other on your friends board\./, /Remove friend/, [/Add friend/, /Take back/, /Accept/, /Unblock/]],
    ['someone who asked you', face(BISI), /Bisi sent you a friend request\./, /Accept[\s\S]*Decline|Accept.*Decline/, [/Add friend/, /Remove friend/, /Take back/]],
    ['someone you asked', face(TUNDE), /You sent Tunde a friend request\. There is no answer yet\./, /Take back request/, [/Add friend/, /Remove friend/, /Accept/]],
  ]
  for (const [name, person, line, button, never] of cases) {
    const t = visibleText(await sheet(person, FULL))
    assert.match(t, line, name)
    assert.match(t, button, name)
    for (const re of never) assert.ok(!re.test(t), `${name}: ${re}`)
    assert.match(t, /Block/, name)
    assert.match(t, /Report name/, name)
  }
  const blocked = visibleText(await sheet({ pid: EMEKA.pid, nickname: 'Emeka', avatar: BUDDY, tier: null }, FULL))
  assert.match(blocked, /You blocked Emeka\. They cannot send you requests\./)
  assert.match(blocked, /Unblock/)
  assert.ok(!/Add friend|Remove friend|Accept/.test(blocked))
  assert.ok(!/Block Report|Block\s+Report/.test(blocked), 'no second Block for someone already blocked')
  assert.ok(!/ league|XP this week/.test(blocked), 'a blocked student has no league or XP to show')
})

test('the window has no Report button when the page cannot report, and its words never show a code word', async () => {
  const html = await renderPage(PERSON, { props: { person: face(KOFI), view: viewOf(), onFriend: noop, onClose: () => {} } })
  assert.ok(!/Report name/.test(visibleText(html)))
  assert.ok(!/undefined|NaN|null|\[object/.test(visibleText(html)))
})

test('every request, the sheet, and the relation of a student are read from the same answer', () => {
  assert.equal(relationOf(FULL, ZARA.pid), 'friend')
  assert.equal(relationOf(FULL, BISI.pid), 'incoming')
  assert.equal(relationOf(FULL, TUNDE.pid), 'outgoing')
  assert.equal(relationOf(FULL, EMEKA.pid), 'blocked')
  assert.equal(relationOf(FULL, KOFI.pid), 'friend')
  assert.equal(relationOf(FULL, ADA.pid), 'self')
  assert.equal(relationOf(FULL, pidOf(30)), 'none')
})

// ── the line under the board ────────────────────────────────────────────────────────────────────

test('the line under the friends board says where the student stands, and what it takes to pass the next friend', () => {
  const view = rows => ({ ready: true, board: rows.map(([name, xp, you], i) => ({ pid: pidOf(i + 1), nickname: name, xp, rank: i + 1, you: !!you })) })
  assert.equal(friendsLine(view([['Ada', 100, true]])), '', 'alone: nothing to compare with')
  assert.equal(friendsLine(view([['Ada', 100, true], ['Zara', 50]])), 'You are first among your friends this week.')
  assert.equal(friendsLine(view([['Zara', 100], ['Ada', 100, true]])).startsWith('You are 2nd of 2'), true)
  assert.equal(friendsLine(view([['Ada', 100, true], ['Zara', 100]])), 'You and Zara are level at the top this week.')
  assert.equal(friendsLine(view([['Zara', 300], ['Kofi', 120], ['Ada', 100, true]])), 'You are 3rd of 3 this week. Earn 21 more XP to pass Kofi.')
  assert.equal(friendsLine(view([['Zara', 300], ['Ada', 299, true]])), 'You are 2nd of 2 this week. Earn 2 more XP to pass Zara.')
  assert.equal(friendsLine(null), '')
  assert.equal(friendsLine({ ready: false }), '')
  assert.equal(friendsLine({ ready: true, board: [] }), '')
})

// ── the card on Today ───────────────────────────────────────────────────────────────────────────

test('on Today the card says how many friend requests are waiting and opens the Friends tab; with none it is the same as before', async () => {
  const base = answerFor(null)
  const draw2 = data => renderPage(CARD, { named: 'LeagueCardView', props: { status: 'ready', data, now: NOW } })
  const one = await draw2({ ...base, friends: { ready: true, requests: 1 } })
  assert.match(visibleText(one), /1 friend request is waiting/)
  assert.ok(one.includes('href="/league?tab=friends"'))
  const three = await draw2({ ...base, friends: { ready: true, requests: 3 } })
  assert.match(visibleText(three), /3 friend requests are waiting/)
  for (const friends of [{ ready: true, requests: 0 }, { ready: false, why: 'missing' }, undefined]) {
    const html = await draw2({ ...base, ...(friends ? { friends } : {}) })
    assert.ok(html.includes('href="/league"'), JSON.stringify(friends))
    assert.ok(!/friend request/.test(visibleText(html)))
  }
})

// ── all of it, together ─────────────────────────────────────────────────────────────────────────

test('no friends screen draws an emoji, a stray code word, an id or an address', async () => {
  const states = [
    { status: 'ready', data: answerFor(FULL) },
    { status: 'ready', data: answerFor(FULL), tab: 'friends' },
    { status: 'ready', data: answerFor(viewOf()), tab: 'friends' },
    { status: 'ready', data: answerFor(viewOf({ requestsOn: false })), tab: 'friends', prefill: pidOf(9) },
  ]
  const pages = [...await Promise.all(states.map(draw)), await sheet(face(ZARA), FULL), await sheet(face(KOFI), FULL), await sheet({ pid: EMEKA.pid, nickname: 'Emeka', avatar: BUDDY, tier: null }, FULL)]
  for (const html of pages) {
    const t = visibleText(html)
    assert.ok(!/\p{Extended_Pictographic}/u.test(t), `emoji in: ${t.slice(0, 80)}`)
    assert.ok(!/undefined|NaN|\[object|null/.test(t), `a code word in: ${t.slice(0, 120)}`)
    assert.ok(!/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}/.test(html), 'no account id in the page')
    assert.ok(!/@[a-z0-9-]+\.[a-z]{2,}/i.test(html), 'no address in the page')
    assert.ok(!/ he | she | his | her |himself|herself/i.test(` ${t} `), 'no pronouns: names are used')
  }
})

test('the files hold no emoji, and name every dialog and region for screen readers', () => {
  for (const file of [FRIENDS, PERSON, 'src/components/League/useFriendAction.js']) {
    const source = readFileSync(file, 'utf8')
    assert.ok(!/\p{Extended_Pictographic}/u.test(source), `${file} has an emoji`)
  }
  const person = readFileSync(PERSON, 'utf8')
  assert.ok(/role="dialog"/.test(person) && /aria-modal="true"/.test(person) && /useModal\(root, onClose\)/.test(person))
  const index = readFileSync(SCREEN, 'utf8')
  assert.ok(/role="tablist"/.test(index) && /role="tab"/.test(index) && /ArrowRight/.test(index) && /ArrowLeft/.test(index), 'tabs work with the arrow keys')
  assert.ok(/useSearchParams/.test(index) && /tab=friends|'friends'/.test(index), 'the tab is part of the address')
  assert.ok(!/localStorage|sessionStorage|document\.cookie/.test(readFileSync(FRIENDS, 'utf8') + person + index), 'nothing is kept on the device')
})
