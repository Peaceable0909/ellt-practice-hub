// The server side of chat between friends (docs/CHAT.md), used by api/chat.js (a student chatting), api/league.js (switching chat on or off),
// api/admin.js (the owner looking at reports) and src/lib/friendsServer.js (the Friends tab and the Today card).
//
// Like src/lib/leagueServer.js it talks to Supabase with the service key, so it is only ever called by code that has already checked who is
// asking. A student only ever gets back their own chats, and of the other student a league name and a buddy picture.
//
// The rules that make a chat safe to open to students who may be 13:
//   * nobody has chat on until they switch it on, and both students must have it on, and be friends, for a message to go either way;
//   * a student the team turned chat off for cannot send, read or switch it back on, and to everybody else is simply "off";
//   * a block, removing a friend, leaving the league and deleting the account all end the friendship, and the database deletes the chat
//     with it (docs/sql/chat.sql), so there is nothing here to clean up and nothing to forget;
//   * a message is plain text, checked by cleanMessage (src/lib/chat.js) before it is stored, and only the newest 100 of a chat are kept;
//   * a report keeps a copy of the last messages, because the chat itself may be gone by the time the team looks.
//
// The cost rule is the league's: every call does a handful of small reads and writes (a dozen rows at most), no sums over students.
import {
  CHAT, CHAT_REPORT_REASON_IDS, chatAdminView, chatFacts, cleanMessage, gate, gateText, isRepeat, snapshotOf, threadMessages, tooFast, unreadOf,
} from './chat.js'
import { FRIENDS, pairOf } from './friends.js'
import { LeagueError, NotSetUp, call, removed, select, send, validPid } from './leagueServer.js'
import { avatarOrDefault } from './avatar.js'

const enc = encodeURIComponent
const iso = ms => new Date(ms).toISOString()
const CHUNK = 60
const MISSING_MS = 60000

/** Chat can be switched off for everybody with CHAT=off (then nothing about it shows), without touching the league or friends. */
export const chatOn = () => String(process.env.CHAT || '').trim().toLowerCase() !== 'off'

let missingUntil = 0
/** Forgets that the chat tables were missing (for tests). */
export const forgetChat = () => { missingUntil = 0 }

const bad = message => new LeagueError(400, 'bad_request', message)
const notFound = () => new LeagueError(404, 'not_found', 'That student is not available.')

// ── the Friends tab and the Today card ────────────────────────────────────────────────────────────────────────

/**
 * The rows the Friends tab needs to know about chat: a student's own switch and their friends' (`prefs`), and the chats they are in
 * (`threads`). Resolves { ready: false, why } instead of throwing when chat is paused (CHAT=off) or its tables have not been created.
 */
export async function readChat(e, userId, friendIds = []) {
  if (!chatOn()) return { ready: false, why: 'off' }
  if (Date.now() < missingUntil) return { ready: false, why: 'missing' }
  const ids = [userId, ...friendIds]
  try {
    const [prefs, threads] = await Promise.all([
      select(e, `chat_prefs?user_id=in.(${ids.map(enc).join(',')})&select=user_id,enabled,banned&limit=${ids.length}`),
      select(e, `chat_threads?or=(a.eq.${enc(userId)},b.eq.${enc(userId)})&select=a,b,last_at,last_from,a_seen,b_seen&limit=${FRIENDS.maxFriends + 1}`),
    ])
    missingUntil = 0
    return { ready: true, prefs, threads }
  } catch (err) {
    if (!(err instanceof NotSetUp)) throw err
    missingUntil = Date.now() + MISSING_MS
    return { ready: false, why: 'missing' }
  }
}

/** What friendsView takes: chatFacts of the rows readChat found, or { ready: false, why }. `friendIds` are the friends that are shown. */
export function chatFor(read, userId, friendIds) {
  if (!read || read.ready !== true) return { ready: false, why: (read && read.why) || 'missing' }
  return chatFacts({ meId: userId, prefs: read.prefs, threads: read.threads, friends: friendIds })
}

/**
 * How many friends have written to a student since they last looked (the Today card). 0 when their chat is off, paused or not set up.
 * Two small reads, and a third only when something is waiting: a message from a friend whose chat is off cannot be opened, so it is not counted
 * (otherwise the number could never go down).
 */
export async function chatUnread(e, userId) {
  if (!chatOn() || Date.now() < missingUntil) return 0
  try {
    const [prefs, threads] = await Promise.all([
      select(e, `chat_prefs?user_id=eq.${enc(userId)}&select=enabled,banned&limit=1`),
      select(e, `chat_threads?or=(a.eq.${enc(userId)},b.eq.${enc(userId)})&select=a,b,last_at,last_from,a_seen,b_seen&limit=${FRIENDS.maxFriends + 1}`),
    ])
    missingUntil = 0
    if (!prefs[0] || !prefs[0].enabled || prefs[0].banned) return 0
    const waiting = threads.filter(t => unreadOf(t, userId)).slice(0, CHUNK).map(t => (t.a === userId ? t.b : t.a))
    if (!waiting.length) return 0
    const open = await select(e, `chat_prefs?user_id=in.(${waiting.map(enc).join(',')})&enabled=eq.true&banned=eq.false&select=user_id&limit=${CHUNK}`)
    return open.length
  } catch (err) {
    if (!(err instanceof NotSetUp)) throw err
    missingUntil = Date.now() + MISSING_MS
    return 0
  }
}

// ── one other student ──────────────────────────────────────────────────────────────────────────

async function studentByPid(e, pid) {
  if (!validPid(pid)) throw bad('That is not a student in the league.')
  const [row] = await select(e, `league_members?pid=eq.${pid}&select=user_id,pid,nickname,avatar,hidden&limit=1`)
  return row || null
}

const prefOf = (rows, id) => rows.find(r => r.user_id === id)

/** The three things a chat needs to know about two students, in one round of small reads. `after` is the newest message the page already has. */
async function around(e, me, them, { messages = 'all', after = 0 } = {}) {
  const [a, b] = pairOf(me, them)
  const newer = after > 0 ? `&id=gt.${Math.floor(after)}` : ''
  const [link, prefs, rows] = await Promise.all([
    select(e, `friend_links?a=eq.${enc(a)}&b=eq.${enc(b)}&select=a&limit=1`),
    select(e, `chat_prefs?user_id=in.(${enc(me)},${enc(them)})&select=user_id,enabled,banned&limit=2`),
    messages === 'mine'
      ? select(e, `chat_messages?a=eq.${enc(a)}&b=eq.${enc(b)}&sender=eq.${enc(me)}&select=body,created_at&order=id.desc&limit=${CHAT.perMinute}`)
      : select(e, `chat_messages?a=eq.${enc(a)}&b=eq.${enc(b)}${newer}&select=id,sender,body,created_at&order=id.desc&limit=${CHAT.page}`),
  ])
  return { a, b, friends: link.length > 0, mine: prefOf(prefs, me), theirs: prefOf(prefs, them), rows }
}

const whyError = (why, name) => {
  const text = gateText(why, name)
  if (why === 'banned') return new LeagueError(403, 'chat_banned', text)
  if (why === 'i_off') return new LeagueError(409, 'chat_off', text)
  return new LeagueError(409, 'they_off', text)
}

// ── what a student can do ────────────────────────────────────────────────────────────────────────

/** Switches a student's own chat on or off. Turning it on is refused for a student the team turned chat off for. */
export async function setChat(e, member, { on, now = Date.now() } = {}) {
  if (member.hidden) throw removed()
  if (typeof on !== 'boolean') throw bad('Choose on or off.')
  const [row] = await select(e, `chat_prefs?user_id=eq.${enc(member.user_id)}&select=enabled,banned&limit=1`)
  missingUntil = 0   // the table answered, so chat exists
  if (row && row.banned) throw new LeagueError(403, 'chat_banned', gateText('banned'))
  if (!on && !row) return { result: 'chat_off' }
  if (row && !!row.enabled === on) return { result: on ? 'chat_on' : 'chat_off' }
  const res = await send(e, 'chat_prefs?on_conflict=user_id', 'POST', { user_id: member.user_id, enabled: on, updated_at: iso(now) }, 'resolution=merge-duplicates,return=minimal')
  if (res.status === 409) throw new LeagueError(403, 'not_member', 'Join the league first.')
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return { result: on ? 'chat_on' : 'chat_off' }
}

const closed = () => ({ can: false, why: 'not_friends', text: gateText('not_friends'), messages: [], last: 0 })

/**
 * Opens a chat with a friend: who they are and the messages (or only the ones after `after`, for a look that is already open). Says
 * `can: false` and why, instead of failing, when the two cannot chat right now, so the screen can explain. A student who is not a friend (or does
 * not exist) is the same answer as one who is not a friend, and gets no name.
 */
export async function openThread(e, member, { pid, after = 0, now = Date.now() } = {}) {
  if (member.hidden) throw removed()
  const them = await studentByPid(e, pid)
  if (!them || them.hidden || them.user_id === member.user_id) return closed()
  const look = await around(e, member.user_id, them.user_id, { after: Number.isFinite(Number(after)) ? Number(after) : 0 })
  missingUntil = 0
  if (!look.friends) return closed()
  const who = { pid: them.pid, nickname: them.nickname, avatar: avatarOrDefault(them.avatar) }
  const verdict = gate(look.mine, look.theirs)
  if (!verdict.ok) return { ...who, can: false, why: verdict.why, text: gateText(verdict.why, them.nickname), messages: [], last: 0 }
  const messages = threadMessages(look.rows, member.user_id)
  const last = messages.length ? messages[messages.length - 1].id : Math.max(0, Math.floor(Number(after)) || 0)
  // opening the chat (or a message from them arriving in a chat that is open) is "seen": the new-message dot goes
  if (messages.length && (!after || messages.some(m => !m.mine))) {
    const column = look.a === member.user_id ? 'a_seen' : 'b_seen'
    const res = await send(e, `chat_threads?a=eq.${enc(look.a)}&b=eq.${enc(look.b)}`, 'PATCH', { [column]: iso(now) })
    if (!res.ok) throw new Error(`rest ${res.status}`)
  }
  return { ...who, can: true, messages, last }
}

/** Sends one message to a friend. Returns { message } as the chat shows it. Throws LeagueError for what the student may not do. */
export async function sendMessage(e, member, { pid, text, now = Date.now() } = {}) {
  if (member.hidden) throw removed()
  const clean = cleanMessage(text)
  if (!clean.ok) throw new LeagueError(400, 'bad_message', clean.message, { reason: clean.reason })
  const them = await studentByPid(e, pid)
  if (!them || them.hidden) throw notFound()
  if (them.user_id === member.user_id) throw bad('You cannot message yourself.')
  const look = await around(e, member.user_id, them.user_id, { messages: 'mine' })
  missingUntil = 0
  if (!look.friends) throw new LeagueError(409, 'not_friends', gateText('not_friends'))
  const verdict = gate(look.mine, look.theirs)
  if (!verdict.ok) throw whyError(verdict.why, them.nickname)
  if (tooFast(look.rows, now)) throw new LeagueError(429, 'too_fast', 'You are sending messages very fast. Wait a moment, then try again.')
  if (isRepeat(look.rows, clean.text, now)) throw new LeagueError(409, 'repeat', 'You just sent that message.')
  const res = await send(e, 'chat_messages?select=id,sender,body,created_at', 'POST', { a: look.a, b: look.b, sender: member.user_id, body: clean.text }, 'return=representation')
  if (res.status === 409) throw new LeagueError(409, 'not_friends', gateText('not_friends'))   // the friendship ended a moment ago
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const [row] = await res.json()
  if (!row) throw new Error('rest shape')
  return { message: { id: row.id, mine: true, text: row.body, at: row.created_at } }
}

/** Reports a friend's messages: the team gets a copy of the last few. { already: true } when this student has a report about them waiting. */
export async function reportChat(e, member, { pid, reason } = {}) {
  if (member.hidden) throw removed()
  if (!validPid(pid)) throw bad('That is not a student in the league.')
  if (!CHAT_REPORT_REASON_IDS.includes(reason)) throw bad('Please choose a reason.')
  const them = await studentByPid(e, pid)
  if (!them || them.hidden) throw notFound()
  if (them.user_id === member.user_id) throw bad('You cannot report yourself.')
  const [a, b] = pairOf(member.user_id, them.user_id)
  const [link, waiting, rows] = await Promise.all([
    select(e, `friend_links?a=eq.${enc(a)}&b=eq.${enc(b)}&select=a&limit=1`),
    select(e, `chat_reports?status=eq.open&reporter=eq.${enc(member.user_id)}&select=id&limit=${CHAT.maxOpenReports + 1}`),
    select(e, `chat_messages?a=eq.${enc(a)}&b=eq.${enc(b)}&select=id,sender,body,created_at&order=id.desc&limit=${CHAT.reportMessages}`),
  ])
  if (!link.length) throw new LeagueError(409, 'not_friends', gateText('not_friends'))
  if (!rows.some(r => r.sender === them.user_id)) throw new LeagueError(400, 'nothing_to_report', `There are no messages from ${them.nickname} to report.`)
  if (waiting.length >= CHAT.maxOpenReports) throw new LeagueError(429, 'too_many', 'You have sent several reports already. Our team will look at them first.')
  const snapshot = snapshotOf(rows, { reporterId: member.user_id, names: { reporter: member.nickname, target: them.nickname } })
  const res = await send(e, 'chat_reports', 'POST', { reporter: member.user_id, target: them.user_id, reason, snapshot })
  if (res.status === 409) {
    const why = await res.text().catch(() => '')
    if (/23503|foreign key/i.test(why)) throw notFound()   // their account was deleted a moment ago
    return { already: true }
  }
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return { already: false }
}

// ── for the owner ───────────────────────────────────────────────────────────────────────────

const ADMIN_REPORTS = 100

/** The open reports (oldest first) and the students chat was turned off for, with the league rows of everybody in them, ready for chatAdminView. */
export async function adminChat(e) {
  const [reports, banned] = await Promise.all([
    select(e, `chat_reports?status=eq.open&select=id,created_at,reporter,target,reason,snapshot&order=created_at.asc&limit=${ADMIN_REPORTS}`),
    select(e, `chat_prefs?banned=eq.true&select=user_id&limit=100`),
  ])
  const ids = [...new Set([...reports.flatMap(r => [r.reporter, r.target]), ...banned.map(b => b.user_id)])]
  const parts = []
  for (let i = 0; i < ids.length; i += CHUNK) parts.push(ids.slice(i, i + CHUNK))
  const people = (await Promise.all(parts.map(c => select(e, `league_members?user_id=in.(${c.map(enc).join(',')})&select=user_id,pid,nickname,hidden&limit=${CHUNK}`)))).flat()
  return chatAdminView({ reports, people, banned })
}

/** Closes one report without doing anything to the student it is about. Returns who it was about, for the history. */
export async function adminChatDismiss(e, { id } = {}) {
  const n = Number(id)
  if (!Number.isInteger(n) || n < 1) throw bad('Choose a report.')
  const [report] = await select(e, `chat_reports?id=eq.${n}&status=eq.open&select=id,target&limit=1`)
  if (!report) throw new LeagueError(404, 'not_found', 'That report has been dealt with already.')
  const res = await send(e, `chat_reports?id=eq.${n}&status=eq.open`, 'PATCH', { status: 'done' })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const [who] = await select(e, `league_members?user_id=eq.${enc(report.target)}&select=pid,nickname&limit=1`)
  return { id: n, user_id: report.target, nickname: who ? who.nickname : null }
}

/**
 * Turns chat off for a student (`on: true`: they cannot send, read or switch it back on, and the reports about them are closed) or lets them
 * switch it on again (`on: false`: it stays off until they choose). Returns who it was, for the history.
 */
export async function adminChatBan(e, { pid, on, now = Date.now() } = {}) {
  if (!validPid(pid)) throw bad('Choose a student.')
  if (typeof on !== 'boolean') throw bad('Choose what to do.')
  const [m] = await select(e, `league_members?pid=eq.${pid}&select=user_id,pid,nickname&limit=1`)
  if (!m) throw new LeagueError(404, 'not_found', 'That student is no longer in the league.')
  const row = on ? { user_id: m.user_id, banned: true, enabled: false, updated_at: iso(now) } : { user_id: m.user_id, banned: false, updated_at: iso(now) }
  if (on || (await select(e, `chat_prefs?user_id=eq.${enc(m.user_id)}&select=user_id&limit=1`)).length) {
    const res = await send(e, 'chat_prefs?on_conflict=user_id', 'POST', row, 'resolution=merge-duplicates,return=minimal')
    if (!res.ok) throw new Error(`rest ${res.status}`)
  }
  if (on) {   // the reports about them have been dealt with
    const res = await send(e, `chat_reports?status=eq.open&target=eq.${enc(m.user_id)}`, 'PATCH', { status: 'done' })
    if (!res.ok) throw new Error(`rest ${res.status}`)
  }
  return { pid: m.pid, nickname: m.nickname, user_id: m.user_id }
}

/** 'ok', 'missing' (docs/sql/chat.sql has not been run) or 'error', for the System screen. */
export async function chatTables(e) {
  try { await select(e, 'chat_prefs?select=user_id&limit=1'); return 'ok' } catch (err) { return err instanceof NotSetUp ? 'missing' : 'error' }
}
