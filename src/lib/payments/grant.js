// Writing (and, for gifts, taking back) the unlock on a student's account. It lives in app_metadata, which only the server can
// write (a student can edit their own user_metadata, so that is never trusted for access). Needs the Supabase service key.
//
// app_metadata.unlocks.learn = { at, provider: 'stripe' | 'paystack' | 'flutterwave' | 'mentor', ref?, amount?, currency?, by? }

import { readUnlock } from '../learn/access.js'

const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v)
const headers = e => ({ apikey: e.service, Authorization: `Bearer ${e.service}` })

/** One account through the admin API: the user, or null when it does not exist. Throws on any other failure. */
export async function adminUser(e, id, fetchImpl = globalThis.fetch) {
  const res = await fetchImpl(`${e.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, { headers: headers(e) })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(`admin ${res.status}`)
  return res.json()
}

async function putUnlocks(e, id, unlocks, fetchImpl) {
  const res = await fetchImpl(`${e.url}/auth/v1/admin/users/${encodeURIComponent(id)}`, {
    method: 'PUT',
    headers: { ...headers(e), 'Content-Type': 'application/json' },
    body: JSON.stringify({ app_metadata: { unlocks } }),     // the keys of app_metadata are merged one by one, so nothing else is touched
  })
  if (!res.ok) throw new Error(`admin ${res.status}`)
}

/**
 * Opens the full course for a student. Safe to call twice (the browser and the webhook both do): the first record is kept.
 *   { ok: true, already, unlock }      or      { ok: false, error: 'no_user' }
 */
export async function grantUnlock(e, userId, grant, { fetchImpl = globalThis.fetch, now = Date.now() } = {}) {
  const user = await adminUser(e, userId, fetchImpl)
  if (!user) return { ok: false, error: 'no_user' }
  const current = readUnlock(user.app_metadata?.unlocks?.learn)
  if (current) return { ok: true, already: true, unlock: current }
  const record = { at: new Date(now).toISOString(), ...grant }
  const others = isObject(user.app_metadata?.unlocks) ? user.app_metadata.unlocks : {}
  await putUnlocks(e, userId, { ...others, learn: record }, fetchImpl)
  return { ok: true, already: false, unlock: readUnlock(record) }
}

/**
 * Takes back a GIFT (provider 'mentor'). Something a student paid for stays theirs: refunds are for the payment provider, not a
 * button on a screen.   { ok: true, removed } | { ok: false, error: 'no_user' | 'paid' }
 */
export async function revokeGift(e, userId, { fetchImpl = globalThis.fetch } = {}) {
  const user = await adminUser(e, userId, fetchImpl)
  if (!user) return { ok: false, error: 'no_user' }
  const current = readUnlock(user.app_metadata?.unlocks?.learn)
  if (!current) return { ok: true, removed: false }
  if (current.provider !== 'mentor') return { ok: false, error: 'paid' }
  const { learn: _gone, ...others } = isObject(user.app_metadata?.unlocks) ? user.app_metadata.unlocks : {}
  await putUnlocks(e, userId, Object.keys(others).length ? others : null, fetchImpl)      // null removes the key
  return { ok: true, removed: true }
}

/** Gives access as a gift from a mentor. Never replaces a payment. */
export const giftUnlock = (e, userId, mentorId, opts) => grantUnlock(e, userId, { provider: 'mentor', by: String(mentorId || '').slice(0, 64) }, opts)
