// Browser side of /api/account (docs/ACCOUNT.md). The server decides everything; this only asks, and says what happened.
import { supabase } from './supabase'

// Clearing a student's rows and then their account can take a few seconds on a slow connection
const TIMEOUT_MS = 30000

/**
 * Ask the server to delete the signed-in student's account. Always resolves: { ok: true } or { ok: false, error, message, status }.
 * `confirm` is the address the student typed. Nothing is changed in the browser here: the page signs out and tidies the device
 * once this says ok.
 */
export async function deleteMyAccount(confirm) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch('/api/account', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action: 'delete', confirm }),
      signal: controller.signal,
    })
    const body = await res.json().catch(() => null)
    if (!body || typeof body !== 'object' || Array.isArray(body)) return { ok: false, status: res.status, error: 'bad_response', message: 'The server sent an unexpected reply.' }
    return { ...body, status: res.status }
  } catch {
    return { ok: false, status: 0, error: 'network', message: 'Could not reach the server.' }
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Sign out of this browser once the account is gone. The sign-in library ends the session here and also tells the server, which says it
 * does not know the account any more (the library ignores that answer). If the call cannot be made at all (the connection dropped just
 * now) the library leaves the session in place. Resolves true when the session is gone, false when the caller has to finish the job.
 */
export async function leaveThisDevice() {
  try {
    const { error } = await supabase.auth.signOut({ scope: 'local' })
    return !error
  } catch {
    return false
  }
}
