// Where each sound file comes from, and how it was made from the original recording. Plain data, so a test can hold every file to it and
// scripts/make-sounds.mjs can make the files again. The files themselves are in src/lib/sound/files/ (src/lib/sound/samples.js lists them).
//
// Every original is released as CC0 (public domain): it can be used, changed and shipped in a commercial product with no permission and no
// credit. The credit is given anyway, with thanks (src/components/trust/Disclaimer.jsx and docs/GAME.md). Found on OpenGameArt.org.
//
// To make the files again: download each pack below into its own folder (the `folder` name) inside one directory, unpack it there, and run
//   node scripts/make-sounds.mjs --from <that directory>
// It needs ffmpeg. It cuts, fades and trims the loudness of each original, writes the mp3, then measures the mp3 it wrote.

export const SOUND_LICENCE = 'CC0 1.0'
export const SOUND_LICENCE_URL = 'https://creativecommons.org/publicdomain/zero/1.0/'

export const SOUND_PACKS = Object.freeze({
  chimey: {
    name: 'Chimey UI Sounds', author: 'MouseBYTE', folder: 'chimey-ui-sounds',
    page: 'https://opengameart.org/content/chimey-ui-sounds',
    download: 'https://opengameart.org/sites/default/files/mousebyte_chimeyui.7z',
  },
  menu: {
    name: '7 Assorted Sound Effects (Menu, Level Up)', author: 'Snabisch', folder: 'menu-sound-effects',
    page: 'https://opengameart.org/content/7-assorted-sound-effects-menu-level-up',
    download: 'https://opengameart.org/sites/default/files/UISoundEffects.zip',
  },
  ui: {
    name: 'UI Sounds', author: 'SIEMPRERETORNA', folder: 'ui-sounds',
    page: 'https://opengameart.org/content/ui-sounds-0',
    download: 'https://opengameart.org/sites/default/files/ui_sounds.zip',
  },
  pops: {
    name: '3 Pop Sounds', author: 'megaboots', folder: '3-pop-sounds',
    page: 'https://opengameart.org/content/3-pop-sounds',
    download: 'https://opengameart.org/sites/default/files/3pops.zip',
  },
  achievement: {
    name: 'Achievement', author: 'shoopi', folder: 'achievement',
    page: 'https://opengameart.org/content/achievement',
    download: 'https://opengameart.org/sites/default/files/achievement.wav',
  },
})

// One entry for each sound in src/lib/sound/recipes.js:
//   file       the mp3 in src/lib/sound/files/
//   pack       which pack above, and `original` the file inside its folder
//   start      seconds into the original where the sound begins (a few thousandths before the first note, so nothing is cut off)
//   length     seconds kept from there
//   fadeIn     a few thousandths of a second, so the cut does not click
//   fadeOut    how long the end takes to fade, so the cut does not click and the ring dies away
//   highpass   optional, in Hz: takes out a low thump in the original that a phone speaker cannot play and only rattles
//   lufs       the loudness it should have when played (integrated, measured as in docs/GAME.md). The same targets the synthesised
//              sounds were balanced to, so a right answer is a little under a fanfare and the confetti pop is the quietest.
export const SOUND_FILES = Object.freeze({
  correct: { file: 'correct.mp3', pack: 'menu', original: 'Menu Confirm.mp3', start: 0.016, length: 0.54, fadeIn: 0.002, fadeOut: 0.14, lufs: -21 },
  wrong: { file: 'wrong.mp3', pack: 'chimey', original: 'Chime_Cancel.mp3', start: 0.165, length: 0.8, fadeIn: 0.003, fadeOut: 0.25, lufs: -22 },
  done: { file: 'done.mp3', pack: 'chimey', original: 'Chime_Save.mp3', start: 0.032, length: 1.05, fadeIn: 0.003, fadeOut: 0.3, lufs: -21 },
  complete: { file: 'complete.mp3', pack: 'chimey', original: 'Chime_Load.mp3', start: 0.066, length: 1.3, fadeIn: 0.003, fadeOut: 0.3, lufs: -19 },
  win: { file: 'win.mp3', pack: 'achievement', original: 'achievement.wav', start: 0, length: 1.3, fadeIn: 0.003, fadeOut: 0.3, lufs: -17 },
  levelUp: { file: 'levelUp.mp3', pack: 'chimey', original: 'Chime_LevelUp.mp3', start: 0.162, length: 1.6, fadeIn: 0.003, fadeOut: 0.4, lufs: -16.5 },
  achievement: { file: 'achievement.mp3', pack: 'chimey', original: 'Chime_Confirm.mp3', start: 0.146, length: 1.05, fadeIn: 0.003, fadeOut: 0.3, lufs: -17.5 },
  goal: { file: 'goal.mp3', pack: 'ui', original: 'New folder/#4.wav', start: 0.115, length: 1.35, fadeIn: 0.003, fadeOut: 0.4, highpass: 320, lufs: -17.5 },
  pop: { file: 'pop.mp3', pack: 'pops', original: '3pops/pop1.ogg', start: 0.128, length: 0.3, fadeIn: 0.002, fadeOut: 0.08, lufs: -27 },
})

/** The people to thank, once each, in the order of the packs above. */
export function soundCredits() {
  return Object.values(SOUND_PACKS).map(p => ({ author: p.author, pack: p.name, page: p.page }))
}
