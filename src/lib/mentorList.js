// Who counts as a mentor: confirmed email addresses listed in MENTOR_EMAILS (comma separated), plus the admins in ADMIN_EMAILS (an admin
// is always at least a mentor: they are staff, so they are never charged for the course and never sent the students' progress emails).
// One copy, used by every endpoint that treats mentors differently (api/mentor.js, and api/unlock.js, where a mentor is never charged).
import { adminEmails } from './adminList.js'

export const DEFAULT_MENTOR = 'myinterviewhub@gmail.com'   // the admin address the app has always used

export const mentorEmails = (env = {}) => [...new Set([
  ...String(env.MENTOR_EMAILS || DEFAULT_MENTOR).split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean),
  ...adminEmails(env),
])]

/** `user` is { email, confirmed }: an unconfirmed address is never a mentor, whatever the list says. */
export const isMentorUser = (user, env = {}) => !!user && !!user.confirmed && mentorEmails(env).includes(String(user.email || '').toLowerCase())
