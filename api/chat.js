// Edge function: chat between friends in the weekly league (docs/CHAT.md). Runs unchanged on Vercel and on a Cloudflare Worker.
//
//   POST { "action": "thread", "pid", "after"? }   open a chat with a friend: who they are and the messages (only the newer ones when `after` is given)
//   POST { "action": "send", "pid", "text" }       send one message to a friend
//   POST { "action": "report", "pid", "reason" }   report a friend's messages: the team gets a copy of the last few
//
// Switching one's own chat on or off is the `chat_set` action of api/league.js (it answers with the Friends tab, which carries the setting).
//
// Every call is JSON with the student's own sign-in token. Answers are { ok: true, ... } or { ok: false, error, message }:
//   401 unauthorized   400 bad_request / bad_message   403 not_member / removed / chat_banned   404 not_found
//   409 not_friends / chat_off / they_off / repeat   429 slow_down / too_fast / too_many   500 server_error
// When chat is switched off (CHAT=off) or the league is (LEAGUE=off), or the chat tables have not been created (docs/sql/chat.sql), a
// signed-in student gets a quiet { ok: true, ready: false } so that no screen shows an error for something that is simply not open yet.
//
// Only a student's own chats can be read: the other student is named by their public id, the pair must be friends, and both must have chat
// switched on. The rules are in src/lib/chat.js and what the server does with them is in src/lib/chatServer.js.
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, CHAT (optional: "off"), LEAGUE (optional: "off").
import { CHAT } from '../src/lib/chat.js'
import { chatOn, openThread, reportChat, sendMessage } from '../src/lib/chatServer.js'
import { LeagueError, NotSetUp, getMember, leagueEnv, leagueOn, tooSoon } from '../src/lib/leagueServer.js'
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
  if (!leagueOn() || !chatOn()) return quiet('off')
  if (!e.service) return quiet('not_set_up')
  // An open chat asks every few seconds, so this brake is short: it only stops a page that asks again and again at once
  if (tooSoon(`chat:${user.id}`, Date.now(), CHAT.burstGapMs)) return fail(429, 'slow_down', 'Please wait a moment and try again.')

  try {
    const member = await getMember(e, user.id)
    if (!member) return fail(403, 'not_member', 'Join the league first.')
    switch (body.action) {
      case 'thread':
        return json(200, { ok: true, ready: true, ...(await openThread(e, member, { pid: body.pid, after: body.after })) })
      case 'send':
        return json(200, { ok: true, ready: true, ...(await sendMessage(e, member, { pid: body.pid, text: body.text })) })
      case 'report':
        return json(200, { ok: true, ready: true, ...(await reportChat(e, member, { pid: body.pid, reason: body.reason })) })
      default:
        return fail(400, 'bad_request', 'Unknown action.')
    }
  } catch (err) {
    if (err instanceof LeagueError) return fail(err.status, err.error, err.message, err.extra)
    if (err instanceof NotSetUp) return quiet('not_set_up')
    return fail(500, 'server_error', 'Something went wrong on the server.')
  }
}
