// The sounds and the vibrations, written as plain data. src/lib/sound/engine.js plays them with the browser's own sound maker (Web Audio),
// so there are no sound files: nothing to download, nothing to license, and they work as soon as the page does.
//
// A sound is a list of voices that start at a time (seconds) and fade away:
//   tone   a single note. wave: 'triangle' (round, the default) or 'sine' (softest). `to` slides the pitch. `hold` keeps it steady for a
//          moment before it fades (for chords). `attack` is the fade-in (a few thousandths of a second, so nothing clicks).
//   bell   a glassy bell: the note plus a few higher, out-of-tune partials that fade sooner, like a real bell.
//   noise  a burst of hiss through a filter that sweeps from `from` to `to` Hz: the "pop" of confetti.
// `lane` says what a new sound replaces: a new answer sound cuts the last one, a new fanfare cuts the last fanfare, and the confetti
// pop is separate, so two fanfares never pile up and a fast run of answers never turns into a smear.
//
// Everything is kept short and soft: the notes top out near 0.34 of full volume before the master level (0.55) and a compressor, and the
// answer sounds are about a third of a second long. tests/sound.test.mjs holds every sound to these limits.

const tone = (f, at, dur, gain, more) => ({ kind: 'tone', wave: 'triangle', f, at, dur, gain, ...more })
const soft = (f, at, dur, gain, more) => tone(f, at, dur, gain, { wave: 'sine', ...more })
const bell = (f, at, dur, gain) => ({ kind: 'bell', f, at, dur, gain })
const hiss = (at, dur, gain, from, to, q = 0.9) => ({ kind: 'noise', at, dur, gain, from, to, q })

// Note names, in Hz (equal temperament, A4 = 440)
const Bb3 = 233.08, Eb4 = 311.13, G4 = 392.0
const C5 = 523.25, D5 = 587.33, E5 = 659.25, F5 = 698.46, G5 = 783.99, A5 = 880.0, B5 = 987.77
const C6 = 1046.5, E6 = 1318.51, G6 = 1567.98, B6 = 1975.53
const C7 = 2093.0, D7 = 2349.32, E7 = 2637.02, G7 = 3135.96, A7 = 3520.0, B7 = 3951.07

/** A held chord: soft, so it sits under the melody on top. */
const chord = (notes, at, dur, gain) => notes.map(f => soft(f, at, dur, gain, { attack: 0.03, hold: dur * 0.35 }))

export const SOUNDS = Object.freeze({
  // A right answer: two quick notes going up.
  correct: { lane: 'answer', voices: [tone(E5, 0, 0.16, 0.3), tone(B5, 0.09, 0.26, 0.3), soft(B6, 0.09, 0.16, 0.06)] },
  // A wrong answer: two soft, low notes going down. Gentle on purpose: a buzzer would make a learner dread the next question.
  wrong: { lane: 'answer', voices: [tone(Eb4, 0, 0.18, 0.34), tone(Bb3, 0.13, 0.3, 0.34, { to: 220 })] },
  // Finished, with nothing to cheer about: two calm notes going up.
  done: { lane: 'fanfare', voices: [soft(C5, 0, 0.2, 0.24), soft(E5, 0.12, 0.34, 0.24)] },
  // Finished: a happy little run up.
  complete: { lane: 'fanfare', voices: [tone(C5, 0, 0.16, 0.28), tone(E5, 0.09, 0.16, 0.28), tone(G5, 0.18, 0.16, 0.28), tone(C6, 0.27, 0.45, 0.3), soft(C7, 0.27, 0.3, 0.05)] },
  // A win (a perfect lesson, a passed challenge, a good score): a fanfare that ends on a bright chord, with sparkles.
  win: {
    lane: 'fanfare',
    voices: [
      tone(C5, 0, 0.12, 0.26), tone(E5, 0.08, 0.12, 0.26), tone(G5, 0.16, 0.12, 0.26), tone(C6, 0.24, 0.16, 0.28),
      tone(E6, 0.34, 0.8, 0.3, { hold: 0.25 }), ...chord([C5, G5, C6], 0.34, 0.9, 0.1),
      soft(C7, 0.5, 0.14, 0.06), soft(E7, 0.58, 0.14, 0.06), soft(G7, 0.66, 0.16, 0.06),
    ],
  },
  // A new level: the scale climbs, then a big chord rings with a bell on top.
  levelUp: {
    lane: 'fanfare',
    voices: [
      ...[C5, D5, E5, F5, G5, A5, B5, C6].map((f, i) => tone(f, i * 0.07, 0.12, 0.24)),
      tone(E6, 0.6, 1.2, 0.16, { hold: 0.4 }), ...chord([C5, E5, G5, C6], 0.6, 1.2, 0.12), bell(C7, 0.6, 1.3, 0.12),
      soft(D7, 0.82, 0.14, 0.06), soft(G7, 0.92, 0.14, 0.06), soft(B7, 1.04, 0.16, 0.06), soft(A7, 1.16, 0.16, 0.05),
    ],
  },
  // A new achievement: three bells, one after another, like a badge being pinned on.
  achievement: { lane: 'fanfare', voices: [bell(E6, 0, 1.2, 0.3), bell(B6, 0.11, 1.1, 0.22), bell(E7, 0.22, 1.0, 0.14), soft(E5, 0, 0.5, 0.1)] },
  // The weekly goal: four warm notes up, then a long chord with a bell.
  goal: {
    lane: 'fanfare',
    voices: [
      soft(G4, 0, 0.22, 0.24), soft(C5, 0.14, 0.22, 0.24), soft(E5, 0.28, 0.22, 0.24), soft(G5, 0.42, 0.22, 0.26),
      ...chord([C5, E5, G5, C6], 0.56, 1.0, 0.12), bell(G6, 0.56, 1.1, 0.16),
    ],
  },
  // Confetti: a pop, a falling blip, and a few sparkles.
  pop: {
    lane: 'fx',
    voices: [
      hiss(0, 0.14, 0.32, 3500, 700), soft(A5, 0, 0.12, 0.18, { to: 300 }),
      soft(D7, 0.1, 0.12, 0.06), soft(G7, 0.17, 0.12, 0.06), soft(E7, 0.25, 0.12, 0.06), soft(B7, 0.33, 0.12, 0.06), soft(A7, 0.42, 0.12, 0.06),
    ],
  },
})

/** The short buzzes that go with the sounds, in milliseconds: vibrate, pause, vibrate, ... A sound with no entry does not vibrate. */
export const VIBES = Object.freeze({
  correct: [18],
  wrong: [50, 60, 50],
  done: [30],
  complete: [25, 45, 25, 45, 60],
  win: [30, 40, 30, 40, 30, 40, 140],
  levelUp: [30, 40, 30, 40, 30, 40, 30, 40, 220],
  achievement: [40, 50, 90],
  goal: [30, 40, 30, 40, 160],
})

export const SOUND_NAMES = Object.freeze(Object.keys(SOUNDS))

/** How long a sound lasts, in seconds, counting the fade-out of its last voice. */
export function recipeLength(recipe) {
  return (recipe?.voices || []).reduce((end, v) => Math.max(end, (v.at || 0) + (v.dur || 0)), 0)
}
