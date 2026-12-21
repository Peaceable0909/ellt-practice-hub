// Which sound fits how something ended. Kept apart from the screens so the choices can be tested (tests/sound.test.mjs).

/** The end of a lesson, review, practice or unit challenge. A perfect run or a passed challenge is a win; a challenge not passed gets a calm note. */
export function lessonCue({ mode, passed = false, score = 0, total = 0 }) {
  if (mode === 'challenge') return passed ? 'win' : 'done'
  return total > 0 && score === total ? 'win' : 'complete'
}

/** A Daily 5 that has just been finished: 4 or 5 right is a win, 1 to 3 a plain finish, none a calm note. */
export function dailyCue(score) {
  return score >= 4 ? 'win' : score >= 1 ? 'complete' : 'done'
}
