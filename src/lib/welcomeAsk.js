// When should the app ask the server for a new student's welcome email? A pure check with no imports, so it can run anywhere.
// The server (api/email.js, rules in src/lib/email/lifecycle.js) makes the real decision and sends at most one welcome per account;
// this only avoids asking on every page load for people who are clearly not new.

export const NEW_DAYS = 7   // kept equal to WELCOME_DAYS in src/lib/email/lifecycle.js by tests/welcomeAsk.test.mjs

/** True for a confirmed account made in the last seven days that has not been welcomed or told us to leave it alone. */
export function shouldAskForWelcome(user, now = Date.now()) {
  if (!user?.id) return false
  if (!(user.email_confirmed_at || user.confirmed_at)) return false
  if (user.app_metadata?.welcomed || user.app_metadata?.email_off) return false
  const made = Date.parse(user.created_at)
  return Number.isFinite(made) && now - made <= NEW_DAYS * 86400000 && made - now <= 86400000
}
