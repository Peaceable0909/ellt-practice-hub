// Putting ELLTPulse on a home screen: installing the web app. The card on Today, the "Install app" row in the account menu and the
// Help answer all read from here (src/components/InstallCard.jsx, docs/APP.md).
//
// Chrome, Edge, Samsung Internet and most Android browsers announce that the site can be installed ("beforeinstallprompt") and let
// the page choose the moment. We keep that announcement and show our own button, so the question is asked in the app's words, once,
// and not as a bar that appears while a student is in the middle of a lesson. An iPhone or iPad never announces anything: there the
// only way is Safari's Share menu, so we show the steps instead of a button.
//
// "Not now" is remembered for two weeks on the device (STORAGE_ITEMS in src/lib/trustData.js lists the item). Everything that touches
// the browser is handed in, so the rules can be tested without one (tests/install.test.mjs).

export const INSTALL_KEY = 'ellt-install-snoozed'
export const SNOOZE_DAYS = 14

const DAY = 86400000

/** 'ios', 'android' or 'other', from how the browser describes itself. */
export function platformOf(nav) {
  const ua = String(nav?.userAgent || '')
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios'
  // An iPad that asks for desktop sites says it is a Mac, but only the iPad has a touch screen
  if (/Macintosh/.test(ua) && Number(nav?.maxTouchPoints) > 1) return 'ios'
  if (/Android/.test(ua)) return 'android'
  return 'other'
}

/** True when the page is running as an installed app: its own window, with no browser bar. */
export function isStandalone(win, nav) {
  try {
    if (nav?.standalone === true) return true // iPhone and iPad, from the home screen
    return ['standalone', 'fullscreen', 'minimal-ui'].some(mode => !!win?.matchMedia?.(`(display-mode: ${mode})`)?.matches)
  } catch { return false }
}

/** Whether "Not now" was chosen less than SNOOZE_DAYS ago. Storage that cannot be read counts as "no". */
export function isSnoozed(storage, now) {
  try {
    const at = Number(storage?.getItem(INSTALL_KEY))
    return Number.isFinite(at) && at > 0 && now - at >= 0 && now - at < SNOOZE_DAYS * DAY
  } catch { return false }
}

/** Remember "Not now". Returns false when the device would not keep it (the choice then lasts until the page closes). */
export function writeSnooze(storage, now) {
  try {
    if (!storage) return false
    storage.setItem(INSTALL_KEY, String(now))
    return true
  } catch { return false }
}

/** What the screens need to know, worked out from the plain facts. */
export function describe({ platform, installed, canPrompt, snoozed }) {
  // A button is only worth showing where it can do something: the browser handed us the prompt, or it is an iPhone (steps instead)
  const available = !installed && (canPrompt || platform === 'ios')
  return Object.freeze({ platform, installed, canPrompt, snoozed, available, show: available && !snoozed })
}

/** The state before anything is known (the server, tests, a page that has not started): nothing is offered. */
export const NOTHING = describe({ platform: 'other', installed: false, canPrompt: false, snoozed: false })

/**
 * The pieces are handed in: the window (or null), where choices are kept, and the clock.
 * start() begins listening and must run early (src/main.jsx), because the browser announces "installable" only once.
 */
export function createInstall({ getWindow, getStorage, now = () => Date.now() }) {
  let deferred = null // the browser's announcement, kept until the student taps the button
  let installedNow = false // installed from this very page: the page itself is still in a browser tab
  let snoozedHere = false // "Not now" in this visit, in case the device would not keep it
  let state = null
  let started = false
  const listeners = new Set()

  const read = () => {
    const win = getWindow()
    return describe({
      platform: platformOf(win?.navigator),
      installed: installedNow || isStandalone(win, win?.navigator),
      canPrompt: !!deferred,
      snoozed: snoozedHere || isSnoozed(getStorage(), now()),
    })
  }
  // Tell the screens only when something really changed, so each one draws again only when it has to
  const update = () => {
    const next = read()
    const same = state && Object.keys(next).every(k => next[k] === state[k])
    if (same) return
    state = next
    listeners.forEach(fn => fn())
  }
  const get = () => (state ??= read())

  function snooze() {
    snoozedHere = true
    writeSnooze(getStorage(), now())
    update()
  }

  return {
    get,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn) },

    /** Listen for the browser's announcements. Safe to call more than once. */
    start() {
      const win = getWindow()
      if (started || !win || typeof win.addEventListener !== 'function') return
      started = true
      win.addEventListener('beforeinstallprompt', event => {
        event.preventDefault() // keeps the browser's own bar away: our button asks instead
        deferred = event
        update()
      })
      win.addEventListener('appinstalled', () => { deferred = null; installedNow = true; update() })
      try { win.matchMedia?.('(display-mode: standalone)')?.addEventListener?.('change', update) } catch { /* an old browser */ }
    },

    /**
     * Ask the browser to install. Resolves with 'accepted', 'dismissed', 'ios' (no button exists: show the steps) or 'unavailable'.
     * A browser lets its announcement be used once, so the button goes away after a tap.
     */
    async prompt() {
      const event = deferred
      if (!event) return get().platform === 'ios' ? 'ios' : 'unavailable'
      deferred = null
      update()
      try {
        await event.prompt()
        const choice = await event.userChoice
        if (choice?.outcome === 'accepted') { installedNow = true; update(); return 'accepted' }
        snooze()
        return 'dismissed'
      } catch { return 'unavailable' }
    },

    /** "Not now": do not ask again for two weeks. */
    snooze,
  }
}

const inBrowser = typeof window !== 'undefined'
const browserStorage = () => { try { return window.localStorage || null } catch { return null } }

/** The one shared by the whole app. */
export const install = createInstall({ getWindow: () => (inBrowser ? window : null), getStorage: browserStorage })

/** Start listening. Called once, as the page starts (src/main.jsx). */
export const watchInstall = () => install.start()
