// The home page for visitors who are not signed in (src/components/Landing.jsx). Pure code so it can be tested.

// Links that sign-in emails and Google bring people back with. Supabase puts them in the address as
// #access_token=...&type=recovery, #error=access_denied... or ?code=... and the app has to handle them, not the home page.
const HASH_KEYS = ['access_token', 'refresh_token', 'token_hash', 'type', 'error', 'error_code', 'error_description']
const QUERY_KEYS = ['code', 'token_hash', 'type', 'error', 'error_code', 'error_description']

function keysOf(text) {
  try { return new Set(new URLSearchParams(String(text || '').replace(/^[#?]/, '')).keys()) } catch { return new Set() }
}

/** True when the address is a sign-in callback (confirm email, reset password, Google, or one of their errors). */
export function isAuthCallback(search = '', hash = '') {
  const inHash = keysOf(hash)
  const inQuery = keysOf(search)
  return HASH_KEYS.some(k => inHash.has(k)) || QUERY_KEYS.some(k => inQuery.has(k))
}

/**
 * Whether a signed-out visitor sees the home page here (instead of the sign-in screen).
 * Only the bare home address does, so /today and /today?signup=1 still open sign-in and sign-up,
 * and the legacy /#admin link and every sign-in callback still reach the app.
 */
export function showsLanding({ pathname = '/', search = '', hash = '' } = {}) {
  if (String(pathname).replace(/\/+$/, '') !== '') return false
  if (String(hash).replace(/^#/, '') === 'admin') return false
  return !isAuthCallback(search, hash)
}

// The five kinds of question in the Daily 5 (the same list as CATEGORIES in src/data/daily5.js; a test keeps them equal)
export const DAILY5_KINDS = ['Vocabulary', 'Word choice', 'Grammar', 'Fix the sentence', 'Reading']

// The one question a visitor can try on the home page. Original wording, one right answer, a reason for each outcome.
export const TRY_QUESTION = {
  prompt: 'Choose the word that fits.',
  before: 'She',
  after: 'to work by bus every day.',
  options: ['go', 'goes', 'going'],
  answer: 1,
  right: 'Correct! With he, she and it, the verb ends in -s.',
  wrong: 'Not quite. After he, she or it, the verb ends in -s.',
}

/** The reaction to a choice: whether it was right, and the reason to show. */
export function checkTry(choice, q = TRY_QUESTION) {
  const ok = choice === q.answer
  return { ok, text: ok ? q.right : q.wrong }
}
