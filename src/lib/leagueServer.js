// The server side of the weekly league (docs/LEAGUE.md), shared by the two edge functions that use it:
//   api/league.js   a student asking to join, see the board, change a name, leave or report a name
//   api/admin.js    the owner looking at the members and the reports, and resetting or removing a name
//
// It talks to Supabase with the service key, so it is only ever called by code that has already checked who is asking.
// It reads settings from process.env like the other edge functions do and touches no browser.
//
// The money-saving rule: a request does a handful of small calls and no sums over many students. The weekly XP of a student is worked out
// from their own results, once, when they join, look at the board or finish some practice, and kept on their row. A board is then
// one short read. Closing a week reads the members once and writes them back in one step (league_apply_week, docs/sql/league.sql).
import {
  LEAGUE, REPORT_REASON_IDS, boardView, cleanNickname, pickGroup, rankBoard, settleWeek, validPid, weekKey, weekStart, weeklyXp,
} from './league.js'
import { avatarOrDefault, readAvatar, sameAvatar } from './avatar.js'

export const leagueEnv = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
})

/** The league can be switched off with LEAGUE=off (then nothing about it shows). */
export const leagueOn = () => String(process.env.LEAGUE || '').trim().toLowerCase() !== 'off'

/** A thing the caller did wrong or may not do: it carries the HTTP status and what to tell them. */
export class LeagueError extends Error {
  constructor(status, error, message, extra = {}) { super(message); this.status = status; this.error = error; this.extra = extra }
}
/** The league's tables have not been created yet (docs/sql/league.sql). */
export class NotSetUp extends Error {}

const enc = encodeURIComponent
const iso = ms => new Date(ms).toISOString()
const JSON_HEADERS = { 'Content-Type': 'application/json' }
export const svcHeaders = (e, extra = {}) => ({ apikey: e.service, Authorization: `Bearer ${e.service}`, ...extra })

export async function call(e, path, init = {}) {
  const res = await fetch(`${e.url}/rest/v1/${path}`, { ...init, headers: svcHeaders(e, init.headers) })
  if (res.status === 404) throw new NotSetUp(path.split('?')[0])
  return res
}

export async function select(e, path) {
  const res = await call(e, path)
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const rows = await res.json()
  if (!Array.isArray(rows)) throw new Error('rest shape')
  return rows
}

// Reads every page of a list that may be longer than the 1000 rows one request returns (in a fixed order, so no row is missed or doubled)
async function selectAll(e, path, maxPages = 10) {
  const out = []
  for (let page = 0; page < maxPages; page++) {
    const rows = await select(e, `${path}&limit=1000&offset=${page * 1000}`)
    out.push(...rows)
    if (rows.length < 1000) return out
  }
  throw new Error('league too big for one pass')
}

export const send = (e, path, method, body, prefer = 'return=minimal') =>
  call(e, path, { method, headers: { ...JSON_HEADERS, Prefer: prefer }, body: JSON.stringify(body) })

// ── the week ─────────────────────────────────────────────────────────────────────────────────────────────────────

// What this server already knows, so most requests do not have to ask. It forgets itself whenever the server restarts.
let known = { week: '', open: 1 }
const seen = new Map()   // student -> when they last asked (a brake for a page that keeps asking)
export function forgetLeague() { known = { week: '', open: 1 }; seen.clear() }
/** Lets everyone ask again at once (the brake only; what the server knows about the week stays). For tests. */
export const forgetBrake = () => seen.clear()

/**
 * Makes sure the league is in the current week. The first request after a Monday closes the old week: it reads the members, works out
 * who moves where (settleWeek) and writes it all back in one step. If two requests try at once, the database lets only one of them
 * do it. Returns { week, open }: the week's key and how many leagues are open this week.
 */
export async function ensureWeek(e, now = Date.now()) {
  const cur = weekKey(now)
  if (known.week === cur) return { week: cur, open: known.open }
  let [state] = await select(e, 'league_state?id=eq.1&select=week,open')
  if (!state) {
    const made = await send(e, 'league_state?on_conflict=id', 'POST', { id: 1, week: cur, open: 1 }, 'resolution=ignore-duplicates,return=minimal')
    if (!made.ok) throw new Error(`rest ${made.status}`)
    state = { week: cur, open: 1 }
  }
  if (state.week !== cur) {
    const rows = await selectAll(e, 'league_members?select=user_id,pid,tier,grp,week_xp,xp_at,idle,hidden&order=pid.asc')
    const done = settleWeek(rows, { week: cur, closing: state.week, open: state.open })
    const fn = ['rpc', 'league_apply_week'].join('/')   // a function call, not a table
    const res = await send(e, fn, 'POST', { p_week: cur, p_open: done.open, p_moves: done.moves })
    if (res.status === 404) throw new NotSetUp('league_apply_week')
    if (!res.ok) throw new Error(`rest ${res.status}`)
    if ((await res.json().catch(() => null)) === true) state = { week: cur, open: done.open }
    else [state] = await select(e, 'league_state?id=eq.1&select=week,open')   // another request closed the week first
  }
  known = { week: cur, open: Math.max(1, Number(state?.open) || 1) }
  return { week: cur, open: known.open }
}

// ── members ──────────────────────────────────────────────────────────────────────────────────────────────────────

export const MEMBER_COLS = 'user_id,pid,nickname,nick_key,avatar,tier,grp,week,week_xp,xp_at,synced_at,idle,last_week,hidden,name_changed_at,joined_at'
const BOARD_COLS = 'pid,nickname,avatar,week_xp,xp_at'

/** The public id of a member: eight letters and numbers, picked at random. Other students see this, never the account number. */
const PID_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'
export function newPid() {
  const bytes = new Uint8Array(8)
  globalThis.crypto.getRandomValues(bytes)
  return [...bytes].map(b => PID_CHARS[b % PID_CHARS.length]).join('')
}
export { validPid }

export async function getMember(e, userId) {
  const rows = await select(e, `league_members?user_id=eq.${enc(userId)}&select=${MEMBER_COLS}&limit=1`)
  return rows[0] || null
}

async function patchMember(e, userId, patch) {
  const res = await send(e, `league_members?user_id=eq.${enc(userId)}`, 'PATCH', patch)
  if (res.status === 409) throw new LeagueError(409, 'name_taken', 'That name is taken. Please try another one.')
  if (!res.ok) throw new Error(`rest ${res.status}`)
}

/** The board a student should start on in a league: the fullest one with room. */
async function boardIn(e, tier) {
  const rows = await select(e, `league_members?tier=eq.${Math.floor(Number(tier)) || 1}&grp=gte.1&hidden=eq.false&select=grp&limit=1000`)
  return pickGroup(rows.map(r => r.grp))
}

/**
 * Brings a member's row up to date: this week's XP from their own results (at most once every few seconds), the week they are in, a place on
 * a board if they were resting and have practised again, and their buddy picture. Returns the row as it is now.
 */
export async function syncMember(e, member, { now = Date.now(), avatar = null, force = false } = {}) {
  const week = weekKey(now)
  const patch = {}
  const stale = member.week !== week
  const last = member.synced_at ? Date.parse(member.synced_at) : 0
  if (stale || force || !last || now - last >= LEAGUE.freshGapMs) {
    const from = iso(weekStart(week))
    const rows = await select(e, `ellt_test_results?user_id=eq.${enc(member.user_id)}&completed_at=gte.${enc(from)}&select=skill,test_id,score,total,is_mock,mock_test_id,completed_at&limit=600`)
    const xp = weeklyXp(rows, week)
    patch.synced_at = iso(now)
    if (stale) patch.week = week
    if (stale || xp !== member.week_xp) { patch.week_xp = xp; patch.xp_at = iso(now) }
    if (member.grp == null && xp > 0) patch.grp = await boardIn(e, member.tier)
  }
  const picture = avatar ? readAvatar(avatar) : null
  if (picture && !sameAvatar(picture, member.avatar)) patch.avatar = picture
  if (!Object.keys(patch).length) return member
  await patchMember(e, member.user_id, patch)
  return { ...member, ...patch }
}

/** The board of one member, ranked, and the answer a screen draws from it. `compact` leaves out the list of other students. */
export async function boardFor(e, member, state, { now = Date.now(), compact = false } = {}) {
  let ranked = []
  if (member.grp != null) {
    const rows = await select(e, `league_members?tier=eq.${member.tier}&grp=eq.${member.grp}&hidden=eq.false&week=eq.${enc(state.week)}&select=${BOARD_COLS}&limit=${LEAGUE.groupSize + 10}`)
    if (!rows.some(r => r.pid === member.pid)) rows.push({ pid: member.pid, nickname: member.nickname, avatar: member.avatar, week_xp: member.week_xp, xp_at: member.xp_at })
    ranked = rankBoard(rows, { tier: member.tier, open: state.open })
  }
  const view = boardView({ member, ranked, week: state.week, open: state.open, now, avatarOf: avatarOrDefault })
  return compact ? { ...view, board: [] } : view
}

/**
 * One call that does what every screen needs: closes the old week if it is a new one, brings the caller's row up to date, and returns
 * their board. { member: null } for someone who has not joined, { removed: true } for someone the owner took off.
 * `standingRow` also hands back the caller's row (as it is now) and the week's state, for the parts of a page that are built from them.
 */
export async function standingRow(e, userId, { now = Date.now(), avatar = null, compact = false } = {}) {
  const state = await ensureWeek(e, now)
  const row = await getMember(e, userId)
  if (!row) return { view: { member: null, open: state.open }, state }
  if (row.hidden) return { view: { member: null, removed: true, open: state.open }, state }
  const member = await syncMember(e, row, { now, avatar })
  return { member, state, view: { member: true, ...(await boardFor(e, member, state, { now, compact })) } }
}

export async function standing(e, userId, opts = {}) {
  return (await standingRow(e, userId, opts)).view
}

/** After some practice: brings the caller's XP up to date and says nothing else (the board is only read when someone opens it). */
export async function syncOnly(e, userId, { now = Date.now(), avatar = null } = {}) {
  await ensureWeek(e, now)
  const row = await getMember(e, userId)
  if (!row || row.hidden) return { member: false }
  const member = await syncMember(e, row, { now, avatar, force: true })
  return { member: true, xp: member.week_xp }
}

// ── joining, renaming, leaving, reporting ────────────────────────────────────────────────────────────────────────

export const removed = () => new LeagueError(403, 'removed', 'Your place in the league was removed by the ELLTPulse team. Please contact us if you think this is a mistake.')

export async function joinLeague(e, userId, { nickname, avatar = null, now = Date.now() } = {}) {
  const clean = cleanNickname(nickname)
  if (!clean.ok) throw new LeagueError(400, 'bad_name', clean.message, { reason: clean.reason })
  const there = await getMember(e, userId)
  if (there) throw there.hidden ? removed() : new LeagueError(409, 'already_member', 'You are already in the league.')
  const { week } = await ensureWeek(e, now)
  const grp = await boardIn(e, 1)
  for (let tries = 0; tries < 3; tries++) {
    const row = {
      user_id: userId, pid: newPid(), nickname: clean.name, nick_key: clean.key, avatar: readAvatar(avatar) || null,
      tier: 1, grp, week, week_xp: 0, xp_at: iso(now), idle: 0, hidden: false,
    }
    const res = await send(e, 'league_members', 'POST', row)
    if (res.ok) return { ...row, synced_at: null, last_week: null, name_changed_at: null, joined_at: iso(now) }
    if (res.status !== 409) throw new Error(`rest ${res.status}`)
    const why = await res.text().catch(() => '')
    if (/nick_key/.test(why)) throw new LeagueError(409, 'name_taken', 'That name is taken. Please try another one.')
    if (!/pid/.test(why)) throw new LeagueError(409, 'already_member', 'You are already in the league.')
    // only the random public id clashed: try another
  }
  throw new Error('could not make a public id')
}

export async function renameMember(e, member, { nickname, now = Date.now() } = {}) {
  if (member.hidden) throw removed()
  const clean = cleanNickname(nickname)
  if (!clean.ok) throw new LeagueError(400, 'bad_name', clean.message, { reason: clean.reason })
  if (clean.key === member.nick_key) {   // only capitals or spaces changed: a new look for the same name needs no waiting
    if (clean.name !== member.nickname) await patchMember(e, member.user_id, { nickname: clean.name })
    return { ...member, nickname: clean.name }
  }
  const again = member.name_changed_at ? Date.parse(member.name_changed_at) + LEAGUE.renameDays * 86400000 : 0
  if (again > now) throw new LeagueError(429, 'too_soon', 'You can change your name once a week.', { renameAt: again })
  const patch = { nickname: clean.name, nick_key: clean.key, name_changed_at: iso(now) }
  await patchMember(e, member.user_id, patch)
  return { ...member, ...patch }
}

export async function leaveLeague(e, member) {
  if (member.hidden) throw removed()   // taking the row away would also take the removal away
  const res = await call(e, `league_members?user_id=eq.${enc(member.user_id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  // The name is gone from every board, and so are the reports about it: they were about that name, and nothing is left to act on
  const reports = await call(e, `league_reports?target=eq.${enc(member.user_id)}`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } })
  if (!reports.ok) throw new Error(`rest ${reports.status}`)
}

const MOST_OPEN_REPORTS = 20

export async function reportMember(e, member, { pid, reason } = {}) {
  if (member.hidden) throw removed()
  if (!validPid(pid)) throw new LeagueError(400, 'bad_request', 'That is not a student in the league.')
  if (!REPORT_REASON_IDS.includes(reason)) throw new LeagueError(400, 'bad_request', 'Please choose a reason.')
  if (pid === member.pid) throw new LeagueError(400, 'bad_request', 'You cannot report yourself.')
  const [target] = await select(e, `league_members?pid=eq.${pid}&select=user_id,pid,nickname&limit=1`)
  if (!target) throw new LeagueError(404, 'not_found', 'That student is no longer in the league.')
  const mine = await select(e, `league_reports?status=eq.open&reporter=eq.${enc(member.user_id)}&select=id&limit=${MOST_OPEN_REPORTS + 1}`)
  if (mine.length >= MOST_OPEN_REPORTS) throw new LeagueError(429, 'too_many', 'You have sent several reports already. Our team will look at them first.')
  const res = await send(e, 'league_reports', 'POST', { reporter: member.user_id, target: target.user_id, nickname: target.nickname, reason })
  if (res.status === 409) return { already: true }
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return { already: false }
}

/** How often one student may ask, from the same server (a brake for a page that keeps asking). Returns true when the call should wait. */
export function tooSoon(userId, now = Date.now(), gap = 1200) {
  const last = seen.get(userId)
  seen.set(userId, now)
  if (seen.size > 2000) for (const [id, at] of seen) if (now - at > 60000) seen.delete(id)
  return !!last && now - last < gap
}

// ── for the owner ────────────────────────────────────────────────────────────────────────────────────────────────

/** The newest members (a few hundred is plenty to look through), everyone the owner has removed, and the reports waiting to be looked at. */
export const ADMIN_MEMBERS = 300
const ADMIN_REMOVED = 100
const ADMIN_REPORTS = 100
export async function adminLeague(e, { limit = ADMIN_MEMBERS } = {}) {
  const [newest, removed, reports] = await Promise.all([
    select(e, `league_members?select=${MEMBER_COLS}&order=joined_at.desc&limit=${limit + 1}`),
    select(e, `league_members?hidden=eq.true&select=${MEMBER_COLS}&order=joined_at.desc&limit=${ADMIN_REMOVED}`),
    select(e, `league_reports?status=eq.open&select=id,created_at,target,nickname,reason&order=created_at.asc&limit=${ADMIN_REPORTS}`),
  ])
  const more = newest.length > limit
  const members = new Map(newest.slice(0, limit).map(m => [m.user_id, m]))
  for (const m of removed) members.set(m.user_id, m)
  // A reported name must always be on the screen, however long ago that student joined
  const lost = [...new Set(reports.map(r => r.target))].filter(id => !members.has(id))
  if (lost.length) for (const m of await select(e, `league_members?user_id=in.(${lost.map(enc).join(',')})&select=${MEMBER_COLS}`)) members.set(m.user_id, m)
  return { members: [...members.values()], reports, more }
}

/** A neutral name to give someone whose own name had to go, like "Learner 4821". */
export const plainName = (rand = Math.random) => `Learner ${1000 + Math.floor(rand() * 9000)}`

/**
 * What the owner can do to a member: 'reset_name' (a neutral name, and a week before it can be changed), 'remove' (off every board; they cannot
 * leave and come back), 'restore'. Closing the reports about them is part of it. Returns what happened, for the history.
 */
export async function adminAct(e, { op, pid, now = Date.now() }) {
  if (!validPid(pid)) throw new LeagueError(400, 'bad_request', 'Choose a student.')
  const [m] = await select(e, `league_members?pid=eq.${pid}&select=${MEMBER_COLS}&limit=1`)
  if (!m) throw new LeagueError(404, 'not_found', 'That student is no longer in the league.')
  let patch
  if (op === 'reset_name') {
    for (let tries = 0; tries < 5; tries++) {
      const name = plainName()
      const clean = cleanNickname(name)
      if (!clean.ok) continue
      patch = { nickname: clean.name, nick_key: clean.key, name_changed_at: iso(now) }
      try { await patchMember(e, m.user_id, patch); break } catch (err) { if (!(err instanceof LeagueError)) throw err; patch = null }
    }
    if (!patch) throw new Error('could not find a free neutral name')
  } else if (op === 'remove') {
    patch = { hidden: true }
    await patchMember(e, m.user_id, patch)
  } else if (op === 'restore') {
    patch = { hidden: false }
    await patchMember(e, m.user_id, patch)
  } else {
    throw new LeagueError(400, 'bad_request', 'Unknown action.')
  }
  if (op !== 'restore') {   // the reports about them have been dealt with
    const res = await send(e, `league_reports?status=eq.open&target=eq.${enc(m.user_id)}`, 'PATCH', { status: 'done' })
    if (!res.ok) throw new Error(`rest ${res.status}`)
  }
  return { pid, nickname: m.nickname, user_id: m.user_id, newName: patch.nickname || null }
}

/** Closes the open reports about one student without doing anything to them. */
export async function adminDismiss(e, { pid }) {
  if (!validPid(pid)) throw new LeagueError(400, 'bad_request', 'Choose a student.')
  const [m] = await select(e, `league_members?pid=eq.${pid}&select=user_id,nickname&limit=1`)
  if (!m) throw new LeagueError(404, 'not_found', 'That student is no longer in the league.')
  const res = await send(e, `league_reports?status=eq.open&target=eq.${enc(m.user_id)}`, 'PATCH', { status: 'done' })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  return { pid, nickname: m.nickname, user_id: m.user_id }
}

/** 'ok', 'missing' (docs/sql/league.sql has not been run) or 'error', for the System screen. */
export async function leagueTables(e) {
  try { await select(e, 'league_state?select=id&limit=1'); return 'ok' } catch (err) { return err instanceof NotSetUp ? 'missing' : 'error' }
}
