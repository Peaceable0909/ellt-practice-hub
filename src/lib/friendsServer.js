// The server side of friends in the weekly league (docs/FRIENDS.md), used by api/league.js (a student asking) and api/admin.js (the owner).
//
// Like src/lib/leagueServer.js it talks to Supabase with the service key, so it is only ever called by code that has already checked who is
// asking. A student only ever gets back their own friends, requests and blocks, and of every other student only what any league member
// can see: a league name, a buddy picture, the league they play in and this week's XP.
//
// The rules that make it safe to ask a stranger to be a friend:
//   * a student who switched requests off, who blocked the asker, who left the league or who the owner removed is "not found": the answer
//     is the same for all of them, so nobody can find out which one it was;
//   * a block removes the friendship and every waiting request between the two, and stops new ones, even if the blocked student leaves the
//     league and comes back;
//   * a request from someone who was already asked by the other side becomes a friendship at once;
//   * nothing here is a chain of steps that can be left half done in a way that matters: every step can be repeated and ends in the same place.
//
// The cost rule is the league's: a request does a handful of small reads and writes (each at most a few dozen rows), no sums over students.
import { FRIENDS, friendsView, pairOf, readTarget } from './friends.js'
import { LeagueError, NotSetUp, call, removed, select, send, validPid } from './leagueServer.js'
import { avatarOrDefault } from './avatar.js'
import { chatFor, chatUnread, forgetChat, readChat } from './chatServer.js'

const enc = encodeURIComponent
const STUDENT_COLS = 'user_id,pid,nickname,avatar,tier,week,week_xp,xp_at,hidden'
const CHUNK = 60                   // account numbers in one read (the address of a request stays short)
const MISSING_MS = 60000           // once the friends tables are found missing, ask again only after this long

let missingUntil = 0
/** Forgets that the friends tables were missing (for tests). */
export const forgetFriends = () => { missingUntil = 0; forgetChat() }

const notFound = () => new LeagueError(404, 'not_found', 'We could not find a student with that code or name. Check it, or ask them to add you instead.')
const noRequest = () => new LeagueError(404, 'not_found', 'That request is no longer there.')
const gone = () => new LeagueError(404, 'not_found', 'That student is no longer in the league.')
const full = () => new LeagueError(409, 'friends_full', `You have ${FRIENDS.maxFriends} friends already. Remove one to add another.`)

const ids = list => `in.(${list.map(enc).join(',')})`
const NO_BODY = { Prefer: 'return=minimal' }

// ── reading ──────────────────────────────────────────────────────────────────────────────────

async function peopleByIds(e, list) {
  const chunks = []
  for (let i = 0; i < list.length; i += CHUNK) chunks.push(list.slice(i, i + CHUNK))
  const parts = await Promise.all(chunks.map(c => select(e, `league_members?user_id=${ids(c)}&select=${STUDENT_COLS}&limit=${CHUNK}`)))
  return parts.flat()
}

async function relations(e, userId) {
  const id = enc(userId)
  const [links, incoming, outgoing, blocks, prefs] = await Promise.all([
    select(e, `friend_links?or=(a.eq.${id},b.eq.${id})&select=a,b,created_at&order=created_at.desc&limit=${FRIENDS.maxFriends + 1}`),
    select(e, `friend_requests?to_user=eq.${id}&select=from_user,created_at&order=created_at.desc&limit=${FRIENDS.maxIncoming}`),
    select(e, `friend_requests?from_user=eq.${id}&select=to_user,created_at&order=created_at.desc&limit=${FRIENDS.maxOutgoing + 1}`),
    select(e, `friend_blocks?blocker=eq.${id}&select=blocked,created_at&order=created_at.desc&limit=${FRIENDS.maxBlocks}`),
    select(e, `friend_prefs?user_id=eq.${id}&select=requests&limit=1`),
  ])
  return { links, incoming, outgoing, blocks, requestsOn: prefs[0]?.requests !== false }
}

/**
 * The whole Friends tab for one student (see friendsView in friends.js). `member` is their row, brought up to date; `state` is the week.
 * Throws NotSetUp when docs/sql/friends.sql has not been run.
 */
export async function loadFriends(e, member, state) {
  const rel = await relations(e, member.user_id)
  const wanted = new Set()
  for (const l of rel.links) wanted.add(l.a === member.user_id ? l.b : l.a)
  for (const r of rel.incoming) wanted.add(r.from_user)
  for (const r of rel.outgoing) wanted.add(r.to_user)
  for (const b of rel.blocks) wanted.add(b.blocked)
  const friendIds = rel.links.map(l => (l.a === member.user_id ? l.b : l.a))
  // Chat has its own tables (docs/sql/chat.sql); without them, or while CHAT=off, the answer only says why chat is not shown
  const [people, chat] = await Promise.all([wanted.size ? peopleByIds(e, [...wanted]) : [], readChat(e, member.user_id, friendIds)])
  missingUntil = 0
  return friendsView({ me: member, people, ...rel, week: state.week, avatarOf: avatarOrDefault, chat: chatFor(chat, member.user_id, friendIds) })
}

const unready = () => ({ ready: false, why: 'missing' })
function noteMissing(err, now = Date.now()) {
  if (!(err instanceof NotSetUp)) throw err
  missingUntil = now + MISSING_MS
  return unready()
}

/** The Friends tab for the board's answer: the full view, or { ready: false } (never an error) when the friends tables do not exist yet. */
export async function friendsFor(e, member, state) {
  if (Date.now() < missingUntil) return unready()
  try { return await loadFriends(e, member, state) } catch (err) { return noteMissing(err) }
}

/** Just the numbers the Today card and the tab badge need: requests waiting and friends who wrote (one small read, and a few more when chat is open). */
export async function friendsBadge(e, userId) {
  if (Date.now() < missingUntil) return unready()
  try {
    const [rows, messages] = await Promise.all([
      select(e, `friend_requests?to_user=eq.${enc(userId)}&select=from_user&limit=${FRIENDS.maxIncoming}`),
      chatUnread(e, userId),
    ])
    missingUntil = 0
    return { ready: true, requests: rows.length, messages }
  } catch (err) {
    return noteMissing(err)
  }
}

// ── one other student ──────────────────────────────────────────────────────────────────────────

/** A student by what was typed ({ pid, key } from readTarget): the friend code first, then the league name. */
async function findStudent(e, { pid, key }) {
  if (pid) {
    const [row] = await select(e, `league_members?pid=eq.${pid}&select=${STUDENT_COLS}&limit=1`)
    if (row) return row
  }
  if (key) {
    const [row] = await select(e, `league_members?nick_key=eq.${enc(key)}&select=${STUDENT_COLS}&limit=1`)
    if (row) return row
  }
  return null
}

async function studentByPid(e, pid) {
  if (!validPid(pid)) throw new LeagueError(400, 'bad_request', 'That is not a student in the league.')
  const [row] = await select(e, `league_members?pid=eq.${pid}&select=${STUDENT_COLS}&limit=1`)
  return row || null
}

/** How two students stand with each other, in one round of small reads (`prefs` also asks whether the other one takes requests). */
async function between(e, meId, otherId, { prefs = false } = {}) {
  const both = ids([meId, otherId])
  const [lo, hi] = pairOf(meId, otherId)
  const [blocks, link, asks, setting] = await Promise.all([
    select(e, `friend_blocks?blocker=${both}&blocked=${both}&select=blocker,blocked`),
    select(e, `friend_links?a=eq.${enc(lo)}&b=eq.${enc(hi)}&select=a&limit=1`),
    select(e, `friend_requests?from_user=${both}&to_user=${both}&select=from_user,to_user`),
    prefs ? select(e, `friend_prefs?user_id=eq.${enc(otherId)}&select=requests&limit=1`) : [],
  ])
  return {
    iBlocked: blocks.some(b => b.blocker === meId),
    theyBlocked: blocks.some(b => b.blocker === otherId),
    linked: link.length > 0,
    theyAsked: asks.some(r => r.from_user === otherId),
    iAsked: asks.some(r => r.from_user === meId),
    requestsOff: setting[0]?.requests === false,
  }
}

const friendCount = async (e, userId) => (await select(e, `friend_links?or=(a.eq.${enc(userId)},b.eq.${enc(userId)})&select=a&limit=${FRIENDS.maxFriends}`)).length
const outgoingCount = async (e, userId) => (await select(e, `friend_requests?from_user=eq.${enc(userId)}&select=to_user&limit=${FRIENDS.maxOutgoing}`)).length

async function remove(e, path) {
  const res = await call(e, path, { method: 'DELETE', headers: NO_BODY })
  if (!res.ok) throw new Error(`rest ${res.status}`)
}

/** Takes away the waiting requests between two students, in whichever direction. */
const dropRequests = (e, x, y) => remove(e, `friend_requests?from_user=${ids([x, y])}&to_user=${ids([x, y])}`)
const dropOneRequest = (e, from, to) => remove(e, `friend_requests?from_user=eq.${enc(from)}&to_user=eq.${enc(to)}`)
const dropLink = (e, x, y) => { const [a, b] = pairOf(x, y); return remove(e, `friend_links?a=eq.${enc(a)}&b=eq.${enc(b)}`) }

async function makeFriends(e, x, y) {
  const [a, b] = pairOf(x, y)
  const res = await send(e, 'friend_links?on_conflict=a,b', 'POST', { a, b }, 'resolution=ignore-duplicates,return=minimal')
  if (res.status === 409) throw gone()   // one of them left the league a moment ago
  if (!res.ok) throw new Error(`rest ${res.status}`)
}

/** Turns a waiting request into a friendship (the limits of both students are checked first). */
async function acceptRequest(e, member, them) {
  const [mine, theirs] = await Promise.all([friendCount(e, member.user_id), friendCount(e, them.user_id)])
  if (mine >= FRIENDS.maxFriends) throw full()
  if (theirs >= FRIENDS.maxFriends) throw new LeagueError(409, 'their_friends_full', `${them.nickname} has ${FRIENDS.maxFriends} friends already, so you cannot be added right now.`)
  await makeFriends(e, member.user_id, them.user_id)
  await dropRequests(e, member.user_id, them.user_id)
}

// ── what a student can do ──────────────────────────────────────────────────────────────────────────

async function addFriend(e, member, { target } = {}) {
  const read = readTarget(target)
  if (!read.ok) throw new LeagueError(400, 'bad_request', read.message)
  const them = await findStudent(e, read)
  if (!them || them.hidden) throw notFound()
  if (them.user_id === member.user_id) throw new LeagueError(400, 'bad_request', 'That is your own friend code. Share it with a friend instead.')
  const rel = await between(e, member.user_id, them.user_id, { prefs: true })
  if (rel.iBlocked) throw new LeagueError(409, 'blocked', `You blocked ${them.nickname}. Unblock them first if you want to add them.`)
  if (rel.theyBlocked) throw notFound()
  if (rel.linked) {
    if (rel.theyAsked || rel.iAsked) await dropRequests(e, member.user_id, them.user_id)
    return { result: 'already_friends', name: them.nickname }
  }
  if (rel.theyAsked) {   // they already asked: asking back is saying yes
    await acceptRequest(e, member, them)
    return { result: 'accepted', name: them.nickname }
  }
  if (rel.iAsked) return { result: 'already_sent', name: them.nickname }
  if (rel.requestsOff) throw notFound()
  const [mine, waiting] = await Promise.all([friendCount(e, member.user_id), outgoingCount(e, member.user_id)])
  if (mine >= FRIENDS.maxFriends) throw full()
  if (waiting >= FRIENDS.maxOutgoing) throw new LeagueError(429, 'too_many', `You have ${FRIENDS.maxOutgoing} requests waiting for an answer. Wait for some answers, or take some back.`)
  const res = await send(e, 'friend_requests', 'POST', { from_user: member.user_id, to_user: them.user_id })
  if (res.status === 409) {
    const why = await res.text().catch(() => '')
    if (/23503|foreign key/i.test(why)) throw notFound()   // they left the league while this was happening
    return { result: 'already_sent', name: them.nickname }
  }
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return { result: 'sent', name: them.nickname }
}

async function answer(e, member, { pid, accept }) {
  const them = await studentByPid(e, pid)
  if (!them || them.hidden) {
    if (accept) throw noRequest()
    return { result: 'declined', name: 'that student' }   // their requests went with them
  }
  if (them.user_id === member.user_id) throw new LeagueError(400, 'bad_request', 'That is your own friend code.')
  const rel = await between(e, member.user_id, them.user_id)
  if (!accept) {
    if (rel.theyAsked) await dropOneRequest(e, them.user_id, member.user_id)
    return { result: 'declined', name: them.nickname }
  }
  if (rel.linked) {
    if (rel.theyAsked || rel.iAsked) await dropRequests(e, member.user_id, them.user_id)
    return { result: 'already_friends', name: them.nickname }
  }
  if (!rel.theyAsked || rel.iBlocked || rel.theyBlocked) throw noRequest()
  await acceptRequest(e, member, them)
  return { result: 'accepted', name: them.nickname }
}

async function takeBack(e, member, { pid }) {
  const them = await studentByPid(e, pid)
  if (!them) return { result: 'cancelled', name: 'that student' }
  await dropOneRequest(e, member.user_id, them.user_id)
  return { result: 'cancelled', name: them.nickname }
}

async function unfriend(e, member, { pid }) {
  const them = await studentByPid(e, pid)
  if (!them) return { result: 'removed', name: 'that student' }
  await dropLink(e, member.user_id, them.user_id)
  return { result: 'removed', name: them.nickname }
}

async function block(e, member, { pid }) {
  const them = await studentByPid(e, pid)
  if (!them || them.hidden) throw gone()
  if (them.user_id === member.user_id) throw new LeagueError(400, 'bad_request', 'You cannot block yourself.')
  const held = await select(e, `friend_blocks?blocker=eq.${enc(member.user_id)}&select=blocked&limit=${FRIENDS.maxBlocks}`)
  if (held.length >= FRIENDS.maxBlocks && !held.some(b => b.blocked === them.user_id)) {
    throw new LeagueError(429, 'too_many', `You have blocked ${FRIENDS.maxBlocks} students already. Unblock some before you block more.`)
  }
  const res = await send(e, 'friend_blocks?on_conflict=blocker,blocked', 'POST', { blocker: member.user_id, blocked: them.user_id }, 'resolution=ignore-duplicates,return=minimal')
  if (res.status === 409) throw gone()
  if (!res.ok) throw new Error(`rest ${res.status}`)
  await dropLink(e, member.user_id, them.user_id)
  await dropRequests(e, member.user_id, them.user_id)
  return { result: 'blocked', name: them.nickname }
}

async function unblock(e, member, { pid }) {
  const them = await studentByPid(e, pid)
  if (!them) return { result: 'unblocked', name: 'that student' }
  await remove(e, `friend_blocks?blocker=eq.${enc(member.user_id)}&blocked=eq.${enc(them.user_id)}`)
  return { result: 'unblocked', name: them.nickname }
}

async function setRequests(e, member, { requests } = {}) {
  if (typeof requests !== 'boolean') throw new LeagueError(400, 'bad_request', 'Choose on or off.')
  if (requests) {
    await remove(e, `friend_prefs?user_id=eq.${enc(member.user_id)}`)   // no row means on
  } else {
    const res = await send(e, 'friend_prefs?on_conflict=user_id', 'POST', { user_id: member.user_id, requests: false }, 'resolution=merge-duplicates,return=minimal')
    if (!res.ok) throw new Error(`rest ${res.status}`)
  }
  return { result: 'settings' }
}

/** The things a student can do about friends (the `op` of the friend action). */
export const FRIEND_OPS = Object.freeze(['add', 'accept', 'decline', 'cancel', 'remove', 'block', 'unblock', 'settings'])

/** Checks that a friend action was sent the right kind of thing, before anything is read from the database. Throws LeagueError (400). */
export function checkFriendInput(input) {
  const bad = message => new LeagueError(400, 'bad_request', message)
  if (!input || !FRIEND_OPS.includes(input.op)) throw bad('Unknown action.')
  if (input.op === 'add') {
    const read = readTarget(input.target)
    if (!read.ok) throw bad(read.message)
  } else if (input.op === 'settings') {
    if (typeof input.requests !== 'boolean') throw bad('Choose on or off.')
  } else if (!validPid(input.pid)) {
    throw bad('That is not a student in the league.')
  }
}

/** Does what the student asked; returns { result, name? } for the answer. Throws LeagueError for what they may not do, NotSetUp without the tables. */
export async function friendAction(e, member, input = {}) {
  if (member.hidden) throw removed()
  switch (input.op) {
    case 'add': return addFriend(e, member, input)
    case 'accept': return answer(e, member, { pid: input.pid, accept: true })
    case 'decline': return answer(e, member, { pid: input.pid, accept: false })
    case 'cancel': return takeBack(e, member, input)
    case 'remove': return unfriend(e, member, input)
    case 'block': return block(e, member, input)
    case 'unblock': return unblock(e, member, input)
    case 'settings': return setRequests(e, member, input)
    default: throw new LeagueError(400, 'bad_request', 'Unknown action.')
  }
}

// ── for the owner ──────────────────────────────────────────────────────────────────────────────

/** A student the owner removed from the boards cannot have requests waiting in other students' lists: they are taken away. Friends stay. */
export async function dropRequestsFrom(e, userId) {
  try { await remove(e, `friend_requests?from_user=eq.${enc(userId)}`) } catch (err) { if (!(err instanceof NotSetUp)) throw err }
}

/** 'ok', 'missing' (docs/sql/friends.sql has not been run) or 'error', for the System screen. */
export async function friendsTables(e) {
  try { await select(e, 'friend_links?select=a&limit=1'); return 'ok' } catch (err) { return err instanceof NotSetUp ? 'missing' : 'error' }
}
