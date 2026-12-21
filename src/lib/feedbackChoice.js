// Whether the student wants sounds and vibration, kept on the device (src/lib/feedback.js uses it). Both are on until the student turns
// them off, and an "on" is the absence of a key, so nothing is written for the default. The privacy page lists both keys
// (STORAGE_ITEMS in src/lib/trustData.js). The storage is handed in, so the rules can be tested without a browser.

export const SOUND_KEY = 'ellt-sound'
export const HAPTICS_KEY = 'ellt-haptics'
const KEYS = { sound: SOUND_KEY, haptics: HAPTICS_KEY }

/** The device's storage, or null when the browser blocks it. */
export function browserStorage() {
  try { return window.localStorage || null } catch { return null }
}

/** { sound, haptics }: true unless the student turned it off. Anything unreadable counts as on. */
export function readFeedback(storage) {
  const on = key => { try { return !storage || storage.getItem(key) !== 'off' } catch { return true } }
  return { sound: on(SOUND_KEY), haptics: on(HAPTICS_KEY) }
}

/** Remember a choice ('sound' or 'haptics'). Returns false when the device would not keep it (the choice then lasts until the page closes). */
export function writeFeedback(storage, which, on) {
  const key = KEYS[which]
  if (!key || !storage) return false
  try {
    if (on) storage.removeItem(key)
    else storage.setItem(key, 'off')
    return true
  } catch { return false }
}
