// Who may open the Admin area (/admin, and /api/admin behind it): confirmed email addresses listed in ADMIN_EMAILS (comma separated).
// One copy, used by the server (api/admin.js, api/mentor.js) and by tests. The list lives in your hosting settings, never in the code,
// so the repository (which is public) holds nobody's address.
//
// Two levels:
//   owner   listed in ADMIN_EMAILS. Can look at everything and use every power: email people, block, delete, give the course.
//   viewer  ADMIN_EMAILS is not set yet, and this person is a mentor. They can look at everything and send themself a test email,
//           and nothing more. It lets the owner open the page the first time, see what it does, and then switch the powers on.
// Once ADMIN_EMAILS has at least one address, only those people are admins: mentors who are not listed lose the view.

/** Splits a comma, semicolon or space separated list of addresses into lower-case, unique, non-empty ones. */
export const parseEmails = v => [...new Set(String(v || '').split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean))]

/** The addresses in ADMIN_EMAILS (empty when it is not set). */
export const adminEmails = (env = {}) => parseEmails(env.ADMIN_EMAILS)

/**
 * `user` is { email, confirmed }: an unconfirmed address is never an admin, whatever the list says.
 * `mentors` is the mentor list (api/mentor.js passes mentorEmails(env)); it only matters while ADMIN_EMAILS is empty.
 * Returns 'owner', 'viewer' or null.
 */
export function adminLevel(user, env = {}, mentors = []) {
  if (!user || !user.confirmed) return null
  const email = String(user.email || '').trim().toLowerCase()
  if (!email) return null
  const admins = adminEmails(env)
  if (admins.length) return admins.includes(email) ? 'owner' : null
  return mentors.includes(email) ? 'viewer' : null
}

/** Where the admin list comes from, for the System screen: 'ADMIN_EMAILS' once it is set, otherwise 'the mentor list'. */
export const adminListSource = (env = {}) => (adminEmails(env).length ? 'ADMIN_EMAILS' : 'the mentor list')
