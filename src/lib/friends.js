// Friends in the weekly league (docs/FRIENDS.md): the rules, and the shape of what a student is shown, in one place.
//
// Friendship is mutual: one student sends a request and the other accepts it. Only students who are in the weekly league can be friends,
// and a friend sees exactly what any student on a board sees: a league name, a buddy picture, the league they play in and this week's XP.
// Nothing else about a student ever leaves the server (no real name, no address, no scores, no account number).
//
// Like src/lib/league.js this is plain code (no network, no browser, no clock), so the server, the screens and the tests share it.
import { byRank, nameKey, ordinal, validPid } from './league.js'

/** The numbers friends run on. Change one here and the server, the screens and the tests follow. */
export const FRIENDS = Object.freeze({
  maxFriends: 50,    // the most friends one student can have
  maxOutgoing: 20,   // the most requests one student can have waiting for an answer
  maxIncoming: 50,   // the most waiting requests one student is shown
  maxBlocks: 100,    // the most students one student can block
})

const whole = v => (Number.isFinite(Number(v)) ? Math.max(0, Math.floor(Number(v))) : 0)

/** A friend code as it is shown: the public id in two halves, "abcd 2345". '' when it is not an id. */
export const friendCode = pid => (validPid(pid) ? `${pid.slice(0, 4)} ${pid.slice(4)}` : '')

/** The two account numbers of a friendship in the order the database keeps them (the smaller one first), so one pair is one row. */
export function pairOf(x, y) {
  const p = String(x).toLowerCase()
  const q = String(y).toLowerCase()
  return p < q ? [p, q] : [q, p]
}

const NAME_SHAPE = /^[\p{Script=Latin}0-9 _-]+$/u
export const TARGET_HELP = 'Type a friend code (eight letters and numbers) or a league name.'

/**
 * What a student typed in "Add a friend": a friend code, or a league name. Spaces, - and _ are ignored in both and capitals do not matter.
 * Returns { ok: true, pid, key } where `pid` is set when it looks like a friend code and `key` when it can be a league name (an
 * eight-letter name can be both, so the server tries the code first), or { ok: false, message }.
 */
export function readTarget(input) {
  const fail = () => ({ ok: false, message: TARGET_HELP })
  if (typeof input !== 'string') return fail()
  const text = input.normalize('NFKC').replace(/\s+/g, ' ').trim()
  if (!text || text.length > 40) return fail()
  const key = NAME_SHAPE.test(text) ? nameKey(text) : ''
  if ([...key].length < 2) return fail()
  return { ok: true, pid: validPid(key) ? key : '', key }
}

/**
 * What a student sees on the Friends tab, built from rows the server has read. Only what any league member may see leaves here.
 *   me        the caller's own row of league_members (already brought up to date)
 *   people    the rows of league_members of everyone who is in a list (friends, requests, blocks), by `user_id`
 *   links     rows of friend_links ({ a, b, created_at })       incoming  requests to me ({ from_user, created_at })
 *   outgoing  requests from me ({ to_user, created_at })        blocks    students I blocked ({ blocked, created_at })
 *   week      the key of this week: a friend whose row is from an older week counts as 0 XP
 *   requestsOn   whether other students may send me requests (the setting)
 *   chat      what chatFacts (src/lib/chat.js) found out, or { ready: false, why }; null leaves chat out of the answer. Each friend then says whether
 *             they have chat on (`chat: 'on' | 'off'`) and whether they wrote something I have not opened (`unread`)
 * A student the owner removed from the league is left out of every list until the owner brings them back.
 */
export function friendsView({ me, people = [], links = [], incoming = [], outgoing = [], blocks = [], week = '', requestsOn = true, avatarOf = a => a, chat = null } = {}) {
  const byId = new Map((Array.isArray(people) ? people : []).filter(p => p && !p.hidden).map(p => [p.user_id, p]))
  const mine = String(me.user_id)
  const xpOf = p => (week && p.week !== week ? 0 : whole(p.week_xp))
  const face = (p, extra = {}) => ({ pid: p.pid, nickname: p.nickname, avatar: avatarOf(p.avatar), tier: Math.max(1, whole(p.tier)), ...extra })
  const newest = (a, b) => String(b.at).localeCompare(String(a.at))

  const friends = []
  for (const l of Array.isArray(links) ? links : []) {
    const other = byId.get(l.a === mine ? l.b : l.a)
    if (other) friends.push(other)
  }
  const chatReady = !!chat && chat.ready === true
  const chatOf = p => {
    if (!chatReady || p.user_id === me.user_id) return {}
    const one = (chat.who && chat.who[p.user_id]) || {}
    return { chat: one.chat === 'on' ? 'on' : 'off', unread: !!one.unread }
  }
  const ranked = [me, ...friends]
    .map(p => ({ p, row: { week_xp: xpOf(p), xp_at: p.xp_at, pid: p.pid } }))
    .sort((x, y) => byRank(x.row, y.row))
    .map(({ p, row }, i) => face(p, { rank: i + 1, xp: row.week_xp, you: p.user_id === me.user_id, ...chatOf(p) }))

  const listOf = (rows, col) => (Array.isArray(rows) ? rows : [])
    .map(r => { const p = byId.get(r[col]); return p ? face(p, { at: r.created_at || '' }) : null })
    .filter(Boolean)
    .sort(newest)

  const asked = listOf(incoming, 'from_user').slice(0, FRIENDS.maxIncoming)
  return {
    ready: true,
    code: me.pid,
    requestsOn: requestsOn !== false,
    limits: { friends: FRIENDS.maxFriends, outgoing: FRIENDS.maxOutgoing },
    count: friends.length,
    requests: asked.length,
    board: ranked,
    incoming: asked,
    outgoing: listOf(outgoing, 'to_user'),
    blocked: listOf(blocks, 'blocked').map(({ tier, ...rest }) => rest),
    ...(chat ? { chat: chatReady ? { ready: true, on: !!chat.on, banned: !!chat.banned, unread: whole(chat.unread) } : { ready: false, why: String(chat.why || 'missing') } } : {}),
  }
}

/**
 * How a student on a board (or anywhere on a screen) relates to the person looking:
 * 'self' | 'friend' | 'incoming' (they asked me) | 'outgoing' (I asked them) | 'blocked' | 'none'.
 */
export function relationOf(view, pid) {
  if (!view || !view.ready || !validPid(pid)) return 'none'
  if (pid === view.code) return 'self'
  if (view.board.some(r => r.pid === pid && !r.you)) return 'friend'
  if (view.incoming.some(r => r.pid === pid)) return 'incoming'
  if (view.outgoing.some(r => r.pid === pid)) return 'outgoing'
  if (view.blocked.some(r => r.pid === pid)) return 'blocked'
  return 'none'
}

/** What a student is told after something they did went through. `name` is the other student's league name. */
export function resultText(result, name) {
  switch (result) {
    case 'sent': return `Request sent to ${name}.`
    case 'already_sent': return `You already sent ${name} a request. Now you wait for an answer.`
    case 'accepted': return `You and ${name} are now friends.`
    case 'already_friends': return `You and ${name} are already friends.`
    case 'declined': return `Request from ${name} declined.`
    case 'cancelled': return `Request to ${name} taken back.`
    case 'removed': return `${name} is no longer your friend.`
    case 'blocked': return `${name} is blocked.`
    case 'unblocked': return `${name} is unblocked.`
    case 'settings': return 'Saved.'
    default: return 'Done.'
  }
}

/**
 * The one line under the friends board: where the student stands among their friends and what it takes to pass the next one.
 * Returns '' when there is nobody to compare with.
 */
export function friendsLine(view) {
  if (!view || !view.ready || !Array.isArray(view.board) || view.board.length < 2) return ''
  const i = view.board.findIndex(r => r.you)
  if (i < 0) return ''
  if (i === 0) return view.board[1].xp === view.board[0].xp ? `You and ${view.board[1].nickname} are level at the top this week.` : 'You are first among your friends this week.'
  const me = view.board[i]
  const ahead = view.board[i - 1]
  const need = Math.max(1, ahead.xp - me.xp + 1)
  return `You are ${ordinal(me.rank)} of ${view.board.length} this week. Earn ${need} more XP to pass ${ahead.nickname}.`
}

/** Should the Friends tab be shown? Only when the server says friends are open (its tables exist). */
export const friendsReady = data => !!data && !!data.friends && data.friends.ready === true

/** The count of friend requests waiting for an answer, from either the short or the full answer of the server. */
export const waitingRequests = data => (friendsReady(data) ? whole(data.friends.requests) : 0)

/** How many friends have written to this student since they last looked: from the short answer (Today card) or the full one. */
export const waitingMessages = data => (friendsReady(data) ? whole(data.friends.messages ?? (data.friends.chat && data.friends.chat.ready ? data.friends.chat.unread : 0)) : 0)

/**
 * The Friends view after this student opened the chat with one friend: the "new message" mark beside that friend goes, and the counts follow.
 * Returns the same view when there was nothing to clear.
 */
export function markedRead(view, pid) {
  if (!view || !view.ready || !Array.isArray(view.board) || !view.board.some(r => r.pid === pid && r.unread)) return view
  const board = view.board.map(r => (r.pid === pid ? { ...r, unread: false } : r))
  const unread = board.filter(r => r.unread).length
  return {
    ...view,
    board,
    ...(view.chat && view.chat.ready === true ? { chat: { ...view.chat, unread } } : {}),
    ...(view.messages != null ? { messages: unread } : {}),
  }
}

/** Is chat open for this student's Friends tab (the chat tables exist and the owner has not paused it)? */
export const chatReady = data => friendsReady(data) && !!data.friends.chat && data.friends.chat.ready === true
