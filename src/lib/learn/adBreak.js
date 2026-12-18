// The student's side of the ad before a new unit (docs/ADS.md): which units they are already past, and the countdown.
// Pure code: the screens pass in the storage, the rows and the time, so all of it can be tested without a browser.

import { INDEX, progressFrom } from './engine.js'

// ── which units no longer need the ad ────────────────────────────────────────

/**
 * The units whose ad this student has already watched, kept on their device (not in their account), one list per account.
 * The privacy page says so: if the key or what is stored changes, change the page in the same pull request.
 */
export const SEEN_PREFIX = 'ellt-ads-seen:'
export const seenKey = userId => `${SEEN_PREFIX}${userId}`

const UNIT_ID = /^[a-z]\d{1,3}$/
const MAX_SEEN = 100
const cleanUnits = list => [...new Set((Array.isArray(list) ? list : []).filter(u => typeof u === 'string' && UNIT_ID.test(u)))].slice(0, MAX_SEEN)

/** The saved list of units (empty when nothing is saved, the storage is unavailable, or what is there is not a list of unit ids). */
export function readSeen(storage, userId) {
  if (!storage || !userId) return []
  try { return cleanUnits(JSON.parse(storage.getItem(seenKey(userId)) || '[]')) } catch { return [] }
}

/** Saves the list. False when the browser would not keep it (private mode, storage full): the ad is then shown again next visit. */
export function writeSeen(storage, userId, units) {
  if (!storage || !userId) return false
  try { storage.setItem(seenKey(userId), JSON.stringify(cleanUnits(units))); return true } catch { return false }
}

export const addSeen = (units, unitId) => cleanUnits([...(Array.isArray(units) ? units : []), unitId])

/**
 * Units the student has already begun: a lesson finished there, or its challenge tried. Work that is already under way is never
 * interrupted by an ad that was switched on later, and it still counts on another phone, where the ad was never watched.
 * (Rows are the same ones the path is drawn from, so they follow the student between devices.)
 */
export function startedUnits(rows, index = INDEX) {
  const { lessons, challenges } = progressFrom(rows, index)
  const units = new Set()
  for (const id of Object.keys(lessons)) { const lesson = index.lessons.get(id); if (lesson) units.add(lesson.unit) }
  for (const id of Object.keys(challenges)) units.add(id)
  return [...units]
}

// ── the countdown ────────────────────────────────────────────────────────────
//
// `need` seconds of the ad have to be seen. Time counts only while the page is in front of the student and the ad is actually
// on the screen: a picture that has loaded, words that are showing, or a video that is playing. If the ad cannot be shown at all
// (the picture does not load, an ad blocker hides it, the video will not start) the student waits a few seconds and is let
// through: an ad that is broken must never hold up someone who came to learn.

export const LOAD_WAIT_S = 8      // a picture or video that has not appeared by then counts as broken
export const FAIL_WAIT_S = 3      // and then the student waits this long, at most, before they can go on

export const newBreak = (seconds, { video = false } = {}) => ({ need: seconds, got: 0, shown: false, failed: false, waited: 0, video, asked: false, started: false })

/** Seconds of ad that have to be seen: all of them, or a few when the ad could not be shown. */
export const needOf = s => (s.failed ? Math.min(s.need, FAIL_WAIT_S) : s.need)

/** Whole seconds still to go (0 when done). */
export const secondsLeft = s => Math.max(0, Math.ceil(needOf(s) - s.got - 1e-9))
export const isDone = s => s.got >= needOf(s) - 1e-9

/** Time passes. `dt` is seconds since the last tick; a long gap (a frozen tab) counts as one second at most. */
export function tick(s, dt, visible = true) {
  if (!visible || isDone(s)) return s
  const step = Math.min(Math.max(Number(dt) || 0, 0), 1)
  if (s.failed || s.shown) return { ...s, got: Math.min(s.got + step, needOf(s)) }
  // Not on the screen yet. For a video the wait starts when the student taps play, so a student who has not tapped is not "waiting".
  if (s.video && !(s.asked && !s.started)) return s
  const waited = s.waited + step
  return waited >= LOAD_WAIT_S ? { ...s, waited, failed: true } : { ...s, waited }
}

export const onShown = s => (s.failed ? s : { ...s, shown: true, started: true })   // the picture is up, the words are showing, or the video is playing
export const onPaused = s => ({ ...s, shown: false })                                 // the video was paused or is buffering: the clock waits
export const onAsked = s => ({ ...s, asked: true })                                   // the student tapped play
export const onFailed = s => ({ ...s, failed: true })                                 // an error from the picture or video
export const onEnded = s => ({ ...s, shown: true, got: needOf(s) })                   // a video that played to the end has been watched
