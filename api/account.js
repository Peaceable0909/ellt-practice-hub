// Edge function: a signed-in student deletes their own account (docs/ACCOUNT.md). Runs unchanged on Vercel and on a Cloudflare Worker.
//
// Google Play, and plain good manners, want a way to delete an account without asking anyone. In this order, this endpoint:
//   1. checks who is asking (the Supabase access token in the Authorization header, so nobody can delete anyone else's account),
//   2. checks that the address typed on the page is the address on the account (so that a stray tap cannot delete it),
//   3. removes the student's rows from every table in ACCOUNT_TABLES (src/lib/account.js) with the service key, and
//   4. deletes the sign-in account itself, which takes everything kept on it: the name, the buddy, the mentor's note, the
//      email choices and the record of a payment or gift.
// The rows go first on purpose. If anything fails half-way, the student still has an account they can sign in to and try again,
// and every step is safe to repeat. Payment providers keep their own records of a payment; we never held card details.
//
// POST JSON { action: 'delete', confirm: '<the address on the account>' }  ->  { ok: true }  or  { ok: false, error, message }
//   401 unauthorized   400 bad_request / confirm_mismatch   503 not_set_up (no service key)   502 delete_failed
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.

import { ACCOUNT_TABLES, sameEmail } from '../src/lib/account.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 2048   // { action, confirm }: the address on the account is the longest part

const json = (status, body, headers = {}) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
})
const fail = (status, error, message, headers) => json(status, { ok: false, error, message }, headers)

const env = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
})

const adminHeaders = e => ({ apikey: e.service, Authorization: `Bearer ${e.service}` })

/** Who is asking, from their own access token: { id, email } or null (also when the sign-in service cannot be reached, so that we never guess). */
async function caller(req, e) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !e.url || !e.anon) return null
  try {
    const res = await fetch(`${e.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: e.anon } })
    if (!res.ok) return null
    const u = await res.json()
    if (!u?.id) return null
    return { id: u.id, email: String(u.email || '').toLowerCase() }
  } catch {
    return null
  }
}

/** Delete one student's rows from one table. True when they are gone (or the table does not exist in this project, so there is nothing of ours in it). */
async function clearRows(e, { table, column }, id) {
  const res = await fetch(`${e.url}/rest/v1/${table}?${column}=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: { ...adminHeaders(e), Prefer: 'return=minimal' },
  }).catch(() => null)
  if (res && (res.ok || res.status === 404)) return true
  console.error(`[account] could not clear ${table}: ${res ? res.status : 'no answer'}`)
  return false
}

/** Delete the sign-in account. 404 means it is already gone (a second tap, or a retry after an answer was lost), which is what we wanted. */
async function removeAccount(e, id) {
  const res = await fetch(`${e.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, { method: 'DELETE', headers: adminHeaders(e) }).catch(() => null)
  if (res && (res.ok || res.status === 404)) return true
  console.error(`[account] could not delete the sign-in account: ${res ? res.status : 'no answer'}`)
  return false
}

const TRY_AGAIN = 'We could not finish deleting the account. Please try again in a moment: every step can be repeated safely.'

export default async function handler(req) {
  if (req.method !== 'POST') return fail(405, 'method_not_allowed', 'Use POST.', { Allow: 'POST' })
  if (crossSite(req, siteHosts(process.env))) return fail(403, 'cross_site', CROSS_SITE_MESSAGE)
  const e = env()
  const who = await caller(req, e)
  if (!who) return fail(401, 'unauthorized', 'Please sign in again.')

  const read = await readJson(req, MAX_BODY)
  if (!read.ok && read.reason === 'too_big') return fail(413, 'too_big', TOO_BIG_MESSAGE)
  const body = read.ok ? read.body : null   // anything that cannot be read is answered just below
  if (!body || typeof body !== 'object' || body.action !== 'delete') return fail(400, 'bad_request', 'Send { "action": "delete", "confirm": "<the address on your account>" }.')

  // Without the service key nothing can be deleted for the student, so say so before asking anything else of them
  if (!e.service) return fail(503, 'not_set_up', 'Deleting from the site is not switched on yet. Please write to us and we will delete the account for you.')
  if (!sameEmail(body.confirm, who.email)) return fail(400, 'confirm_mismatch', 'The address typed is not the address on this account.')

  for (const t of ACCOUNT_TABLES) {
    if (!(await clearRows(e, t, who.id))) return fail(502, 'delete_failed', TRY_AGAIN)
  }
  if (!(await removeAccount(e, who.id))) return fail(502, 'delete_failed', TRY_AGAIN)
  return json(200, { ok: true })
}
