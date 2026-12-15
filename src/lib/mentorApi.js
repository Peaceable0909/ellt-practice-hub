// Browser side of /api/mentor. The server decides who is a mentor; this only asks.
import { useEffect, useState } from 'react'
import { supabase } from './supabase'

/** Minutes east of UTC for the mentor's own clock, so "today" means the mentor's today. */
export const tzMinutes = () => -new Date().getTimezoneOffset()

/** POST an action. Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export async function callMentor(action, params = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  try {
    const res = await fetch('/api/mentor', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, tz: tzMinutes(), ...params }),
    })
    const body = await res.json().catch(() => null)
    if (!body || typeof body !== 'object') return { ok: false, status: res.status, error: 'bad_response', message: 'The server sent an unexpected reply.' }
    return { ...body, status: res.status }
  } catch {
    return { ok: false, status: 0, error: 'network', message: 'Could not reach the server. Check your connection and try again.' }
  }
}

/**
 * Asks the server once per signed-in user whether they are a mentor.
 * status: 'checking' | 'mentor' | 'student' | 'error' ('error' = could not tell, e.g. offline); retry() asks again.
 * The answer is tied to the user it was asked for, so the first render after sign-in is 'checking',
 * never a stale 'student' (which would bounce a mentor off /mentor before the server has replied).
 */
export function useMentorAccess(userId) {
  const [state, setState] = useState({ forId: null, status: 'checking', info: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!userId) return
    let live = true
    setState({ forId: userId, status: 'checking', info: null })
    callMentor('whoami').then(res => {
      if (!live) return
      const done = (status, info = null) => setState({ forId: userId, status, info })
      if (res.ok && res.mentor) done('mentor', res)
      else if (res.ok || res.status === 401 || res.status === 403) done('student')
      else done('error')
    })
    return () => { live = false }
  }, [userId, tick])
  const view = !userId ? { status: 'student', info: null } : state.forId === userId ? state : { status: 'checking', info: null }
  return { status: view.status, info: view.info, retry: () => setTick(t => t + 1) }
}
