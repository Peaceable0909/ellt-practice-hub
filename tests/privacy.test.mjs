// The privacy page makes promises ("no analytics scripts", who receives what). These tests tie
// those promises to the files that could break them, so a new script or font host cannot slip in
// without someone updating the page.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const read = p => readFileSync(new URL('../' + p, import.meta.url), 'utf8')
const privacy = read('src/components/game/Privacy.jsx')
const indexHtml = read('index.html')
const indexCss = read('src/index.css')

test('no external script is loaded by the page shell (the privacy page says there are no analytics scripts from other companies)', () => {
  // The one tag that names another site is Google's AdSense tag, kept switched off with type="text/plain": the browser neither
  // downloads nor runs it. src/lib/adsense.js turns it on only when the owner has switched ads on and the visitor allowed them,
  // the privacy page says so ("Ads from Google"), and tests/adsense.test.mjs holds all of that to the code.
  const external = [...indexHtml.matchAll(/<script\b[^>]*\bsrc\s*=\s*["'](https?:)?\/\/[^"']+["'][^>]*>/gi)].map(m => m[0])
    .filter(tag => !/\btype\s*=\s*["']text\/plain["']/i.test(tag))
  assert.deepEqual(external, [], 'an external <script> in index.html needs a privacy page update first')
})

test('every outside host the page shell loads from is named on the privacy page', () => {
  const hosts = new Set()
  for (const text of [indexHtml, indexCss]) {
    for (const m of text.matchAll(/https?:\/\/([a-z0-9.-]+)/gi)) hosts.add(m[1].toLowerCase())
  }
  // Hosts that are only used as identifiers or documentation, not requested by visitors' browsers.
  const ignored = new Set(['www.w3.org', 'schema.org'])
  const loaded = [...hosts].filter(h => !ignored.has(h))
  const known = { 'fonts.googleapis.com': 'Google Fonts', 'fonts.gstatic.com': 'Google Fonts', 'pagead2.googlesyndication.com': 'Google AdSense' }
  for (const h of loaded) {
    assert.ok(known[h], `index.html or index.css loads from ${h}; add it to this list and to the privacy page`)
    assert.ok(privacy.includes(known[h]), `the privacy page must mention ${known[h]} because the site loads from ${h}`)
  }
})

test('the privacy page keeps its core promises in plain words', () => {
  for (const phrase of ['do not sell', 'mentor', 'Supabase', 'Vercel', 'Cloudflare', 'delete', '13']) {
    assert.ok(privacy.includes(phrase), `the privacy page should still say "${phrase}"`)
  }
})

test('lessons that wait on the device are disclosed, and the page says what Learn keeps', () => {
  const pending = read('src/lib/learn/pending.js')
  assert.ok(pending.includes('ellt-learn-pending'), 'the waiting-lessons key moved: update this test and the privacy page together')
  assert.ok(privacy.includes('lessons that could not be sent yet'), 'the privacy page must say unsent lessons are kept on the device')
  assert.ok(privacy.includes('your lessons (which ones you finished'), 'the privacy page must list lessons among what we keep')
})

test('the buddy is disclosed, and mentors seeing it and the full-course status is said out loud', () => {
  assert.ok(privacy.includes('Your buddy'), 'the privacy page must list the buddy among what we keep')
  assert.ok(privacy.includes('your mentor sees it next to your name'), 'the privacy page must say mentors see the buddy')
  assert.ok(privacy.includes('whether you have the full course'), 'the privacy page must say mentors see who has the full course')
  assert.ok(read('src/lib/mentorInsights.js').includes('avatar: readAvatar'), 'mentors no longer receive the buddy: update this test and the page together')
  assert.ok(read('src/lib/mentorInsights.js').includes('unlock: readUnlock'), 'mentors no longer receive the unlock: update this test and the page together')
})

test('every payment provider the code can use is named on the privacy page, with what it receives', () => {
  const names = { 'stripe.js': 'Stripe', 'paystack.js': 'Paystack', 'flutterwave.js': 'Flutterwave' }
  const shared = new Set(['config.js', 'crypto.js', 'grant.js'])      // not providers
  for (const f of readdirSync(new URL('../src/lib/payments/', import.meta.url)).filter(f => f.endsWith('.js') && !shared.has(f))) {
    assert.ok(names[f], `src/lib/payments/${f} is a new payment provider: name it in this test and on the privacy page first`)
    assert.ok(privacy.includes(names[f]), `the privacy page must name ${names[f]}`)
  }
  assert.ok(privacy.includes('card details'), 'the privacy page must say where card details are typed and that we never get them')
})

test('what is sent to each payment provider is what the privacy page says', () => {
  const checkoutOf = file => {
    const src = read(`src/lib/payments/${file}`)
    const from = src.indexOf('export async function createCheckout')
    return src.slice(from, src.indexOf('export async function verifyPayment', from))
  }
  assert.ok(!/email/i.test(checkoutOf('stripe.js')), 'Stripe now receives an email address: say so on the privacy page, then update this test')
  assert.ok(/email/i.test(checkoutOf('paystack.js')) && /email/i.test(checkoutOf('flutterwave.js')) && privacy.includes('Paystack and Flutterwave receive your email address'), 'Paystack and Flutterwave need the email address, and the page must say so')
  for (const file of ['stripe.js', 'paystack.js', 'flutterwave.js']) {
    assert.ok(!/full_name|user_metadata|phone/i.test(checkoutOf(file)), `${file} sends more about the student than the privacy page says`)
  }
})

test('the note of a payment in progress is kept on the device only briefly, and the page says so', () => {
  const api = read('src/lib/unlockApi.js')
  assert.ok(api.includes("'ellt-unlock-pending'"), 'the pending-payment key moved: update this test and the privacy page together')
  assert.match(api, /PENDING_MAX_AGE_MS = 24 \* 60 \* 60 \* 1000/, 'the note is kept for up to a day; the privacy page says "up to a day"')
  assert.ok(privacy.includes('a note of the payment you started') && privacy.includes('kept for up to a day'))
})

test('what we keep about a payment is what the privacy page lists (date, amount, reference), not more', () => {
  const access = read('src/lib/learn/access.js')
  const keeps = access.slice(access.indexOf('export function readUnlock'), access.indexOf('export const unlockOf'))
  for (const field of ['raw.at', 'raw.provider', 'raw.ref', 'raw.amount', 'raw.currency']) assert.ok(keeps.includes(field), `readUnlock no longer reads ${field}`)
  assert.ok(!/card|pan|cvv|name|address/i.test(keeps.replace(/raw\.provider|provider/g, '')), 'a record of a payment must never hold card or personal details')
  assert.ok(privacy.includes('that you paid, the amount, the date and the payment provider'), 'the privacy page must list what is kept about a payment')
})

test('the ad before a new unit is disclosed: what it is, that no ad network is involved, and what is kept on the device', () => {
  const adBreak = read('src/lib/learn/adBreak.js')
  const page = read('src/components/learn/AdBreak.jsx')
  assert.ok(adBreak.includes("'ellt-ads-seen:'"), 'the key that remembers watched ads moved: update this test and the privacy page together')
  assert.ok(privacy.includes('which units you have already watched the ad for'), 'the privacy page must say a list of watched units is kept on the device')
  assert.ok(privacy.includes('id="ads"') && page.includes('/privacy#ads'), 'the ad page links to the privacy page section about ads')
  for (const phrase of ['Ads before a new unit', 'No advertising network is involved', 'do not load scripts from advertisers', 'we do not share your results with them', 'Mentors and anyone who has bought the full course do not see it']) {
    assert.ok(privacy.includes(phrase), `the privacy page should say "${phrase}"`)
  }
  // the promises, tied to the code that could break them
  assert.ok(!/<script|createElement\(\s*['"]script|<iframe|document\.write|\.src\s*=/i.test(page), 'the ad page must not load a script or a page from anyone else: update the privacy page before it does')
  assert.ok(/<img[^>]*referrerPolicy="no-referrer"/.test(page), 'the picture is asked for without telling its host which page the student was on')
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon/.test(page + adBreak), 'nothing about the ad is sent anywhere: it stays on the device')
  const stored = adBreak.slice(adBreak.indexOf('export function writeSeen'), adBreak.indexOf('export const addSeen'))
  assert.ok(/JSON\.stringify\(cleanUnits\(units\)\)/.test(stored), 'only unit names are written to the device')
})
