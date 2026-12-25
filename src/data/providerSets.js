// The practice sets that come from an exam provider's published samples or from a published practice book, not from this site.
// The ELLTPulse app on Google Play leaves these out (src/lib/playContent.js, docs/PLAY.md). The website shows them all, as before.
//
// This file is only ids, so that the study plan and the screens can use it without loading the (large) practice data.
// tests/playApp.test.mjs reads the real data and fails when this list and the data disagree, so a new set with a provider label
// cannot be added without being listed here:
//   - a `source` or `stage` that starts with "IELTS" or "Cambridge IELTS" (the label says so), or
//   - a recording that plays from oxfordellt.com (Oxford's own sample tests).
// The Duolingo English Test area (/det) is left out of the app as a whole: all of its questions come from Duolingo's sample booklet.

/** Sets the Play app does not show. */
export const PROVIDER_SET_IDS = [
  // Listening: the six Oxford ELLT sample tests, seven "IELTS Academic" sets and sixteen "Cambridge IELTS 17" sets
  'l1', 'l2', 'l3', 'l4', 'l5', 'l6',
  'li1', 'li2', 'li3', 'li4', 'li5', 'li6', 'li7',
  'lc1', 'lc2', 'lc3', 'lc4',
  'lc17t2p1', 'lc17t2p2', 'lc17t2p3', 'lc17t2p4',
  'lc17t3p1', 'lc17t3p2', 'lc17t3p3', 'lc17t3p4',
  'lc17t4p1', 'lc17t4p2', 'lc17t4p3', 'lc17t4p4',
  // Reading
  'ri1', 'ri2', 'ri3',
  // Writing: Task 2 and Task 1 prompts labelled IELTS (the written-for-the-site ones are w1 to w5)
  'wi1', 'wi2', 'wi3', 'wi4', 'wi5', 'wi6', 'wi7', 'wi8', 'wi9', 'wi10', 'wi11', 'wi12', 'wi13', 'wi14',
  'wo1', 'wo2', 'wo3', 'wt1',
  // Speaking: the two IELTS topics
  'si1', 'si2',
]

/**
 * The skills that still have at least one set written for this site once the sets above are gone. Listening has none yet, so the
 * Play app has no Listening tab. A test compares this with the real data: add a skill here when a set written for the site is added to it.
 */
export const SKILLS_WITH_OWN_SETS = ['reading', 'writing', 'speaking']

const LABEL = /^(IELTS|Cambridge IELTS|Oxford|Duolingo)\b/i
const PROVIDER_SITE = /^https?:\/\/(?:[^/]+\.)?oxfordellt\.com\//i

/** The rule the list above is held to (tests only: the app reads the list). */
export function looksLikeProviderSet(set) {
  if (!set || typeof set !== 'object') return false
  if (typeof set.source === 'string' && LABEL.test(set.source)) return true
  if (typeof set.stage === 'string' && LABEL.test(set.stage)) return true
  if (typeof set.audio === 'string' && PROVIDER_SITE.test(set.audio)) return true
  return false
}
