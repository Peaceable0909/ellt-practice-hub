// The size of the weekly goal a student chose (3, 5 or 7 days). It lives on their device, like the daily goal, and the privacy page
// lists it (src/lib/trustData.js): if the key or what is stored changes, change the page in the same pull request.
// The days themselves are never stored: they are worked out from the saved results (weekGoal in src/lib/game.js).
// Pure code: the screens pass in the storage, so the rules can be tested without a browser.

import { WEEK_GOAL_CHOICES, DEFAULT_WEEK_GOAL } from './game.js'

export const WEEK_GOAL_KEY = 'ellt-week-goal'

/** The chosen size, or the default when none was chosen, the storage is unavailable, or what is stored is not one of the choices. */
export function readWeekGoal(storage) {
  try {
    const n = Number(storage?.getItem(WEEK_GOAL_KEY))
    return WEEK_GOAL_CHOICES.includes(n) ? n : DEFAULT_WEEK_GOAL
  } catch { return DEFAULT_WEEK_GOAL }
}

/** Remembers a choice. False when it is not one of the choices or the browser would not keep it (the choice then lasts until the page closes). */
export function writeWeekGoal(storage, n) {
  if (!storage || !WEEK_GOAL_CHOICES.includes(n)) return false
  try { storage.setItem(WEEK_GOAL_KEY, String(n)); return true } catch { return false }
}
