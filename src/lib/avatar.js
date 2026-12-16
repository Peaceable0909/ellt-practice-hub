// The student's buddy: a small cartoon picture drawn from a fixed set of parts (src/components/Avatar.jsx).
//
// Nothing a student types or uploads ever becomes part of the picture, so there is nothing to moderate and nothing to store but a
// handful of short ids. The choice is saved in their own account as user_metadata.avatar: { v: 1, buddy, fur, face, gear, bg }.
// Anyone can write to their own user_metadata, so every reader goes through readAvatar(), which keeps only known ids.
//
// Pure code (no React), so the server can read a student's buddy for the mentor screens and the rules can be tested.

export const AVATAR_VERSION = 1

// Some parts unlock at a level (see LEVEL_NAMES in game.js): a small reason to keep going. Nothing here costs money.
export const BUDDIES = [
  { id: 'husky', label: 'Husky' },
  { id: 'cat',   label: 'Cat' },
  { id: 'bear',  label: 'Bear' },
  { id: 'bunny', label: 'Bunny' },
]

// main = the fur, dark = the outline and the shadow side
export const FURS = [
  { id: 'blue',   label: 'Blue',   main: '#3f5fe0', dark: '#1b2a86' },
  { id: 'green',  label: 'Green',  main: '#4cc424', dark: '#2b7a00' },
  { id: 'purple', label: 'Purple', main: '#a56cf0', dark: '#5b2a9e' },
  { id: 'coral',  label: 'Coral',  main: '#ff6b6b', dark: '#a3272f' },
  { id: 'amber',  label: 'Orange', main: '#ffa51f', dark: '#a35d00' },
  { id: 'slate',  label: 'Grey',   main: '#8b95a8', dark: '#3a4358' },
  { id: 'pink',   label: 'Pink',   main: '#ff8fc1', dark: '#a82a63' },
  { id: 'teal',   label: 'Teal',   main: '#20c7b0', dark: '#0b6f63' },
  { id: 'gold',   label: 'Gold',   main: '#ffd54a', dark: '#9a6a00', level: 5 },
]

export const FACES = [
  { id: 'wink',  label: 'Wink' },
  { id: 'smile', label: 'Smile' },
  { id: 'grin',  label: 'Big grin' },
  { id: 'happy', label: 'Happy eyes' },
]

// phrase: how the picture is described for people who cannot see it ("a blue husky wearing glasses")
export const GEARS = [
  { id: 'none',       label: 'Nothing',          phrase: '' },
  { id: 'glasses',    label: 'Glasses',          phrase: 'glasses' },
  { id: 'shades',     label: 'Sunglasses',       phrase: 'sunglasses' },
  { id: 'headphones', label: 'Headphones',       phrase: 'headphones' },
  { id: 'cap',        label: 'Cap',              phrase: 'a cap' },
  { id: 'headband',   label: 'Headband',         phrase: 'a headband' },
  { id: 'gradcap',    label: 'Graduation cap',   phrase: 'a graduation cap', level: 3 },
  { id: 'crown',      label: 'Crown',            phrase: 'a crown',          level: 6 },
]

export const BACKGROUNDS = [
  { id: 'lime',     label: 'Lime',     color: '#58cc02' },
  { id: 'sky',      label: 'Sky',      color: '#1cb0f6' },
  { id: 'sun',      label: 'Sun',      color: '#ffc800' },
  { id: 'coral',    label: 'Coral',    color: '#ff6f61' },
  { id: 'violet',   label: 'Violet',   color: '#ce82ff' },
  { id: 'mint',     label: 'Mint',     color: '#4fe0c0' },
  { id: 'cloud',    label: 'Cloud',    color: '#dfe6ee' },
  { id: 'midnight', label: 'Midnight', color: '#1f2a4d' },
]

export const PARTS = { buddy: BUDDIES, fur: FURS, face: FACES, gear: GEARS, bg: BACKGROUNDS }
export const PART_KEYS = Object.keys(PARTS)

// The picture everyone starts with: it looks like the mascot.
export const DEFAULT_AVATAR = Object.freeze({ v: AVATAR_VERSION, buddy: 'husky', fur: 'blue', face: 'wink', gear: 'none', bg: 'lime' })

const find = (key, id) => PARTS[key].find(p => p.id === id) || null

/** The least level a part needs (1 when it is free from the start). */
export const levelNeeded = part => (part && Number.isFinite(part.level) ? part.level : 1)

/** Can a student at this level pick this part? */
export const isUnlocked = (part, level = 1) => levelNeeded(part) <= (Number.isFinite(level) ? level : 1)

const isPlainObject = v => v !== null && typeof v === 'object' && !Array.isArray(v)

/**
 * What an account says its buddy is, or null when it never chose one. A saved value can be anything (the student can write
 * their own account data), so only ids from the lists above are kept: a part that is missing or unknown falls back to the default one.
 */
export function readAvatar(raw) {
  if (!isPlainObject(raw)) return null
  if (raw.v !== undefined && raw.v !== AVATAR_VERSION) return null
  const out = { v: AVATAR_VERSION }
  for (const key of PART_KEYS) out[key] = find(key, raw[key]) ? raw[key] : DEFAULT_AVATAR[key]
  return out
}

/** The saved buddy, or the default one: everyone has a picture. */
export const avatarOrDefault = raw => readAvatar(raw) || { ...DEFAULT_AVATAR }

/** True when two buddies are the same picture. */
export const sameAvatar = (a, b) => PART_KEYS.every(k => a?.[k] === b?.[k])

/** A buddy for a person to start from: random parts, but only ones unlocked at this level. `rng` is for tests. */
export function randomAvatar(level = 1, rng = Math.random) {
  const out = { v: AVATAR_VERSION }
  for (const key of PART_KEYS) {
    const open = PARTS[key].filter(p => isUnlocked(p, level))
    const i = Math.min(open.length - 1, Math.floor(Math.max(0, Math.min(0.999999, Number(rng()) || 0)) * open.length))
    out[key] = open[i].id
  }
  return out
}

/** The parts of a buddy that its owner has not unlocked at this level (empty when it is fine). Used by the editor, not by readers. */
export function lockedParts(avatar, level = 1) {
  const a = avatarOrDefault(avatar)
  return PART_KEYS.filter(key => !isUnlocked(find(key, a[key]), level)).map(key => ({ key, id: a[key], level: levelNeeded(find(key, a[key])) }))
}

/** For screen readers: "blue husky wearing glasses". */
export function describeAvatar(raw) {
  const a = avatarOrDefault(raw)
  const fur = find('fur', a.fur).label.toLowerCase()
  const buddy = find('buddy', a.buddy).label.toLowerCase()
  const gear = find('gear', a.gear).phrase
  return `${fur} ${buddy}${gear ? ` wearing ${gear}` : ''}`
}

/** The colours and ids a drawing needs, all looked up from the lists (never taken from the saved value as it is). */
export function resolveAvatar(raw) {
  const a = avatarOrDefault(raw)
  return { ...a, furColors: find('fur', a.fur), bgColor: find('bg', a.bg).color }
}
