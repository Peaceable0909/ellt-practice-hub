// Browser side of /api/library for mentors (the mentor area's Library tab). The server decides who may change the library; this only asks.
// Reading what is published needs no sign-in and is done by src/lib/libraryClient.js.
import { supabase } from './supabase'

/** POST an action. Always resolves: { ok: true, ... } or { ok: false, error, message, status, problems? }. */
export async function callLibrary(action, params = {}) {
  const { data } = await supabase.auth.getSession()
  const token = data?.session?.access_token
  if (!token) return { ok: false, status: 401, error: 'unauthorized', message: 'Please sign in again.' }
  try {
    const res = await fetch('/api/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action, ...params }),
    })
    const body = await res.json().catch(() => null)
    if (!body || typeof body !== 'object') return { ok: false, status: res.status, error: 'bad_response', message: 'The server sent an unexpected reply.' }
    return { ...body, status: res.status }
  } catch {
    return { ok: false, status: 0, error: 'network', message: 'Could not reach the server. Check your connection and try again.' }
  }
}

/** What a mentor should do about a failure, in plain words (the server's message is the fallback). */
export function libraryAdvice(res) {
  if (res?.error === 'library_not_set_up') return { title: 'The library table has not been created yet', text: 'Open your Supabase project, choose SQL Editor, paste the contents of docs/sql/library.sql and press Run. It only has to be done once. Then reload this page.' }
  if (res?.error === 'not_connected') return { title: 'The site is not connected to the database', text: 'Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY as runtime variables in your hosting settings, then reload this page.' }
  if (res?.error === 'needs_service_key') return { title: 'Saving needs one more setting', text: 'Add SUPABASE_SERVICE_ROLE_KEY (the service key from Supabase, Project settings, API) to your hosting settings as a secret, then try again.' }
  if (res?.error === 'forbidden') return { title: 'This account cannot change the library', text: 'Only people on the mentor list (MENTOR_EMAILS) can write articles.' }
  return { title: 'That did not work', text: res?.message || 'Something went wrong. Try again in a moment.' }
}
