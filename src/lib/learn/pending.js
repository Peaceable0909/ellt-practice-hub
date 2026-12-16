// Lessons that could not be saved yet (no signal, a sleeping phone) wait on the device and are uploaded later, so a finished
// lesson is never lost. Pure code: the caller passes the storage (localStorage) and the save function, and every call is allowed
// to fail quietly, because storage can be missing or blocked (private browsing).
//
// Each entry is { row, at }: the row exactly as the database will get it, and the moment the student finished it. The row is
// stored untouched because the insert must not receive fields the table does not know.

import { LEARN_PREFIX } from '../game.js'

export const PENDING_KEY = 'ellt-learn-pending:'
export const MAX_PENDING = 40

const keyFor = userId => `${PENDING_KEY}${userId}`

const valid = e => e && typeof e === 'object'
  && typeof e.at === 'string' && Number.isFinite(Date.parse(e.at))
  && e.row && typeof e.row.test_id === 'string' && e.row.test_id.startsWith(LEARN_PREFIX)
  && Number.isFinite(Number(e.row.total)) && Number.isFinite(Number(e.row.score))

/** The entries waiting for this student. Anything damaged is ignored. */
export function loadPending(storage, userId) {
  if (!storage || !userId) return []
  try {
    const list = JSON.parse(storage.getItem(keyFor(userId)))
    return Array.isArray(list) ? list.filter(valid).slice(-MAX_PENDING) : []
  } catch { return [] }
}

function write(storage, userId, list) {
  try {
    if (list.length) storage.setItem(keyFor(userId), JSON.stringify(list))
    else storage.removeItem(keyFor(userId))
    return true
  } catch { return false }
}

/** Keep a finished row for later. A newer attempt at the same test replaces the older one. Returns false if the device would not store it. */
export function addPending(storage, userId, row, at = new Date().toISOString()) {
  if (!storage || !userId || !row) return false
  const rest = loadPending(storage, userId).filter(e => e.row.test_id !== row.test_id)
  return write(storage, userId, [...rest, { row, at }].slice(-MAX_PENDING))
}

/** Forget an entry (after it was uploaded). */
export function removePending(storage, userId, entry) {
  if (!storage || !userId) return false
  return write(storage, userId, loadPending(storage, userId).filter(e => !(e.at === entry.at && e.row.test_id === entry.row.test_id)))
}

/** The waiting entries as result rows carrying the time they were finished, which is what progress and reviews are worked out from. */
export const pendingRows = list => list.map(e => ({ ...e.row, completed_at: e.at }))

/**
 * Try to upload what is waiting, oldest first. It stops at the first failure (the connection is probably still down) and keeps
 * the rest. `save(row)` returns true when the database took the row; `onSaved(row)` is told about each one.
 */
export async function flushPending({ storage, userId, save, onSaved }) {
  let saved = 0
  for (const entry of loadPending(storage, userId)) {
    let ok = false
    try { ok = !!(await save(entry.row)) } catch { ok = false }
    if (!ok) break
    removePending(storage, userId, entry)
    saved++
    onSaved?.(entry.row)
  }
  return { saved, left: loadPending(storage, userId).length }
}
