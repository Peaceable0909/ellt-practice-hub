// Putting the app on a home screen (src/lib/install.js): which devices are offered the button, what the browser's announcement does,
// how "Not now" is remembered for two weeks, and that the screens only show a card where it can work. The browser, the storage and
// the clock are pretend ones, so every rule here is exact.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  INSTALL_KEY, SNOOZE_DAYS, platformOf, isStandalone, isSnoozed, writeSnooze, describe, NOTHING, createInstall,
} from '../src/lib/install.js'
import { STORAGE_ITEMS, WHATS_NEW } from '../src/lib/trustData.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const DAY = 86400000

const UA = {
  android: 'Mozilla/5.0 (Linux; Android 14; SM-A546B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36',
  iphone: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipad: 'Mozilla/5.0 (iPad; CPU OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1',
  ipadDesktop: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
}

// ── a pretend window, storage and the browser's "this can be installed" announcement ─────────────────────────────────
function pretendWindow({ ua = UA.android, standalone = false, iosStandalone = false, maxTouchPoints = 5 } = {}) {
  const listeners = {}
  const media = { listeners: [] }
  return {
    navigator: { userAgent: ua, maxTouchPoints, standalone: iosStandalone ? true : undefined },
    matchMedia: query => ({
      matches: standalone && query === '(display-mode: standalone)',
      addEventListener: (type, fn) => { if (query === '(display-mode: standalone)') media.listeners.push(fn) },
    }),
    addEventListener: (type, fn) => { (listeners[type] ||= []).push(fn) },
    fire(type, event = {}) { (listeners[type] || []).forEach(fn => fn(event)) },
    count: type => (listeners[type] || []).length,
    media,
  }
}
function storage(start = {}) {
  const data = { ...start }
  return { data, getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, removeItem: k => { delete data[k] } }
}
function announcement({ outcome = 'accepted', promptFails = false } = {}) {
  const e = {
    prevented: false, prompted: 0,
    preventDefault() { this.prevented = true },
    async prompt() { this.prompted += 1; if (promptFails) throw new Error('not allowed') },
    userChoice: Promise.resolve({ outcome }),
  }
  return e
}
function setup({ ua, standalone, iosStandalone, maxTouchPoints, store = storage(), at = 1_000_000_000_000 } = {}) {
  const win = pretendWindow({ ua, standalone, iosStandalone, maxTouchPoints })
  const clock = { now: at }
  const install = createInstall({ getWindow: () => win, getStorage: () => store, now: () => clock.now })
  install.start()
  return { win, store, clock, install }
}

// ── which device is which ────────────────────────────────────────────────────────────────────────────────────────────
test('iPhones and iPads are told apart from Androids and computers, including an iPad that asks for desktop sites', () => {
  assert.equal(platformOf({ userAgent: UA.iphone }), 'ios')
  assert.equal(platformOf({ userAgent: UA.ipad }), 'ios')
  assert.equal(platformOf({ userAgent: UA.ipadDesktop, maxTouchPoints: 5 }), 'ios', 'an iPad that says it is a Mac has a touch screen')
  assert.equal(platformOf({ userAgent: UA.mac, maxTouchPoints: 0 }), 'other', 'a real Mac has none')
  assert.equal(platformOf({ userAgent: UA.android }), 'android')
  assert.equal(platformOf({ userAgent: UA.windows }), 'other')
  assert.equal(platformOf(undefined), 'other')
  assert.equal(platformOf({}), 'other')
})

test('the installed app knows it is the app: its own window on Android and computers, the home screen on an iPhone', () => {
  assert.equal(isStandalone(pretendWindow({ standalone: true }), { }), true)
  assert.equal(isStandalone(pretendWindow(), { standalone: true }), true)
  assert.equal(isStandalone(pretendWindow(), {}), false)
  assert.equal(isStandalone(null, null), false)
  assert.equal(isStandalone({ matchMedia: () => { throw new Error('old browser') } }, {}), false)
  assert.equal(isStandalone({}, {}), false)
})

// ── "Not now" for two weeks ──────────────────────────────────────────────────────────────────────────────────────────
test('"Not now" holds for two weeks and not a day more, and unreadable or silly values never hide the card for good', () => {
  assert.equal(SNOOZE_DAYS, 14)
  const t = 1_000_000_000_000
  const at = ms => storage({ [INSTALL_KEY]: String(ms) })
  assert.equal(isSnoozed(at(t), t + 1000), true)
  assert.equal(isSnoozed(at(t), t + 13 * DAY + 23 * 3600000), true)
  assert.equal(isSnoozed(at(t), t + 14 * DAY), false, 'exactly two weeks later it asks again')
  assert.equal(isSnoozed(at(t), t + 400 * DAY), false)
  assert.equal(isSnoozed(at(t + DAY), t), false, 'a clock that went backwards does not hide it for ever')
  for (const junk of ['', 'abc', '0', '-5', 'NaN', 'Infinity']) assert.equal(isSnoozed(storage({ [INSTALL_KEY]: junk }), t), false, `"${junk}"`)
  assert.equal(isSnoozed(storage(), t), false)
  assert.equal(isSnoozed(null, t), false)
  assert.equal(isSnoozed({ getItem() { throw new Error('blocked') } }, t), false)
})

test('the choice is written only when the device will keep it, and says so when it will not', () => {
  const s = storage()
  assert.equal(writeSnooze(s, 123456), true)
  assert.equal(s.data[INSTALL_KEY], '123456')
  assert.equal(writeSnooze(null, 1), false)
  assert.equal(writeSnooze({ setItem() { throw new Error('quota') } }, 1), false)
})

// ── what the screens are told ────────────────────────────────────────────────────────────────────────────────────────
test('a button is offered only where it can do something', () => {
  const d = (platform, extra = {}) => describe({ platform, installed: false, canPrompt: false, snoozed: false, ...extra })
  assert.equal(d('android').show, false, 'no announcement from the browser: nothing to press')
  assert.equal(d('other').show, false)
  assert.equal(d('android', { canPrompt: true }).show, true)
  assert.equal(d('other', { canPrompt: true }).show, true, 'Chrome and Edge on a computer')
  assert.equal(d('ios').show, true, 'an iPhone never announces anything: the steps are shown instead')
  assert.equal(d('ios', { installed: true }).show, false, 'already on the home screen')
  assert.equal(d('android', { canPrompt: true, installed: true }).show, false)
  const later = d('android', { canPrompt: true, snoozed: true })
  assert.equal(later.available, true, 'the menu row stays while the card rests')
  assert.equal(later.show, false)
  assert.equal(NOTHING.show, false)
  assert.equal(NOTHING.available, false)
  assert.ok(Object.isFrozen(NOTHING) && Object.isFrozen(d('ios')))
})

// ── the whole flow ───────────────────────────────────────────────────────────────────────────────────────────────────
test('the browser says "installable": we keep the announcement, hold back the browser\'s own bar, and offer our button', () => {
  const t = setup()
  assert.equal(t.install.get().show, false, 'nothing yet')
  const e = announcement()
  t.win.fire('beforeinstallprompt', e)
  assert.equal(e.prevented, true, 'the browser\'s own bar is held back so the question comes in the app\'s words, at a quiet moment')
  assert.equal(t.install.get().canPrompt, true)
  assert.equal(t.install.get().show, true)
  assert.equal(e.prompted, 0, 'nothing is asked until the student taps')
})

test('tapping install asks the browser once; an accepted install hides every card and row', async () => {
  const t = setup()
  const e = announcement({ outcome: 'accepted' })
  t.win.fire('beforeinstallprompt', e)
  assert.equal(await t.install.prompt(), 'accepted')
  assert.equal(e.prompted, 1)
  const s = t.install.get()
  assert.equal(s.installed, true)
  assert.equal(s.show, false)
  assert.equal(s.available, false)
  assert.equal(t.store.data[INSTALL_KEY], undefined, 'nothing is remembered about someone who said yes')
  assert.equal(await t.install.prompt(), 'unavailable', 'a browser lets its announcement be used once')
  assert.equal(e.prompted, 1)
})

test('dismissing the browser\'s question counts as "Not now": nothing for two weeks, then it may ask again', async () => {
  const t = setup()
  t.win.fire('beforeinstallprompt', announcement({ outcome: 'dismissed' }))
  assert.equal(await t.install.prompt(), 'dismissed')
  assert.equal(t.install.get().show, false)
  assert.equal(t.store.data[INSTALL_KEY], String(t.clock.now))

  // another visit, a few days later: the browser announces again, and our card keeps quiet
  t.clock.now += 5 * DAY
  const later = createInstall({ getWindow: () => t.win, getStorage: () => t.store, now: () => t.clock.now })
  later.start()
  t.win.fire('beforeinstallprompt', announcement())
  assert.equal(later.get().canPrompt, true)
  assert.equal(later.get().show, false, 'still resting')
  // two weeks on
  t.clock.now += 10 * DAY
  const after = createInstall({ getWindow: () => t.win, getStorage: () => t.store, now: () => t.clock.now })
  after.start()
  t.win.fire('beforeinstallprompt', announcement())
  assert.equal(after.get().show, true)
})

test('"Not now" and "Got it" rest the card for two weeks; the account menu row stays', () => {
  const t = setup()
  t.win.fire('beforeinstallprompt', announcement())
  t.install.snooze()
  assert.equal(t.install.get().show, false)
  assert.equal(t.install.get().available, true)
  assert.equal(t.store.data[INSTALL_KEY], String(t.clock.now))
})

test('on an iPhone there is no announcement: the steps are shown, "Got it" rests them, and prompt() says to show the steps', async () => {
  const t = setup({ ua: UA.iphone })
  assert.equal(t.install.get().show, true)
  assert.equal(t.install.get().platform, 'ios')
  assert.equal(await t.install.prompt(), 'ios')
  t.install.snooze()
  assert.equal(t.install.get().show, false)
  assert.equal(t.install.get().available, true)
})

test('an app that is already installed is never offered itself: the app window, the iPhone home screen, and "installed" while the page is open', async () => {
  for (const options of [{ standalone: true }, { ua: UA.iphone, iosStandalone: true }]) {
    const t = setup(options)
    t.win.fire('beforeinstallprompt', announcement())
    assert.equal(t.install.get().installed, true)
    assert.equal(t.install.get().show, false)
    assert.equal(t.install.get().available, false)
  }
  const t = setup()
  t.win.fire('beforeinstallprompt', announcement())
  t.win.fire('appinstalled')
  assert.equal(t.install.get().installed, true, 'installed from the browser\'s own menu: the card goes away at once')
  assert.equal(t.install.get().show, false)
  assert.equal(t.install.get().canPrompt, false)
})

test('a computer or phone that offers nothing gets nothing: no announcement, no card', () => {
  for (const [ua, maxTouchPoints] of [[UA.android, 5], [UA.windows, 0], [UA.mac, 0]]) {
    const t = setup({ ua, maxTouchPoints })
    assert.equal(t.install.get().show, false)
    assert.equal(t.install.get().available, false)
  }
})

test('a browser that refuses the question does not break anything', async () => {
  const t = setup()
  t.win.fire('beforeinstallprompt', announcement({ promptFails: true }))
  assert.equal(await t.install.prompt(), 'unavailable')
  assert.equal(t.install.get().show, false)
})

test('when the device will not keep the choice, "Not now" still holds until the page is closed', () => {
  for (const getStorage of [() => null, () => ({ getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } })]) {
    const win = pretendWindow()
    const install = createInstall({ getWindow: () => win, getStorage, now: () => 5 })
    install.start()
    win.fire('beforeinstallprompt', announcement())
    assert.equal(install.get().show, true)
    assert.doesNotThrow(() => install.snooze())
    assert.equal(install.get().show, false)
  }
})

test('the screens hear about a change once, and only when something really changed', () => {
  const t = setup()
  let heard = 0
  const stop = t.install.subscribe(() => { heard += 1 })
  const before = t.install.get()
  assert.equal(t.install.get(), before, 'the same snapshot until something changes (a screen draws again only when it must)')
  t.win.fire('beforeinstallprompt', announcement())
  assert.equal(heard, 1)
  t.win.fire('beforeinstallprompt', announcement())
  assert.equal(heard, 1, 'a second announcement changes nothing the screens can see')
  t.install.snooze()
  assert.equal(heard, 2)
  stop()
  t.win.fire('appinstalled')
  assert.equal(heard, 2, 'a screen that has gone is not told')
})

test('start() can be called more than once and listens once; with no window it does nothing', () => {
  const win = pretendWindow()
  const install = createInstall({ getWindow: () => win, getStorage: () => storage() })
  install.start(); install.start(); install.start()
  assert.equal(win.count('beforeinstallprompt'), 1)
  assert.equal(win.count('appinstalled'), 1)
  const none = createInstall({ getWindow: () => null, getStorage: () => null })
  assert.doesNotThrow(() => none.start())
  assert.equal(none.get().show, false)
})

// ── the screens and the rest of the app ──────────────────────────────────────────────────────────────────────────────
test('the saved choice is listed on the Cookies page, and What\'s new tells about the app', () => {
  const item = STORAGE_ITEMS.find(i => i.key === INSTALL_KEY)
  assert.ok(item, 'the "Not now" choice must be listed on the Cookies and storage page')
  assert.equal(item.file, 'src/lib/install.js')
  assert.ok(item.what.includes('two weeks') && /Not now/.test(item.what))
  const entry = WHATS_NEW.find(w => /ELLTPulse is now an app/.test(w.title))
  assert.ok(entry, 'What\'s new has no entry about the app')
  assert.equal(entry.date, '2026-12-24')
  assert.ok(/Install app/.test(entry.title) && /Add to Home Screen/.test(entry.title))
  assert.ok(read('src/components/trust/Cookies.jsx').includes('Copies of the app\'s own pages and files'), 'the Cookies page explains the saved copies')
  assert.ok(read('src/components/game/Privacy.jsx').includes('copies of its own pages'), 'the privacy page mentions the saved copies')
})

test('the card is on Today after the first thing done, the row is in the account menu, and the Help answer is true to both', () => {
  const today = read('src/components/Today.jsx')
  assert.match(today, /<InstallCard engaged=\{results\.length > 0 \|\| learnRows\.length > 0\} \/>/)
  const nav = read('src/components/Nav.jsx')
  assert.match(nav, /<InstallRow onDone=\{\(\) => setDropdownOpen\(false\)\} \/>/)
  assert.ok(nav.indexOf('<InstallRow') < nav.indexOf('<FeedbackSwitches'), 'the row sits above the sound switches')
  const help = read('src/components/trust/Help.jsx')
  assert.ok(/Can I put it on my phone like an app\?/.test(help))
  assert.ok(help.includes('"Install app"') && help.includes('"Add to Home Screen"'), 'the Help answer uses the words on the screens')
  const card = read('src/components/InstallCard.jsx')
  assert.ok(card.includes('Install app') && card.includes('Add to Home Screen') && card.includes('Not now') && card.includes('Got it'))
  assert.ok(!/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u.test(card), 'no emoji')
})
