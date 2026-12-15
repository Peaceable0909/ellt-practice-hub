// The parts of the Daily 5 that do not need the question bank: dates, streaks, the share text and the copy kept on the
// device for people who are not signed in. They live apart from daily5.js so the main app can show a streak without
// downloading every question. Pure code: the screens pass the date and the storage in.

import { DAILY5_PREFIX } from './game.js'
import { streakFrom } from './mentorInsights.js'

export const PER_DAY = 5
export const PLAY_PREFIX = 'ellt-daily5:'

/** True for a real calendar date written like 2026-03-10. */
export function isDateKey(k) {
  if (typeof k !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(k)) return false
  const t = Date.parse(`${k}T00:00:00Z`)
  return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === k
}

/** The date on this device's clock, written like 2026-03-10. */
export function todayOnDevice(now = new Date()) {
  const two = n => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
/** '2026-12-15' becomes '15 Dec'. */
export function prettyDate(dateKey) {
  const [, m, d] = String(dateKey).split('-').map(Number)
  return MONTHS[m - 1] ? `${d} ${MONTHS[m - 1]}` : String(dateKey)
}

/** Dates (as 'YYYY-MM-DD') on which a Daily 5 was finished, from saved rows. */
export function playedDays(rows = []) {
  const days = new Set()
  for (const r of rows) {
    if (typeof r?.test_id === 'string' && r.test_id.startsWith(DAILY5_PREFIX)) {
      const k = r.test_id.slice(DAILY5_PREFIX.length)
      if (isDateKey(k)) days.add(k)
    }
  }
  return days
}

/** Days in a row the Daily 5 was finished, counting back from today. A day still in progress does not break it. */
export const dailyStreak = (days, todayKey) => streakFrom(days, todayKey)

/** The text people share: a row of squares, the score, the streak and the link. */
export function shareText({ dateKey, ok, streak = 0, url = '' }) {
  const squares = ok.map(v => (v ? '🟩' : '🟥')).join('')
  const lines = [`ELLTPulse Daily 5 · ${prettyDate(dateKey)}`, `${squares} ${ok.filter(Boolean).length}/${ok.length}`]
  if (streak >= 2) lines.push(`🔥 ${streak}-day streak`)
  if (url) lines.push(url)
  return lines.join('\n')
}

// ── the copy kept on this device ─────────────────────────────────────────────
//
// Anyone can play the Daily 5 without an account (the public /play page). What they did is kept in the browser, one small
// entry per day, so the page can show "done for today" and a streak. `storage` is localStorage; it can be missing or
// blocked (private browsing), so every call is allowed to fail quietly.

/** Remembers a finished Daily 5. Returns false when the browser would not store it. */
export function savePlay(storage, dateKey, ids, ok) {
  try {
    storage.setItem(PLAY_PREFIX + dateKey, JSON.stringify({ ids, ok }))
    return true
  } catch { return false }
}

/** `{ ids, ok }` for a day that was played on this device, or null. Anything that does not look right counts as not played. */
export function loadPlay(storage, dateKey) {
  try {
    const v = JSON.parse(storage.getItem(PLAY_PREFIX + dateKey))
    if (!v || !Array.isArray(v.ok) || v.ok.length !== PER_DAY || !v.ok.every(x => typeof x === 'boolean')) return null
    const ids = Array.isArray(v.ids) && v.ids.length === PER_DAY && v.ids.every(x => typeof x === 'string') ? v.ids : []
    return { ids, ok: v.ok }
  } catch { return null }
}

/** Dates on which a Daily 5 was played on this device. */
export function playedOnDevice(storage) {
  const days = new Set()
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i)
      if (typeof key !== 'string' || !key.startsWith(PLAY_PREFIX)) continue
      const day = key.slice(PLAY_PREFIX.length)
      if (isDateKey(day) && loadPlay(storage, day)) days.add(day)
    }
  } catch { /* storage is blocked: no streak to show */ }
  return days
}
