// Who counts as a mentor: confirmed email addresses listed in MENTOR_EMAILS (comma separated). One copy, used by every endpoint that
// treats mentors differently (api/mentor.js, and api/unlock.js, where a mentor is never charged).

export const DEFAULT_MENTOR = 'myinterviewhub@gmail.com'   // the admin address the app has always used

export const mentorEmails = (env = {}) =>
  String(env.MENTOR_EMAILS || DEFAULT_MENTOR).split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean)

/** `user` is { email, confirmed }: an unconfirmed address is never a mentor, whatever the list says. */
export const isMentorUser = (user, env = {}) => !!user && !!user.confirmed && mentorEmails(env).includes(String(user.email || '').toLowerCase())
