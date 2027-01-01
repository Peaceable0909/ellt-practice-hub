// The Adsterra banner on the home page: the rules, the visitor's choice, the words on the pages, the security headers and the real build.
//
// The rule the code keeps (src/lib/adsterra.js, docs/ADSTERRA.md): nothing from Adsterra is in the site until the owner sets the build
// variable VITE_ADSTERRA_BANNER to a good banner address, and even then nothing loads until a visitor who can be asked taps "Allow ads"
// on the home page. Only the home page's security policy gains Adsterra's one host, and every other address keeps the full policy.
// These tests draw each page with the banner off, with Google ads on (which wins) and with the banner on, and they build the real site
// with a made-up address. None of the values here belong to any real account: the host and the key are invented.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'vite'
import {
  ADS_TXT_LINE, AD_NETWORKS, CONSENT_CHANGED_EVENT, CONSENT_KEY, CONSENT_VERSION, readChoice, saveChoice,
} from '../src/lib/adsense.js'
import {
  ADSTERRA_LIVE, ADSTERRA_NETWORK, ADSTERRA_PAGE, ANY_ADS_LIVE, BANNER_SCRIPT_MARK, BANNER_SIZES, BANNER_WAIT_MS, DEFAULT_SIZE,
  adsterraAllowedOn, adsterraFrom, atOptions, bannerScriptLoaded, isAdHost, loadBanner, loadedAtHome, parseBanner, privacySignal, slotPlan,
} from '../src/lib/adsterra.js'
import { BASE_HEADERS, CLOUDFLARE_BEACON_HOST, buildCsp } from '../src/lib/securityHeaders.js'
import { headersFile } from '../scripts/headers.mjs'
import { PUBLIC_PATHS } from '../src/lib/seo.js'
import { STORAGE_ITEMS } from '../src/lib/trustData.js'
import { renderPage, visibleText } from './helpers/render.mjs'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = p => readFileSync(join(root, p), 'utf8')

// Invented on purpose: ".test" can never be a real host, and the key is a counting sequence.
const HOST = 'ads.example.test'
const KEY = '0123456789abcdef0123456789abcdef'
const SAMPLE = `//${HOST}/${KEY}/invoke.js`

const OFF = {}
const GOOGLE_WINS = { VITE_ADSENSE_LIVE: 'true', VITE_ADSTERRA_BANNER: SAMPLE }
const ON = { VITE_ADSTERRA_BANNER: SAMPLE }
const PAGES = {
  privacy: 'src/components/game/Privacy.jsx',
  cookies: 'src/components/trust/Cookies.jsx',
  terms: 'src/components/trust/Terms.jsx',
  help: 'src/components/trust/Help.jsx',
  footer: 'src/components/SiteFooter.jsx',
  choice: 'src/components/AdChoice.jsx',
  banner: 'src/components/AdBanner.jsx',
  landing: 'src/components/Landing.jsx',
}
const html = (file, { env = OFF, route = '/', props, named } = {}) => renderPage(file, { env, route, props, named })
const text = async (file, options) => visibleText(await html(file, options))

// ── the address the owner gives, and what it is allowed to be ────────────────────────────────────────────────────

test('a host name is lower-case labels joined by dots with a letter at the end: nothing that could carry a port, a path, a login or a second rule', () => {
  for (const good of [HOST, 'a-b.example.com', 'x1.y2.z3.org', 'xn--abc.example', 'a.bc', 'static.ads.example.test']) assert.equal(isAdHost(good), true, good)
  const bad = [
    '', 'localhost', '127.0.0.1', '1.2.3.4', 'a.b', `${HOST}.`, `-${HOST}`, 'ads-.example.test', 'ads..example.test', 'Ads.Example.Test',
    `${HOST}:8080`, `${HOST}/path`, `user@${HOST}`, `${HOST};script-src *`, `${HOST} `, ' ads.example.test', '*.example.test', 'ads example.test',
    `${HOST}\nframe-src *`, 'ads.example.test?x=1', 'ads.example.test#x', `${'a'.repeat(64)}.example.test`, `${'a.'.repeat(130)}test`,
    null, undefined, 42, {}, [], true,
  ]
  for (const b of bad) assert.equal(isAdHost(b), false, JSON.stringify(b))
})

test('parseBanner accepts only the address Adsterra gives for a banner, and says it back in one fixed form', () => {
  const banner = parseBanner(SAMPLE)
  assert.deepEqual({ ...banner }, { key: KEY, host: HOST, width: 300, height: 250, src: `https://${HOST}/${KEY}/invoke.js` })
  assert.ok(Object.isFrozen(banner), 'nothing can change a banner after it is read')
  assert.deepEqual({ ...parseBanner(`https://${HOST}/${KEY}/invoke.js`) }, { ...banner }, 'the same address written with https:')
  assert.deepEqual({ ...parseBanner(`  //${HOST.toUpperCase()}/${KEY.toUpperCase()}/invoke.js\n`) }, { ...banner }, 'spaces and capital letters are tidied')
  assert.equal(DEFAULT_SIZE, '300x250')
  for (const [w, h] of BANNER_SIZES) {
    const b = parseBanner(SAMPLE, `${w}x${h}`)
    assert.ok(b && b.width === w && b.height === h, `${w}x${h}`)
  }
  assert.ok(parseBanner(SAMPLE, ' 728X90 '), 'a size is tidied too')
  assert.equal(parseBanner(SAMPLE, '').width, 300, 'an empty size means the default')
  assert.equal(parseBanner(SAMPLE, undefined).height, 250)
  assert.deepEqual(BANNER_SIZES.map(s => s.join('x')).sort(), ['160x300', '160x600', '300x250', '320x50', '468x60', '728x90'], 'the sizes Adsterra offers, and no others')

  const bad = [
    `http://${HOST}/${KEY}/invoke.js`, `${HOST}/${KEY}/invoke.js`, `///${KEY}/invoke.js`, `//${HOST}:8080/${KEY}/invoke.js`, `//user@${HOST}/${KEY}/invoke.js`,
    `//${HOST}/${KEY}/invoke.js?x=1`, `//${HOST}/${KEY}/invoke.js#x`, `//${HOST}/${KEY}/invoke.js/more`, `//${HOST}/${KEY}/invoke.js `.replace(' ', ' x'),
    `//${HOST}/${KEY.slice(1)}/invoke.js`, `//${HOST}/${KEY}0/invoke.js`, `//${HOST}/${KEY.replace('a', 'g')}/invoke.js`, `//${HOST}/${KEY}/other.js`,
    `//${HOST}/extra/${KEY}/invoke.js`, `//localhost/${KEY}/invoke.js`, `//127.0.0.1/${KEY}/invoke.js`, `//${HOST}.evil.test;x/${KEY}/invoke.js`,
    `<script src="//${HOST}/${KEY}/invoke.js"></script>`, `javascript:alert(1)`, `data:text/javascript,alert(1)`, `//${HOST}/${KEY}/invoke.js\n//${HOST}/${KEY}/invoke.js`,
    '', '   ', null, undefined, 42, {},
  ]
  for (const b of bad) assert.equal(parseBanner(b), null, JSON.stringify(b))
  for (const size of ['299x250', '300x251', '300', 'big', '0x0', '300x250x1', '1000x1000', '300 x 250', 'x', '-300x250', '300,250']) assert.equal(parseBanner(SAMPLE, size), null, `size ${size}`)
})

test('the settings Adsterra\'s script reads are exactly the ones its own code sets', () => {
  assert.deepEqual(atOptions(parseBanner(SAMPLE, '728x90')), { key: KEY, format: 'iframe', height: 90, width: 728, params: {} })
})

test('the banner is off unless a good address is given; Google wins when both are on; a bad address or size is said to be asked for and stays off', () => {
  assert.deepEqual(adsterraFrom({}), { asked: false, banner: null, live: false })
  assert.deepEqual(adsterraFrom(undefined, { adsenseLive: false }), { asked: false, banner: null, live: false })
  assert.deepEqual(adsterraFrom({ VITE_ADSTERRA_BANNER: '   ' }), { asked: false, banner: null, live: false }, 'a blank value is not a request')
  const on = adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE })
  assert.equal(on.live, true)
  assert.equal(on.asked, true)
  assert.equal(on.banner.host, HOST)
  assert.equal(adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE, VITE_ADSTERRA_SIZE: '320x50' }).banner.width, 320)
  // one ad company per page: Google wins, whichever way it is said
  assert.equal(adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE, VITE_ADSENSE_LIVE: 'true' }).live, false)
  assert.equal(adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE, VITE_ADSENSE_LIVE: 'true' }).banner.host, HOST, 'the address is still read, so the build can say why it stays off')
  assert.equal(adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE }, { adsenseLive: true }).live, false)
  assert.equal(adsterraFrom({ VITE_ADSTERRA_BANNER: SAMPLE, VITE_ADSENSE_LIVE: 'yes' }).live, true, 'only the word true switches Google on, as before')
  // a typo never half-switches anything on
  for (const env of [
    { VITE_ADSTERRA_BANNER: `//${HOST}/short/invoke.js` }, { VITE_ADSTERRA_BANNER: `<script src="${SAMPLE}"></script>` },
    { VITE_ADSTERRA_BANNER: SAMPLE, VITE_ADSTERRA_SIZE: '333x333' }, { VITE_ADSTERRA_BANNER: `http://${HOST}/${KEY}/invoke.js` },
  ]) assert.deepEqual({ ...adsterraFrom(env), banner: null }, { asked: true, banner: null, live: false }, JSON.stringify(env))
  // and in this test process, where no build variables exist, everything is off
  assert.equal(ADSTERRA_LIVE, false)
  assert.equal(ANY_ADS_LIVE, false)
  assert.equal(ADSTERRA_NETWORK, 'adsterra')
  assert.equal(ADSTERRA_PAGE, '/')
})

// ── who can be asked, and who can be shown the banner ────────────────────────────────────────────────────────────

test('only the home page can carry the banner', () => {
  for (const ok of ['/', '', undefined, null, '/ ']) assert.equal(adsterraAllowedOn(ok === '/ ' ? '/' : ok), true, String(ok))
  for (const no of ['/library', '/library/an-article', '/play', '/today', '/learn', '/privacy', '/cookies', '/terms', '/help', '/admin', '/about', '/english-grammar-practice', '/app', '/daily5']) {
    assert.equal(adsterraAllowedOn(no), false, no)
  }
})

test('"Global Privacy Control" is the visitor\'s own no, and only a real true counts', () => {
  assert.equal(privacySignal({ globalPrivacyControl: true }), true)
  for (const nav of [{ globalPrivacyControl: false }, {}, null, undefined, { globalPrivacyControl: 'true' }, { globalPrivacyControl: 1 }]) assert.equal(privacySignal(nav), false, JSON.stringify(nav))
})

test('the document must have been opened at the home page, because the home page\'s policy is the one that document was sent with', () => {
  const at = name => ({ performance: { getEntriesByType: type => (type === 'navigation' ? [{ name }] : []) } })
  assert.equal(loadedAtHome(at('https://elltpulse.com/')), true)
  assert.equal(loadedAtHome(at('https://elltpulse.com/?play=1')), true, 'a query does not change the page')
  assert.equal(loadedAtHome(at('https://elltpulse.com/#daily')), true)
  for (const name of ['https://elltpulse.com/today', 'https://elltpulse.com/library', 'https://elltpulse.com/play', 'https://elltpulse.com/privacy']) assert.equal(loadedAtHome(at(name)), false, name)
  assert.equal(loadedAtHome({ performance: { getEntriesByType: () => [] } }), false, 'no record of how the page was opened: not the home page')
  assert.equal(loadedAtHome({ performance: {} }), false)
  assert.equal(loadedAtHome({}), false)
  assert.equal(loadedAtHome(null), false)
  assert.equal(loadedAtHome({ performance: { getEntriesByType: () => { throw new Error('blocked') } } }), false)
  assert.equal(loadedAtHome(at('not an address')), false)
})

test('the place for the banner is off, asks, or shows: every reason to stay off beats a yes', () => {
  const base = { live: true, choice: null, pathname: '/', loadedHome: true, inApp: false, signedIn: false, optedOut: false, roomFor: true }
  assert.equal(slotPlan(base), 'ask')
  assert.equal(slotPlan({ ...base, choice: 'yes' }), 'show')
  assert.equal(slotPlan({ ...base, choice: 'no' }), 'off')
  assert.equal(slotPlan({ ...base, choice: 'maybe' }), 'ask', 'an answer that is not yes or no is no answer')
  assert.equal(slotPlan(), 'off')
  assert.equal(slotPlan({}), 'off')
  const reasons = { live: false, pathname: '/library', loadedHome: false, inApp: true, signedIn: true, optedOut: true, roomFor: false }
  for (const [gate, value] of Object.entries(reasons)) {
    for (const choice of [null, 'yes', 'no']) assert.equal(slotPlan({ ...base, choice, [gate]: value }), 'off', `${gate} with choice ${choice}`)
  }
  for (const pathname of ['/today', '/play', '/privacy', '/library/x', '/about']) assert.equal(slotPlan({ ...base, choice: 'yes', pathname }), 'off', pathname)
})

// ── the visitor's choice is about one company at a time ──────────────────────────────────────────────────────────

function memory() {
  const kept = new Map()
  return { getItem: k => (kept.has(k) ? kept.get(k) : null), setItem: (k, v) => kept.set(k, String(v)), raw: () => kept.get(CONSENT_KEY) }
}
const DAY = new Date('2026-12-19T23:59:00Z')

test('a yes about Google is never a yes about Adsterra, and the record for Google is exactly what it always was', () => {
  assert.deepEqual([...AD_NETWORKS], ['adsense', 'adsterra'])
  assert.ok(Object.isFrozen(AD_NETWORKS))
  assert.equal(CONSENT_CHANGED_EVENT, 'ellt:consent-changed')

  const google = memory()
  assert.equal(saveChoice(google, 'yes', DAY), 'yes')
  assert.deepEqual(JSON.parse(google.raw()), { ads: 'yes', at: '2026-12-19', v: CONSENT_VERSION }, 'no company name in the record for Google')
  assert.equal(readChoice(google), 'yes')
  assert.equal(readChoice(google, 'adsense'), 'yes')
  assert.equal(readChoice(google, 'adsterra'), null, 'the question about Adsterra is still open')

  const adsterra = memory()
  assert.equal(saveChoice(adsterra, 'yes', DAY, 'adsterra'), 'yes')
  assert.deepEqual(JSON.parse(adsterra.raw()), { ads: 'yes', at: '2026-12-19', v: CONSENT_VERSION, n: 'adsterra' })
  assert.equal(readChoice(adsterra, 'adsterra'), 'yes')
  assert.equal(readChoice(adsterra), null, 'when Google ads come, the first box asks afresh')
  assert.equal(readChoice(adsterra, 'adsense'), null)
  assert.equal(saveChoice(adsterra, 'no', DAY, 'adsterra'), 'no')
  assert.equal(readChoice(adsterra, 'adsterra'), 'no')

  // one record: the company asked most recently is the one the answer is about
  saveChoice(google, 'no', DAY, 'adsterra')
  assert.equal(readChoice(google), null)
  assert.equal(readChoice(google, 'adsterra'), 'no')
})

test('odd input is a no, an unknown company is never read back as any company, and a record that cannot be read is no answer', () => {
  const store = memory()
  for (const odd of ['YES', 'true', 1, null, undefined, {}, '']) assert.equal(saveChoice(store, odd, DAY, 'adsterra'), 'no', JSON.stringify(odd))
  assert.equal(saveChoice(store, 'yes', DAY, 'acme'), 'yes')
  assert.equal(JSON.parse(store.raw()).n, 'unknown', 'a company the code does not know is written as unknown')
  for (const network of ['adsense', 'adsterra', 'acme', 'unknown', undefined]) assert.equal(readChoice(store, network), null, String(network))
  const record = extra => ({ getItem: () => JSON.stringify({ ads: 'yes', at: '2026-12-19', v: CONSENT_VERSION, ...extra }) })
  assert.equal(readChoice(record({ n: 'adsense' })), 'yes', 'a record that names Google is about Google')
  assert.equal(readChoice(record({ v: CONSENT_VERSION + 1 }), 'adsense'), null, 'the wording changed since: ask again')
  assert.equal(readChoice(record({ v: CONSENT_VERSION + 1, n: 'adsterra' }), 'adsterra'), null)
  assert.equal(readChoice(record({ ads: 'maybe', n: 'adsterra' }), 'adsterra'), null)
  assert.equal(readChoice({ getItem: () => 'not json' }, 'adsterra'), null)
  assert.equal(readChoice({ getItem: () => { throw new Error('blocked') } }, 'adsterra'), null)
  assert.equal(readChoice(null, 'adsterra'), null)
  // a browser that blocks storage simply does not remember
  assert.equal(saveChoice({ setItem: () => { throw new Error('blocked') } }, 'yes', DAY, 'adsterra'), 'yes')
})

// ── the loader: what it puts on the page, and what it does when things go wrong ───────────────────────────────────

/** A stand-in for the few parts of the browser that the loader uses. */
function fakeBrowser() {
  const log = { atOptionsWhenAdded: null, observers: [], tasks: [] }
  const win = {}
  const container = {
    children: [],
    appendChild(child) { log.atOptionsWhenAdded = win.atOptions ? JSON.parse(JSON.stringify(win.atOptions)) : null; this.children.push(child); return child },
    removeChild(child) { this.children = this.children.filter(c => c !== child) },
    get firstChild() { return this.children[0] ?? null },
    querySelector(selector) { assert.equal(selector, 'iframe'); return this.children.find(c => c.tag === 'iframe') ?? null },
  }
  const doc = {
    createElement(tag) { const attrs = {}; return { tag, attrs, setAttribute(k, v) { attrs[k] = v } } },
    querySelector(selector) { return selector === `script[${BANNER_SCRIPT_MARK}]` && container.children.some(c => c.tag === 'script') ? {} : null },
  }
  const observer = callback => {
    const o = { callback, target: null, options: null, disconnected: false, observe(target, options) { o.target = target; o.options = options }, disconnect() { o.disconnected = true } }
    log.observers.push(o)
    return o
  }
  const timers = {
    set: (fn, ms) => { log.tasks.push({ fn, ms, cleared: false }); return log.tasks.length - 1 },
    clear: id => { if (log.tasks[id]) log.tasks[id].cleared = true },
  }
  const events = []
  const handlers = { onLoad: () => events.push(['load']), onShown: () => events.push(['shown']), onFail: why => events.push(['fail', why]) }
  return { log, win, container, doc, observer, timers, events, handlers, options: { doc, win, observer, timers, ...handlers } }
}
const banner = parseBanner(SAMPLE)

test('the loader sets Adsterra\'s settings first, then adds Adsterra\'s own script, unchanged, straight into the box: no frame of ours around it', () => {
  const b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  assert.deepEqual(b.log.atOptionsWhenAdded, { key: KEY, format: 'iframe', height: 250, width: 300, params: {} }, 'atOptions is set before the script is on the page')
  assert.equal(b.container.children.length, 1)
  const script = b.container.children[0]
  assert.equal(script.tag, 'script')
  assert.equal(script.async, true)
  assert.equal(script.src, `https://${HOST}/${KEY}/invoke.js`)
  assert.equal(script.attrs['data-cfasync'], 'false', 'Cloudflare\'s Rocket Loader must leave it alone')
  assert.ok(BANNER_SCRIPT_MARK in script.attrs, 'the page can tell that Adsterra\'s code was put on it')
  assert.deepEqual(Object.keys(script.attrs).sort(), ['data-cfasync', BANNER_SCRIPT_MARK].sort())
  assert.equal(b.container.children.some(c => c.tag === 'iframe'), false)
  assert.deepEqual(b.log.observers[0].options, { childList: true, subtree: true })
  assert.equal(b.log.observers[0].target, b.container)
  assert.equal(b.log.tasks[0].ms, BANNER_WAIT_MS)
  assert.equal(BANNER_WAIT_MS, 8000)
  assert.equal(bannerScriptLoaded(b.doc), true)
})

test('the loader says when the script has run, when a banner has appeared, and gives the place back when it did not', () => {
  // the banner appears
  let b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  b.container.children[0].onload()
  assert.deepEqual(b.events, [['load']])
  b.container.appendChild({ tag: 'iframe' })
  b.log.observers[0].callback()
  assert.deepEqual(b.events, [['load'], ['shown']])
  assert.equal(b.log.observers[0].disconnected, true)
  assert.equal(b.log.tasks[0].cleared, true, 'the waiting is over')
  b.log.observers[0].callback()
  b.log.tasks[0].fn()
  assert.deepEqual(b.events, [['load'], ['shown']], 'it says so once')

  // something else is added but not a frame: nothing is shown yet
  b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  b.container.appendChild({ tag: 'div' })
  b.log.observers[0].callback()
  assert.deepEqual(b.events, [])

  // the script is blocked (an ad blocker, no connection)
  b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  b.container.children[0].onerror()
  assert.deepEqual(b.events, [['fail', 'blocked']])
  b.log.tasks[0].fn()
  b.log.observers[0].callback()
  assert.deepEqual(b.events, [['fail', 'blocked']], 'one answer only')

  // the script runs but nothing appears in time
  b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  b.container.children[0].onload()
  b.log.tasks[0].fn()
  assert.deepEqual(b.events, [['load'], ['fail', 'empty']])

  // a frame is there by the time the wait ends, even if nobody noticed it arrive
  b = fakeBrowser()
  loadBanner(b.container, banner, b.options)
  b.container.appendChild({ tag: 'iframe' })
  b.log.tasks[0].fn()
  assert.deepEqual(b.events, [['shown']])
})

test('stop takes everything out again and silences the loader', () => {
  const b = fakeBrowser()
  const stop = loadBanner(b.container, banner, b.options)
  b.container.appendChild({ tag: 'iframe' })
  const script = b.container.children[0]
  stop()
  assert.equal(b.container.children.length, 0, 'the script and whatever the script added are gone')
  assert.equal('atOptions' in b.win, false, 'the settings are gone')
  assert.equal(b.log.observers[0].disconnected, true)
  assert.equal(b.log.tasks[0].cleared, true)
  assert.equal(script.onload, null)
  assert.equal(script.onerror, null)
  b.log.observers[0].callback()
  b.log.tasks[0].fn()
  assert.deepEqual(b.events, [], 'nothing is said after stop')
  assert.equal(bannerScriptLoaded(b.doc), false)
})

// ── the code that draws it ─────────────────────────────────────────────────────────────────────────────────────

test('the banner component sends nothing anywhere itself and writes nothing into the page but the script the loader adds', () => {
  const banner_ = read(PAGES.banner)
  for (const pattern of [/\bfetch\(/, /XMLHttpRequest/, /sendBeacon/, /document\.cookie/, /document\.write/, /createElement\(\s*['"]iframe/, /innerHTML/, /dangerouslySetInnerHTML/, /\beval\(/, /new Function/, /\.src\s*=/]) {
    assert.ok(!pattern.test(banner_), `AdBanner.jsx must not contain ${pattern}`)
  }
  assert.equal([...banner_.matchAll(/loadBanner\(/g)].length, 1, 'one place starts the loader')
  assert.match(banner_, /if \(plan !== 'show' \|\| !box\.current\) return undefined/, 'and only when the visitor said yes')
  assert.match(banner_, /loadBanner\(box\.current, ADSTERRA_BANNER,/, 'with the banner the owner gave, nothing else')
  assert.match(banner_, /if \(ran\.current\) window\.location\.reload\(\)/, 'a page that ran Adsterra\'s code starts again when the banner goes away')
  assert.match(banner_, /rootMargin: '300px 0px'/, 'the script is asked for when its place is about to be seen')
  const lib = read('src/lib/adsterra.js')
  for (const pattern of [/\bfetch\(/, /XMLHttpRequest/, /sendBeacon/, /document\.cookie/, /document\.write/, /createElement\(\s*['"]iframe/, /innerHTML/, /\beval\(/, /new Function/]) {
    assert.ok(!pattern.test(lib), `adsterra.js must not contain ${pattern}`)
  }
  assert.equal([...lib.matchAll(/createElement\(/g)].length, 1, 'the only element the loader makes is Adsterra\'s script')
  assert.deepEqual([...lib.matchAll(/^import .* from '([^']+)'/gm)].map(m => m[1]).sort(), ['./adHost.js', './adsense.js'], 'no other code is pulled in')
})

test('the home page holds the banner in exactly one place, loaded on demand, and nobody else can reach it', () => {
  const landing = read(PAGES.landing)
  assert.match(landing, /const AdBanner = lazy\(\(\) => import\('\.\/AdBanner'\)\)/)
  assert.equal([...landing.matchAll(/<AdBanner\b/g)].length, 1)
  assert.match(landing, /\{ADSTERRA_LIVE && <Suspense fallback=\{null\}><AdBanner \/><\/Suspense>\}/)
  assert.ok(landing.indexOf('<AdBanner') > landing.indexOf('id="daily"') && landing.indexOf('<AdBanner') < landing.indexOf('id="library"'), 'between the Daily 5 and the Learning Library')
  const walk = (dir, out = []) => {
    for (const name of readdirSync(join(root, dir))) {
      const rel = `${dir}/${name}`
      if (statSync(join(root, rel)).isDirectory()) walk(rel, out)
      else if (/\.(jsx?|mjs)$/.test(name)) out.push(rel)
    }
    return out
  }
  const importers = walk('src').filter(f => /from '\.{1,2}\/(?:components\/)?AdBanner'|import\('\.\/AdBanner'\)/.test(read(f)))
  assert.deepEqual(importers, ['src/components/Landing.jsx'])
  assert.ok(!/AdBanner/.test(read('src/components/SiteFooter.jsx')), 'the footer never draws it')
})

test('the box that Cookie settings opens asks about the company that is on, saves the answer under that company, and tells the home page', () => {
  const choice = read(PAGES.choice)
  assert.match(choice, /const NETWORK = ADS_LIVE \? 'adsense' : ADSTERRA_NETWORK/)
  assert.match(choice, /readChoice\(deviceStorage\(\), NETWORK\)/)
  assert.match(choice, /saveChoice\(deviceStorage\(\), ads, new Date\(\), NETWORK\)/)
  assert.match(choice, /new CustomEvent\(CONSENT_CHANGED_EVENT, \{ detail: \{ network: NETWORK, choice: value \} \}\)/)
  assert.match(choice, /const visible = \(ADS_LIVE \|\| ADSTERRA_LIVE\) && \(reopened \|\| \(ADS_LIVE && choice === null && adsAllowedOn\(pathname\)\)\)/, 'for Adsterra the question is on the home page, so this box only opens when it is asked for')
  assert.match(choice, /bannerScriptLoaded\(\)/, 'taking a yes back reloads a page that ran Adsterra\'s code')
  assert.ok(!/loadBanner|ADSTERRA_BANNER/.test(choice), 'this box never loads the banner')
  // the wording for Google is what it always was
  assert.ok(choice.includes('ads from ${WHO} help pay for it'))
})

test('with Adsterra on, the box from Cookie settings stays closed until it is asked for, on every page', async () => {
  for (const route of ['/', '/library', '/library/an-article', '/privacy', '/today']) {
    assert.equal(await html(PAGES.choice, { env: ON, route }), '', `nothing is drawn at ${route}`)
    assert.equal(await html(PAGES.choice, { env: OFF, route }), '', `and nothing while the banner is off, at ${route}`)
  }
  // Google's own box still asks on a page that can carry its ads, as before, and says "Google" while it is the one on
  const google = await text(PAGES.choice, { env: GOOGLE_WINS, route: '/library' })
  assert.ok(google.includes('ads from Google help pay for it') && google.includes('no ad code from Google runs'))
  assert.ok(!/Adsterra/.test(google))
  assert.equal(await html(PAGES.choice, { env: GOOGLE_WINS, route: '/' }), '', 'and not on the home page')
})

test('the question and the banner\'s box: two equal buttons, a labelled box of the right size, and nothing that loads anything', async () => {
  const ask = await html(PAGES.banner, { env: ON, named: 'AskBox', props: { onChoose() {} } })
  const words = visibleText(ask)
  assert.ok(words.includes('Ads on ELLTPulse'))
  assert.ok(words.includes('one ad from Adsterra on this page helps pay for it'))
  assert.ok(words.includes('If you say no thanks, no ad code runs, and the site works the same'))
  const buttons = [...ask.matchAll(/<button\b([^>]*)>([^<]*)<\/button>/g)].map(m => ({ attrs: m[1], label: m[2] }))
  assert.deepEqual(buttons.map(b => b.label), ['Allow ads', 'No thanks'])
  assert.equal(new Set(buttons.map(b => b.attrs)).size, 1, 'the two buttons look exactly alike')
  assert.match(buttons[0].attrs, /class="lp-ad-btn"/)
  assert.ok(ask.includes('href="/cookies"'))
  assert.ok(!/<(script|iframe|img|link|video|audio|object|embed)\b/i.test(ask), 'the question loads nothing')

  const show = await html(PAGES.banner, { env: ON, named: 'ShowBox', props: { banner: { width: 300, height: 250 }, phase: 'waiting', boxRef: null, onTurnOff() {} } })
  assert.ok(show.includes('aria-label="Advertisement"'))
  assert.match(show, /<span class="lp-ad-tag">Advertisement<\/span>/, 'the box says what it is')
  assert.match(show, /class="lp-ad-box" style="width:300px;height:250px"/, 'exactly the banner\'s size, so nothing around it moves')
  assert.ok(visibleText(show).includes('You allowed ads. Turn them off'))
  assert.ok(!/<(script|iframe|img)\b/i.test(show))
  const css = read('src/components/landing/landing.css')
  assert.match(css, /\.lp-ad-box \{[^}]*flex: none/, 'the box is never squeezed')
  assert.ok(!/\.lp-ad-box \{[^}]*overflow: hidden/.test(css), 'and never clips the banner')
})

test('the ready-made home page never holds the question or the banner, whether the banner is on or off', async () => {
  const onPage = await html(PAGES.landing, { env: ON, route: '/' })
  assert.ok(!/lp-ad|Ads on ELLTPulse|Adsterra|Allow ads/.test(onPage), 'the question is drawn after the page is on screen')
  assert.equal(await html(PAGES.banner, { env: ON }), '', 'drawn on the server, the component is empty')
  const offPage = await html(PAGES.landing, { env: OFF, route: '/' })
  const button = '<li><button type="button" class="sf-btn">Cookie settings</button></li>'
  assert.ok(onPage.includes(button) && !offPage.includes(button), 'the footer has the button that opens the choice, only while the banner is on')
  assert.equal(offPage, onPage.replace(button, ''), 'and that button is the only difference: the banner\'s own slot shows nothing')
  assert.ok(!/lp-ad|Adsterra/.test(offPage))
})

// ── what the pages say, in the three states ──────────────────────────────────────────────────────────────────────

const WORDING = ['privacy', 'cookies', 'terms', 'help']
async function words(env) {
  const out = {}
  await Promise.all(WORDING.map(async name => { out[name] = await text(PAGES[name], { env, route: name === 'privacy' ? '/privacy' : `/${name}` }) }))
  return out
}

test('with the banner off, and with Google ads on, no page names Adsterra', async () => {
  for (const [label, env] of [['off', OFF], ['Google on (it wins over the banner)', GOOGLE_WINS]]) {
    const pages = await words(env)
    for (const name of WORDING) assert.ok(!/adsterra/i.test(pages[name]), `${label}: the ${name} page names Adsterra`)
  }
  const footer = await html(PAGES.footer, { env: OFF, route: '/privacy' })
  assert.ok(!/Cookie settings/.test(footer), 'no cookie button while nothing is on')
  const wins = await html(PAGES.footer, { env: GOOGLE_WINS, route: '/privacy' })
  assert.ok(/Cookie settings/.test(wins), 'and Google\'s own button while Google is on')
})

test('with the banner on, the pages say what it is, who sees it and what it keeps, and keep saying that Google\'s ads are off', async () => {
  const pages = await words(ON)

  const privacy = pages.privacy
  assert.ok(privacy.includes('We do not sell your information. The home page can show one ad from Adsterra, and only if you tap "Allow ads".'))
  assert.ok(privacy.includes('Adsterra, if you allow ads.'))
  assert.ok(privacy.includes('Adsterra receives what any website receives from a browser (your IP address, your browser type and the address of the page)'))
  assert.ok(privacy.includes('The only advertising code that can ever load is Adsterra\'s: only on the home page, and only if you tap "Allow ads".'))
  assert.ok(privacy.includes('Ads from Adsterra'))
  assert.ok(privacy.includes('It is never shown to someone who is signed in, and never in the ELLTPulse Android app.'))
  assert.ok(privacy.includes('"Allow ads" and "No thanks"'))
  assert.ok(privacy.includes('Global Privacy Control'))
  assert.ok(privacy.includes('We do not give Adsterra your name, your email address, your results or your answers.'))
  assert.ok(privacy.includes('"Cookie settings" at the bottom of every page lets you change it.'))
  assert.ok(privacy.includes('connected to Google AdSense') && privacy.includes('no Google ad code is loaded or run on any page'), 'Google\'s part is still true and still said')
  assert.ok(!privacy.includes('no advertising or tracking code runs on this site'), 'that sentence would no longer be true')
  const privacyHtml = await html(PAGES.privacy, { env: ON, route: '/privacy' })
  assert.match(privacyHtml, /<h2 id="adsterra"/)
  assert.match(privacyHtml, /href="https:\/\/adsterra\.com\/privacy-policy-managed\/"[^>]*rel="noopener noreferrer"/, 'the link out is safe')
  assert.ok(privacyHtml.includes('href="#adsterra"'), 'the list of who sees what points at the section')

  const cookies = pages.cookies
  assert.ok(cookies.includes('The home page can show one ad from Adsterra, but Adsterra\'s ad code loads only if you tap "Allow ads".'))
  assert.ok(cookies.includes('Cookies from Adsterra, if you allow ads') && cookies.includes('Your choice about ads'))
  assert.ok(!cookies.includes('Why there is no cookie banner'), 'there is a choice now')
  assert.ok(!cookies.includes('no tracking cookies'), 'that promise would no longer be true')
  assert.ok(cookies.includes('does not set cookies of its own'), 'the site itself still sets none')
  assert.ok(cookies.includes('ellt-consent') && cookies.includes('Whether you allowed ads from Adsterra or said no thanks'))
  assert.ok(cookies.includes('only written when the site asks (when ads are switched on), and Adsterra\'s ad code loads only if it says yes'))
  assert.ok(cookies.includes('If your browser sends "Global Privacy Control", we treat that as "No thanks" and do not ask.'))
  assert.ok(cookies.includes('never in the ELLTPulse Android app'))
  assert.ok(cookies.includes('If Adsterra\'s code has loaded and you change from yes to no, or move on from the home page, the page reloads'))

  assert.ok(pages.help.includes('Does ELLTPulse show ads?') && pages.help.includes('the home page can show one ad from Adsterra') && pages.help.includes('Allow ads'))
  assert.ok(pages.help.includes('Ads from Google are connected but switched off'))

  assert.ok(pages.terms.includes('ads from Google that load only if you allow them, or one ad from Adsterra on the home page, which also loads only if you allow it. They are always marked as ads.'))

  const footer = await html(PAGES.footer, { env: ON, route: '/privacy' })
  assert.match(footer, /<button type="button" class="sf-btn">Cookie settings<\/button>/, 'the footer has the button that opens the choice')
  assert.equal([...footer.matchAll(/Cookie settings/g)].length, 1)
})

test('the list of what is kept on a device describes the choice for the company that is on', () => {
  const item = STORAGE_ITEMS.find(i => i.key === CONSENT_KEY)
  assert.equal(item.file, 'src/lib/adsense.js')
  assert.ok(read(item.file).includes(item.proof))
  // in this test process nothing is on, so the text is the one for Google; the page tests above read the one for Adsterra
  assert.ok(item.what.includes('Whether you allowed ads from Google or said no thanks'))
})

// ── the security headers ────────────────────────────────────────────────────────────────────────────────────────

const HASHES = ["'sha256-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA='", "'sha256-BBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB='"]
const SUPABASE = 'https://project.supabase.co'
const directives = policy => Object.fromEntries(policy.split('; ').map(d => { const [name, ...values] = d.split(' '); return [name, values] }))

test('the home page\'s policy is the full policy plus Adsterra\'s one host, and nothing else changes', () => {
  const strict = buildCsp({ scriptHashes: HASHES, supabase: SUPABASE })
  const home = buildCsp({ scriptHashes: HASHES, supabase: SUPABASE, adHost: HOST })
  assert.equal(buildCsp({ scriptHashes: HASHES, supabase: SUPABASE, adHost: '' }), strict, 'no host, no change')
  const s = directives(strict)
  const h = directives(home)
  assert.deepEqual(Object.keys(h), Object.keys(s), 'the same rules in the same order')
  const changed = Object.keys(h).filter(k => JSON.stringify(h[k]) !== JSON.stringify(s[k]))
  assert.deepEqual(changed, ['script-src', 'connect-src', 'frame-src'])
  assert.deepEqual(h['script-src'], [...s['script-src'], `https://${HOST}`])
  assert.deepEqual(h['connect-src'], [...s['connect-src'], `https://${HOST}`])
  assert.deepEqual(s['frame-src'], ["'none'"])
  assert.deepEqual(h['frame-src'], ['https:'])
  assert.ok(!home.includes("'unsafe-inline'") || /style-src 'self' 'unsafe-inline'/.test(home), 'only styles may be inline, as before')
  assert.ok(!/script-src[^;]*('unsafe-inline'|'unsafe-eval'|\bhttps:(?!\/\/)|\*)/.test(home), 'scripts are trusted by name and hash, never by a wildcard')
  for (const kept of ["default-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'", "frame-ancestors 'self'", "worker-src 'self'", "manifest-src 'self'", "font-src 'self'"]) assert.ok(home.includes(kept), kept)
  assert.ok(h['script-src'].includes(CLOUDFLARE_BEACON_HOST))
})

test('only a plain host name can be written into a policy, so the owner\'s address can never add a rule of its own', () => {
  for (const bad of [`${HOST}; script-src *`, `${HOST}/path`, `https://${HOST}`, `${HOST}:8080`, '127.0.0.1', '*.example.test', 'localhost', `${HOST}\nframe-src *`, `${HOST} 'unsafe-inline'`, 'ADS.EXAMPLE.TEST']) {
    assert.throws(() => buildCsp({ scriptHashes: HASHES, adHost: bad }), /not a host name/, JSON.stringify(bad))
  }
  assert.throws(() => headersFile({ scriptHashes: HASHES, adHost: `${HOST}; script-src *` }), /not a host name/)
  assert.throws(() => buildCsp({ scriptHashes: ['sha256-nope'], adHost: HOST }), /not a script hash/)
})

test('while Google ads are on, the ads-safe rules are all that is sent, banner or not', () => {
  const only = "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'"
  assert.equal(buildCsp({ adsLive: true, adHost: HOST }), only)
  const file = headersFile({ adsLive: true, adHost: HOST, scriptHashes: HASHES })
  assert.equal(file, headersFile({ adsLive: true, scriptHashes: HASHES }))
  assert.equal(rules(file).filter(r => r.headers.some(([n]) => /^Content-Security-Policy/.test(n))).length, 1)
})

/** The rules of a _headers file: an address on its own line, then the indented header lines under it. */
function rules(fileText) {
  const out = []
  let current = null
  for (const line of fileText.split('\n')) {
    if (line.trim() === '' || line.trim().startsWith('#')) continue
    if (/^\S/.test(line)) { current = { pattern: line.trim(), headers: [] }; out.push(current); continue }
    const i = line.indexOf(':')
    current.headers.push([line.slice(0, i).trim(), line.slice(i + 1).trim()])
  }
  return out
}
/**
 * The headers Cloudflare sends for an address, as its documentation says it works out: every rule whose address matches is used, in the order
 * of the addresses (as bytes), and a header that two rules both send is joined into one, with a comma. ":name" matches one part of an address
 * (anything but "/"), and "*" matches anything at all.
 */
function headersFor(allRules, path) {
  const matches = pattern => {
    let source = ''
    for (let i = 0; i < pattern.length;) {
      const rest = pattern.slice(i)
      const placeholder = /^:[A-Za-z]\w*/.exec(rest)
      if (placeholder) { source += '[^/]+'; i += placeholder[0].length; continue }
      source += pattern[i] === '*' ? '.*' : pattern[i].replace(/[.+?^${}()|[\]\\]/g, '\\$&')
      i += 1
    }
    return new RegExp(`^${source}$`).test(path)
  }
  const used = allRules.filter(r => matches(r.pattern)).sort((a, b) => (a.pattern < b.pattern ? -1 : a.pattern > b.pattern ? 1 : 0))
  const sent = {}
  const from = {}
  for (const r of used) {
    for (const [name, value] of r.headers) {
      sent[name] = name in sent ? `${sent[name]}, ${value}` : value
      from[name] = [...(from[name] ?? []), r.pattern]
    }
  }
  return { sent, from }
}

const STATIC = `/app
  X-Robots-Tag: noindex, nofollow

/404
  X-Robots-Tag: noindex, nofollow

/sw.js
  Cache-Control: no-cache

/assets/*
  Cache-Control: public, max-age=31536000, immutable

/audio/*
  Cache-Control: public, max-age=604800
`
const SAMPLE_PATHS = [
  '/', '/about', '/play', '/today', '/learn', '/app', '/404', '/offline', '/offline.html', '/sw.js', '/robots.txt', '/sitemap.xml', '/ads.txt',
  '/manifest.webmanifest', '/favicon.svg', '/library', '/library/an-article', '/library.tpl', '/library-article.tpl', '/assets/index-AbCd1234.js',
  '/assets/fonts/x.woff2', '/audio/tone.mp3', '/brand/logo.png', '/privacy', '/cookies', '/english-grammar-practice', '/admin', '/api/feedback',
  '/.well-known/assetlinks.json', '/index.html', ...PUBLIC_PATHS,
]

test('with a banner, the file has one rule for the basic headers and three that never overlap for the policy, so every address gets exactly one policy', () => {
  const file = headersFile({ staticText: STATIC, scriptHashes: HASHES, supabase: SUPABASE, adHost: HOST })
  const all = rules(file)
  const patterns = all.map(r => r.pattern)
  assert.deepEqual(patterns.filter(p => !['/app', '/404', '/sw.js', '/assets/*', '/audio/*'].includes(p)), ['/*', '/', '/:section', '/:section/*'])
  const every = all.find(r => r.pattern === '/*')
  assert.deepEqual(Object.fromEntries(every.headers), BASE_HEADERS, 'the rule for every address has the basic headers and no policy')
  const strict = buildCsp({ scriptHashes: HASHES, supabase: SUPABASE })
  const home = buildCsp({ scriptHashes: HASHES, supabase: SUPABASE, adHost: HOST })
  const csp = p => Object.fromEntries(all.find(r => r.pattern === p).headers)['Content-Security-Policy']
  assert.equal(csp('/'), home)
  assert.equal(csp('/:section'), strict)
  assert.equal(csp('/:section/*'), strict)

  for (const path of SAMPLE_PATHS) {
    const { sent, from } = headersFor(all, path)
    assert.equal(from['Content-Security-Policy']?.length, 1, `${path}: exactly one rule sends the policy (${from['Content-Security-Policy']})`)
    assert.equal(sent['Content-Security-Policy'], path === '/' ? home : strict, `${path}: the policy is not the one it should be`)
    assert.equal(sent['Content-Security-Policy'].includes(HOST), path === '/', `${path}: only the home page may name the ad host`)
    for (const [name, value] of Object.entries(BASE_HEADERS)) assert.equal(sent[name], value, `${path}: ${name} is sent once, as it is`)
    for (const [name, rulesSending] of Object.entries(from)) assert.equal(rulesSending.length, 1, `${path}: ${name} is sent by ${rulesSending.join(' and ')}, so the browser would see it twice`)
  }
  assert.equal(headersFor(all, '/assets/index-AbCd1234.js').sent['Cache-Control'], 'public, max-age=31536000, immutable', 'the hand-written rules still apply')
  assert.equal(headersFor(all, '/app').sent['X-Robots-Tag'], 'noindex, nofollow')
})

test('with a banner but the policy off, or only reporting, the file says the same thing in the right header', () => {
  const off = headersFile({ staticText: STATIC, scriptHashes: HASHES, adHost: HOST, mode: 'off' })
  assert.equal(off, headersFile({ staticText: STATIC, scriptHashes: HASHES, mode: 'off' }))
  assert.ok(!/Content-Security-Policy/.test(off))
  assert.equal(rules(off).filter(r => r.pattern === '/*').length, 1)

  const reporting = rules(headersFile({ staticText: STATIC, scriptHashes: HASHES, adHost: HOST, mode: 'report-only' }))
  assert.ok(!reporting.some(r => r.headers.some(([n]) => n === 'Content-Security-Policy')), 'reporting does not also enforce')
  for (const path of SAMPLE_PATHS) {
    const { from } = headersFor(reporting, path)
    assert.equal(from['Content-Security-Policy-Report-Only']?.length, 1, `${path}: one report-only policy`)
  }
})

test('without a banner the file is the one rule it always was, and the limits Cloudflare reads it by still hold', () => {
  const plain = headersFile({ staticText: STATIC, scriptHashes: HASHES, supabase: SUPABASE })
  const all = rules(plain)
  assert.equal(all.filter(r => r.pattern === '/*').length, 1)
  assert.ok(!all.some(r => r.pattern.startsWith('/:')))
  assert.equal(plain, headersFile({ staticText: STATIC, scriptHashes: HASHES, supabase: SUPABASE, adHost: '' }))
  const split = headersFile({ staticText: STATIC, scriptHashes: HASHES, supabase: SUPABASE, adHost: HOST })
  assert.ok(split.split('\n').every(l => l.length <= 2000), 'no line over 2,000 characters')
  assert.ok(rules(split).length <= 100, 'no more than 100 rules')
  assert.throws(() => headersFile({ staticText: '/*\n  X-Test: 1\n', scriptHashes: HASHES, adHost: HOST }), /its own "\/\*" rule/, 'a hand-written rule for every address would send each header twice')
})

test('the replica of Cloudflare\'s matching knows the difference between a rule that overlaps and one that does not', () => {
  // the design that was NOT used, as a check on the checker: a policy in "/*" and another in "/" are both sent to the home page
  const overlapping = rules(`/*
  Content-Security-Policy: strict
/
  Content-Security-Policy: loose
`)
  const { sent, from } = headersFor(overlapping, '/')
  assert.equal(from['Content-Security-Policy'].length, 2)
  assert.equal(sent['Content-Security-Policy'], 'loose, strict', 'joined with a comma, in the order of the addresses ("/" comes before "/*"); a browser enforces both')
  assert.equal(headersFor(overlapping, '/play').from['Content-Security-Policy'].length, 1)
  // ":section" is one part of an address, never "/" itself and never two parts
  const parts = rules('/:section\n  X-A: 1\n/:section/*\n  X-B: 1\n')
  assert.deepEqual(Object.keys(headersFor(parts, '/').sent), [])
  assert.deepEqual(Object.keys(headersFor(parts, '/about').sent), ['X-A'])
  assert.deepEqual(Object.keys(headersFor(parts, '/a/b').sent), ['X-B'])
  assert.deepEqual(Object.keys(headersFor(parts, '/a/b/c').sent), ['X-B'])
})

// ── the real build ──────────────────────────────────────────────────────────────────────────────────────────────

const ENV_KEYS = ['SITE_URL', 'GOOGLE_SITE_VERIFICATION', 'VITE_ADSENSE_LIVE', 'VITE_ADSTERRA_BANNER', 'VITE_ADSTERRA_SIZE', 'VITE_CONTACT_EMAIL', 'VITE_SUPABASE_URL', 'CSP_MODE']
const built = new Map()
const OUTS = []
function site(name, env) {
  if (!built.has(name)) {
    const out = join(root, 'node_modules/.cache', `ellt-test-adsterra-${name}-${process.pid}`)
    OUTS.push(out)
    built.set(name, (async () => {
      const saved = Object.fromEntries(ENV_KEYS.map(k => [k, process.env[k]]))
      for (const k of ENV_KEYS) delete process.env[k]
      Object.assign(process.env, env)
      try { await build({ root, logLevel: 'silent', build: { outDir: out, emptyOutDir: true } }) }
      finally { for (const k of ENV_KEYS) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k] } }
      return out
    })())
  }
  return built.get(name)
}
after(() => { for (const dir of OUTS) rmSync(dir, { recursive: true, force: true }) })
const fileIn = (dir, name) => readFileSync(join(dir, name), 'utf8')
const pagesIn = dir => readdirSync(dir).filter(n => /\.(html|tpl)$/.test(n))

test('a real build with the banner on: four header rules, a policy that is right for every address, and pages that say what the banner is', async () => {
  const dir = await site('on', { VITE_ADSTERRA_BANNER: SAMPLE })
  const headers = fileIn(dir, '_headers')
  const all = rules(headers)
  assert.deepEqual(all.map(r => r.pattern).filter(p => p === '/*' || p.startsWith('/:') || p === '/'), ['/*', '/', '/:section', '/:section/*'])
  const strict = Object.fromEntries(all.find(r => r.pattern === '/:section').headers)['Content-Security-Policy']
  const hashes = strict.match(/script-src ([^;]+)/)[1].split(' ').filter(s => s.startsWith("'sha256-"))
  assert.ok(hashes.length >= 2, 'the inline scripts of the built pages are named by their hash')
  assert.equal(strict, buildCsp({ scriptHashes: hashes, supabase: '' }))
  assert.equal(Object.fromEntries(all.find(r => r.pattern === '/').headers)['Content-Security-Policy'], buildCsp({ scriptHashes: hashes, supabase: '', adHost: HOST }))
  assert.equal(Object.fromEntries(all.find(r => r.pattern === '/:section/*').headers)['Content-Security-Policy'], strict)
  for (const path of SAMPLE_PATHS) {
    const { sent, from } = headersFor(all, path)
    assert.equal(from['Content-Security-Policy']?.length, 1, `${path}: exactly one policy`)
    assert.equal(sent['Content-Security-Policy'].includes(HOST), path === '/', `${path}: only the home page names the ad host`)
    for (const [name, rulesSending] of Object.entries(from)) assert.equal(rulesSending.length, 1, `${path}: ${name} would be sent twice`)
  }
  // the hand-written rules are all still there
  for (const path of ['/app', '/404', '/offline', '/offline.html', '/library.tpl', '/library-article.tpl', '/sw.js', '/assets/*', '/audio/*', '/brand/*']) assert.ok(all.some(r => r.pattern === path), `${path} keeps its rule`)
  assert.ok(headers.split('\n').every(l => l.length <= 2000))
  assert.ok(all.length <= 100)

  // the ready-made pages never hold the banner, its host or its key
  for (const name of pagesIn(dir)) {
    const page = fileIn(dir, name)
    assert.ok(!page.includes(HOST) && !page.includes(KEY), `${name} names the ad host or key`)
    assert.ok(!/lp-ad\b|Ads on ELLTPulse/.test(page), `${name} holds the question or the banner`)
  }
  assert.ok(!/Adsterra/i.test(fileIn(dir, 'index.html')), 'the home page search engines read does not mention Adsterra')
  // the footer of every public page has the button that opens the choice
  for (const path of PUBLIC_PATHS) {
    const name = path === '/' ? 'index.html' : `${path.slice(1)}.html`
    if (existsSync(join(dir, name))) assert.match(fileIn(dir, name), /<button type="button" class="sf-btn">Cookie settings<\/button>/, `${name}: no Cookie settings button`)
  }
  assert.match(fileIn(dir, 'privacy.html'), /<h2[^>]*id="adsterra"/)
  assert.ok(fileIn(dir, 'cookies.html').includes('Cookies from Adsterra, if you allow ads'))
  assert.ok(fileIn(dir, 'terms.html').includes('one ad from Adsterra on the home page'))
  assert.ok(/Adsterra/.test(fileIn(dir, 'help.html')))
  // Adsterra gives no ads.txt line, so the file is still exactly Google's
  assert.equal(fileIn(dir, 'ads.txt'), `${ADS_TXT_LINE}\n`)
  // the banner's code is its own file, asked for only when the home page draws it
  const assets = readdirSync(join(dir, 'assets'))
  const chunk = assets.find(n => /^AdBanner-.*\.js$/.test(n))
  assert.ok(chunk, 'the banner is a file of its own')
  for (const name of pagesIn(dir)) assert.ok(!fileIn(dir, name).includes(chunk), `${name} downloads the banner's code before anyone is asked`)
}, { timeout: 240000 })

test('a real build with Google ads on and a banner address set: Google wins, one policy for everything, and no page names Adsterra', async () => {
  const dir = await site('google', { VITE_ADSENSE_LIVE: 'true', VITE_ADSTERRA_BANNER: SAMPLE })
  const all = rules(fileIn(dir, '_headers'))
  assert.equal(all.filter(r => r.pattern === '/*').length, 1)
  assert.ok(!all.some(r => r.pattern === '/' || r.pattern.startsWith('/:')), 'no rule of its own for the home page')
  const every = Object.fromEntries(all.find(r => r.pattern === '/*').headers)
  assert.equal(every['Content-Security-Policy'], "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
  for (const name of pagesIn(dir)) assert.ok(!/adsterra/i.test(fileIn(dir, name)) && !fileIn(dir, name).includes(HOST), `${name} names Adsterra`)
  assert.ok(fileIn(dir, 'privacy.html').includes('Ads from Google'))
}, { timeout: 240000 })

// ── the words around it: the docs, the example file, and nothing that belongs to anyone ─────────────────────────────

test('the owner\'s steps are written down, and Adsterra\'s ads.txt line is not a thing this site needs', () => {
  const doc = read('docs/ADSTERRA.md')
  for (const must of ['VITE_ADSTERRA_BANNER', 'VITE_ADSTERRA_SIZE', '300x250', 'Allow ads', 'No thanks', 'Adult ads', 'Popunder', 'CSP_MODE', 'Global Privacy Control', 'data-cfasync', 'ads.txt', 'Not verified yet', 'VITE_ADSENSE_LIVE', 'Retry build']) {
    assert.ok(doc.includes(must), `docs/ADSTERRA.md must mention ${must}`)
  }
  assert.ok(doc.includes('There is no `ads.txt` line for Adsterra.') && doc.includes('https://help-publishers.adsterra.com/en/articles/5210780-adding-ads-to-a-static-html-site'))
  const adsense = read('docs/ADSENSE.md')
  assert.ok(adsense.includes('docs/ADSTERRA.md') || adsense.includes('ADSTERRA.md'))
  assert.ok(/public\/ads\.txt` stays exactly Google's line/.test(adsense), 'AdSense\'s doc says ads.txt stays Google\'s')
  assert.ok(!/gets Adsterra's line|Adsterra's line next to Google's/.test(adsense), 'the old claim that Adsterra has an ads.txt line is gone')
  assert.equal(read('public/ads.txt'), `${ADS_TXT_LINE}\n`)
  const security = read('docs/SECURITY.md')
  assert.ok(security.includes('The Adsterra banner (home page only)') && security.includes('/:section/*'))
  const env = read('.env.example')
  assert.match(env, /^# VITE_ADSTERRA_BANNER=\/\/ads\.example\.test\/0{0}0123456789abcdef0123456789abcdef\/invoke\.js$/m)
  assert.match(env, /^# VITE_ADSTERRA_SIZE=300x250/m)
  assert.ok(read('README.md').includes('docs/ADSTERRA.md'))
})

test('no real address, key or person is in the project: every banner address written anywhere is the invented one, and no e-mail address is in the new files', () => {
  const skip = new Set(['node_modules', '.git', 'dist', '.cache', 'android', 'marketing'])
  const texts = []
  const walk = (dir) => {
    for (const name of readdirSync(join(root, dir || '.'))) {
      if (skip.has(name)) continue
      const rel = dir ? `${dir}/${name}` : name
      const full = join(root, rel)
      if (statSync(full).isDirectory()) { walk(rel); continue }
      if (/\.(md|jsx?|mjs|json|html|css|example|txt)$/.test(name) && statSync(full).size < 400_000) texts.push(rel)
    }
  }
  walk('')
  const seen = new Set()
  for (const rel of texts) {
    for (const m of read(rel).matchAll(/\/\/([a-z0-9.-]+)\/([0-9a-f]{32})\/invoke\.js/gi)) seen.add(`${rel}: ${m[1]} ${m[2]}`)
  }
  assert.ok(seen.size >= 2, 'the docs and the example file do show the shape of an address')
  for (const entry of seen) assert.ok(entry.endsWith(`${HOST} ${KEY}`), `a banner address that is not the invented one: ${entry}`)
  for (const rel of ['docs/ADSTERRA.md', 'src/lib/adsterra.js', 'src/lib/adHost.js', 'src/components/AdBanner.jsx']) {
    assert.ok(!/[\w.+-]+@[\w-]+\.[\w.-]+/.test(read(rel)), `${rel} has an e-mail address in it`)
  }
})
