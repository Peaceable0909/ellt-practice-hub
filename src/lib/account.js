// Deleting your own account (docs/ACCOUNT.md). Pure code shared by the server (api/account.js) and the page
// (src/components/trust/DeleteAccount.jsx), so that a test can hold both to the same lists.

/**
 * Every table that holds rows about one student, and the column that says whose they are. api/account.js empties them with the
 * service key BEFORE it deletes the sign-in account, so a failure half-way leaves an account the student can still use to try again.
 * Everything else we keep about a student is on the sign-in account itself (the name, the buddy, the mentor's note, the email
 * choices and the record of a payment or gift), so it goes when the account does. The admin history goes first, so that what the
 * site owner wrote about a person (a note, their address in an earlier line) never outlives them.
 * A new table with students' rows must be added here: a test reads every table the app and the server touch.
 */
export const ACCOUNT_TABLES = [
  { table: 'admin_log', column: 'target' },            // the site owner's private notes and history about the account (docs/ADMIN.md). Optional: a project without the table is skipped
  { table: 'ellt_test_results', column: 'user_id' },   // every lesson, test and mock result, with written answers and AI feedback
  { table: 'student_schedules', column: 'user_id' },   // the study plan, the reminder choices and which sessions are done
  { table: 'profiles', column: 'id' },                 // the name shown in the app
  { table: 'chat_messages', column: 'a' },             // chats with friends in the weekly league: the words themselves, one row for each message (docs/CHAT.md). Optional table
  { table: 'chat_messages', column: 'b' },
  { table: 'chat_threads', column: 'a' },              // when each chat last moved and who has seen it: no words
  { table: 'chat_threads', column: 'b' },
  { table: 'chat_prefs', column: 'user_id' },          // whether they switched chat on, and whether the team turned it off for them
  { table: 'chat_reports', column: 'reporter' },       // reports they sent about a friend's messages, with the copy of the messages that came with them
  { table: 'chat_reports', column: 'target' },         // reports other students sent about their messages
  { table: 'friend_links', column: 'a' },              // friendships in the weekly league: one row for each pair, the smaller account number first (docs/FRIENDS.md). Optional table
  { table: 'friend_links', column: 'b' },
  { table: 'friend_requests', column: 'from_user' },   // friend requests they sent
  { table: 'friend_requests', column: 'to_user' },     // friend requests other students sent them
  { table: 'friend_blocks', column: 'blocker' },       // students they blocked
  { table: 'friend_blocks', column: 'blocked' },       // blocks other students placed on them
  { table: 'friend_prefs', column: 'user_id' },        // whether they let other students send them friend requests
  { table: 'league_members', column: 'user_id' },      // the weekly league: the nickname they chose, their buddy, their place and this week's XP (docs/LEAGUE.md). Optional table
  { table: 'league_reports', column: 'reporter' },     // reports they sent about other students' nicknames
  { table: 'league_reports', column: 'target' },       // reports other students sent about their nickname
]

/**
 * Tables the server reads that hold nothing about a student that outlasts their account.
 *   library_articles   the Learning Library's articles are the mentors' own writing
 *   admin_scheduled    emails the owner wrote to go out later. It keeps the plain account numbers of the people it is waiting to go to,
 *                      and clears them as soon as the email has gone out, been cancelled or been stopped. A number whose account was deleted
 *                      points to nothing, and the send skips it
 *   site_visits        the private visit counter: counts of page views by day, page, source, country and device, never a person
 *   league_state       which week the weekly league is in: one row, no student in it
 */
export const SHARED_TABLES = ['library_articles', 'admin_scheduled', 'site_visits', 'league_state']

/** Whether what was typed is the address on the account (case and spaces around it do not matter). */
export function sameEmail(typed, email) {
  if (typeof typed !== 'string' || typeof email !== 'string') return false   // only text can match: an array that prints as the address must not
  const a = typed.trim().toLowerCase()
  return a.length > 0 && a === email.trim().toLowerCase()
}

// What belongs to the account on a device, as opposed to what is a setting of the device (theme, sounds, goals, snoozed questions).
// src/lib/trustData.js lists every key; a test keeps this list in step with it.
export const OWN_KEYS_EXACT = ['ellt-unlock-pending']           // a payment started on this device
export const OWN_KEYS_PREFIX = ['ellt-draft-']                     // unfinished test answers: written by the student, so removed with them
export const OWN_KEYS_WITH_ACCOUNT = ['ellt-level-seen:', 'ellt-learn-pending:', 'ellt-ads-seen:']   // followed by the account's id

/**
 * Remove what belongs to the deleted account from a device's storage: lessons waiting to be sent, unfinished answers and the like.
 * Settings of the device stay. Never throws (storage can be missing or blocked). Returns the names it removed.
 */
export function forgetThisDevice(storage, userId) {
  const removed = []
  if (!storage) return removed
  const names = []
  try { for (let i = 0; i < storage.length; i++) names.push(storage.key(i)) } catch { return removed }
  for (const name of names) {
    if (typeof name !== 'string') continue
    const mine = OWN_KEYS_EXACT.includes(name)
      || OWN_KEYS_PREFIX.some(p => name.startsWith(p))
      || (!!userId && OWN_KEYS_WITH_ACCOUNT.some(p => name === `${p}${userId}`))
    if (!mine) continue
    try { storage.removeItem(name); removed.push(name) } catch { /* the device would not let it go: nothing more to do */ }
  }
  return removed
}

/**
 * Remove the stored sign-in (the session the sign-in service keeps in the browser) by hand. Only for the moment right after the account
 * was deleted, if the normal sign-out could not be made (the connection dropped just then) and so left the old session behind.
 */
export function removeStoredSignIn(storage) {
  const removed = []
  if (!storage) return removed
  const names = []
  try { for (let i = 0; i < storage.length; i++) names.push(storage.key(i)) } catch { return removed }
  for (const name of names) {
    if (typeof name !== 'string' || !/^sb-.+-auth-token(-code-verifier)?$/.test(name)) continue
    try { storage.removeItem(name); removed.push(name) } catch { /* the browser would not let it go */ }
  }
  return removed
}

/** What to tell a student when deleting did not work. `code` is the `error` the server (or the browser side) answered with. */
export function deleteFailure(code) {
  switch (code) {
    case 'unauthorized': return 'Your sign-in has run out. Log in again, then try once more. If you cannot log in because the account is already gone, it has been deleted.'
    case 'confirm_mismatch': return 'The address you typed is not the address on this account. Type it exactly as it appears above.'
    case 'not_set_up': return 'Deleting from this page is not switched on yet. Please write to us instead (the contact details are at the bottom of this page) and we will delete the account for you.'
    case 'network': return 'We could not reach the server. Check your connection and try again.'
    default: return 'Something went wrong, and your account may not be fully deleted. Please try again. If it keeps happening, write to us and we will finish it for you.'
  }
}
