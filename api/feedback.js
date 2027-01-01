// Edge function — Gemini AI proxy for exam feedback. Runs unchanged on Vercel and on a Cloudflare Worker.
//
// Protections (this endpoint spends real money, so it must not be open):
//   1. Requires a signed-in user (Supabase access token in the Authorization header).
//   2. Per-user rate limit (best-effort, in-memory per edge instance).
//   3. Hard caps on prompt length, image count, image size and MIME type.
//   4. No wildcard CORS — the app calls this from its own origin only.
//
// Env: GEMINI_API_KEY, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY,
//      optional GEMINI_MODEL (default gemini-2.0-flash),
//      optional FEEDBACK_DAILY_LIMIT (default 40 requests / user / day).

import { CROSS_SITE_MESSAGE, crossSite, readJson, siteHosts } from '../src/lib/requestGuard.js'
import { createLimiter } from '../src/lib/rateLimit.js'

export const config = { runtime: 'edge' }

const MAX_PROMPT_CHARS = 12000
const MAX_IMAGES       = 3
const MAX_IMAGE_B64    = 5_000_000 // ~3.7 MB of binary per image
const ALLOWED_MIME     = new Set(['image/jpeg', 'image/png', 'image/webp'])
// Everything the limits above allow, plus room for the words around the prompt: a request bigger than this cannot be a valid one
const MAX_BODY_BYTES   = MAX_IMAGES * MAX_IMAGE_B64 + MAX_PROMPT_CHARS * 4 + 64 * 1024
const MAX_USERS        = 5000      // how many different students are counted at once; the least recently seen go first
const BURST_PER_MINUTE = 8         // a student reading feedback on a few answers in a row never gets near this

// userId -> { day, count }. Resets on cold start; this is a brake, not a ledger.
const usage = new Map()
const burst = createLimiter({ windowMs: 60_000, maxKeys: MAX_USERS })

function json(status, text, extra = {}, headers = {}) {
  return new Response(
    JSON.stringify({ ...extra, content: [{ type: 'text', text }] }),
    { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers } }
  )
}

async function getUserId(req) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token) return null
  try {
    const res = await fetch(`${process.env.VITE_SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: `Bearer ${token}`, apikey: process.env.VITE_SUPABASE_ANON_KEY },
    })
    if (!res.ok) return null
    const user = await res.json()
    return user?.id || null
  } catch {
    return null // can't verify -> deny
  }
}

function overLimit(userId) {
  const limit = Number(process.env.FEEDBACK_DAILY_LIMIT) || 40
  const day = new Date().toISOString().slice(0, 10)
  const u = usage.get(userId)
  if (!u || u.day !== day) {
    usage.delete(userId)
    usage.set(userId, { day, count: 1 })
    if (usage.size > MAX_USERS) {
      for (const [id, v] of usage) { if (v.day !== day) usage.delete(id) }                 // yesterday's students first,
      for (const id of usage.keys()) { if (usage.size <= MAX_USERS) break; usage.delete(id) }   // then the ones seen longest ago
    }
    return false
  }
  if (u.count >= limit) return true
  u.count++
  return false
}

export default async function handler(req) {
  if (req.method !== 'POST') return json(405, 'Method not allowed.', { error: 'method_not_allowed' })
  if (crossSite(req, siteHosts(process.env))) return json(403, CROSS_SITE_MESSAGE, { error: 'cross_site' })
  if (!process.env.GEMINI_API_KEY) return json(500, 'Feedback is not configured.', { error: 'not_configured' })

  const userId = await getUserId(req)
  if (!userId) return json(401, 'Please sign in to get AI feedback.', { error: 'unauthorized' })
  const quick = burst.hit(userId, BURST_PER_MINUTE)
  if (!quick.ok) return json(429, 'Please wait a moment before asking again.', { error: 'slow_down' }, { 'Retry-After': String(quick.retryAfter) })
  if (overLimit(userId)) return json(429, 'Daily AI feedback limit reached. Try again tomorrow.', { error: 'rate_limited' })

  const read = await readJson(req, MAX_BODY_BYTES)
  if (!read.ok) return read.reason === 'too_big' ? json(413, 'That request is too big.', { error: 'too_big' }) : json(400, 'Invalid request.', { error: 'bad_json' })
  const body = read.body

  const text = body?.messages?.[0]?.content
  if (typeof text !== 'string' || !text.trim()) return json(400, 'Nothing to grade.', { error: 'empty' })
  if (text.length > MAX_PROMPT_CHARS) return json(413, 'That text is too long to grade.', { error: 'too_long' })

  const images = Array.isArray(body.images) ? body.images : []
  if (images.length > MAX_IMAGES) return json(413, `Upload at most ${MAX_IMAGES} images.`, { error: 'too_many_images' })

  const parts = []
  for (const img of images) {
    const mime = img?.mimeType || 'image/jpeg'
    if (!ALLOWED_MIME.has(mime) || typeof img?.data !== 'string' || img.data.length > MAX_IMAGE_B64) {
      return json(400, 'Unsupported or oversized image.', { error: 'bad_image' })
    }
    parts.push({ inline_data: { mime_type: mime, data: img.data } })
  }
  parts.push({ text })

  try {
    const model = process.env.GEMINI_MODEL || 'gemini-2.0-flash'
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: 'POST',
        // Key in a header, not the URL, so it never lands in logs.
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY },
        body: JSON.stringify({ contents: [{ parts }] }),
      }
    )
    const data = await response.json()
    const out = data.candidates?.[0]?.content?.parts?.[0]?.text
    if (!response.ok || !out) return json(502, 'The AI service could not grade this. Please try again.', { error: 'upstream' })
    return json(200, out)
  } catch {
    return json(502, 'The AI service could not be reached. Please try again.', { error: 'upstream' })
  }
}
