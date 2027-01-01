// Edge function: the Learning Library. Runs unchanged on Vercel and on a Cloudflare Worker (see worker/router.js).
//
// Anyone can read what is published. Changing the library (save, publish, unpublish, delete) is for mentors, and every change
// is checked here on the server, never in the browser:
//   1. The caller must be signed in (Supabase access token in the Authorization header).
//   2. Their email must be confirmed and listed in MENTOR_EMAILS (the same list as the mentor tools).
//   3. Changes use the Supabase service key. The table has no write policy for anyone else (docs/sql/library.sql).
//
//   GET  /api/library                 every published article, newest first, without the text: { ok, articles }
//   GET  /api/library?slug=the-slug   one published article with its text, and a few more to read: { ok, article, related }
//   POST /api/library { action, ... } for mentors:
//     whoami                          may this person edit the library? (answers 200 for everyone who is signed in)
//     list                            every article, drafts too, without the text
//     get { id }                      one article with its text
//     save { article }                a new article (no id) starts as a draft; with an id it changes that article
//     publish { id }  unpublish { id }  delete { id }     (only a draft can be deleted)
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY (already used by the app), SUPABASE_SERVICE_ROLE_KEY, MENTOR_EMAILS.

import { articleProblems, cleanArticle, publicArticle, relatedTo, summary, wordCount, SLUG } from '../src/lib/library.js'
import { StoreError, deleteArticle, getById, getPublished, insertArticle, listAll, listPublished, storeConfig, updateArticle } from '../src/lib/libraryStore.js'
import { isMentorUser } from '../src/lib/mentorList.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_BODY = 256 * 1024   // an article: a body of at most 30,000 characters (four bytes each at the very most) and a few short fields

const json = (status, body, cache = 'no-store') => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json', 'Cache-Control': cache, ...(status === 405 ? { Allow: 'GET, POST' } : {}) },
})
const fail = (status, error, message, extra = {}) => json(status, { ok: false, error, message, ...extra })

/** What went wrong with the database, in words a mentor can act on. */
function storeFail(e) {
  if (!(e instanceof StoreError)) return fail(500, 'server_error', 'Something went wrong on the server.')
  const status = { not_set_up: 503, unavailable: 502, denied: 502, slug_taken: 409, bad_request: 400, needs_service_key: 501 }[e.code] || 500
  const message = e.code === 'not_set_up' ? 'The library table is missing. Run the SQL in docs/sql/library.sql once in Supabase (SQL editor), then try again.' : e.message
  return fail(status, e.code === 'not_set_up' ? 'library_not_set_up' : e.code, message)
}

// ── who is calling ───────────────────────────────────────────────────────────────────────────────────────────────

async function caller(req, cfg) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !cfg.url || !cfg.anon) return null
  try {
    const res = await fetch(`${cfg.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: cfg.anon } })
    if (!res.ok) return null
    const u = await res.json()
    if (!u?.id) return null
    return { id: u.id, email: String(u.email || '').toLowerCase(), confirmed: !!(u.email_confirmed_at || u.confirmed_at) }
  } catch {
    return null // cannot verify, so deny
  }
}

// ── reading (anyone) ─────────────────────────────────────────────────────────────────────────────────────────────

const PUBLIC_CACHE = 'public, max-age=30'

async function readPublic(req, cfg) {
  const slug = new URL(req.url).searchParams.get('slug')
  // The site is not connected to a database (the settings are missing): for a reader that is the same as a library with nothing in it
  if (!cfg.url || !cfg.anon) return slug === null ? json(200, { ok: true, articles: [], setup: false }) : fail(404, 'not_found', 'There is no article at that address.')
  try {
    if (slug === null) return json(200, { ok: true, articles: (await listPublished(cfg)).map(summary) }, PUBLIC_CACHE)
    if (!SLUG.test(slug)) return fail(404, 'not_found', 'There is no article at that address.')
    const [article, all] = await Promise.all([getPublished(cfg, slug), listPublished(cfg)])
    if (!article) return fail(404, 'not_found', 'There is no article at that address.')
    return json(200, { ok: true, article: publicArticle(article), related: relatedTo(article, all).map(summary) }, PUBLIC_CACHE)
  } catch (e) {
    // The table not being there yet is the same as an empty library, for the pages that only list; for one article it is "not found"
    if (e instanceof StoreError && e.code === 'not_set_up') return slug === null ? json(200, { ok: true, articles: [], setup: false }) : fail(404, 'not_found', 'There is no article at that address.')
    return storeFail(e)
  }
}

// ── changing (mentors) ───────────────────────────────────────────────────────────────────────────────────────────

async function editor(req, cfg) {
  if (!cfg.url || !cfg.anon) return fail(503, 'not_connected', 'The site is not connected to the database. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to the hosting settings, then try again.')
  const who = await caller(req, cfg)
  if (!who) return fail(401, 'unauthorized', 'Please sign in again.')
  const read = await readJson(req, MAX_BODY)
  if (!read.ok && read.reason === 'too_big') return fail(413, 'too_big', TOO_BIG_MESSAGE)
  const body = read.ok ? read.body : null   // anything that cannot be read is answered as an unknown action, below
  const action = body && typeof body === 'object' ? body.action : null
  const allowed = isMentorUser(who, process.env)
  if (action === 'whoami') return json(200, { ok: true, editor: allowed, ready: !!cfg.service })
  if (!allowed) return fail(403, 'forbidden', 'Only mentors can change the library.')

  try {
    switch (action) {
      case 'list': return json(200, { ok: true, articles: await listAll(cfg) })

      case 'get': {
        const article = await getById(cfg, body.id)
        return article ? json(200, { ok: true, article }) : fail(404, 'not_found', 'That article no longer exists.')
      }

      case 'save': {
        const input = body.article && typeof body.article === 'object' ? body.article : {}
        const fields = cleanArticle(input)
        const existing = input.id ? await getById(cfg, input.id) : null
        if (input.id && !existing) return fail(404, 'not_found', 'That article no longer exists.')
        const live = existing?.status === 'published'
        const problems = articleProblems(fields, { publish: live })
        if (problems.length) return fail(422, 'invalid', problems[0].message, { problems })
        if (live && fields.slug !== existing.slug) return fail(409, 'slug_locked', 'A published article keeps its address. Unpublish it first if the address really has to change.')
        const row = { ...fields, word_count: wordCount(fields.body) }
        const article = existing ? await updateArticle(cfg, existing.id, row) : await insertArticle(cfg, { ...row, status: 'draft' })
        return json(200, { ok: true, article })
      }

      case 'publish': {
        const existing = await getById(cfg, body.id)
        if (!existing) return fail(404, 'not_found', 'That article no longer exists.')
        const problems = articleProblems(existing, { publish: true })
        if (problems.length) return fail(422, 'invalid', problems[0].message, { problems })
        // The first publishing date stays when an article is taken down and published again
        const article = await updateArticle(cfg, existing.id, { status: 'published', published_at: existing.published_at || new Date().toISOString() })
        return json(200, { ok: true, article })
      }

      case 'unpublish': {
        const existing = await getById(cfg, body.id)
        if (!existing) return fail(404, 'not_found', 'That article no longer exists.')
        return json(200, { ok: true, article: await updateArticle(cfg, existing.id, { status: 'draft' }) })
      }

      case 'delete': {
        const existing = await getById(cfg, body.id)
        if (!existing) return fail(404, 'not_found', 'That article no longer exists.')
        if (existing.status === 'published') return fail(409, 'unpublish_first', 'Take the article down (unpublish it) before deleting it.')
        await deleteArticle(cfg, existing.id)
        return json(200, { ok: true })
      }

      default: return fail(400, 'bad_action', 'Unknown action.')
    }
  } catch (e) {
    return storeFail(e)
  }
}

export default async function handler(req) {
  const cfg = storeConfig(process.env)
  if (req.method === 'GET') return readPublic(req, cfg)
  if (req.method === 'POST') return crossSite(req, siteHosts(process.env)) ? fail(403, 'cross_site', CROSS_SITE_MESSAGE) : editor(req, cfg)
  return fail(405, 'method_not_allowed', 'Use GET to read the library.')
}
