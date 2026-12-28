// What the weekly league screens show (src/components/League): drawn to HTML inside Node, once for every state the server can answer with.
// What the server may put in an answer is tested in leagueApi.test.mjs; this file is about what a student reads, and that nothing else is drawn.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderPage, visibleText, loadModule } from './helpers/render.mjs'
import { boardView, rankBoard, weekEnd } from '../src/lib/league.js'

const SCREEN = 'src/components/League/index.jsx'
const CARD = 'src/components/League/Card.jsx'
const WEEK = '2026-12-28'
const NOW = Date.parse('2026-12-30T12:00:00Z')             // Wednesday noon: 4.5 days before the week ends
const BUDDY = { v: 1, buddy: 'cat', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime' }

const mem = (n, name, xp, extra = {}) => ({ user_id: `u${n}`, pid: `pid${n}`.padEnd(8, 'x'), nickname: name, nick_key: name.toLowerCase(), avatar: BUDDY, tier: 1, grp: 1, week_xp: xp, xp_at: `2026-12-28T0${n}:00:00Z`, hidden: false, name_changed_at: null, last_week: null, ...extra })
/** What the server answers for a member, built with the same rules it uses. */
function answerFor(me, others, { open = 1 } = {}) {
  const ranked = me.grp ? rankBoard([me, ...others], { tier: me.tier, open }) : []
  return { ok: true, ready: true, ...boardView({ member: me, ranked, week: WEEK, open, now: NOW }) }
}
const draw = (props, extra = {}) => renderPage(SCREEN, { named: 'LeagueScreen', route: '/league', props: { now: NOW, avatar: BUDDY, ...props }, ...extra })
const text = async props => visibleText(await draw(props))
const card = async (props, now = NOW) => visibleText(await renderPage(CARD, { named: 'LeagueCardView', props: { now, ...props } }))

const ADA = mem(1, 'Ada Star', 120)
const BOARD = [mem(2, 'Zara B', 300), mem(3, 'Kofi M', 40), mem(4, 'Tunde', 0)]

// ── the states that are not a board ─────────────────────────────────────────────────────────────────────────

test('while loading, when the call fails, when the league is closed and when someone was removed, the page says so in plain words', async () => {
  assert.match(await text({ status: 'loading' }), /Loading the league/)
  const failed = await text({ status: 'failed' })
  assert.match(failed, /Could not load the league/)
  assert.match(failed, /Try again/)
  assert.match(failed, /Your practice is not affected/)
  const off = await text({ status: 'off' })
  assert.match(off, /The weekly league is not open yet/)
  assert.match(off, /Back to Today/)
  const removed = await text({ status: 'ready', data: { ok: true, ready: true, member: null, removed: true } })
  assert.match(removed, /You are not in the league/)
  assert.match(removed, /Open Help/)
  for (const t of [failed, off, removed]) assert.ok(!/undefined|null|\[object|error_|not_member|server_error/i.test(t), t)
})

test('someone who has not joined is asked for a nickname, told what others see, and can only join with a name the rules accept', async () => {
  const data = { ok: true, ready: true, member: null, open: 1 }
  const html = await draw({ status: 'ready', data, initialName: 'Brave Husky 42' })
  const t = visibleText(html)
  assert.match(t, /Weekly league/)
  assert.match(t, /Pick your league name/)
  assert.match(t, /Do not use your real name/)
  assert.match(t, /Looks good\. Other students will see "Brave Husky 42"\./)
  assert.match(t, /What other students can see/)
  assert.match(t, /Your league name and your buddy picture/)
  assert.match(t, /They never see your real name, your email, your scores or your answers/)
  assert.match(t, /How it works/)
  assert.match(t, /Join the league/)
  assert.ok(html.includes('value="Brave Husky 42"'))
  assert.ok(!/<button[^>]*disabled[^>]*>\s*Join the league/.test(html), 'a good name can be sent')
  assert.ok(/href="\/privacy"/.test(html), 'the privacy page is one tap away')

  for (const [name, message] of [['Fuck you', /That name is not allowed here/], ['ab', /Use at least 3 characters/], ['Call 08035551212', /Use at most 4 numbers/], ['Admin Tola', /That name is not allowed here/]]) {
    const bad = await draw({ status: 'ready', data, initialName: name })
    assert.match(visibleText(bad), message, name)
    assert.ok(/<button[^>]*disabled[^>]*>\s*Join the league/.test(bad) || /<button[^>]*type="submit"[^>]*disabled/.test(bad), `${name}: cannot be sent`)
    assert.ok(bad.includes('aria-invalid="true"'), 'the field says it is wrong')
  }
})

test('the first screen explains the rules with the same numbers the server uses', async () => {
  const t = await text({ status: 'ready', data: { ok: true, ready: true, member: null, open: 1 }, initialName: 'Brave Husky 42' })
  assert.match(t, /up to 30 students/)
  assert.match(t, /Everyone starts in Bronze/)
  assert.match(t, /at most 10, with at least 50 XP each/)
  assert.match(t, /the bottom 5 move down/)
  assert.match(t, /each time 15 more students join/)
  assert.match(t, /After 2 weeks with no XP you rest/)
})

// ── a board ──────────────────────────────────────────────────────────────────────────────────────────────────

test('a board shows everyone in rank order, marks the student\'s own row, and offers a flag on the others only', async () => {
  const data = answerFor(ADA, BOARD)
  const html = await draw({ status: 'ready', data, onReport: () => {} })
  const t = visibleText(html)
  assert.match(t, /Bronze league/)
  assert.match(t, /4 students on your board/)
  assert.match(t, /2nd of 4/)
  assert.match(t, /Ada Star, 120 XP this week/)
  const rows = [...html.matchAll(/data-testid="league-row"/g)].length
  assert.equal(rows, 4)
  const order = [...html.matchAll(/class="lg-name"><span class="lg-sr">([^<]*)<\/span>([^<]*)/g)].map(m => `${m[1].trim()} ${m[2]}`)
  assert.deepEqual(order, ['1st: Zara B', '2nd: Ada Star', '3rd: Kofi M', '4th: Tunde'])
  assert.equal([...html.matchAll(/class="lg-you"/g)].length, 1)
  assert.equal([...html.matchAll(/class="lg-flag"/g)].length, 3, 'one flag for each of the others')
  assert.ok(html.includes('aria-label="Report the name Zara B"'))
  assert.ok(!html.includes('aria-label="Report the name Ada Star"'), 'no flag on your own row')
  assert.match(t, /Tap the flag next to it to report it/)
  assert.match(t, /Your league name/)
  assert.match(t, /Leave the league/)
})

test('the buddy of every student on the board is drawn, and only from the fixed parts', async () => {
  const html = await draw({ status: 'ready', data: answerFor(ADA, BOARD) })
  assert.ok([...html.matchAll(/data-avatar="cat-blue-wink-none-lime"/g)].length >= 5, 'four rows and the card of the student')
  assert.ok(!/<img/i.test(html), 'no picture is ever loaded from outside')
})

test('the student is told in one line where they stand: moving up, needing more XP, moving down, or staying', async () => {
  const line = async (me, others, open) => visibleText(await renderPage(SCREEN, { named: 'LeagueScreen', props: { status: 'ready', data: answerFor(me, others, { open }), now: NOW, avatar: BUDDY } })).match(/data-testid="league-line"|(Moving up to \w+ on Monday|Earn \d+ more XP to move up|In the group that moves down[^.]*\.|Staying in this league for now[^.]*|Resting\. [^.]*\.)/)?.[0]
  // first of four with 300 XP, and a second league is open
  assert.equal(await line(mem(1, 'Ada Star', 300), [mem(2, 'Zara B', 100), mem(3, 'Kofi M', 40), mem(4, 'Tunde', 0)], 2), 'Moving up to Silver on Monday')
  // top of the board but only 20 XP: 30 short
  assert.equal(await line(mem(1, 'Ada Star', 20), [mem(2, 'Zara B', 10), mem(3, 'Kofi M', 5), mem(4, 'Tunde', 1)], 2), 'Earn 30 more XP to move up')
  // last in Silver with nothing earned
  assert.match(await line(mem(1, 'Ada Star', 0, { tier: 2 }), [mem(2, 'Zara B', 90, { tier: 2 }), mem(3, 'Kofi M', 40, { tier: 2 })], 2), /^In the group that moves down/)
  // the middle of a board, and only one league
  assert.match(await line(mem(1, 'Ada Star', 80), [mem(2, 'Zara B', 100), mem(3, 'Kofi M', 40)], 1), /^Staying in this league for now/)
})

test('the groups that move are named above their first row, and the top league says no higher one is open', async () => {
  const silver = (n, name, xp) => mem(n, name, xp, { tier: 2 })
  const me = silver(1, 'Ada Star', 300)
  const others = [silver(2, 'Zara B', 200), silver(3, 'Kofi M', 120), silver(4, 'Tunde', 90), silver(5, 'Bisi', 60), silver(6, 'Chi', 20), silver(7, 'Dayo', 0)]
  const html = await draw({ status: 'ready', data: answerFor(me, others, { open: 3 }) })
  assert.equal([...html.matchAll(/class="lg-zone up"/g)].length, 1)
  assert.equal([...html.matchAll(/class="lg-zone down"/g)].length, 1)
  assert.ok(html.indexOf('lg-zone up') < html.indexOf('data-testid="league-row"'), 'above the first row')
  assert.ok(html.indexOf('lg-zone down') > html.indexOf('lg-zone up'), 'and the group that moves down comes after')
  const t = visibleText(html)
  assert.match(t, /Moving up on Monday/)
  assert.match(t, /Moving down on Monday/)
  const top = await text({ status: 'ready', data: answerFor(mem(1, 'Ada Star', 80), [mem(2, 'Zara B', 100)], { open: 1 }) })
  assert.match(top, /This is the highest league open for now\. More leagues open as more students join/)
})

test('the time left, the end of the week and what last week did are on the page', async () => {
  const me = mem(1, 'Ada Star', 120, { last_week: { week: '2026-12-21', rank: 3, of: 20, xp: 410, from: 1, to: 2, move: 'up' }, tier: 2 })
  const t = await text({ status: 'ready', data: answerFor(me, BOARD.map(m => ({ ...m, tier: 2 })), { open: 3 }) })
  assert.match(t, /4 days 12 hours left this week/)
  assert.match(t, /The week ends on \w+day/)
  assert.match(t, /Last week you finished 3rd of 20 and moved up to Silver\./)
  assert.match(t, /Silver league/)
})

test('someone resting is told how to get back, and is shown no board', async () => {
  const me = mem(1, 'Ada Star', 0, { grp: null })
  const html = await draw({ status: 'ready', data: answerFor(me, []) })
  const t = visibleText(html)
  assert.match(t, /You are resting this week/)
  assert.match(t, /Resting/)
  assert.match(t, /Earn some XP and you will be put on a board/)
  assert.equal([...html.matchAll(/data-testid="league-row"/g)].length, 0)
})

test('a name that can be changed is a form; one that was just changed says when it can be changed again', async () => {
  const free = await draw({ status: 'ready', data: answerFor(ADA, BOARD) })
  assert.match(visibleText(free), /You can change it once a week/)
  assert.ok(/<button[^>]*disabled[^>]*>\s*Save name/.test(free), 'nothing to save until the name differs')
  const changed = { ...ADA, name_changed_at: '2026-12-29T00:00:00Z' }
  const t = await text({ status: 'ready', data: answerFor(changed, BOARD) })
  assert.match(t, /You can pick a different name again on \w+day/)
})

test('no screen of the league draws an emoji, a stray word from the code, or anything about the student beyond what the answer holds', async () => {
  const states = [
    { status: 'loading' }, { status: 'failed' }, { status: 'off' },
    { status: 'ready', data: { ok: true, ready: true, member: null, open: 2 }, initialName: 'Brave Husky 42' },
    { status: 'ready', data: answerFor(ADA, BOARD, { open: 2 }) },
    { status: 'ready', data: answerFor(mem(1, 'Ada Star', 0, { grp: null }), []) },
  ]
  for (const props of states) {
    const t = await text(props)
    assert.ok(!/\p{Extended_Pictographic}/u.test(t), `emoji in: ${t.slice(0, 80)}`)
    assert.ok(!/undefined|NaN|\[object|null/.test(t), `a code word in: ${t.slice(0, 120)}`)
  }
})

// ── the card on Today ────────────────────────────────────────────────────────────────────────────────────────

test('on Today a student who has not joined is invited, and one who has sees where they stand', async () => {
  const invite = await renderPage(CARD, { named: 'LeagueCardView', props: { status: 'ready', data: { ok: true, ready: true, member: null, open: 1 } } })
  assert.match(visibleText(invite), /Weekly league Join other students and climb the board with the XP you earn\./)
  assert.ok(invite.includes('href="/league"'))
  const data = answerFor(mem(1, 'Ada Star', 120, { tier: 2 }), [mem(2, 'Zara B', 300, { tier: 2 }), mem(3, 'Kofi M', 40, { tier: 2 })], { open: 3 })
  const status = await card({ status: 'ready', data })
  assert.match(status, /Silver league 2nd of 3, 120 XP, 4 days 12 hours left/)
  const resting = await card({ status: 'ready', data: answerFor(mem(1, 'Ada Star', 0, { grp: null }), []) })
  assert.match(resting, /Bronze league Resting\. Earn some XP to get back on a board\./)
})

test('the card shows nothing while loading, when the league is closed, when the call failed, and for someone who was removed', async () => {
  for (const props of [{ status: 'loading' }, { status: 'idle' }, { status: 'off' }, { status: 'failed' }, { status: 'ready', data: { ok: true, ready: true, member: null, removed: true } }, { status: 'ready', data: null }]) {
    assert.equal(await card(props), '', JSON.stringify(props))
  }
})

// ── reading the server's answers ─────────────────────────────────────────────────────────────────────────────

const ENV = { VITE_SUPABASE_URL: 'https://sb.example', VITE_SUPABASE_ANON_KEY: 'anon' }

test('an answer is read as a member, a stranger, a removed student, a closed league, or a failed call', async () => {
  const { isMember, isRemoved, stateOf } = await loadModule('src/lib/leagueApi.js', ENV)
  const member = answerFor(ADA, BOARD)
  assert.equal(isMember(member), true)
  assert.equal(isMember({ ok: true, ready: true, member: null, open: 1 }), false)
  assert.equal(isMember(null), false)
  assert.equal(isMember({ me: 'x' }), false)
  assert.equal(isRemoved({ member: null, removed: true }), true)
  assert.equal(isRemoved(member), false)
  assert.deepEqual(stateOf({ ok: true, ready: false, why: 'off' }), { status: 'off', data: null })
  assert.equal(stateOf(member).status, 'ready')
  for (const bad of [null, undefined, { ok: false, error: 'network' }, { ok: false, status: 500 }, { ok: true }, 'text']) assert.equal(stateOf(bad).status, 'failed', JSON.stringify(bad))
})

test('a call with nobody signed in is refused on the device, without asking the server', async () => {
  const mod = await loadModule('src/lib/leagueApi.js', ENV)
  const real = globalThis.fetch
  let asked = 0
  globalThis.fetch = async () => { asked++; return new Response('{}') }
  try {
    const out = await mod.callLeague('board')
    assert.deepEqual([out.ok, out.status, out.error], [false, 401, 'unauthorized'])
    assert.equal(asked, 0)
  } finally { globalThis.fetch = real }
  mod.forgetLeagueAnswer()
})

// ── how the pages are reached ────────────────────────────────────────────────────────────────────────────────

test('the league is linked from the account menu, has its own address, and Today shows its card', () => {
  const read = p => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
  assert.match(read('src/components/Nav.jsx'), /label: 'Weekly League', to: '\/league'/)
  assert.match(read('src/App.jsx'), /<Route path="\/league"/)
  assert.match(read('src/App.jsx'), /useLeagueSync\(/)
  assert.match(read('src/components/Today.jsx'), /<LeagueCard /)
  assert.ok(weekEnd(WEEK) > NOW)
})
