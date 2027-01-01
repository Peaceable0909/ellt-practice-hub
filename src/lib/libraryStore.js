// Reads and writes the library's table in Supabase (docs/sql/library.sql). Used by api/library.js and by the Worker's library pages.
//
// Two keys, two jobs. Anyone's request for what is published uses the public (anon) key, and the table's row-level security
// lets that key see published articles only. Everything a mentor changes uses the service key, on the server, because the table
// has no write policy for anyone else.
//
// Plain fetch calls to Supabase's REST address, so it runs the same on Vercel, on a Cloudflare Worker and in a test with a stand-in.

import { LIMITS, SLUG, UUID } from './library.js'

const TABLE = 'library_articles'
const PUBLIC_FIELDS = 'slug,title,description,category,body,word_count,published_at,updated_at'
const SUMMARY_FIELDS = 'slug,title,description,category,word_count,published_at,updated_at'
const EDITOR_FIELDS = 'id,slug,title,description,category,body,word_count,status,published_at,created_at,updated_at'
const EDITOR_LIST_FIELDS = 'id,slug,title,description,category,word_count,status,published_at,created_at,updated_at'

/** A failure with a plain code: not_set_up, unavailable, denied, slug_taken, bad_request, needs_service_key. */
export class StoreError extends Error {
  constructor(code, message) { super(message); this.name = 'StoreError'; this.code = code }
}

/**
 * The database address and keys from the environment (the same variables the other server code reads), and whether the articles that come
 * with the site are shown (src/lib/libraryCatalog.js): always, unless LIBRARY_BUILTIN is set to "off".
 */
export function storeConfig(env = {}) {
  const url = String(env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '')
  return {
    url: /^https:\/\/[^/\s]+$/.test(url) ? url : '',
    anon: String(env.VITE_SUPABASE_ANON_KEY || '').trim(),
    service: String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim(),
    builtIn: !/^(off|false|no|0)$/i.test(String(env.LIBRARY_BUILTIN || '').trim()),
  }
}

function classify(status, detail) {
  const code = String(detail?.code || '')
  const message = String(detail?.message || '')
  if (code === 'PGRST205' || code === '42P01' || /schema cache|does not exist/i.test(message)) return new StoreError('not_set_up', 'The library table has not been created in the database yet.')
  if (code === '23505') return new StoreError('slug_taken', 'Another article already uses that address.')
  if (status === 401 || status === 403) return new StoreError('denied', 'The database refused the request. Check the Supabase keys in the hosting settings.')
  if (code.startsWith('23') || status === 400 || status === 422) return new StoreError('bad_request', message || 'The database did not accept the article.')
  return new StoreError('unavailable', 'The database did not answer properly.')
}

async function call(cfg, key, path, { method = 'GET', body, prefer, fetchFn = fetch } = {}) {
  if (!cfg.url || !key) throw new StoreError('unavailable', 'The library is not connected to the database.')
  let res
  try {
    res = await fetchFn(`${cfg.url}/rest/v1/${path}`, {
      method,
      headers: {
        apikey: key, Authorization: `Bearer ${key}`, Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}), ...(prefer ? { Prefer: prefer } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    })
  } catch {
    throw new StoreError('unavailable', 'Could not reach the database.')
  }
  if (!res.ok) {
    let detail = null
    try { detail = await res.json() } catch { /* no details */ }
    throw classify(res.status, detail)
  }
  if (res.status === 204) return null
  try { return await res.json() } catch { throw new StoreError('unavailable', 'The database sent something unexpected.') }
}

const rowsOf = value => { if (!Array.isArray(value)) throw new StoreError('unavailable', 'The database sent something unexpected.'); return value }
const needService = cfg => { if (!cfg.service) throw new StoreError('needs_service_key', 'Saving needs SUPABASE_SERVICE_ROLE_KEY in the hosting settings.'); return cfg.service }

// ── what anyone can read ─────────────────────────────────────────────────────────────────────────────────────────

/** Every published article, newest first, without its text. */
export async function listPublished(cfg, { limit = LIMITS.list, fetchFn } = {}) {
  return rowsOf(await call(cfg, cfg.anon, `${TABLE}?select=${SUMMARY_FIELDS}&status=eq.published&order=published_at.desc&limit=${limit}`, { fetchFn }))
}

/** One published article with its text, or null when there is none at that address. */
export async function getPublished(cfg, slug, { fetchFn } = {}) {
  if (!SLUG.test(String(slug))) return null
  return rowsOf(await call(cfg, cfg.anon, `${TABLE}?select=${PUBLIC_FIELDS}&status=eq.published&slug=eq.${slug}&limit=1`, { fetchFn }))[0] ?? null
}

// ── what a mentor can do (the service key) ───────────────────────────────────────────────────────────────────────

/** Every article, drafts too, newest change first, without the text. */
export async function listAll(cfg, { fetchFn } = {}) {
  return rowsOf(await call(cfg, needService(cfg), `${TABLE}?select=${EDITOR_LIST_FIELDS}&order=updated_at.desc&limit=500`, { fetchFn }))
}

export async function getById(cfg, id, { fetchFn } = {}) {
  if (!UUID.test(String(id))) return null
  return rowsOf(await call(cfg, needService(cfg), `${TABLE}?select=${EDITOR_FIELDS}&id=eq.${id}&limit=1`, { fetchFn }))[0] ?? null
}

export async function insertArticle(cfg, row, { fetchFn } = {}) {
  return rowsOf(await call(cfg, needService(cfg), `${TABLE}?select=${EDITOR_FIELDS}`, { method: 'POST', body: row, prefer: 'return=representation', fetchFn }))[0] ?? null
}

export async function updateArticle(cfg, id, patch, { fetchFn } = {}) {
  if (!UUID.test(String(id))) return null
  return rowsOf(await call(cfg, needService(cfg), `${TABLE}?select=${EDITOR_FIELDS}&id=eq.${id}`, { method: 'PATCH', body: patch, prefer: 'return=representation', fetchFn }))[0] ?? null
}

export async function deleteArticle(cfg, id, { fetchFn } = {}) {
  if (!UUID.test(String(id))) return
  await call(cfg, needService(cfg), `${TABLE}?id=eq.${id}`, { method: 'DELETE', prefer: 'return=minimal', fetchFn })
}
