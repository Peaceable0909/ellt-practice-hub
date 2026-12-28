// Browser side of /api/admin. The server decides who is an admin and what they may do; this only asks.
import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { tzMinutes } from './mentorApi'
import { readAdminReply } from './adminReply'

/** POST an action. Always resolves: { ok: true, ... } or { ok: false, error, message, status }. */
export async function callAdmin(action, params = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  try {
    const res = await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, tz: tzMinutes(), ...params }),
    })
    return readAdminReply(res.status, await res.json().catch(() => null))
  } catch {
    return { ok: false, status: 0, error: 'network', message: 'Could not reach the server. Check your connection and try again.' }
  }
}

/** The words to show when a call failed. */
export function failureText(res) {
  if (!res) return ''
  if (res.error === 'needs_service_key') return 'The Admin area needs SUPABASE_SERVICE_ROLE_KEY in your hosting settings. Add it as a Secret, then reload this page.'
  if (res.error === 'bad_service_key') return 'Supabase did not accept the service key. Open your hosting settings and paste the key again.'
  return res.message || 'Something went wrong. Please try again.'
}

/**
 * Loads one action when the screen opens and again whenever `params` change. The old answer stays on screen while a new one loads
 * (status 'refreshing'), so a page does not flash empty. status: 'loading' | 'refreshing' | 'ready' | 'error'.
 */
export function useAdminData(action, params = {}) {
  const key = JSON.stringify(params)
  const [state, setState] = useState({ status: 'loading', data: null, error: null })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    setState(s => ({ status: s.data ? 'refreshing' : 'loading', data: s.data, error: null }))
    callAdmin(action, JSON.parse(key)).then(res => {
      if (!live) return
      if (res.ok) setState({ status: 'ready', data: res, error: null })
      else setState(s => ({ status: 'error', data: s.data, error: res }))
    })
    return () => { live = false }
  }, [action, key, tick])
  const reload = useCallback(() => setTick(t => t + 1), [])
  return { ...state, reload }
}
