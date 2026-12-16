// Small helpers for writing lesson files (src/data/learn/*.js). They only build plain objects; marking lives in engine.js.
//
// Writing rules, checked by tests/learn-content.test.mjs:
//  - the CORRECT option comes first in every `c` and `p`; the screen shuffles the options each time;
//  - every exercise has a reason ("why") that says why the answer is right;
//  - a lesson ends with a production exercise (`w` or `a`), where the student writes English instead of picking it.

/** Multiple choice. A stem containing ______ shows the chosen option dropping into the blank. */
export const c = (q, options, why, concept) => ({ type: 'choose', q, options, why, concept })

/** Read a short passage, then pick an answer. */
export const p = (passage, q, options, why, concept) => ({ type: 'choose', passage, q, options, why, concept })

/** The student types the answer. `answers` is the accepted answer, or a list of accepted answers (the first one is shown). */
export const w = (q, answers, why, concept) => ({ type: 'type', q, answers: [].concat(answers), why, concept })

/**
 * Build a sentence from words. `answers` is the accepted sentence, or a list of them: the first is cut into the words the
 * student taps. `extra` words are added to the bank and do not belong in the sentence.
 */
export const a = (q, answers, why, extra = [], concept) => ({ type: 'arrange', q, answers: [].concat(answers), extra, why, concept })

/**
 * One lesson. `core` exercises are the lesson itself; `reserve` exercises are never shown in the lesson, they feed the unit
 * challenge, the reviews and the weak-spot practice, so those always bring questions the student has not just seen.
 */
export function lesson(id, concept, teach, core, reserve = []) {
  const stamp = (list, mark) => list.map((ex, i) => ({ ...ex, id: `${id}.${mark}${i + 1}`, concept: ex.concept || concept }))
  return { id, concept, teach, exercises: stamp(core, ''), reserve: stamp(reserve, 'r') }
}
