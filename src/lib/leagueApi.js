// Browser side of /api/league (docs/LEAGUE.md). The server decides everything (who is in the league, what the XP is, where each student
// stands); this only asks, keeps the last answer for a short while, and tells the server after practice so that other students see the XP.
//
// The league is optional on the server: when it is switched off, or its tables have not been created yet, every call answers
// { ok: true, ready: false }. The screens then say the league is not open yet (the League page) or show nothing at all (the Today card).
// A call that fails never gets in the way of learning: nothing here throws, and nothing is kept on the device (no cookie, no storage).
import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { markedRead } from './friends'

const TIMEOUT_MS = 10000
/** How long the Today card trusts its last answer before asking again. */
export const CARD_TTL_MS = 3 * 60 * 1000
/** After finishing something, wait this long before telling the server, so a burst of results makes one call. */
export const SYNC_DELAY_MS = 4000
/** While the League page stays open it looks again this often. */
export const REFRESH_MS = 60 * 1000

/** POST an action to one of the league's endpoints (/api/league, /api/chat). Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export async function callApi(path, action, params = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...params }),
      signal: controller.signal,
    })
    const body = await res.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, status: res.status, error: 'bad_response', message: 'The server sent an unexpected reply.' }
    return { ...body, status: res.status }
  } catch {
    return { ok: false, status: 0, error: 'network', message: 'Could not reach the server. Check your connection and try again.' }
  } finally {
    clearTimeout(timer)
  }
}

/** POST an action to /api/league. Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export const callLeague = (action, params = {}) => callApi('/api/league', action, params)

// ── the last answer, kept in memory only (never on the device) ────────────────────────────────────────────────

/** How far this device's clock is from the server's (ms), as of the moment an answer arrived: the countdown follows the server. */
const skewOf = data => (data && data.week && Number.isFinite(data.week.now) ? data.week.now - Date.now() : 0)

let cache = { id: null, at: 0, status: null, data: null, skew: 0 }
const heard = (id, status, data) => { cache = { id, at: Date.now(), status, data, skew: skewOf(data) } }
const recent = (id, maxAge) => (cache.id === id && cache.status && Date.now() - cache.at < maxAge ? cache : null)
/** The next look must ask again (something changed since the last answer). */
const stale = id => { if (cache.id === id) cache = { ...cache, at: 0 } }

/** Forget what was learned (when someone signs out, and between tests). */
export function forgetLeagueAnswer() { cache = { id: null, at: 0, status: null, data: null, skew: 0 } }

/** What an answer from the server means for the screen. */
export const isMember = data => !!(data && data.me && typeof data.me === 'object')
export const isRemoved = data => !!(data && data.removed === true)

/** The state the screens draw from, for one answer. */
export function stateOf(res) {
  if (res && res.ok && res.ready === false) return { status: 'off', data: null }
  if (res && res.ok && res.ready === true) return { status: 'ready', data: res }
  return { status: 'failed', data: null }
}

/**
 * The league for one student: { status: 'loading' | 'ready' | 'off' | 'failed' | 'idle', data, skew, reload, refresh, act }.
 *   status  'off' is "the league is not open yet" (switched off or not set up); 'failed' is a call that did not work
 *   data    the server's answer: for a member { me, board, week, open, rules }; for someone who has not joined { member: null, open }
 *   skew    the server's clock minus this device's (ms): `Date.now() + skew` is the time the week is counted against
 *   maxAge  how old (ms) an earlier answer may be and still be used without asking (0 = always ask)
 *   compact asks for the short answer (no list of other students), for the Today card
 *   friends asks for the Friends tab too (the League page); without it the answer only says how many requests are waiting
 *   act     join / rename / leave / report / friend / chat_set: resolves with the server's answer and updates `data` when the league changed
 *   markRead  the student opened the chat with one friend (by public id): the "new message" mark beside that friend goes, on this screen only
 */
export function useLeague(userId, avatar, { compact = false, maxAge = 0, friends = false } = {}) {
  const [state, setState] = useState(() => {
    if (!userId) return { id: null, status: 'idle', data: null, skew: 0 }
    const old = maxAge ? recent(userId, maxAge) : null
    return old ? { id: userId, status: old.status, data: old.data, skew: old.skew } : { id: userId, status: 'loading', data: null, skew: 0 }
  })
  const live = useRef(true)
  const look = useRef({ avatar, compact, friends })
  look.current = { avatar, compact, friends }
  const epoch = useRef(0)   // counts the things the student did, so that a look that started before one does not undo it
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const load = useCallback(async (quiet = false) => {
    if (!userId) { setState({ id: null, status: 'idle', data: null, skew: 0 }); return }
    if (!quiet) setState(s => (s.id === userId && s.status === 'ready' ? s : { id: userId, status: 'loading', data: null, skew: 0 }))
    const began = epoch.current
    const res = await callLeague('board', { avatar: look.current.avatar, compact: look.current.compact, ...(look.current.friends && !look.current.compact ? { friends: true } : {}) })
    if (!live.current || (quiet && began !== epoch.current)) return
    const next = stateOf(res)
    if (next.status === 'ready' || next.status === 'off') heard(userId, next.status, next.data)
    // A look that fails while an earlier answer is on the screen leaves that answer there (the connection may only have blinked)
    setState(s => (quiet && next.status === 'failed' && s.id === userId && s.status === 'ready' ? s : { id: userId, ...next, skew: skewOf(next.data) }))
  }, [userId])

  useEffect(() => {
    if (!userId) { setState({ id: null, status: 'idle', data: null, skew: 0 }); return }
    const old = maxAge ? recent(userId, maxAge) : null
    if (old) { setState({ id: userId, status: old.status, data: old.data, skew: old.skew }); return }
    load(false)
  }, [userId, maxAge, load])

  const act = useCallback(async (action, params = {}) => {
    const res = await callLeague(action, { avatar: look.current.avatar, ...(look.current.friends && !look.current.compact ? { friends: true } : {}), ...params })
    if (!live.current || !res.ok || res.ready !== true) return res
    if (action === 'join' || action === 'rename') { heard(userId, 'ready', res); setState({ id: userId, status: 'ready', data: res, skew: skewOf(res) }) }
    if ((action === 'friend' || action === 'chat_set') && res.friends) {
      // the answer carries the whole Friends tab as it is now: it replaces the old one, and a look that began before this is ignored
      epoch.current += 1
      if (cache.id === userId && cache.data) heard(userId, 'ready', { ...cache.data, friends: res.friends })
      setState(s => (s.id === userId && s.data ? { ...s, data: { ...s.data, friends: res.friends } } : s))
    }
    if (action === 'leave') {
      const left = { ok: true, ready: true, member: null, open: 1 }
      heard(userId, 'ready', left)
      setState({ id: userId, status: 'ready', data: left, skew: 0 })
    }
    return res
  }, [userId])

  const markRead = useCallback(pid => {
    epoch.current += 1
    if (cache.id === userId && cache.data && cache.data.friends) cache = { ...cache, data: { ...cache.data, friends: markedRead(cache.data.friends, pid) } }
    setState(s => {
      if (s.id !== userId || !s.data || !s.data.friends) return s
      const friends = markedRead(s.data.friends, pid)
      return friends === s.data.friends ? s : { ...s, data: { ...s.data, friends } }
    })
  }, [userId])

  const current = state.id === userId ? state : { id: userId, status: userId ? 'loading' : 'idle', data: null, skew: 0 }
  return { status: current.status, data: current.data, skew: current.skew, reload: useCallback(() => load(false), [load]), refresh: useCallback(() => load(true), [load]), act, markRead }
}

/**
 * Tells the server after practice, so that the XP shows on other students' boards. Only for someone who is in the league: once this
 * visit has found out the student has not joined, nothing is sent. The first result of a visit is not "practice" (the lists were
 * only loading), and a burst of results makes one call a few seconds after the last one.
 *   results  the student's results, newest first (a change in them means something was finished)
 *   ready    the first load of the results has finished
 */
export function useLeagueSync(userId, results, ready, avatar) {
  const stamp = `${results.length}:${results[0]?.completed_at || ''}`
  const seen = useRef({ id: null, stamp: null })
  const timer = useRef(0)
  const look = useRef(avatar)
  look.current = avatar

  useEffect(() => () => clearTimeout(timer.current), [userId])

  useEffect(() => {
    if (!userId || !ready) return
    if (seen.current.id !== userId || seen.current.stamp === null) { seen.current = { id: userId, stamp }; return }
    if (seen.current.stamp === stamp) return
    seen.current = { id: userId, stamp }
    const old = cache.id === userId ? cache : null
    // this visit already found out that the league is closed, or that this student has not joined (or was removed): nothing to tell
    if (old && (old.status === 'off' || (old.status === 'ready' && !isMember(old.data)))) return
    clearTimeout(timer.current)
    timer.current = setTimeout(async () => {
      const res = await callLeague('sync', { avatar: look.current })
      if (!res.ok) return
      if (res.ready === false) heard(userId, 'off', null)
      else if (res.member === false) heard(userId, 'ready', { ok: true, ready: true, member: null, open: 1 })
      else stale(userId)                                               // the XP moved: the Today card asks again next time
    }, SYNC_DELAY_MS)
  }, [userId, ready, stamp])
}
