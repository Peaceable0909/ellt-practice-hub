// Browser side of /api/unlock (docs/PAYMENTS.md). The server decides everything; this only asks.
//
// It fails OPEN. If the server cannot be reached, answers with an error, does not have the endpoint at all (an older deploy), or
// takes more than a few seconds, the student is treated as if payments were off: a payment outage must never lock anyone out of
// learning. The one thing a student can lose that way is nothing, because the paywall is only ever a gate on NEW paid units.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from './supabase'
import { GATE_OPEN, gateFrom, unlockOf } from './learn/access'

const TIMEOUT_MS = 6000
const TTL_MS = 5 * 60 * 1000
const PENDING_KEY = 'ellt-unlock-pending'
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000

/** POST an action. Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export async function callUnlock(action, params = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch('/api/unlock', {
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

// ── a payment that was started on this device ────────────────────────────────
// Kept so that a student who pays and then closes the tab can be checked on their next visit.

export function rememberPending(info) {
  try { localStorage.setItem(PENDING_KEY, JSON.stringify({ ref: String(info.ref), provider: String(info.provider || ''), at: Date.now() })) } catch { /* private mode: the page itself still carries the reference back */ }
}
export function readPending() {
  try {
    const p = JSON.parse(localStorage.getItem(PENDING_KEY) || 'null')
    if (p && typeof p.ref === 'string' && Number.isFinite(p.at) && Date.now() - p.at < PENDING_MAX_AGE_MS) return p
  } catch { /* nothing usable */ }
  return null
}
export function clearPending() {
  try { localStorage.removeItem(PENDING_KEY) } catch { /* nothing to clear */ }
}

// ── the gate, shared by every screen ─────────────────────────────────────────

let cache = { id: null, at: 0, data: null }      // the last good answer, for this tab
const fresh = id => cache.id === id && Date.now() - cache.at < TTL_MS

/**
 * { gate, price, provider, test, gift, refresh, apply }
 *   gate      { enabled, unlocked, exempt, loading } (src/lib/learn/access.js). While the server has not answered, `loading` is true
 *             and only paid units wait; after an error it is the open gate.
 *   price     { amount, currency, label } when payments are on
 *   refresh   asks the server again (the unlock page does this when it opens)
 *   apply     takes an answer from the server (after a confirmed payment) without asking again
 * An unlock recorded in the student's own token opens things at once, before the server has answered (it can only open, never lock).
 */
export function useUnlock(user) {
  const id = user?.id || null
  const inToken = useMemo(() => !!unlockOf(user), [user])
  const [state, setState] = useState(() => (id && fresh(id) ? { id, status: 'ready', data: cache.data } : { id, status: id ? 'loading' : 'idle', data: null }))
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])

  const load = useCallback(async (force = false) => {
    if (!id) { setState({ id, status: 'idle', data: null }); return }
    if (!force && fresh(id)) { setState({ id, status: 'ready', data: cache.data }); return }
    const res = await callUnlock('status')
    if (!live.current) return
    if (res.ok && res.status === 200 && typeof res.enabled === 'boolean') {
      cache = { id, at: Date.now(), data: res }
      setState({ id, status: 'ready', data: res })
    } else {
      setState({ id, status: 'failed', data: null })    // fail open
    }
  }, [id])

  useEffect(() => {
    if (state.id !== id) setState({ id, status: id ? 'loading' : 'idle', data: null })
    load(false)
  }, [id, load])

  const apply = useCallback(data => {
    if (!id) return
    cache = { id, at: Date.now(), data }
    setState({ id, status: 'ready', data })
  }, [id])

  const current = state.id === id ? state : { id, status: id ? 'loading' : 'idle', data: null }
  const server = current.status === 'ready' ? gateFrom(current.data) : GATE_OPEN
  const gate = { ...server, unlocked: server.unlocked || inToken, loading: current.status === 'loading' }
  const on = server.enabled ? current.data : null
  return { gate, price: on?.price || null, provider: on?.provider || null, test: !!on?.test, gift: !!current.data?.gift, refresh: () => load(true), apply }
}
