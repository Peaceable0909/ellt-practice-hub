// Chat between friends in the weekly league (docs/CHAT.md): the rules, and the shape of what a student is shown, in one place.
//
// Chat is for friends only: two students who are friends (src/lib/friends.js) and who have BOTH switched chat on. Nobody has chat on until
// they choose it (students may be as young as 13), a student can block or report a friend at any time, and the team can turn chat off for a
// student. A message is plain text of at most 300 characters. No pictures, no files, no links.
//
// Like src/lib/league.js this is plain code (no network, no browser, no clock unless it is passed one), so the server, the screens and the
// tests share it. The server side is src/lib/chatServer.js and the endpoint is api/chat.js.

/** The numbers chat runs on. The first two are also in docs/sql/chat.sql (a test keeps them together). */
export const CHAT = Object.freeze({
  maxLength: 300,        // characters in one message
  keep: 100,             // messages kept for one pair of friends: the newest ones
  page: 100,             // messages sent when a chat is opened (all that are kept)
  perMinute: 12,         // messages one student can send to one friend in a minute
  repeatMs: 20000,       // the same text twice in a row inside this time is refused
  reportMessages: 12,    // messages copied into a report
  maxOpenReports: 20,    // reports one student can have waiting for the team
  // How long a chat that is open waits before it looks for new messages: soon while something is happening, less and less often while
  // nothing is. The server also slows a student down to one call every half second.
  poll: Object.freeze([6000, 10000, 20000, 40000]),
  idleStopMs: 15 * 60 * 1000,   // looking stops after this long without the student doing anything on the page
  burstGapMs: 500,       // two calls from one student closer than this are the page asking twice, not a person
})

const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)

// ── what may be written ─────────────────────────────────────────────────────────────────────────

// The word lists work on whole words, so that ordinary words are not caught by accident (the town of Scunthorpe, "class", "cocktail",
// "assess"): INSIDE words are never part of a normal word, START words begin a word, ALONE words are only blocked when they stand alone.
// Letters swapped for numbers or signs (f*ck, sh1t), repeated letters (fuuuck) and spaced-out letters (f u c k) are looked through.
// This is a first line, not a promise: every chat has a Report button and a Block button, and the team can turn chat off for a student.
const INSIDE = [
  'fuck', 'bitch', 'whore', 'pussy', 'asshole', 'bastard', 'dildo', 'blowjob', 'handjob', 'masturbat', 'vagina', 'faggot', 'cocksuck',
  'jerkoff', 'shithead', 'shitface', 'dickhead', 'bullshit', 'motherfuck', 'wanker', 'dumbass', 'jackass',
]
const START = ['cunt', 'nigga', 'nigger', 'retard(?!ant)']
const ALONE = [
  'shit', 'shits', 'shitty', 'sex', 'sexy', 'dick', 'dicks', 'cock', 'cocks', 'penis', 'ass', 'arse', 'anus', 'tit', 'tits', 'boob', 'boobs',
  'slut', 'sluts', 'wank', 'twat', 'porn', 'porno', 'rape', 'rapes', 'raped', 'rapist', 'rapists', 'horny', 'nude', 'nudes', 'fap', 'milf', 'kkk',
  'fag', 'fags', 'chink', 'kike', 'spic', 'wetback', 'tranny', 'coon', 'paki', 'fuk', 'fck', 'fvck', 'phuck', 'fuc', 'biatch', 'bytch', 'shyt',
]
// Words that are aimed at a person ("go die", "I will hurt you") are looked for as phrases
const PHRASES = [
  /\bkill\s*(?:your\s*self|ur\s*self|yourself|urself)\b/, /\bkys\b/, /\bgo\s+die\b/, /\bhope\s+you\s+die\b/,
  /\b(?:i\s*will|i'?ll|im\s+going\s+to|i\s*am\s+going\s+to)\s+(?:kill|hurt|beat|rape)\s+you\b/,
]

// Each run of one letter in a listed word may be longer when typed: "fuuuck" and "asss" are caught, but "as" is not "ass"
const spread = word => word.replace(/([a-z])\1*(?![^(]*\))/g, (run, ch) => `${ch}{${run.length},}`)
const IN = new RegExp(INSIDE.map(spread).join('|'))
const BEGIN = new RegExp(`^(?:${START.map(spread).join('|')})`)
const SOLO = new RegExp(`^(?:${ALONE.map(spread).join('|')})$`)

const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g', '@': 'a', $: 's', '!': 'i', '+': 't' }
const unleet = token => (/[a-z]/.test(token) ? token.replace(/[0-9@$!+]/g, c => LEET[c] || c) : token)

// A word with * in it ("f*ck", "sh*t"): the stars match any letter, but at least two letters of the word must really be there
const maskedHas = (token, word) => {
  for (let i = 0; i + word.length <= token.length; i++) {
    let real = 0
    let fits = true
    for (let j = 0; j < word.length && fits; j++) {
      const c = token[i + j]
      if (c === '*') continue
      if (c === word[j]) real++; else fits = false
    }
    if (fits && real >= 2 && real * 2 >= word.length) return true
  }
  return false
}
const maskedIs = (token, word) => token.length === word.length && maskedHas(token, word)
const EDGES = /^[!+$@*]+|[!+$@*]+$/g

function badToken(raw) {
  const bare = raw.replace(EDGES, '')
  if (bare.length < 2) return false
  // a * stands for a letter ("f*ck", "sh*t")
  if (bare.includes('*')) {
    const flat = bare.replace(/\*+/g, '*')
    return ALONE.some(w => maskedIs(flat, w) || maskedIs(bare, w)) || INSIDE.some(w => maskedHas(flat, w) || maskedHas(bare, w))
  }
  for (const t of new Set([raw, unleet(raw), bare, unleet(bare)])) {
    if (IN.test(t) || BEGIN.test(t) || SOLO.test(t)) return true
  }
  return false
}

/** Does this text have words that should not be sent to another student (after looking through look-alike letters)? */
export function blockedText(text) {
  const plain = String(text ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  const tokens = plain.split(/[^a-z0-9@$!+*']+/).map(t => t.replace(/'/g, '')).filter(Boolean)
  if (tokens.some(badToken)) return true
  // letters spelled out one at a time ("s h i t", "f.u.c.k") make a whole word as well
  let run = ''
  for (const t of [...tokens, '']) {
    if (/^[a-z0-9@$!+*]$/.test(t)) { run += t; continue }
    if (run.length >= 3 && badToken(run)) return true
    run = ''
  }
  const said = plain.replace(/[^a-z0-9' ]+/g, ' ').replace(/\s+/g, ' ').trim()
  return PHRASES.some(p => p.test(said))
}

const APPS = 'whats\\s*app|telegram|snap(?:\\s*chat)?|insta(?:gram)?|tik\\s*tok|facebook|fb|discord|signal|kik|we\\s*chat|viber|imo|skype|messenger'
const CONTACT = [
  /[a-z0-9._%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+/i,                                           // an email address
  /(?:^|[^a-z0-9])@[a-z0-9_.]{3,}/i,                                                          // @username
  /\bdot\s*(?:com|net|org|ng)\b/i,                                                            // "name at gmail dot com"
  /\bhttps?:\/\//i, /\bwww\./i,                                                               // a link
  /\b[a-z0-9-]{2,}\.(?:com|net|org|io|app|gg|ly|tv|cc|xyz|info|biz|link|site|online|shop|store|ru)\b/i,   // a name that is an address
  // "add me on whatsapp", "text me on telegram", "let's talk on discord": asking someone to move to another app
  new RegExp(`\\b(?:add|text|call|dm|pm|message|msg|follow|contact|reach|hit|ping|find)\\s+(?:me|us)\\b[^.!?]{0,12}\\b(?:on|at|via|in|through|using)\\s+(?:${APPS})\\b`, 'i'),
  new RegExp(`\\b(?:chat|talk|speak|join|meet)\\b[^.!?]{0,12}\\b(?:on|in|via|through|using)\\s+(?:${APPS})\\b`, 'i'),
  new RegExp(`\\bmy\\s+(?:${APPS})\\b`, 'i'),
  new RegExp(`\\b(?:${APPS})\\s*(?:me|number|no\\.?|id|handle|username|user\\s*name|link|group)\\b`, 'i'),
]
/** Does this text share a way to reach someone outside the chat: an address, a link, a username, an app to move to, a phone number? */
export function sharesContact(text) {
  const t = String(text ?? '').normalize('NFKC')
  if (CONTACT.some(p => p.test(t))) return true
  // a phone number: seven or more digits in one run, with spaces, dots, dashes or brackets between them
  for (const run of t.match(/\+?\d[\d\s().-]{5,}\d/g) || []) if ((run.match(/\d/g) || []).length >= 7) return true
  return false
}

const MESSAGES = {
  empty: 'Write a message first.',
  long: `A message can have at most ${CHAT.maxLength} characters.`,
  contact: 'Please do not send phone numbers, email addresses, links or usernames. Keep the chat here.',
  words: 'That message has words that are not allowed here. Please keep the chat kind.',
  repeat: 'Please do not repeat the same character many times in a row.',
}

/**
 * Checks a message before it is sent. { ok: true, text } with the text tidied up (line breaks and runs of spaces become one space, hidden
 * characters are removed), or { ok: false, reason, message }.
 */
export function cleanMessage(input) {
  const fail = reason => ({ ok: false, reason, message: MESSAGES[reason] })
  if (typeof input !== 'string') return fail('empty')
  const text = input
    .normalize('NFKC')
    .replace(/[\r\n\t\u2028\u2029]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
  if (!text) return fail('empty')
  if ([...text].length > CHAT.maxLength) return fail('long')
  if (/(.)\1{9,}/u.test(text)) return fail('repeat')
  if (sharesContact(text)) return fail('contact')
  if (blockedText(text)) return fail('words')
  return { ok: true, text }
}

// ── who may chat ───────────────────────────────────────────────────────────────────────────────

/** Why a student cannot chat right now, in words. `name` is the other student's league name. */
export function gateText(why, name = 'That student') {
  switch (why) {
    case 'banned': return 'The ELLTPulse team turned chat off for your account. Write to us from the Help page if you think this is a mistake.'
    case 'i_off': return 'Turn on chat first to message your friends.'
    case 'they_off': return `${name} has not turned on chat.`
    case 'not_friends': return 'You are not friends with that student.'
    default: return 'You cannot chat right now.'
  }
}

/**
 * Whether two students may write to each other, from their rows of chat_prefs (undefined when a student has no row, which means "off").
 * { ok: true } or { ok: false, why: 'banned' | 'i_off' | 'they_off' }. A student the team turned chat off for is "off" to everybody else.
 */
export function gate(mine, theirs) {
  if (mine && mine.banned) return { ok: false, why: 'banned' }
  if (!mine || !mine.enabled) return { ok: false, why: 'i_off' }
  if (!theirs || !theirs.enabled || theirs.banned) return { ok: false, why: 'they_off' }
  return { ok: true }
}

/** Has this student got a message from the other one that they have not opened yet? `thread` is a row of chat_threads. */
export function unreadOf(thread, meId) {
  if (!thread || !thread.last_from || thread.last_from === meId) return false
  const seen = thread.a === meId ? thread.a_seen : thread.b === meId ? thread.b_seen : null
  if (thread.a !== meId && thread.b !== meId) return false
  if (!seen) return true
  return Date.parse(thread.last_at) > Date.parse(seen)
}

/**
 * What the Friends and Chat tabs need to know about chat, from rows the server has read.
 *   meId      the caller's account number
 *   prefs     rows of chat_prefs for the caller and their friends ({ user_id, enabled, banned })
 *   threads   rows of chat_threads that involve the caller
 *   friends   the account numbers of the caller's friends (the ones the team has not removed)
 * Returns { ready: true, on, banned, unread, who } where `who[userId]` is { chat: 'on' | 'off', unread }: 'on' when that friend has chat
 * on. A friend the team turned chat off for counts as off, and nothing says why.
 */
export function chatFacts({ meId, prefs = [], threads = [], friends = [] } = {}) {
  const rows = new Map((Array.isArray(prefs) ? prefs : []).map(p => [p.user_id, p]))
  const mine = rows.get(meId)
  const banned = !!(mine && mine.banned)
  const on = !!(mine && mine.enabled) && !banned
  const who = {}
  for (const id of friends) {
    const p = rows.get(id)
    who[id] = { chat: p && p.enabled && !p.banned ? 'on' : 'off', unread: false }
  }
  let unread = 0
  if (on) {
    for (const t of Array.isArray(threads) ? threads : []) {
      const other = t.a === meId ? t.b : t.a
      const row = who[other]
      if (row && row.chat === 'on' && unreadOf(t, meId)) { row.unread = true; unread += 1 }
    }
  }
  return { ready: true, on, banned, unread, who }
}

// ── what is shown ──────────────────────────────────────────────────────────────────────────────

/** The messages of a chat for one student, oldest first. `rows` are rows of chat_messages (any order). Only what the screen needs. */
export function threadMessages(rows, meId) {
  return (Array.isArray(rows) ? rows : [])
    .filter(r => r && typeof r.body === 'string')
    .map(r => ({ id: whole(r.id), mine: r.sender === meId, text: r.body, at: r.created_at }))
    .sort((a, b) => a.id - b.id)
}

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

/** The device's own offset from UTC at a moment, in minutes (east is positive). */
const deviceOffset = ms => -new Date(ms).getTimezoneOffset()

/** The day a time falls on in the viewer's own time, as 'YYYY-MM-DD'. `offsetMin` is minutes from UTC (the device's by default). */
export function dayKeyOf(ms, offsetMin = deviceOffset(ms)) {
  return new Date(Number(ms) + offsetMin * 60000).toISOString().slice(0, 10)
}

/** The words on the line between two days of messages: "Today", "Yesterday", "Monday 28 December" (and the year when it is not this year's). */
export function dayLabel(ms, now = Date.now(), offsetMin = deviceOffset(ms)) {
  const key = dayKeyOf(ms, offsetMin)
  if (key === dayKeyOf(now, offsetMin)) return 'Today'
  if (key === dayKeyOf(now - 86400000, offsetMin)) return 'Yesterday'
  const d = new Date(Number(ms) + offsetMin * 60000)
  const year = d.getUTCFullYear() === new Date(Number(now) + offsetMin * 60000).getUTCFullYear() ? '' : ` ${d.getUTCFullYear()}`
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}${year}`
}

/**
 * The messages of a chat as the screen draws them: a line saying which day comes next, then that day's messages, oldest first.
 * Returns [{ kind: 'day', key, label } | { kind: 'message', ...message }]. A message with no readable time is drawn without a day line of its own.
 */
export function withDays(messages, now = Date.now(), offsetMin) {
  const out = []
  let day = ''
  for (const m of Array.isArray(messages) ? messages : []) {
    const at = Date.parse(m.at)
    if (Number.isFinite(at)) {
      const off = offsetMin === undefined ? deviceOffset(at) : offsetMin
      const key = dayKeyOf(at, off)
      if (key !== day) { day = key; out.push({ kind: 'day', key, label: dayLabel(at, now, off) }) }
    }
    out.push({ kind: 'message', ...m })
  }
  return out
}

/** Too many messages in the last minute? `mine` are this student's newest messages in this chat ({ created_at }), newest first. */
export function tooFast(mine, now = Date.now()) {
  const recent = (Array.isArray(mine) ? mine : []).filter(r => now - Date.parse(r.created_at) < 60000)
  return recent.length >= CHAT.perMinute
}

/** The same text as the student's newest message, sent again straight away? */
export function isRepeat(mine, text, now = Date.now()) {
  const last = Array.isArray(mine) ? mine[0] : null
  if (!last || typeof last.body !== 'string') return false
  return last.body.trim().toLowerCase() === String(text).trim().toLowerCase() && now - Date.parse(last.created_at) < CHAT.repeatMs
}

/** How long a chat that is open waits before it looks again, after `quiet` looks in a row that found nothing new (0 after anything happens). */
export const pollDelay = quiet => CHAT.poll[Math.min(CHAT.poll.length - 1, Math.max(0, whole(quiet)))]

/** The reasons a student can give when reporting someone's messages. */
export const CHAT_REPORT_REASONS = Object.freeze([
  { id: 'rude', label: 'Rude, unkind or bullying' },
  { id: 'sexual', label: 'Sexual or not suitable' },
  { id: 'personal', label: 'Asks for personal details or contact information' },
  { id: 'spam', label: 'Spam or advertising' },
  { id: 'other', label: 'Something else' },
])
export const CHAT_REPORT_REASON_IDS = CHAT_REPORT_REASONS.map(r => r.id)

/**
 * The copy of a chat that goes with a report: the last few messages, oldest first, and who wrote each ('reporter' or 'target'), with the two
 * league names. `rows` are rows of chat_messages (newest first or in any order: they are sorted here).
 */
export function snapshotOf(rows, { reporterId, names = {} } = {}) {
  const list = (Array.isArray(rows) ? rows : []).filter(r => r && typeof r.body === 'string').sort((a, b) => whole(a.id) - whole(b.id)).slice(-CHAT.reportMessages)
  return {
    names: { reporter: String(names.reporter ?? ''), target: String(names.target ?? '') },
    messages: list.map(r => ({ who: r.sender === reporterId ? 'reporter' : 'target', at: r.created_at, text: r.body.slice(0, CHAT.maxLength) })),
  }
}

/** Reads a copy kept in a report, whatever shape it has been left in: only the parts that are the right kind of thing. */
export function readSnapshot(raw) {
  const s = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const names = s.names && typeof s.names === 'object' ? s.names : {}
  return {
    names: { reporter: String(names.reporter ?? ''), target: String(names.target ?? '') },
    messages: (Array.isArray(s.messages) ? s.messages : [])
      .filter(m => m && typeof m.text === 'string')
      .map(m => ({ who: m.who === 'reporter' ? 'reporter' : 'target', at: typeof m.at === 'string' ? m.at : '', text: m.text.slice(0, CHAT.maxLength) })),
  }
}

/**
 * What the owner sees of the chat reports. `userId` is the account behind a name, for the owner only (so the owner can open that person).
 *   reports  open rows of chat_reports ({ id, created_at, reporter, target, reason, snapshot })
 *   people   rows of league_members for the people in the reports and for the students chat was turned off for
 *   banned   rows of chat_prefs where banned is true
 * A report whose two students are both still in the league shows their league names; one whose student has left the league shows
 * "(left the league)" (the report stays until it is dealt with).
 */
export function chatAdminView({ reports = [], people = [], banned = [] } = {}) {
  const byUser = new Map((Array.isArray(people) ? people : []).map(p => [p.user_id, p]))
  const face = id => {
    const p = byUser.get(id)
    return p ? { userId: id, pid: p.pid, nickname: p.nickname, removed: !!p.hidden } : { userId: id, pid: null, nickname: '(left the league)', removed: false }
  }
  const labelOf = id => (CHAT_REPORT_REASONS.find(r => r.id === id) || { label: 'Something else' }).label
  const list = (Array.isArray(reports) ? reports : [])
    .map(r => {
      const copy = readSnapshot(r.snapshot)
      return { id: r.id, at: r.created_at, reason: r.reason, reasonLabel: labelOf(r.reason), reporter: face(r.reporter), target: face(r.target), names: copy.names, messages: copy.messages }
    })
    .sort((a, b) => String(a.at).localeCompare(String(b.at)))
  return {
    reports: list,
    banned: (Array.isArray(banned) ? banned : []).map(b => face(b.user_id)).filter(p => p.pid),
    totals: { reports: list.length, banned: (Array.isArray(banned) ? banned : []).length },
  }
}

/** The rules a student agrees to when they turn chat on, in the words the Chat tab and the Terms page use. */
export const CHAT_RULES = Object.freeze([
  'Be kind. No bullying, no rude words and nothing that is not suitable for students.',
  'Do not share personal details: no phone numbers, no email addresses, no home address, no passwords.',
  'No links, no advertising and no asking a friend to move to another app.',
  'Use chat for practising English together. If something feels wrong, block or report the student.',
])
