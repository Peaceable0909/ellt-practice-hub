// Signed "unsubscribe from progress emails" links, and the small pages they open. Used by api/email.js (the pages) and by anything
// that builds an email (the link in the small print). Runs on the server and in tests; it needs no browser.
//
// A link looks like   https://elltpulse.com/api/email?a=off&u=<student id>&t=<token>
// The token is an HMAC-SHA256 of "unsub:<student id>" under a secret that only the server has (EMAIL_LINK_SECRET, or else the
// Supabase service key the server already holds). So a link works for one student only, nobody can make one for somebody else,
// and the secret never appears in an email. A link opens a page with a button. Opening the link changes nothing: mail scanners
// and link previews open every link, and they must not unsubscribe anyone. Only the button (a POST) saves the choice.
import { BRAND, FONT, cleanOrigin, esc } from './brand.js'

export const TOKEN_LENGTH = 32          // characters of the base64url HMAC kept: 192 bits
export const ACTIONS = ['off', 'on']                         // progress emails (come-back notes, weekly summaries, news)
export const DIGEST_ACTIONS = ['digestoff', 'digeston']      // the owner's morning summary (api/admin-jobs.js); a link for one is no good for the other
export const ALL_ACTIONS = [...ACTIONS, ...DIGEST_ACTIONS]

/** What a link is for: its own word goes into the signature, so a link for one thing can never switch another. */
export const purposeOf = action => (DIGEST_ACTIONS.includes(action) ? 'digest' : 'unsub')

export const validUserId = v => typeof v === 'string' && /^[0-9a-fA-F-]{36}$/.test(v)
export const validToken = v => typeof v === 'string' && new RegExp(`^[A-Za-z0-9_-]{${TOKEN_LENGTH}}$`).test(v)

/**
 * The secret links are signed with, or '' when there is none. EMAIL_LINK_SECRET is better than the service key because links in old
 * emails keep working when the service key is changed; it must be at least 16 characters, or it is ignored (a short secret can be
 * guessed from one email).
 */
export function signingSecret(env = {}) {
  const own = String(env.EMAIL_LINK_SECRET || '').trim()
  if (own.length >= 16) return own
  const service = String(env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
  return service.length >= 16 ? service : ''
}

const bytesToBase64Url = bytes => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

async function hmac(secret, message) {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) throw new Error('no web crypto')
  const enc = new TextEncoder()
  const key = await subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  return bytesToBase64Url(new Uint8Array(await subtle.sign('HMAC', key, enc.encode(message))))
}

/** The token for one person and one purpose ('unsub' for progress emails, 'digest' for the owner's morning summary). */
export async function makeToken(secret, userId, purpose = 'unsub') {
  return (await hmac(secret, `${purpose}:${String(userId).toLowerCase()}`)).slice(0, TOKEN_LENGTH)
}

/** True only for the token made for exactly this person and purpose. Compares without stopping at the first different character. */
export async function checkToken(secret, userId, token, purpose = 'unsub') {
  if (!secret || !validUserId(userId) || !validToken(token)) return false
  const want = await makeToken(secret, userId, purpose)
  let diff = want.length ^ token.length
  for (let i = 0; i < want.length; i++) diff |= want.charCodeAt(i) ^ (token.charCodeAt(i) || 0)
  return diff === 0
}

/** The address for the "Unsubscribe" link in an email, or '' when it cannot be signed (no secret, no site address, a bad id). */
export async function unsubscribeUrl(env, origin, userId, action = 'off') {
  const secret = signingSecret(env)
  const base = cleanOrigin(origin)
  if (!secret || !base || !validUserId(userId) || !ALL_ACTIONS.includes(action)) return ''
  return `${base}/api/email?a=${action}&u=${encodeURIComponent(userId)}&t=${await makeToken(secret, userId, purposeOf(action))}`
}

// ── the pages ────────────────────────────────────────────────────────────────

const CSS = `
*{box-sizing:border-box}
body{margin:0;background:${BRAND.page};font-family:${FONT};color:${BRAND.ink};-webkit-text-size-adjust:100%}
main{max-width:480px;margin:0 auto;padding:40px 20px}
.card{background:#fff;border:1px solid ${BRAND.line};border-radius:16px;padding:28px 24px}
.brand{font-size:20px;font-weight:800;color:${BRAND.navy};letter-spacing:-.01em;margin:0 0 20px}
.brand span{color:${BRAND.green}}
h1{font-size:24px;line-height:30px;margin:0 0 12px;color:${BRAND.navy}}
p{font-size:16px;line-height:25px;margin:0 0 14px}
p.small{font-size:14px;line-height:22px;color:${BRAND.muted}}
a{color:${BRAND.blue}}
button{display:block;width:100%;font:inherit;font-weight:700;font-size:16px;padding:14px 18px;border-radius:12px;border:0;cursor:pointer;background:${BRAND.green};color:#fff;margin:6px 0 14px}
button.quiet{background:#fff;color:${BRAND.navy};border:1px solid ${BRAND.line}}
button:focus-visible,a:focus-visible{outline:3px solid ${BRAND.blue};outline-offset:2px}
form{margin:0}
`

function shell(title, inner) {
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer"><title>${esc(title)} | ELLTPulse</title><style>${CSS}</style></head>
<body><main><div class="card"><p class="brand">ELLT<span>Pulse</span></p>
${inner}
</div></main></body></html>
`
}

const form = (action, userId, token, label, cls = '') =>
  `<form method="post" action="/api/email"><input type="hidden" name="a" value="${esc(action)}"><input type="hidden" name="u" value="${esc(userId)}"><input type="hidden" name="t" value="${esc(token)}"><button type="submit"${cls ? ` class="${cls}"` : ''}>${esc(label)}</button></form>`

const home = (origin, label = 'Go to ELLTPulse') => (cleanOrigin(origin) ? `<p><a href="${esc(cleanOrigin(origin))}/today">${esc(label)}</a></p>` : '')
const planLink = origin => (cleanOrigin(origin) ? `<a href="${esc(cleanOrigin(origin))}/today/plan/edit">Edit my plan</a>` : 'Edit my plan')

const adminLink = (origin, label) => (cleanOrigin(origin) ? `<p><a href="${esc(cleanOrigin(origin))}/admin/email">${esc(label)}</a></p>` : '')

/** The page a link opens. It only asks; the button below it does the change. */
export function confirmPage({ action, userId, token, origin = '' }) {
  if (action === 'digestoff') {
    return shell('Stop the morning summary', `<h1>Stop the morning summary?</h1>
<p>ELLTPulse will stop sending you the short email about new people and who may need a nudge.</p>
<p class="small">You can turn it back on at any time in the Email screen of the Admin area.</p>
${form('digestoff', userId, token, 'Stop the morning summary')}${adminLink(origin, 'Keep it')}`)
  }
  if (action === 'digeston') {
    return shell('Turn the morning summary on', `<h1>Turn the morning summary back on?</h1>
<p>You will get one short email each morning about new people and who may need a nudge.</p>
${form('digeston', userId, token, 'Turn on the morning summary')}${adminLink(origin, 'Not now')}`)
  }
  if (action === 'on') {
    return shell('Turn progress emails on', `<h1>Turn progress emails back on?</h1>
<p>You will receive a short note if you stop practising for a few days, a summary after a week in which you practised, and occasional news from the team.</p>
${form('on', userId, token, 'Turn on progress emails')}${home(origin, 'Not now')}`)
  }
  return shell('Unsubscribe from progress emails', `<h1>Unsubscribe from progress emails?</h1>
<p>You will stop receiving come-back notes, weekly summaries and occasional news from ELLTPulse.</p>
<p class="small">You will still receive sign-in and password emails. Daily plan reminders are separate, and you can change them in ${planLink(origin)}.</p>
${form('off', userId, token, 'Unsubscribe')}${home(origin, 'Keep my emails')}`)
}

/** The page after the button. `action` is what was just done. The unsubscribe page offers an undo. */
export function donePage({ action, userId, token, origin = '' }) {
  if (action === 'digestoff') {
    return shell('The morning summary is off', `<h1>The morning summary is off</h1>
<p>You will not get it any more. Everything it shows is still in the Admin area.</p>
${form('digeston', userId, token, 'Turn the morning summary back on', 'quiet')}${adminLink(origin, 'Open the Admin area')}`)
  }
  if (action === 'digeston') {
    return shell('The morning summary is on', `<h1>The morning summary is back on</h1>
<p>You will get one short email each morning.</p>
${adminLink(origin, 'Open the Admin area')}`)
  }
  if (action === 'on') {
    return shell('Progress emails are on', `<h1>Progress emails are back on</h1>
<p>You will receive a short note if you stop practising for a few days, a summary after a week in which you practised, and occasional news from the team.</p>
${home(origin)}`)
  }
  return shell('You are unsubscribed', `<h1>You are unsubscribed</h1>
<p>ELLTPulse will not send you come-back notes, weekly summaries or news any more.</p>
<p class="small">Daily plan reminders are separate. You can change them in ${planLink(origin)}.</p>
${form('on', userId, token, 'Turn progress emails back on', 'quiet')}${home(origin)}`)
}

/** A link that is incomplete, altered or for something else. Says nothing about why. */
export function badLinkPage({ origin = '' } = {}) {
  return shell('Link not valid', `<h1>This link does not work</h1>
<p>It may be incomplete or out of date. Please use the link in your most recent ELLTPulse email.</p>
${home(origin)}`)
}

/** The change could not be saved. Trying the same link again is safe. */
export function errorPage({ origin = '' } = {}) {
  return shell('Something went wrong', `<h1>Something went wrong</h1>
<p>We could not save the change. Please open the link in your email again in a minute.</p>
${home(origin)}`)
}
