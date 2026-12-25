// Sounds and vibration for the moments that deserve them: a right or wrong answer, finishing, a win, a new level, an achievement, the
// weekly goal, and confetti. The student can turn each off (the speaker button in a lesson or the Daily 5, and the account menu), and
// the choice is kept on the device (src/lib/feedbackChoice.js). The sounds are recordings (src/lib/sound/files/), fetched at the first
// tap with the sound on, and the synthesised ones in src/lib/sound/recipes.js until a recording has arrived.
//
//   sfx('correct')          plays the sound and buzzes the phone, as far as each is switched on and the device can
//
// Every call is safe anywhere: with no sound maker (the server, an old browser), no vibration (iPhones, computers), the choice off,
// or a browser that has not been tapped yet, it quietly does nothing. The page never waits for it and never breaks because of it.
import { VIBES } from './sound/recipes.js'
import { createEngine } from './sound/engine.js'
import { SAMPLE_URLS, fetchSample } from './sound/samples.js'
import { readFeedback, writeFeedback, browserStorage } from './feedbackChoice.js'

/** Buzz the phone for a sound. False when the device cannot, or the browser would not let it yet (it wants a tap on the page first). */
export function vibrateFor(nav, name) {
  const pattern = VIBES[name]
  if (!pattern || !nav || typeof nav.vibrate !== 'function') return false
  if (nav.userActivation && nav.userActivation.hasBeenActive === false) return false
  try { return !!nav.vibrate(pattern) } catch { return false }
}

/** Whether a vibration switch is worth showing: the browser has the feature and the device is a touch screen (computers say yes but cannot). */
export function canVibrate(win, nav) {
  try { return !!nav && typeof nav.vibrate === 'function' && !!win?.matchMedia?.('(pointer: coarse)').matches } catch { return false }
}

const DEFAULTS = Object.freeze({ sound: true, haptics: true })

/** The pieces are handed in so they can be replaced in tests: where choices are kept, the sound player and the phone. */
export function createFeedback({ getStorage, engine, getNavigator }) {
  let state = null
  const listeners = new Set()
  const get = () => (state ??= Object.freeze(readFeedback(getStorage())))
  return {
    get,
    set(which, on) {
      const cur = get()
      if (!(which in DEFAULTS) || cur[which] === !!on) return cur
      state = Object.freeze({ ...cur, [which]: !!on })
      writeFeedback(getStorage(), which, !!on)
      listeners.forEach(fn => fn())
      return state
    },
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },
    play(name) {
      const s = get()
      let played = false
      if (s.sound) played = engine.play(name)
      if (s.haptics) vibrateFor(getNavigator(), name)
      return played
    },
    /** Only the buzz, for when a student switches vibration on and should feel what it is like. */
    buzz(name) { if (get().haptics) vibrateFor(getNavigator(), name) },
    unlock() { if (get().sound) engine.unlock() },
  }
}

const inBrowser = typeof window !== 'undefined'
const feedback = createFeedback({
  getStorage: browserStorage,
  engine: createEngine({
    getContextClass: () => (inBrowser ? window.AudioContext || window.webkitAudioContext || null : null),
    samples: SAMPLE_URLS,
    loadFile: url => fetchSample(url),
  }),
  getNavigator: () => (typeof navigator === 'undefined' ? null : navigator),
})

export const sfx = name => feedback.play(name)
export const buzz = name => feedback.buzz(name)
export const getFeedback = feedback.get
export const setFeedback = feedback.set
export const subscribeFeedback = feedback.subscribe
export const serverFeedback = () => DEFAULTS

let installs = 0
let uninstall = null

const TEXT_INPUTS = /^(text|search|email|password|url|tel|number|)$/i

/** A key press that is only typing into a text box (an essay, an answer) is no reason to wake the sound maker: a phone would keep its speaker on for the whole essay. Enter still counts, because it answers. */
export function isTyping(e) {
  const t = e && e.target
  if (!t || e.type !== 'keydown' || e.key === 'Enter') return false
  if (t.isContentEditable) return true
  const tag = String(t.tagName || '').toUpperCase()
  return tag === 'TEXTAREA' || (tag === 'INPUT' && TEXT_INPUTS.test(String(t.type || '')))
}

/**
 * Wake the sound maker on the first tap or key press (and again after it has gone to sleep). Browsers keep sound quiet until the person
 * has touched the page, and iPhones until a tap wakes it. Several screens can ask: it is installed once, and removed when the last leaves.
 * Returns the function that takes it away.
 */
export function installUnlock(win = inBrowser ? window : null) {
  if (!win || typeof win.addEventListener !== 'function') return () => {}
  if (installs++ === 0) {
    const wake = e => { if (!isTyping(e)) feedback.unlock() }
    const events = ['pointerup', 'touchend', 'click', 'keydown']
    events.forEach(e => win.addEventListener(e, wake, { capture: true, passive: true }))
    uninstall = () => events.forEach(e => win.removeEventListener(e, wake, { capture: true }))
  }
  let done = false
  return () => {
    if (done) return
    done = true
    if (--installs === 0 && uninstall) { uninstall(); uninstall = null }
  }
}
