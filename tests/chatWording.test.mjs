// What the privacy page, the terms, the help centre, the delete-account page, "What's new" and the docs say about chat are promises to students
// (and, for Google Play, to Google). These tests tie them to the limits in the code, so changing a number (how many messages are kept, how
// many go into a report, how long a message may be) fails here until the words are changed too.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { renderPage, visibleText, loadModule } from './helpers/render.mjs'

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const { CHAT, CHAT_RULES } = await loadModule('src/lib/chat.js')
const { WHATS_NEW } = await loadModule('src/lib/trustData.js')
const { ACCOUNT_TABLES } = await loadModule('src/lib/account.js')

const PAGES = {
  privacy: ['src/components/game/Privacy.jsx', '/privacy'],
  terms: ['src/components/trust/Terms.jsx', '/terms'],
  help: ['src/components/trust/Help.jsx', '/help'],
  deleteAccount: ['src/components/trust/DeleteAccount.jsx', '/delete-account'],
}
const words = {}
for (const [name, [file, route]] of Object.entries(PAGES)) words[name] = visibleText(await renderPage(file, { route }))

/** Every number that follows (or precedes) a word in the text, for example numbersBefore(t, 'messages') for "the last 12 messages". */
const numbersBefore = (text, word) => [...text.matchAll(new RegExp(`(\\d+)\\s+(?:more\\s+)?${word}`, 'gi'))].map(m => Number(m[1]))
const numbersAfter = (text, word) => [...text.matchAll(new RegExp(`${word}\\s+(\\d+)`, 'gi'))].map(m => Number(m[1]))

// ── the pages ───────────────────────────────────────────────────────────────────────────────────

test('the privacy page says what chat keeps, who can read it, and that it is not end-to-end encrypted', () => {
  const t = words.privacy
  assert.match(t, /Chat between friends is off until you turn it on/)
  assert.match(t, /Your chats with friends, only if you turn chat on/)
  assert.match(t, /not end-to-end encrypted/i)
  assert.match(t, /Only you and your friend can read a chat/)
  assert.match(t, /We do not read chats/)
  assert.match(t, /Turning chat off does not delete your messages/)
  assert.match(t, /deleted when you remove the friend or block them, when either of you leaves the league, and when either of you deletes an account/)
  assert.match(t, /Turn chat on or off whenever you like/)
})

test('the numbers in the privacy page, the terms and the help centre are the numbers the chat really uses', () => {
  for (const name of ['privacy', 'terms', 'help']) {
    const t = words[name]
    for (const n of numbersAfter(t, 'newest')) assert.equal(n, CHAT.keep, `${name}: "newest ${n}" is not the ${CHAT.keep} messages that are kept`)
    for (const n of numbersAfter(t, 'last')) assert.equal(n, CHAT.reportMessages, `${name}: "last ${n}" is not the ${CHAT.reportMessages} messages that go into a report`)
    for (const n of numbersBefore(t, 'characters')) assert.equal(n, CHAT.maxLength, `${name}: "${n} characters" is not the length of a message`)
  }
  // and they are said at all: the privacy page and the terms name the 100 and the 12, the help centre the 300 as well
  assert.ok(numbersAfter(words.privacy, 'newest').includes(CHAT.keep) && numbersAfter(words.privacy, 'last').includes(CHAT.reportMessages))
  assert.ok(numbersAfter(words.terms, 'newest').includes(CHAT.keep) && numbersAfter(words.terms, 'last').includes(CHAT.reportMessages))
  assert.ok(numbersBefore(words.help, 'characters').includes(CHAT.maxLength) && numbersAfter(words.help, 'newest').includes(CHAT.keep))
})

test('the terms have a Chat between friends section with the rules students agree to', () => {
  const t = words.terms
  assert.match(t, /Chat between friends/)
  for (const needed of ['optional and off until you turn it on', 'only the two of you can read', 'phone numbers, email addresses, home addresses, passwords or social media accounts', 'block the student', 'the student you report is not told who reported them', 'not end-to-end encrypted', 'turn chat off for a student who breaks these rules']) {
    assert.ok(t.includes(needed), `the terms should say "${needed}"`)
  }
  assert.match(t, /The weekly league, friends and chat are optional/)
})

test('the in-app chat rules and the terms agree: nothing the screen promises is missing from the terms', () => {
  const rules = CHAT_RULES.join(' ').toLowerCase()
  // the screen's rules mention personal details and being kind; the terms must too
  assert.match(rules, /kind|rude|bully|respect/)
  assert.match(rules, /personal|phone|address|contact/)
  assert.match(words.terms, /Be kind/)
  assert.match(words.terms, /Do not share personal details/)
})

test('the help centre answers the three questions a student or a parent asks about chat', () => {
  const t = words.help
  assert.match(t, /How does chat with friends work\?/)
  assert.match(t, /Someone is rude in chat, or asks for my details\. What do I do\?/)
  assert.match(t, /Can ELLTPulse read my chats\?/)
  assert.match(t, /never share your phone number, email address, home address or password/)
  assert.match(t, /We do not read them/)
})

test('deleting an account says that chats and chat reports go too', () => {
  assert.match(words.deleteAccount, /your chats with them/)
  assert.match(words.deleteAccount, /any chat reports/)
})

test('no chat sentence uses he, she, his or her for a student', () => {
  const sentences = text => text.split(/(?<=[.?!])\s+/).filter(s => /\bchat/i.test(s))
  for (const name of ['privacy', 'terms', 'help', 'deleteAccount']) {
    for (const s of sentences(words[name])) assert.ok(!/\b(he|she|his|her|himself|herself)\b/i.test(s), `${name}: "${s.slice(0, 80)}" uses a pronoun for someone`)
  }
})

// ── What's new and the page dates ─────────────────────────────────────────────────────────────

test("What's new announces chat, newest first, with the same promise as the screens", () => {
  const first = WHATS_NEW.find(n => /^Chat with your friends/.test(n.title))
  assert.match(first.date, /^\d{4}-\d{2}-\d{2}$/)
  assert.match(first.title, /^Chat with your friends/)
  assert.match(first.title, /off until you turn it on/)
  assert.match(first.title, /Only the two of you can read a chat/)
  assert.match(first.title, /Report/)
  const dates = WHATS_NEW.map(n => n.date)
  assert.deepEqual([...dates].sort().reverse(), dates, 'the list is newest first')
})

test('the pages whose wording changed for chat say they were updated on or after the day chat was announced', () => {
  const seo = read('src/lib/seo.js')
  const announced = WHATS_NEW.find(n => /^Chat with your friends/.test(n.title)).date
  for (const file of ['src/components/game/Privacy.jsx', 'src/components/trust/Terms.jsx', 'src/components/trust/DeleteAccount.jsx']) {
    const m = read(file).match(/const UPDATED = '(\d{1,2}) ([A-Za-z]+) (\d{4})'/)
    assert.ok(m, `${file} has an UPDATED date`)
    const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(m[2]) + 1
    const iso = `${m[3]}-${String(month).padStart(2, '0')}-${m[1].padStart(2, '0')}`
    assert.ok(seo.includes(`modified: '${iso}'`), `${file} says ${iso}, which no page in src/lib/seo.js has as its modified date`)
    assert.ok(iso >= announced, `${file} says it was updated on ${iso}, before chat was announced on ${announced}: change the date when the wording changes`)
  }
})

// ── the docs ───────────────────────────────────────────────────────────────────────────────────

const CHAT_DOC = read('docs/CHAT.md')

test('the chat guide quotes the real limits', () => {
  for (const needed of [`${CHAT.maxLength} characters`, `newest ${CHAT.keep}`, `${CHAT.perMinute} messages a minute`, `last ${CHAT.reportMessages} messages`, `${CHAT.maxOpenReports} reports`, `${CHAT.repeatMs / 1000} seconds`, `${CHAT.idleStopMs / 60000} minutes`]) {
    assert.ok(CHAT_DOC.includes(needed), `docs/CHAT.md should say "${needed}"`)
  }
  const seconds = CHAT.poll.map(ms => ms / 1000)
  assert.ok(CHAT_DOC.includes(`after ${seconds[0]}, then ${seconds[1]}, then ${seconds[2]} seconds, then every ${seconds[3]}`), 'docs/CHAT.md describes the polling steps in CHAT.poll')
  assert.ok(CHAT_DOC.includes('docs/sql/chat.sql') && CHAT_DOC.includes('`CHAT` = `off`'))
})

test('the chat guide names every table, endpoint and Admin action, and every file it points to exists', () => {
  for (const table of ['chat_prefs', 'chat_messages', 'chat_threads', 'chat_reports']) {
    assert.ok(CHAT_DOC.includes('`' + table + '`'), `docs/CHAT.md should describe ${table}`)
    assert.ok(ACCOUNT_TABLES.some(t => t.table === table), `${table} is deleted with an account`)
    assert.ok(read('docs/ACCOUNT.md').includes('`' + table + '`'), `docs/ACCOUNT.md should list ${table} in the steps for a request that comes by email`)
    assert.ok(read('docs/sql/chat.sql').includes(table), `${table} is in docs/sql/chat.sql`)
  }
  for (const action of ['thread', 'send', 'report', 'chat_set', 'chat_dismiss', 'chat_ban']) assert.ok(CHAT_DOC.includes('`' + action + '`'), `docs/CHAT.md should name the ${action} action`)
  const paths = new Set([...CHAT_DOC.matchAll(/`((?:src|api|docs|tests|worker)\/[A-Za-z0-9_./-]+)`/g)].map(m => m[1]))
  assert.ok(paths.size >= 10, 'the guide points to the code')
  for (const p of paths) assert.ok(existsSync(new URL('../' + p, import.meta.url)), `docs/CHAT.md points to ${p}, which does not exist`)
  for (const m of CHAT_DOC.matchAll(/\]\(([^)#]+?)(?:#[^)]*)?\)/g)) {
    if (/^https?:/.test(m[1])) continue
    assert.ok(existsSync(new URL('../docs/' + m[1], import.meta.url)), `docs/CHAT.md links to ${m[1]}, which does not exist`)
  }
})

test('the other guides point to the chat guide, and none of them still says chat is not built', () => {
  for (const file of ['README.md', 'docs/LEAGUE.md', 'docs/FRIENDS.md', 'docs/ADMIN.md', 'docs/ACCOUNT.md', 'docs/PLAY.md', 'docs/CLOUDFLARE.md']) {
    assert.ok(read(file).includes('CHAT.md'), `${file} should point to docs/CHAT.md`)
  }
  assert.ok(!/chat[^.]{0,60}(is planned|planned and \*\*not built|will be built|not built yet)/i.test(read('docs/LEAGUE.md') + read('docs/FRIENDS.md') + read('README.md')), 'a guide still says chat is planned')
  assert.ok(!read('docs/PLAY.md').includes('no messages between students'), 'the Play guide still says students cannot message each other')
})

test('the Play guide tells Google the truth about messages between students', () => {
  const play = read('docs/PLAY.md')
  assert.match(play, /text messages/)
  assert.match(play, /Report/i)
  assert.match(play, /Block/)
  assert.match(play, /never tick a group under 13/)
})
