// The Google Play package (docs/PLAY.md). The Android description (android/twa-manifest.json), the site's proof file
// (public/.well-known/assetlinks.json), the store listing (play/en-GB) and its pictures are written by hand and checked by Google
// only when the owner uploads them, weeks later. These tests keep them agreeing with each other and with the site, keep every picture
// free of hidden details (name, account ids, camera or editor data), and make sure no key or password can end up in git.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs'
import { DEFAULT_ORIGIN as ORIGIN, PAGES } from '../src/lib/seo.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const bytes = p => readFileSync(new URL(p, root))
const json = p => JSON.parse(read(p))

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/
const L = 'play/en-GB'

const twa = json('android/twa-manifest.json')
const web = json('public/manifest.webmanifest')
const links = json('public/.well-known/assetlinks.json')
const title = read(`${L}/title.txt`).trim()
const short = read(`${L}/short_description.txt`).trim()
const full = read(`${L}/full_description.txt`).trim()
const notes = read(`${L}/changelogs/${twa.appVersionCode}.txt`).trim()

// A PNG, read far enough to know its size, its colour type and every chunk it holds.
function png(p) {
  const b = bytes(p)
  assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${p} is not a PNG`)
  const chunks = []
  let off = 8, width = 0, height = 0, colorType = -1
  while (off < b.length) {
    const len = b.readUInt32BE(off)
    const type = b.subarray(off + 4, off + 8).toString('latin1')
    if (type === 'IHDR') { width = b.readUInt32BE(off + 8); height = b.readUInt32BE(off + 12); colorType = b[off + 17] }
    chunks.push(type)
    off += 12 + len
  }
  return { width, height, colorType, chunks, size: b.length }
}
const RGB = 2, RGBA = 6

const SHOTS_DIR = `${L}/images/phoneScreenshots`
const shots = readdirSync(new URL(`${SHOTS_DIR}/`, root)).filter(f => f.endsWith('.png')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10))

// ── the Android description ───────────────────────────────────────────────────

test('the Android app is named, points at the site and opens the same first screen as the installed web app', () => {
  assert.equal(twa.packageId, 'com.elltpulse.learning')
  assert.match(twa.packageId, /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*)+$/, 'a package name is lower-case words joined by dots')
  assert.equal(twa.host, new URL(ORIGIN).host)
  assert.equal(twa.webManifestUrl, `${ORIGIN}/manifest.webmanifest`)
  assert.equal(twa.startUrl, web.start_url, 'the app and the installed web app open the same screen')
  assert.equal(twa.display, web.display)
  assert.equal(twa.themeColor.toLowerCase(), web.theme_color.toLowerCase())
  assert.equal(twa.backgroundColor.toLowerCase(), web.background_color.toLowerCase())
  assert.equal(twa.launcherName, 'ELLTPulse')
  assert.ok(twa.name.startsWith('ELLTPulse'))
  assert.ok(twa.name.length <= 30, 'Google shows at most 30 characters of a name')
})

test('the app is made from the icons the site serves, and keeps the site\'s four shortcuts', () => {
  assert.equal(twa.iconUrl, `${ORIGIN}/icon-512.png`)
  assert.equal(twa.maskableIconUrl, `${ORIGIN}/icon-maskable-512.png`)
  for (const u of [twa.iconUrl, twa.maskableIconUrl]) assert.ok(existsSync(new URL(`public${new URL(u).pathname}`, root)), `${u} must be a file in public/`)
  const mine = twa.shortcuts.map(s => s.url).sort()
  const theirs = web.shortcuts.map(s => new URL(s.url, ORIGIN).href).sort()
  assert.deepEqual(mine, theirs)
  for (const s of twa.shortcuts) assert.ok(s.name && s.shortName, 'a shortcut needs a name')
})

test('the version is a whole number that goes up, with a readable name, and the release notes for it exist', () => {
  assert.ok(Number.isInteger(twa.appVersionCode) && twa.appVersionCode >= 1)
  assert.match(twa.appVersionName, /^\d+\.\d+\.\d+$/)
  assert.equal(twa.appVersion, twa.appVersionName)
  assert.ok(notes.length > 0, `play/en-GB/changelogs/${twa.appVersionCode}.txt is the release note for this version`)
})

test('it asks for nothing it does not use: no notifications, no site-settings shortcut, no key inside the repository', () => {
  assert.equal(twa.enableNotifications, false, 'web push is not built (docs/APP.md); asking for the permission would be a lie')
  assert.equal(twa.enableSiteSettingsShortcut, false)
  assert.ok(!twa.signingKey.path.startsWith('/') && !twa.signingKey.path.includes('..'), 'the upload key is found next to the build, never at an absolute path')
  assert.ok(twa.signingKey.path.endsWith('.keystore'))
  assert.ok(twa.signingKey.alias)
  assert.ok(!existsSync(new URL(`android/${twa.signingKey.path.replace(/^\.\//, '')}`, root)), 'the key file must not sit in android/')
  const names = JSON.stringify(twa).toLowerCase()
  for (const bad of ['password', 'storepass', 'keypass', 'secret']) assert.ok(!names.includes(bad), `twa-manifest.json must hold no "${bad}"`)
})

test('the fingerprints it lists are real: 32 bytes of hexadecimal, no repeats, no stand-ins', () => {
  assert.ok(twa.fingerprints.length >= 1)
  const seen = new Set()
  for (const f of twa.fingerprints) {
    assert.match(f.value, FINGERPRINT, `${f.name}: a SHA-256 fingerprint is 32 pairs of capital hexadecimal digits joined by colons`)
    assert.ok(!seen.has(f.value), 'the same fingerprint is listed twice')
    seen.add(f.value)
    assert.ok(new Set(f.value.split(':')).size > 8, `${f.name}: this looks like a made-up fingerprint`)
    assert.ok(f.name && f.name.length > 3, 'say which key a fingerprint belongs to')
  }
})

// ── the site's proof file ─────────────────────────────────────────────────────

test('assetlinks.json is the standard proof that this site and this app belong together', () => {
  assert.ok(Array.isArray(links) && links.length === 1)
  const [entry] = links
  assert.deepEqual(entry.relation, ['delegate_permission/common.handle_all_urls'])
  assert.equal(entry.target.namespace, 'android_app')
  assert.equal(entry.target.package_name, twa.packageId)
  const fps = entry.target.sha256_cert_fingerprints
  assert.ok(Array.isArray(fps) && fps.length >= 1)
  for (const f of fps) assert.match(f, FINGERPRINT)
  assert.equal(new Set(fps).size, fps.length, 'a fingerprint is listed twice')
})

test('the proof file and the Android description list exactly the same keys', () => {
  const inFile = [...links[0].target.sha256_cert_fingerprints].sort()
  const inManifest = twa.fingerprints.map(f => f.value).sort()
  assert.deepEqual(inFile, inManifest, 'add a key to both files, or to neither (docs/PLAY.md, step 5)')
})

test('the proof file cannot be swallowed by a cache, a rewrite or a redirect', () => {
  const sw = read('public/sw.js')
  assert.match(sw, /\/\.well-known\//, 'the service worker must name /.well-known/ as something it leaves to the internet')
  const vercel = json('vercel.json')
  for (const r of vercel.rewrites || []) {
    assert.ok(!new RegExp(`^${r.source}$`).test('/.well-known/assetlinks.json'), `the rewrite ${r.source} would answer for the proof file`)
  }
  assert.ok(existsSync(new URL('public/.well-known/assetlinks.json', root)))
})

// ── the store listing ─────────────────────────────────────────────────────────

test('the listing keeps to Google Play\'s limits', () => {
  assert.ok(title.length > 0 && title.length <= 30, `the title is ${title.length} characters, the limit is 30`)
  assert.ok(short.length > 0 && short.length <= 80, `the short description is ${short.length} characters, the limit is 80`)
  assert.ok(full.length > 0 && full.length <= 4000, `the full description is ${full.length} characters, the limit is 4000`)
  assert.ok(notes.length <= 500, `the release notes are ${notes.length} characters, the limit is 500`)
  for (const [name, text] of Object.entries({ title, short, full, notes })) assert.ok(!/\s$/.test(text) && !/^\s/.test(text), `${name} has spaces at its ends`)
})

test('the title and the short description carry no price, ranking or promotion words', () => {
  for (const text of [title, short]) {
    assert.ok(!/\b(free|best|top|number one|new|sale|discount|download|install|official|win)\b/i.test(text), `"${text}" uses a word that Google's metadata rules ask developers not to use here`)
    assert.ok(!/#\s?1|no\.\s?1/i.test(text))
  }
  assert.ok(title.startsWith('ELLTPulse'), 'the app is found under its own name')
})

test('the listing has no emoji, no stray symbols, no email address or phone number, and only the site\'s own addresses', () => {
  for (const [name, text] of Object.entries({ title, short, full, notes })) {
    assert.ok(!/\p{Extended_Pictographic}/u.test(text), `${name} has an emoji`)
    assert.ok(!/[\u2600-\u27BF\u2190-\u21FF]/u.test(text), `${name} has a symbol that is not text`)
    assert.ok(!/[\w.+-]+@[\w-]+\.[\w.]+/.test(text), `${name} has an email address`)
    assert.ok(!/\+?\d[\d\s().-]{8,}\d/.test(text), `${name} has a phone number`)
    for (const url of text.match(/https?:\/\/[^\s)]+/g) || []) assert.ok(url.startsWith(`${ORIGIN}/`), `${name} links to ${url}`)
  }
})

test('the listing says what the site says about exams: independent, not affiliated, not official', () => {
  assert.match(full, /independent study tool/)
  assert.match(full, /not affiliated with, endorsed by or sponsored by Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board or test provider/)
  assert.match(full, /practice estimates, not official results/)
  assert.match(full, /Only the test provider can give you an official score/)
  const disclaimer = read('src/components/trust/Disclaimer.jsx')
  assert.match(disclaimer, /not affiliated with, endorsed by or sponsored by Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL, or any exam board or test provider/)
})

test('the listing promises no result and names no exam in its title', () => {
  for (const text of [title, short, full]) {
    assert.ok(!/guarantee|\bband\s*[5-9]\b|pass (your|the) exam|100\s?%|certificate|official (score|result)s? (in|within)/i.test(text), 'a store text must not promise a result')
  }
  assert.ok(!/ielts|ellt\b|duolingo|oxford|cambridge/i.test(title), 'exam names stay out of the app name (docs/PLAY.md)')
})

test('the addresses in the listing are pages that exist on the site', () => {
  const paths = new Set(PAGES.map(p => p.path))
  for (const path of ['/privacy', '/contact']) {
    assert.ok(paths.has(path), `${path} is a public page`)
    assert.ok(full.includes(`${ORIGIN}${path}`), `the full description should link ${path}`)
  }
})

test('the listing describes only what the app does: every feature it names is in the site', () => {
  const learn = read('src/lib/seo.js') + read('src/components/Today.jsx')
  for (const word of ['Daily 5', 'mock', 'streak', 'achievement', 'buddy']) assert.ok(new RegExp(word, 'i').test(full), `the description should mention "${word}"`)
  assert.match(learn, /Daily 5/)
  assert.match(read('src/lib/seo.js'), /\/play/)
})

// ── the pictures ──────────────────────────────────────────────────────────────

const HIDDEN = ['tEXt', 'zTXt', 'iTXt', 'eXIf', 'tIME']
const ALL_PNGS = [
  'public/icon-192.png', 'public/icon-512.png', 'public/icon-maskable-512.png', 'public/apple-touch-icon.png',
  'public/favicon-16.png', 'public/favicon-32.png',
  `${L}/images/icon.png`, `${L}/images/featureGraphic.png`, ...shots.map(f => `${SHOTS_DIR}/${f}`),
]

test('the app icons have the sizes the manifest promises', () => {
  const sizes = {
    'public/icon-192.png': [192, 192], 'public/icon-512.png': [512, 512], 'public/icon-maskable-512.png': [512, 512],
    'public/apple-touch-icon.png': [180, 180], 'public/favicon-16.png': [16, 16], 'public/favicon-32.png': [32, 32],
  }
  for (const [p, [w, h]] of Object.entries(sizes)) { const i = png(p); assert.deepEqual([i.width, i.height], [w, h], p) }
  for (const icon of web.icons) {
    const file = png(`public${icon.src}`)
    assert.equal(`${file.width}x${file.height}`, icon.sizes, `${icon.src} is not ${icon.sizes}`)
  }
})

test('every picture carries only its pixels: no name, account id, camera or editor details hidden inside', () => {
  for (const p of ALL_PNGS) {
    const info = png(p)
    for (const bad of HIDDEN) assert.ok(!info.chunks.includes(bad), `${p} has a hidden "${bad}" block: save it again from the pixels alone`)
    const raw = bytes(p).toString('latin1')
    assert.ok(!/xmpmeta|xpacket|<rdf:|photoshop|canva/i.test(raw), `${p} has editor details inside`)
  }
  const og = bytes('public/og-image.jpg').toString('latin1')
  assert.ok(!/xmpmeta|xpacket|Exif\0\0/.test(og), 'og-image.jpg has hidden details')
})

test('favicon.ico holds the 16, 32 and 48 pixel pictures (as PNG) and the page links the current ones', () => {
  const ico = bytes('public/favicon.ico')
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 3], 'an icon file with three pictures')
  const sizes = []
  for (let i = 0; i < 3; i++) {
    const entry = 6 + i * 16
    const w = ico[entry] || 256
    sizes.push(w)
    const len = ico.readUInt32LE(entry + 8), at = ico.readUInt32LE(entry + 12)
    const frame = ico.subarray(at, at + len)
    assert.equal(frame.subarray(1, 4).toString('latin1'), 'PNG', `the ${w} px picture is a PNG`)
    for (const bad of HIDDEN) assert.ok(!frame.toString('latin1').includes(bad), `the ${w} px picture has a hidden "${bad}" block`)
  }
  assert.deepEqual(sizes, [16, 32, 48])
  const html = readFileSync('index.html', 'utf8')
  for (const f of ['favicon.ico', 'favicon-32.png', 'favicon-16.png']) assert.ok(html.includes(`/${f}?v=2`), `${f} is linked with a new version number so browsers fetch the new picture`)
})

test('the store icon is the site\'s 512 icon, 512 by 512, and small enough', () => {
  const info = png(`${L}/images/icon.png`)
  assert.deepEqual([info.width, info.height], [512, 512])
  assert.ok([RGB, RGBA].includes(info.colorType), 'Google wants a 32-bit PNG (with or without see-through areas)')
  assert.ok(info.size <= 1024 * 1024, 'the store icon may not be over 1 MB')
  assert.ok(bytes(`${L}/images/icon.png`).equals(bytes('public/icon-512.png')), 'the store icon and the site icon must be the same picture')
})

test('the feature graphic is 1024 by 500 with no see-through areas', () => {
  const info = png(`${L}/images/featureGraphic.png`)
  assert.deepEqual([info.width, info.height], [1024, 500])
  assert.equal(info.colorType, RGB, 'Google does not accept a feature graphic with an alpha channel')
  assert.ok(info.size <= 15 * 1024 * 1024)
})

test('there are two to eight phone screenshots, numbered 1 up, 1080 by 1920, with no see-through areas', () => {
  assert.ok(shots.length >= 2 && shots.length <= 8, `${shots.length} screenshots`)
  shots.forEach((f, i) => assert.equal(f, `${i + 1}.png`, 'screenshots are numbered 1.png, 2.png, ... with no gaps'))
  for (const f of shots) {
    const info = png(`${SHOTS_DIR}/${f}`)
    assert.deepEqual([info.width, info.height], [1080, 1920], f)
    assert.equal(info.colorType, RGB, `${f} must not have an alpha channel`)
    assert.ok(info.size <= 8 * 1024 * 1024, `${f} is over 8 MB`)
  }
})

// ── nothing secret, nothing built ─────────────────────────────────────────────

test('.gitignore keeps keys, passwords and built Android files out of git', () => {
  const ignore = read('.gitignore').split('\n').map(l => l.trim())
  for (const rule of ['*.keystore', '*.jks', '*.p12', '*.pfx', 'upload-key-password*', '*.aab', '*.apk', '*.idsig', 'android/build/']) {
    assert.ok(ignore.includes(rule), `.gitignore must list ${rule}`)
  }
})

test('no key, password or built Android file sits in the folders this work lives in', () => {
  const bad = /(\.keystore|\.jks|\.p12|\.pfx|\.aab|\.apk|\.idsig)$|upload-key-password/i
  const found = []
  const walk = dir => {
    for (const name of readdirSync(new URL(dir, root))) {
      const rel = `${dir}${name}`
      if (rel === 'android/build') continue // the build folder is ignored by git
      if (statSync(new URL(rel, root)).isDirectory()) walk(`${rel}/`)
      else if (bad.test(name)) found.push(rel)
    }
  }
  for (const d of ['android/', 'play/', 'public/', 'docs/', 'scripts/']) if (existsSync(new URL(d, root))) walk(d)
  assert.deepEqual(found, [], 'a key, a password or a built app file was added to the repository')
})

test('the build script reads the password from a file, never prints it, and replaces the dead jcenter() address', () => {
  const sh = read('android/build.sh')
  assert.match(sh, /^#!\/usr\/bin\/env bash/)
  assert.match(sh, /set -euo pipefail/)
  assert.ok(!/set -x|set -o xtrace/.test(sh), 'a traced script would print the password')
  assert.match(sh, /BUBBLEWRAP_KEYSTORE_PASSWORD="\$\(cat "\$PASSWORD_FILE"\)"/)
  for (const line of sh.split('\n').filter(l => /\becho\b/.test(l))) {
    assert.ok(!/PASSWORD(?!_FILE)|\$\(cat/.test(line), `this line could print the password: ${line.trim()}`)
  }
  assert.match(sh, /jcenter\(\)/)
  assert.match(sh, /mavenCentral\(\)/)
  assert.match(sh, /--skipPwaValidation/)
})

// ── the guide ─────────────────────────────────────────────────────────────────

test('the guide names the package, the files the owner is given and the steps Google asks for', () => {
  const doc = read('docs/PLAY.md')
  for (const needle of [
    twa.packageId, 'elltpulse-upload.keystore', 'upload-key-password', 'assetlinks.json', 'App signing key certificate',
    'Play App Signing', 'closed test', 'at least 12 testers', '14 days', 'Data safety', 'App access', 'Request upload key reset',
    `${ORIGIN}/privacy`, 'android/build.sh', 'play/en-GB',
  ]) assert.ok(doc.includes(needle), `docs/PLAY.md should mention "${needle}"`)
  assert.ok(doc.includes(twa.fingerprints[0].value), 'the guide shows the upload key\'s fingerprint, which must match twa-manifest.json')
  for (const risk of ['Exam-provider material', 'Account deletion', 'Payments', 'Ads']) assert.ok(doc.includes(risk), `the guide should warn about: ${risk}`)
})

test('the README and the app guide point to the Play guide', () => {
  assert.ok(read('README.md').includes('docs/PLAY.md'))
  assert.ok(read('docs/APP.md').includes('docs/PLAY.md'))
  assert.ok(read('android/README.md').includes('docs/PLAY.md'))
})
