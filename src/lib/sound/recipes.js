// The sounds and the vibrations, written as plain data. src/lib/sound/engine.js plays them with the browser's own sound maker (Web Audio).
//
// These recipes are the BACKUP. What a student normally hears are the recordings in src/lib/sound/files/ (src/lib/sound/sources.js says
// where each comes from): the player uses a recipe until its recording has arrived, and wherever the file cannot be had. The recipes also
// still say which sounds there are, which lane each belongs to, and how long each lasts, and the vibrations below go with them.
//
// A sound is a list of voices that start at a time (seconds) and fade away:
//   chime  a struck note, like a soft mallet on a marimba or a glockenspiel: the note plus a few of its own harmonics (2x, 3x, 4x its
//          pitch) that fade sooner than the note does. Every partial is a whole multiple of the pitch, so the sound is clean and any
//          mix of chimes is in tune with itself. `timbre` picks the mix of harmonics (see TIMBRES). `dur` is how long until it has died away.
//   tone   a single pure note (a sine). `to` slides the pitch. `hold` keeps it steady for a moment before it fades (for a chord pad).
//          `attack` is the fade-in (a few thousandths of a second, so nothing clicks).
// There is no hiss and no buzzy waveform: those are what make a small phone speaker sound rough.
// `lane` says what a new sound replaces: a new answer sound cuts the last one, a new fanfare cuts the last fanfare, and the confetti
// pop is separate, so two fanfares never pile up and a fast run of answers never turns into a smear.
//
// Made for a phone speaker: no pitch below 300 Hz (small speakers cannot play it, they only rattle), the main notes sit between 330 Hz and
// about 2 kHz where a phone is loudest and clearest, and no partial goes above 7 kHz. The engine adds a little room (reverb) to every
// sound. tests/sound.test.mjs holds every sound to these limits, and every sound is mixed to about the same loudness.

const chime = (f, at, dur, gain, timbre = 'mallet', more) => ({ kind: 'chime', timbre, f, at, dur, gain, ...more })
const tone = (f, at, dur, gain, more) => ({ kind: 'tone', wave: 'sine', f, at, dur, gain, ...more })

/**
 * The mix of harmonics for each kind of chime: [multiple of the pitch, how loud compared with the note, how long it rings compared with the note].
 * Whole multiples only: a partial that is not one (like the 2.76x of a real bell) makes the sound clang.
 */
export const TIMBRES = Object.freeze({
  soft: [[1, 1, 1], [2, 0.2, 0.5], [3, 0.06, 0.3]],                                  // calm: mostly the note itself
  mallet: [[1, 1, 1], [2, 0.34, 0.55], [3, 0.12, 0.35], [4, 0.05, 0.25]],            // the everyday "ding"
  glass: [[1, 1, 1], [2, 0.3, 0.7], [3, 0.17, 0.5], [4, 0.09, 0.4], [5, 0.04, 0.3]], // brighter, and the upper notes ring longer
  wood: [[1, 1, 1], [2, 0.75, 0.7], [3, 0.3, 0.45], [4, 0.1, 0.3]],                  // hollow and round: carries its pitch on a small speaker
})

// Note names, in Hz (equal temperament, A4 = 440). Everything is in C major, so any sounds played together are in tune.
const E4 = 329.63, G4 = 392.0
const C5 = 523.25, E5 = 659.25, G5 = 783.99
const C6 = 1046.5, E6 = 1318.51, G6 = 1567.98
const C7 = 2093.0, D7 = 2349.32, E7 = 2637.02, G7 = 3135.96, B7 = 3951.07

/** A chord played as a quick strum (12 thousandths of a second between notes), not all at the same instant: it sounds more like real notes and its first moment is not one big bang. */
const strum = (notes, at, dur, gain, timbre) => notes.map((f, i) => chime(f, at + i * 0.012, dur, gain, timbre))

/** A held chord: soft and slow to arrive, so it sits under the melody on top. */
const pad = (notes, at, dur, gain) => notes.map(f => tone(f, at, dur, gain, { attack: 0.04, hold: dur * 0.3 }))

// `level` is the loudness trim: every sound is measured in a real browser render and trimmed so that they all sit at about the same loudness
// (the answers a little under the fanfares), instead of one being quiet and the next one loud.
export const SOUNDS = Object.freeze({
  // A right answer: two quick notes going up, a clean "ding-ding".
  correct: { lane: 'answer', level: 0.92, voices: [chime(G5, 0, 0.5, 0.3), chime(C6, 0.085, 0.7, 0.3)] },
  // A wrong answer: two soft, hollow notes going down. Gentle on purpose: a buzzer would make a learner dread the next question.
  wrong: { lane: 'answer', level: 0.84, voices: [chime(G4, 0, 0.3, 0.34, 'wood'), chime(E4, 0.12, 0.45, 0.34, 'wood')] },
  // Finished, with nothing to cheer about: two calm notes going up.
  done: { lane: 'fanfare', level: 1.13, voices: [chime(C5, 0, 0.5, 0.26, 'soft'), chime(E5, 0.13, 0.85, 0.26, 'soft')] },
  // Finished: a happy little run up.
  complete: {
    lane: 'fanfare',
    level: 0.92,
    voices: [chime(C5, 0, 0.4, 0.26), chime(E5, 0.075, 0.4, 0.26), chime(G5, 0.15, 0.4, 0.26), chime(C6, 0.225, 1.0, 0.3), tone(C7, 0.225, 0.5, 0.04)],
  },
  // A win (a perfect lesson, a passed challenge, a good score): a fanfare that ends on a bright chord, with sparkles.
  win: {
    lane: 'fanfare',
    level: 1.02,
    voices: [
      chime(C5, 0, 0.4, 0.24), chime(E5, 0.07, 0.4, 0.24), chime(G5, 0.14, 0.4, 0.24), chime(C6, 0.21, 0.5, 0.26),
      chime(E6, 0.3, 1.3, 0.3, 'glass'), ...pad([C5, G5, C6], 0.3, 1.2, 0.05),
      tone(C7, 0.46, 0.4, 0.05), tone(E7, 0.54, 0.4, 0.05), tone(G7, 0.62, 0.45, 0.05),
    ],
  },
  // A new level: a rising run, then a big chord rings with a high bell on top.
  levelUp: {
    lane: 'fanfare',
    level: 1.13,
    voices: [
      ...[C5, E5, G5, C6, E6, G6].map((f, i) => chime(f, i * 0.065, 0.4, 0.22)),
      ...strum([C5, E5, G5, C6], 0.5, 1.5, 0.1, 'soft'), chime(C7, 0.55, 1.6, 0.16, 'glass'), ...pad([C5, G5], 0.5, 1.5, 0.04),
      tone(D7, 0.72, 0.4, 0.05), tone(G7, 0.82, 0.4, 0.05), tone(B7, 0.94, 0.45, 0.05), tone(E7, 1.06, 0.5, 0.05),
    ],
  },
  // A new achievement: three bright notes, one after another, like a badge being pinned on.
  achievement: { lane: 'fanfare', level: 0.87, voices: [chime(C6, 0, 1.0, 0.26, 'glass'), chime(E6, 0.1, 1.0, 0.24, 'glass'), chime(G6, 0.2, 1.4, 0.26, 'glass'), chime(C5, 0, 0.6, 0.1, 'soft')] },
  // The weekly goal: four warm notes up, then a long chord with a bell.
  goal: {
    lane: 'fanfare',
    level: 1.36,
    voices: [
      chime(G4, 0, 0.4, 0.17, 'wood'), chime(C5, 0.14, 0.4, 0.17), chime(E5, 0.28, 0.4, 0.17), chime(G5, 0.42, 0.5, 0.17),
      ...strum([C5, E5, G5, C6], 0.56, 1.4, 0.085, 'soft'), chime(G6, 0.61, 1.5, 0.17, 'glass'),
    ],
  },
  // Confetti: a soft pop, and a few sparkles.
  pop: {
    lane: 'fx',
    level: 1.74,
    voices: [
      tone(880, 0, 0.16, 0.2, { to: 330, attack: 0.004 }), tone(1760, 0, 0.1, 0.04, { to: 660, attack: 0.004 }),
      tone(D7, 0.09, 0.3, 0.04), tone(G7, 0.15, 0.3, 0.04), tone(E7, 0.22, 0.3, 0.04), tone(B7, 0.29, 0.3, 0.03), tone(G7, 0.37, 0.35, 0.03),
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
