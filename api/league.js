// Edge function: the weekly league (docs/LEAGUE.md). Runs unchanged on Vercel and on a Cloudflare Worker.
//
//   POST { "action": "board", "avatar"?, "compact"? }      my league: the week, my rank and XP, and the other students on my board
//   POST { "action": "join", "nickname", "avatar"? }       join the league with a nickname (and show my buddy)
//   POST { "action": "rename", "nickname" }                change my nickname (once a week)
//   POST { "action": "leave" }                             leave the league: my row is deleted
//   POST { "action": "sync", "avatar"? }                   after some practice: bring my weekly XP up to date
//   POST { "action": "report", "pid", "reason" }           report another student's nickname
//   POST { "action": "board", "friends": true }            the same, with my friends, requests and blocks (docs/FRIENDS.md)
//   POST { "action": "friend", "op", "pid"?, "target"?, "requests"? }
//                                                          add | accept | decline | cancel | remove | block | unblock | settings
//   POST { "action": "chat_set", "on" }                    switch my own chat on or off (the chat itself is api/chat.js, docs/CHAT.md)
//
// Every call is JSON with the student's own sign-in token. Answers are { ok: true, ... } or { ok: false, error, message }:
//   401 unauthorized   400 bad_request / bad_name   403 removed / not_member   404 not_found   409 name_taken / already_member
//   429 too_soon / slow_down / too_many   500 server_error   (friends: 409 blocked / friends_full / their_friends_full; chat_set: 403 chat_banned)
// When the league is switched off (LEAGUE=off), or its tables have not been created (docs/sql/league.sql), a signed-in student gets a quiet
// { ok: true, ready: false } so that no screen shows an error for something that is simply not open yet. Friends are the same: until
// docs/sql/friends.sql has been run the board's answer says `friends: { ready: false }` and the friend action answers { ready: false }.
// Chat is the same: its facts are part of the friends answer (`friends.chat`), `{ ready: false }` until docs/sql/chat.sql has been run or while CHAT=off.
//
// What other students can ever see of someone: a nickname, a buddy picture (a few ids from a fixed list), a rank and this week's XP.
// The rules are in src/lib/league.js and what the server does with them is in src/lib/leagueServer.js.
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, LEAGUE (optional: "off"), CHAT (optional: "off").
import {
  LeagueError, NotSetUp, ensureWeek, getMember, joinLeague, leagueEnv, leagueOn, leaveLeague, renameMember, reportMember, standingRow, syncMember, syncOnly, tooSoon,
} from '../src/lib/leagueServer.js'
import { checkFriendInput, friendAction, friendsBadge, friendsFor, loadFriends } from '../src/lib/friendsServer.js'
import { chatOn, setChat } from '../src/lib/chatServer.js'
import { CROSS_SITE_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 4096

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } })
const fail = (status, error, message, extra = {}) => json(status, { ok: false, error, message, ...extra })
const quiet = why => json(200, { ok: true, ready: false, why })

/** The caller, from their own sign-in token: { id } or null (also when the sign-in service cannot be reached, so that we never guess). */
async function signedIn(req, e) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !e.url || !e.anon) return null
  try {
    const res = await fetch(`${e.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: e.anon } })
    if (!res.ok) return null
    const u = await res.json()
    return u?.id ? { id: u.id } : null
  } catch {
    return null
  }
}

const own = async (e, id) => {
  const member = await getMember(e, id)
  if (!member) throw new LeagueError(403, 'not_member', 'Join the league first.')
  return member
}

/**
 * Friends ride along with the board: the whole Friends tab when the page asks for it (`friends: true`), otherwise just how many requests
 * are waiting. Someone who is not a member (or was removed) gets nothing, and without the friends tables the answer says `ready: false`.
 */
async function friendsPart(e, out, body, userId, compact = false) {
  if (!out.member) return {}
  return { friends: body.friends === true && !compact ? await friendsFor(e, out.member, out.state) : await friendsBadge(e, userId) }
}

export default async function handler(req) {
  if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, error: 'method_not_allowed', message: 'Method not allowed.' }), { status: 405, headers: { 'Content-Type': 'application/json', Allow: 'POST' } })
  if (crossSite(req, siteHosts(process.env))) return fail(403, 'cross_site', CROSS_SITE_MESSAGE)
  const e = leagueEnv()
  if (!e.url || !e.anon) return fail(500, 'not_configured', 'The server is missing its Supabase settings.')

  const read = await readJson(req, MAX_BODY)   // never more than MAX_BODY bytes are read, whatever is sent
  if (!read.ok) return fail(400, read.reason === 'too_big' ? 'bad_request' : 'bad_json', 'Invalid request.')
  const body = read.body
  if (!body || typeof body !== 'object' || Array.isArray(body)) return fail(400, 'bad_request', 'Invalid request.')

  const user = await signedIn(req, e)
  if (!user) return fail(401, 'unauthorized', 'Please sign in.')
  if (!leagueOn()) return quiet('off')
  if (!e.service) return quiet('not_set_up')
  if (tooSoon(user.id)) return fail(429, 'slow_down', 'Please wait a moment and try again.')

  try {
    switch (body.action) {
      case 'board': {
        const compact = body.compact === true
        const out = await standingRow(e, user.id, { avatar: body.avatar, compact })
        return json(200, { ok: true, ready: true, ...out.view, ...(await friendsPart(e, out, body, user.id, compact)) })
      }
      case 'join': {
        await joinLeague(e, user.id, { nickname: body.nickname, avatar: body.avatar })
        const out = await standingRow(e, user.id, { avatar: body.avatar })
        return json(200, { ok: true, ready: true, joined: true, ...out.view, ...(await friendsPart(e, out, body, user.id)) })
      }
      case 'rename': {
        await renameMember(e, await own(e, user.id), { nickname: body.nickname })
        const out = await standingRow(e, user.id, { avatar: body.avatar })
        return json(200, { ok: true, ready: true, ...out.view, ...(await friendsPart(e, out, body, user.id)) })
      }
      case 'friend': {
        checkFriendInput(body)
        const me = await own(e, user.id)
        const state = await ensureWeek(e)
        const row = await syncMember(e, me, { avatar: body.avatar })
        const done = await friendAction(e, row, body)
        return json(200, { ok: true, ready: true, ...done, friends: await loadFriends(e, row, state) })
      }
      case 'chat_set': {
        if (typeof body.on !== 'boolean') return fail(400, 'bad_request', 'Choose on or off.')
        if (!chatOn()) return quiet('off')
        const me = await own(e, user.id)
        const state = await ensureWeek(e)
        const row = await syncMember(e, me, { avatar: body.avatar })
        const done = await setChat(e, row, { on: body.on })
        return json(200, { ok: true, ready: true, ...done, friends: await loadFriends(e, row, state) })
      }
      case 'leave': {
        await leaveLeague(e, await own(e, user.id))
        return json(200, { ok: true, ready: true, member: null })
      }
      case 'sync':
        return json(200, { ok: true, ready: true, ...(await syncOnly(e, user.id, { avatar: body.avatar })) })
      case 'report': {
        const out = await reportMember(e, await own(e, user.id), { pid: body.pid, reason: body.reason })
        return json(200, { ok: true, ready: true, ...out })
      }
      default:
        return fail(400, 'bad_request', 'Unknown action.')
    }
  } catch (err) {
    if (err instanceof LeagueError) return fail(err.status, err.error, err.message, err.extra)
    if (err instanceof NotSetUp) return quiet('not_set_up')
    return fail(500, 'server_error', 'Something went wrong on the server.')
  }
}
