// Edge function: emails to a student that are not the daily plan reminder. Runs unchanged on Vercel and on a Cloudflare Worker.
//
//   POST { "action": "welcome" }     JSON, with the student's own sign-in token. Sends their welcome email, once, if they have just
//                                    joined and not started yet. A signed-in student always gets a quiet 200
//                                    { ok: true, sent: true | false, reason? }, so the page never shows an error for it.
//   GET  ?a=off|on&u=<id>&t=<token>  the page behind the "Unsubscribe from progress emails" link in the small print. It shows a
//                                    button and changes nothing, because mail scanners and link previews open every link.
//                                    (a=digestoff|digeston is the same for the owner's morning summary.)
//   POST a, u, t (a form)            the button on that page: turns progress emails off (or back on) for that student only.
//
// The recipient of a welcome is always the caller's own confirmed address, never something the browser sends. The two small
// facts this file saves on an account live in the sign-in service's app_metadata, which a student cannot edit:
//   welcomed   the day the welcome was claimed (set before sending, cleared again if nothing could be sent)
//   email_off  the day the student unsubscribed from progress emails (come-back notes and weekly summaries)
//   digest_off the day an admin stopped their own morning summary (api/admin-jobs.js)
//
// Env: VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, APPS_SCRIPT_URL, APPS_SCRIPT_SECRET,
//      SITE_URL (optional), EMAIL_REPLY_TO (optional), MENTOR_EMAILS (optional),
//      EMAIL_LINK_SECRET (optional: signs the unsubscribe links; the service key is used when it is not set),
//      LIFECYCLE_EMAILS (optional: "off", or a list such as "welcome,weekly").
import { welcomeEmail } from '../src/lib/email/lifecycleTemplates.js'
import { enabledKinds, toPerson, welcomeDecision, validEmail } from '../src/lib/email/lifecycle.js'
import { ALL_ACTIONS, badLinkPage, checkToken, confirmPage, donePage, errorPage, purposeOf, signingSecret, unsubscribeUrl, validToken, validUserId } from '../src/lib/email/unsubscribe.js'
import { siteOrigin } from '../src/lib/email/brand.js'
import { allowanceHint, sendMail } from '../src/lib/mailer.js'
import { mentorEmails } from '../src/lib/mentorList.js'
import { CROSS_SITE_MESSAGE, TOO_BIG_MESSAGE, crossSite, readJson, readText, siteHosts } from '../src/lib/requestGuard.js'

export const config = { runtime: 'edge' }

const MAX_FORM = 2000    // the unsubscribe page's own form: a few short words
const MAX_JSON = 2048    // { action: 'welcome' }

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const fail = (status, error, message) => json(status, { ok: false, error, message })

const PAGE_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'Cache-Control': 'no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'X-Content-Type-Options': 'nosniff',
  'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
}
const page = (status, html) => new Response(html, { status, headers: PAGE_HEADERS })

const env = () => ({
  url: process.env.VITE_SUPABASE_URL,
  anon: process.env.VITE_SUPABASE_ANON_KEY,
  service: process.env.SUPABASE_SERVICE_ROLE_KEY || '',
  gas: process.env.APPS_SCRIPT_URL || '',
  gasSecret: process.env.APPS_SCRIPT_SECRET || '',
})

const adminHeaders = e => ({ apikey: e.service, Authorization: `Bearer ${e.service}`, 'Content-Type': 'application/json' })
const today = () => new Date().toISOString().slice(0, 10)
const replyAddress = () => (validEmail((process.env.EMAIL_REPLY_TO || '').trim()) ? process.env.EMAIL_REPLY_TO.trim() : undefined)

/** Writes one or more keys of the account's app_metadata (null removes a key). Resolves with the response, or null when the request could not be made. */
async function setFlags(e, id, flags) {
  const res = await fetch(`${e.url}/auth/v1/admin/users/${id}`, { method: 'PUT', headers: adminHeaders(e), body: JSON.stringify({ app_metadata: flags }) }).catch(() => null)
  return res
}

// ── the unsubscribe page ─────────────────────────────────────────────────────

async function linkPage(params, req, change) {
  const a = params.get('a'), u = params.get('u'), t = params.get('t')
  const origin = siteOrigin(process.env, req.url)
  if (!ALL_ACTIONS.includes(a) || !validUserId(u) || !validToken(t) || !(await checkToken(signingSecret(process.env), u, t, purposeOf(a)))) return page(400, badLinkPage({ origin }))
  if (!change) return page(200, confirmPage({ action: a, userId: u, token: t, origin }))

  const e = env()
  if (!e.url || !e.service) return page(503, errorPage({ origin }))
  // Two small facts live on an account: email_off (progress emails) and digest_off (the owner's morning summary).
  const flag = a === 'digestoff' ? { digest_off: today() } : a === 'digeston' ? { digest_off: null } : { email_off: a === 'off' ? today() : null }
  const res = await setFlags(e, u, flag)
  if (res?.status === 404) return page(404, badLinkPage({ origin }))
  if (!res || !res.ok) return page(502, errorPage({ origin }))
  return page(200, donePage({ action: a, userId: u, token: t, origin }))
}

// ── the welcome ──────────────────────────────────────────────────────────────

const asked = new Map()            // student id -> when we last looked into their welcome (a brake for a page that keeps asking)
const ASK_GAP_MS = 5 * 60 * 1000
const WELCOME_RESERVE = 25         // when the script last said it could send no more than this today, welcomes wait: the daily emails come first

/** The caller, as the rules see a person, or null when the token is not valid. */
async function signedIn(req, e) {
  const token = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '')
  if (!token || !e.url || !e.anon) return null
  try {
    const res = await fetch(`${e.url}/auth/v1/user`, { headers: { Authorization: `Bearer ${token}`, apikey: e.anon } })
    if (!res.ok) return null
    const u = await res.json()
    return u?.id ? toPerson(u) : null
  } catch {
    return null   // cannot verify, so deny
  }
}

async function hasResults(e, id) {
  const res = await fetch(`${e.url}/rest/v1/ellt_test_results?user_id=eq.${encodeURIComponent(id)}&select=user_id&limit=1`, { headers: { apikey: e.service, Authorization: `Bearer ${e.service}` } })
  if (!res.ok) throw new Error(`rest ${res.status}`)
  const rows = await res.json()
  return Array.isArray(rows) && rows.length > 0
}

async function welcome(req, e) {
  const person = await signedIn(req, e)
  if (!person) return fail(401, 'unauthorized', 'Please sign in.')
  const quiet = (reason, extra = {}) => json(200, { ok: true, sent: false, reason, ...extra })

  if (!enabledKinds(process.env).has('welcome')) return quiet('off')
  if (!e.service || !(e.gas && e.gasSecret)) return quiet('not_configured')

  const now = Date.now()
  // The cheap checks come first: most answers need nothing but what the sign-in service just told us.
  const early = welcomeDecision({ person, now, hasResults: false, mentors: new Set(mentorEmails(process.env)) })
  if (!early.ok) return quiet(early.reason)
  if (allowanceHint.isBelow(WELCOME_RESERVE)) return quiet('later')
  const last = asked.get(person.id)
  if (last && now - last < ASK_GAP_MS) return quiet('wait')
  asked.set(person.id, now)
  if (asked.size > 500) for (const [id, at] of asked) if (now - at > ASK_GAP_MS) asked.delete(id)

  let claimed = false
  try {
    if (await hasResults(e, person.id)) return quiet('started')

    // Claim first, so two tabs opening at once do not both send; the script's own "same key" check is the second guard.
    const claim = await setFlags(e, person.id, { welcomed: today() })
    if (!claim?.ok) return quiet('busy')
    claimed = true

    const origin = siteOrigin(process.env, req.url)
    const replyTo = replyAddress()
    const mail = welcomeEmail({ name: person.name, origin, unsubscribeUrl: await unsubscribeUrl(process.env, origin, person.id), replyable: !!replyTo })
    const out = await sendMail({
      url: e.gas, secret: e.gasSecret,
      messages: [{ to: person.email, subject: mail.subject, html: mail.html, text: mail.text, name: 'ELLTPulse', replyTo, key: `welcome:${person.id}` }],
    })
    if (out.sent < 1) {
      await setFlags(e, person.id, { welcomed: null })   // nothing went out, so let a later visit try again
      claimed = false
      return quiet('send_failed', out.problem ? { problem: out.problem } : {})
    }
    return json(200, { ok: true, sent: true })
  } catch {
    if (claimed) await setFlags(e, person.id, { welcomed: null }).catch(() => {})
    return quiet('error')
  }
}

// ── entry point ──────────────────────────────────────────────────────────────

export default async function handler(req) {
  const type = (req.headers.get('content-type') || '').toLowerCase()
  try {
    if (req.method === 'GET' || req.method === 'HEAD') return await linkPage(new URL(req.url).searchParams, req, false)
    if (req.method !== 'POST') return new Response(JSON.stringify({ ok: false, error: 'method_not_allowed', message: 'Method not allowed.' }), { status: 405, headers: { 'Content-Type': 'application/json', Allow: 'GET, HEAD, POST' } })

    if (type.startsWith('application/x-www-form-urlencoded')) {
      // The form on the unsubscribe page, and the one-click unsubscribe of mail programs. The signed link is what allows it, not who sent it.
      const read = await readText(req, MAX_FORM)
      if (!read.ok) return page(read.reason === 'too_big' ? 413 : 400, badLinkPage({ origin: siteOrigin(process.env, req.url) }))
      return await linkPage(new URLSearchParams(read.text), req, true)
    }

    if (crossSite(req, siteHosts(process.env))) return fail(403, 'cross_site', CROSS_SITE_MESSAGE)
    const e = env()
    if (!e.url || !e.anon) return fail(500, 'not_configured', 'The server is missing its Supabase settings.')
    const read = await readJson(req, MAX_JSON)
    if (!read.ok) return read.reason === 'too_big' ? fail(413, 'too_big', TOO_BIG_MESSAGE) : fail(400, 'bad_json', 'Invalid request.')
    const body = read.body
    if (body?.action === 'welcome') return await welcome(req, e)
    return fail(400, 'bad_request', 'Unknown action.')
  } catch {
    return type.startsWith('application/json') ? fail(500, 'server_error', 'Something went wrong on the server.') : page(500, errorPage({ origin: siteOrigin(process.env, req.url) }))
  }
}
