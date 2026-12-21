// The level-up moment: when a student's level goes up, the app says so once and names what their buddy got (src/components/game/Celebrate.jsx).
//
// The highest level a device has already congratulated is kept on that device, one number per account. The privacy page lists it
// (src/lib/trustData.js): if the key or what is stored changes, change the page in the same pull request.
// Pure code: the screens pass in the storage and the levels, so the rules can be tested without a browser.

import { LEVEL_NAMES } from './game.js'
import { unlocksBetween } from './avatar.js'

export const SEEN_PREFIX = 'ellt-level-seen:'
export const seenKey = userId => `${SEEN_PREFIX}${userId}`

const cleanLevel = v => { const n = Number(v); return Number.isInteger(n) && n >= 1 && n <= 999 ? n : null }

/** The highest level this device has already celebrated for this account, or null when it never has (or the storage is unavailable). */
export function readSeen(storage, userId) {
  if (!storage || !userId) return null
  try { return cleanLevel(storage.getItem(seenKey(userId))) } catch { return null }
}

/** Remembers it. False when the browser would not keep it (private mode, storage full): the level-up is then said again next visit. */
export function writeSeen(storage, userId, level) {
  const n = cleanLevel(level)
  if (!storage || !userId || n === null) return false
  try { storage.setItem(seenKey(userId), String(n)); return true } catch { return false }
}

/**
 * What to do now that the student is at `level` and this device last celebrated `seen` (null = never):
 *  - never celebrated here: remember the level and say nothing. Somebody who signs in on a new phone with level 6 has not just reached
 *    levels 2 to 6, so they are not congratulated for them.
 *  - higher than `seen`: celebrate the jump (a student can pass more than one level at once) and remember the new level.
 *  - the same or lower: nothing, and the remembered level stays. XP can fall when a retake scores worse; reaching the level again is no news.
 * Returns { celebrate: { from, to } | null, seen }, where `seen` is the level to remember (give it to writeSeen when it has changed).
 */
export function decideLevelUp(seen, level) {
  const now = cleanLevel(level)
  const before = cleanLevel(seen)
  if (now === null) return { celebrate: null, seen: before }
  if (before === null) return { celebrate: null, seen: now }
  if (now > before) return { celebrate: { from: before, to: now }, seen: now }
  return { celebrate: null, seen: before }
}

/** "A", "A and B", "A, B and C". */
export function listWords(items) {
  const list = (items || []).filter(Boolean)
  if (list.length <= 1) return list[0] || ''
  return `${list.slice(0, -1).join(', ')} and ${list.at(-1)}`
}

/**
 * Everything the level-up screen says, for a jump from `from` to `to`:
 * { level, name, parts: [what the buddy got], wear: the part to show it wearing (the newest one), headline, line }.
 */
export function levelUpWords(from, to) {
  const parts = unlocksBetween(from, to)
  const wear = parts.at(-1) || null
  return {
    level: to,
    name: LEVEL_NAMES[Math.min(to, LEVEL_NAMES.length) - 1],
    parts,
    wear,
    headline: `Level ${to} · ${LEVEL_NAMES[Math.min(to, LEVEL_NAMES.length) - 1]}`,
    line: parts.length
      ? `New for your buddy: ${listWords(parts.map(p => p.name))}.`
      : 'You have every buddy part already. Keep your streak going.',
  }
}
