// What a visitor gets first: the ready-made page shows at once (only someone who looks signed in, or arrives by a sign-in link, waits for the
// app), the app's copy does not play the start-up animation a second time, and the public pages never download the big screens.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { HASH_KEYS, QUERY_KEYS, isAuthCallback, showsLanding } from '../src/lib/landing.js'
import { shownForMs } from '../src/lib/boot.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = file => readFileSync(join(root, file), 'utf8')

// ── the start-up script in index.html ─────────────────────────────────────────────────────────────────────────────

/** The script that runs before anything is drawn (the first classic script in the body of index.html). */
function startupScript() {
  const html = read('index.html')
  const body = html.slice(html.indexOf('<body'))
  const m = body.match(/<script>([\s\S]*?)<\/script>/)
  assert.ok(m, 'index.html has lost its start-up script')
  return m[1]
}

/** Runs the start-up script as a browser would, for one address and one set of stored items. Returns the classes it put on <html>. */
function startUp({ pathname = '/', search = '', hash = '', items = {}, storageBlocked = false } = {}) {
  const html = { className: '' }
  const body = { className: '' }
  const keys = Object.keys(items)
  const storage = { getItem: k => (k in items ? items[k] : null), key: i => keys[i], get length() { return keys.length } }
  const win = { location: { pathname, search, hash } }
  if (storageBlocked) Object.defineProperty(win, 'localStorage', { get() { throw new Error('storage is blocked') } })
  else win.localStorage = storage
  runInNewContext(startupScript(), { window: win, document: { documentElement: html, body }, URLSearchParams })
  return { classes: html.className.split(/\s+/).filter(Boolean), bodyClass: body.className }
}

test('the start-up script marks exactly the addresses the app treats as sign-in links', () => {
  const searches = ['', '?utm_source=facebook&utm_medium=social', '?page=2', '?signup=1', ...QUERY_KEYS.map(k => `?${k}=1`), '?code=abc&state=xyz']
  const hashes = ['', '#faq', '#skills', '#admin', ...HASH_KEYS.map(k => `#${k}=1`), '#access_token=a&refresh_token=b&type=recovery', '#error=access_denied&error_code=otp_expired']
  const paths = ['/', '/about', '/play', '/today', '/library/some-article', '/english-grammar-practice/']
  for (const pathname of paths) {
    for (const search of searches) {
      for (const hash of hashes) {
        const marked = startUp({ pathname, search, hash }).classes.includes('ellt-callback')
        const home = pathname.replace(/\/+$/, '') === ''
        const expected = home ? !showsLanding({ pathname, search, hash }) : isAuthCallback(search, hash)
        assert.equal(marked, expected, `${pathname}${search}${hash}: the start-up script and src/lib/landing.js disagree`)
      }
    }
  }
})

test('the start-up script does not hold back ordinary visits, including the ones that come from a shared link', () => {
  for (const [pathname, search, hash] of [['/', '', ''], ['/', '?utm_source=facebook', ''], ['/', '?fbclid=abc123', ''], ['/', '', '#faq'], ['/about', '?ref=share', ''], ['/play', '', '']]) {
    const { classes } = startUp({ pathname, search, hash })
    assert.ok(classes.includes('js'), 'the page must always be marked as having scripts')
    assert.ok(!classes.includes('ellt-callback') && !classes.includes('ellt-session'), `${pathname}${search}${hash} must show the ready-made page at once`)
  }
})

test('the start-up script marks a browser that holds a sign-in, and survives storage that cannot be read', () => {
  assert.ok(startUp({ items: { 'sb-abcdefgh-auth-token': '{}' } }).classes.includes('ellt-session'))
  assert.ok(startUp({ items: { 'sb-abcdefgh-auth-token-code-verifier': 'x' } }).classes.includes('ellt-session'), 'the start of a Google sign-in counts too')
  assert.ok(!startUp({ items: { 'ellt-theme': 'light', other: '1' } }).classes.includes('ellt-session'))
  assert.equal(startUp({ items: { 'ellt-theme': 'light' } }).bodyClass, '', 'the light theme is kept')
  assert.equal(startUp({ items: {} }).bodyClass, 'dark')
  const blocked = startUp({ storageBlocked: true })
  assert.equal(blocked.bodyClass, 'dark')
  assert.ok(blocked.classes.includes('js') && !blocked.classes.includes('ellt-session'))
  assert.ok(startUp({ storageBlocked: true, search: '?code=abc' }).classes.includes('ellt-callback'), 'a sign-in link is recognised even when storage is blocked')
})

// ── the style sheets ──────────────────────────────────────────────────────────────────────────────────────────────

test('only a signed-in browser or a sign-in link waits for the app; the home page is no longer hidden for everyone', () => {
  const css = read('src/index.css')
  const hidden = [...css.matchAll(/([^{}]+)\{\s*visibility:\s*hidden;?\s*\}/g)].map(m => m[1].replace(/\s+/g, ' ').trim()).filter(sel => sel.includes('data-prerendered'))
  assert.ok(hidden.join(' ').includes('.ellt-session #root[data-prerendered]'), 'someone who looks signed in must not see the ready-made page')
  assert.ok(hidden.join(' ').includes('.ellt-callback #root[data-prerendered]'), 'a sign-in link must not flash the home page')
  for (const sel of hidden) assert.ok(/\.ellt-(session|callback)/.test(sel), `"${sel}" hides the ready-made page for everyone`)
  assert.ok(!css.includes('ellt-ready-page'), 'the six-second fallback belonged to the hidden home page')
  assert.ok(!/data-prerendered="\/"/.test(css), 'no rule may single out the ready-made home page any more')
})

test('the ready-made home page shows everything, and the app\'s copy starts its animations already done', () => {
  const css = read('src/components/landing/landing.css')
  assert.match(css, /#root\[data-prerendered\] \.lp \[data-rv\]:not\(\[data-in\]\)\s*\{\s*opacity:\s*1 !important/)
  assert.match(css, /#root\[data-prerendered\] \.lp \[data-rv="words"\]:not\(\[data-in\]\) \.lp-w > span\s*\{\s*transform:\s*none !important/)
  assert.match(css, /\.ellt-resumed \.lp \[data-intro\]\s*\{\s*animation-delay:\s*calc\(var\(--d, 0\) \* 110ms \+ 120ms - var\(--ellt-resumed, 6s\)\) !important/)
  assert.match(css, /\.ellt-resumed \.lp \[data-rv\]/)
  assert.match(css, /\.ellt-resumed \.lp \[data-rv\]:not\(\[data-in\]\)\s*\{\s*opacity:\s*1 !important/)
  // the delay in .ellt-resumed must follow the page's own delay formula for the start-up block (landing.css line "[data-intro]")
  assert.match(css, /\.lp \[data-intro\]\s*\{\s*animation:\s*lp-rise \.95s var\(--lp-ease\) backwards;\s*animation-delay:\s*calc\(var\(--d, 0\) \* 110ms \+ 120ms\)/)
})

test('the big picture on the first screen is asked for first, not after the scripts', () => {
  // It is the largest thing on the home page's first screen, so Google's Largest Contentful Paint waits for it. (Lower case: React 18 does not know the camel-case name.)
  const landing = read('src/components/Landing.jsx')
  assert.match(landing, /<img className="lp-mascot"[^>]*\bfetchpriority="high"/)
  assert.ok(!/fetchPriority=/.test(landing), 'React 18 warns about fetchPriority: write it in lower case')
  assert.ok(!/<img className="lp-mascot"[^>]*loading="lazy"/.test(landing), 'the first-screen picture must not be lazy')
})

test('the picture block fades in where it stands, so the app\'s copy is not measured as a bigger picture after the swap', () => {
  const css = read('src/components/landing/landing.css')
  assert.match(css, /\.lp \[data-intro="fade"\]\s*\{\s*animation-name:\s*lp-fade;?\s*\}/)
  assert.match(css, /@keyframes lp-fade\s*\{\s*from\s*\{\s*opacity:\s*0;?\s*\}\s*\}/)
  const fade = css.match(/@keyframes lp-fade\s*\{[^}]*\}\s*\}/)[0]
  assert.ok(!/transform/.test(fade), 'a fade that moves would clip the picture at the bottom of a phone screen again')
  assert.match(read('src/components/Landing.jsx'), /<div data-intro="fade" style=\{\{ '--d': 2 \}\}>\s*<Mascot/)
})

test('main.jsx marks the takeover only for the home page, and the home page clears the mark when it is left', () => {
  const main = read('src/main.jsx')
  assert.match(main, /root\.dataset\.prerendered === '\/'/)
  assert.match(main, /classList\.add\('ellt-resumed'\)/)
  assert.match(main, /setProperty\('--ellt-resumed'/)
  const landing = read('src/components/Landing.jsx')
  assert.match(landing, /classList\.remove\('ellt-resumed'\)/)
  assert.match(landing, /removeProperty\('--ellt-resumed'\)/)
  assert.match(landing, /else if \(!consumeTakeOver\(\)\) window\.scrollTo\(0, 0\)/, 'a reader who scrolled the ready-made copy must keep their place')
})

// ── how long the ready-made page was on screen ────────────────────────────────────────────────────────────────────

const fake = ({ visibility = 'visible', paints = [], now = 5000, throws = false } = {}) => ({
  root: {},
  perf: { now: () => now, getEntriesByName: name => (name === 'first-contentful-paint' ? paints : []) },
  view: { getComputedStyle: () => { if (throws) throw new Error('no styles'); return { visibility } } },
})

test('shownForMs says how long the page has been on screen, and null when the visitor has not seen it', () => {
  const a = fake({ paints: [{ startTime: 1200 }], now: 4300 })
  assert.equal(shownForMs(a.root, a.perf, a.view), 3100)
  const fresh = fake({ paints: [{ startTime: 400 }], now: 390 })
  assert.equal(shownForMs(fresh.root, fresh.perf, fresh.view), 0, 'never negative')
  const hidden = fake({ visibility: 'hidden', paints: [{ startTime: 100 }] })
  assert.equal(shownForMs(hidden.root, hidden.perf, hidden.view), null, 'kept hidden for someone who looks signed in')
  const unpainted = fake({ paints: [] })
  assert.equal(shownForMs(unpainted.root, unpainted.perf, unpainted.view), null, 'nothing drawn yet: the start-up animation plays as designed')
  const broken = fake({ throws: true, paints: [{ startTime: 100 }] })
  assert.equal(shownForMs(broken.root, broken.perf, broken.view), null)
  assert.equal(shownForMs(null, null, null), null)
})

// ── what the public pages download ────────────────────────────────────────────────────────────────────────────────

const SRC_DIR = join(root, 'src')
const EXTS = ['', '.js', '.jsx', '.mjs', '/index.js', '/index.jsx']
const STATIC_IMPORT = /(?:^|\n)\s*(?:import|export)\s+(?:[^'"\n;]*?\sfrom\s+)?['"]([^'"]+)['"]/g

/** Every source file the entry reaches through ordinary (not lazy) imports, and every package it names. */
function staticGraph(entry) {
  const files = new Set([entry])
  const packages = new Set()
  const queue = [entry]
  while (queue.length) {
    const file = queue.pop()
    for (const m of readFileSync(file, 'utf8').matchAll(STATIC_IMPORT)) {
      const spec = m[1]
      if (!spec.startsWith('.')) { packages.add(spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]); continue }
      const base = resolve(dirname(file), spec)
      const hit = EXTS.map(e => base + e).find(p => existsSync(p) && statSync(p).isFile())
      if (hit && !files.has(hit)) { files.add(hit); queue.push(hit) }
    }
  }
  return { files: [...files].map(f => relative(root, f)), packages }
}

test('the app\'s first load reaches neither the charts library nor the test questions', () => {
  const { files, packages } = staticGraph(join(SRC_DIR, 'main.jsx'))
  assert.ok(!packages.has('recharts'), 'recharts is imported by something the public pages load first')
  for (const big of ['reading', 'listening', 'writing', 'speaking']) {
    assert.ok(!files.includes(`src/data/${big}.js`), `src/data/${big}.js is imported by something the public pages load first`)
  }
  for (const screen of ['TodaySession', 'Practice/index', 'MockTests', 'Progress']) {
    assert.ok(!files.some(f => f.includes(`components/${screen}`)), `components/${screen} must load on demand`)
  }
})

test('App.jsx loads the four big screens on demand and brings them down in the background for signed-in students', () => {
  const app = read('src/App.jsx')
  for (const [name, file] of [['TodaySession', 'TodaySession'], ['Practice', 'Practice'], ['MockTests', 'MockTests'], ['Progress', 'Progress']]) {
    assert.ok(app.includes(`const ${name} = lazyPage(() => import('./components/${file}'))`), `${name} must be loaded on demand`)
    assert.ok(!new RegExp(`^import ${name} from`, 'm').test(app), `${name} must not be imported at the top of App.jsx`)
  }
  assert.ok(app.includes('[TodaySession, Practice, MockTests, Progress].forEach(page => page.preload()'))
  assert.ok(app.includes('navigator.connection?.saveData'), 'a phone set to save data keeps its data')
  assert.ok(app.includes('requestIdleCallback'))
})

test('the build keeps React out of the charts library and the test questions in a file of their own', () => {
  const config = read('vite.config.js')
  assert.ok(!/'charts'\s*:/.test(config), 'a "charts" entry brings the charts library into every page again (React was put inside it)')
  assert.match(config, /react-vendor/)
  assert.match(config, /data-tests/)
  const rules = config.slice(config.indexOf('manualChunks(id)'))
  assert.ok(!rules.includes('timetable'), 'the plan data is used by the app itself and must not be in the test-questions file')
})
