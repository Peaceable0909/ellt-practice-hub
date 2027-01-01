// Google AdSense: what is connected, what stays switched off, and whether the pages tell the truth about both.
//
// The rule the code keeps (src/lib/adsense.js): Google's ad code is in index.html as an inert tag, and becomes a real script only when
// the owner has switched ads on (build variable VITE_ADSENSE_LIVE=true) AND the visitor tapped "Allow ads" on a page that can carry ads.
// The Privacy, Cookies, Terms and Help pages describe both states, so these tests draw each page twice, with ads off and with ads on.
// See docs/ADSENSE.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import {
  ADSENSE_CLIENT, ADS_TXT_LINE, ADS_LIVE, AD_PAGE_PREFIXES, CONSENT_KEY, CONSENT_VERSION,
  adsLive, adsAllowedOn, loadAdScript, readChoice, saveChoice, shouldLoadAds,
} from '../src/lib/adsense.js'
import { PRIVATE_PATHS } from '../src/lib/seo.js'
import { TRUST_PATHS } from '../src/lib/trust.js'
import { STORAGE_ITEMS } from '../src/lib/trustData.js'
import { renderPage, visibleText } from './helpers/render.mjs'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const indexHtml = read('index.html')
const LIVE = { VITE_ADSENSE_LIVE: 'true' }
const OFF = {}

const PAGES = {
  privacy: 'src/components/game/Privacy.jsx',
  cookies: 'src/components/trust/Cookies.jsx',
  terms: 'src/components/trust/Terms.jsx',
  help: 'src/components/trust/Help.jsx',
  footer: 'src/components/SiteFooter.jsx',
  choice: 'src/components/AdChoice.jsx',
}
const text = async (file, { env = OFF, route = '/', props } = {}) => visibleText(await renderPage(file, { env, route, props }))

// ── what is connected ─────────────────────────────────────────────────────────────────────────────

test('the publisher ID is the same in the code, in ads.txt and in the head of every page', () => {
  assert.equal(ADSENSE_CLIENT, 'ca-pub-9621185672226779')
  assert.equal(ADS_TXT_LINE, 'google.com, pub-9621185672226779, DIRECT, f08c47fec0942fa0')
  assert.equal(ADS_TXT_LINE, `google.com, ${ADSENSE_CLIENT.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`)
  // ads.txt sits at the root of the site (public/ is copied there) and holds exactly Google's line
  assert.equal(read('public/ads.txt'), `${ADS_TXT_LINE}\n`)
  // the three ways Google lets a site prove it is yours: the meta tag, the ads.txt line and its own script tag
  assert.ok(indexHtml.includes(`<meta name="google-adsense-account" content="${ADSENSE_CLIENT}" />`), 'the account meta tag is missing from index.html')
  assert.ok(indexHtml.includes(`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`))
})

test('Google\'s script tag is in the head but cannot download or run until the code turns it on', () => {
  const tags = [...indexHtml.matchAll(/<script\b[^>]*>/gi)].map(m => m[0])
  const ad = tags.filter(t => /adsbygoogle|googlesyndication/i.test(t))
  assert.equal(ad.length, 1, 'exactly one tag names Google\'s ad script')
  assert.match(ad[0], /\btype="text\/plain"/, 'without type="text/plain" the browser would load Google\'s script on every page, before anyone is asked')
  assert.match(ad[0], /\bdata-ellt-ads\b/, 'loadAdScript finds the tag by this marker')
  assert.match(ad[0], /\bcrossorigin="anonymous"/)
  const head = indexHtml.slice(indexHtml.indexOf('<head'), indexHtml.indexOf('</head>'))
  assert.ok(head.includes(ad[0]), 'Google asks for the tag between <head> and </head>')
  // every other script in the page shell is the app itself, plus one short inline script that sets the theme before the page is drawn
  const running = tags.filter(t => !/\btype="text\/plain"/.test(t))
  const withSource = running.filter(t => /\bsrc=/.test(t))
  assert.equal(withSource.length, 1)
  assert.match(withSource[0], /type="module" src="\/src\/main\.jsx"/)
  assert.equal(running.length - withSource.length, 1, 'one inline script')
  const inline = indexHtml.match(/<script>([\s\S]*?)<\/script>/)[1]
  assert.ok(!/https?:|fetch|XMLHttpRequest|sendBeacon|\.src\b|import\(/.test(inline), 'the inline script only reads this device\'s own storage: it loads and sends nothing')
})

test('nothing else in the project names Google\'s ad script, and no file the site serves fetches from Google\'s ad hosts', () => {
  const textFiles = (dir, out = []) => {
    for (const name of readdirSync(new URL(`${dir}/`, root))) {
      const rel = `${dir}/${name}`
      if (statSync(new URL(rel, root)).isDirectory()) textFiles(rel, out)
      else if (/\.(js|jsx|mjs|json|html|css|txt|webmanifest)$/.test(name)) out.push(rel)
    }
    return out
  }
  const ALLOWED = { 'index.html': ['adsbygoogle', 'googlesyndication'], 'src/lib/adsense.js': ['googlesyndication'] }
  for (const file of [...textFiles('src'), ...textFiles('public'), ...textFiles('api'), ...textFiles('worker'), 'vite.config.js', 'index.html']) {
    const body = read(file).toLowerCase()
    for (const word of ['adsbygoogle', 'googlesyndication', 'doubleclick', 'googleadservices', 'adservice.google']) {
      if (body.includes(word)) assert.ok((ALLOWED[file] || []).includes(word), `${file} mentions ${word}: ads from Google may only be wired in through src/lib/adsense.js (docs/ADSENSE.md)`)
    }
  }
  // the headers the site sends never pre-approve Google's ad hosts for scripts (there is no Content-Security-Policy to widen)
  assert.ok(!/googlesyndication|doubleclick/i.test(read('public/_headers')))
})

// ── the switch ────────────────────────────────────────────────────────────────────────────────────

test('ads are live only when the build variable says exactly "true"', () => {
  for (const on of ['true', 'TRUE', ' True ']) assert.equal(adsLive({ VITE_ADSENSE_LIVE: on }), true, on)
  // (build variables always arrive as text, so only strings matter; the others are here to show nothing odd turns ads on)
  for (const off of ['false', 'yes', '1', 'on', 'enabled', '', ' ', 'truee', 'not true', undefined, null, 0]) {
    assert.equal(adsLive({ VITE_ADSENSE_LIVE: off }), false, String(off))
  }
  assert.equal(adsLive({}), false)
  assert.equal(adsLive(undefined), false, 'no build variables at all means off (this is also what Node sees)')
  assert.equal(ADS_LIVE, false, 'the tests run with ads off')
})

test('the visitor\'s choice is remembered with its date, and anything unreadable counts as "not chosen"', () => {
  const memory = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), m } }
  const store = memory()
  assert.equal(readChoice(store), null, 'nothing saved yet')
  assert.equal(saveChoice(store, 'yes', new Date('2026-12-19T23:59:00Z')), 'yes')
  assert.deepEqual(JSON.parse(store.m.get(CONSENT_KEY)), { ads: 'yes', at: '2026-12-19', v: CONSENT_VERSION })
  assert.equal(readChoice(store), 'yes')
  assert.equal(saveChoice(store, 'no'), 'no')
  assert.equal(readChoice(store), 'no')
  // anything that is not a clear yes is saved as no: the safe side
  for (const odd of ['maybe', '', undefined, null, true, 'YES']) assert.equal(saveChoice(memory(), odd), 'no', String(odd))
  // old wording, damaged data, a different shape: ask again
  for (const stored of ['not json', '{"ads":"yes"}', `{"ads":"yes","v":${CONSENT_VERSION + 1}}`, `{"ads":"maybe","v":${CONSENT_VERSION}}`, 'null', '"yes"', '[]']) {
    assert.equal(readChoice({ getItem: () => stored }), null, stored)
  }
  // a browser that blocks storage must not break the page
  const blocked = { getItem() { throw new Error('blocked') }, setItem() { throw new Error('blocked') } }
  assert.equal(readChoice(blocked), null)
  assert.equal(saveChoice(blocked, 'yes'), 'yes')
})

test('only pages with something to read can carry ads, never the app, the legal pages, the Daily 5 or the home page', () => {
  assert.deepEqual(AD_PAGE_PREFIXES, ['/library'], 'adding a page type here is a decision: update the privacy page and docs/ADSENSE.md in the same change')
  for (const ok of ['/library', '/library/', '/library/grammar/present-perfect']) assert.equal(adsAllowedOn(ok), true, ok)
  for (const no of ['/', '', '/library-old', '/libraryx', '/play', '/privacy', '/privacy#google-ads', ...TRUST_PATHS, ...PRIVATE_PATHS.map(p => p.replace(/\/$/, '')), '/today/session/1/a', '/learn/unit-1', '/practice/writing', '/mentor/students']) {
    assert.equal(adsAllowedOn(no), false, no)
  }
  assert.equal(adsAllowedOn(undefined), false)
  assert.equal(adsAllowedOn(null), false)
  // a prefix must never cover a page the rule above forbids
  for (const prefix of AD_PAGE_PREFIXES) {
    assert.match(prefix, /^\/[a-z][a-z-]*$/)
    for (const path of ['/', '/play', '/privacy', ...TRUST_PATHS]) assert.ok(path !== prefix && !path.startsWith(`${prefix}/`), `${path} is under the ad prefix ${prefix}`)
    for (const priv of PRIVATE_PATHS) assert.ok(!priv.startsWith(prefix) && !prefix.startsWith(priv.replace(/\/$/, '')), `${priv} clashes with the ad prefix ${prefix}`)
  }
})

test('Google\'s code needs all three: ads switched on, a "yes" from the visitor, and a page that can carry ads', () => {
  for (const live of [true, false]) for (const choice of ['yes', 'no', null]) for (const pathname of ['/library/x', '/cookies']) {
    const expected = live && choice === 'yes' && pathname === '/library/x'
    assert.equal(shouldLoadAds({ live, choice, pathname }), expected, JSON.stringify({ live, choice, pathname }))
  }
  assert.equal(shouldLoadAds({ live: 'true', choice: 'yes', pathname: '/library' }), true, 'any truthy "live" counts, but only the build variable ever sets it')
  assert.equal(shouldLoadAds({}), false)
})

/** A just-enough stand-in for the browser's document: the inert tag, a head to append to, and a way to make a tag. */
function fakeDocument(inertSrc) {
  const head = []
  const inert = inertSrc == null ? null : { getAttribute: name => (name === 'src' ? inertSrc : null) }
  return {
    head: { appendChild: el => head.push(el) },
    createElement: () => ({ attrs: {}, setAttribute(k, v) { this.attrs[k] = v } }),
    querySelector: sel => (sel === 'script[data-ellt-ads-loaded]' ? head.find(el => 'data-ellt-ads-loaded' in el.attrs) || null : sel === 'script[data-ellt-ads]' ? inert : null),
    added: head,
  }
}

test('turning the inert tag into a real script happens once, and only for Google\'s own address', () => {
  const src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${ADSENSE_CLIENT}`
  const doc = fakeDocument(src)
  assert.equal(loadAdScript(doc), true)
  assert.equal(loadAdScript(doc), true, 'asking again is harmless')
  assert.equal(doc.added.length, 1, 'one script, however many times it is asked for')
  assert.equal(doc.added[0].src, src)
  assert.equal(doc.added[0].async, true)
  assert.equal(doc.added[0].crossOrigin, 'anonymous')
  assert.ok('data-ellt-ads-loaded' in doc.added[0].attrs)

  for (const bad of ['https://evil.example/adsbygoogle.js', 'http://pagead2.googlesyndication.com/x.js', 'https://pagead2.googlesyndication.com.evil.example/x.js', '', 'javascript:alert(1)', '//pagead2.googlesyndication.com/x.js']) {
    const other = fakeDocument(bad)
    assert.equal(loadAdScript(other), false, bad)
    assert.equal(other.added.length, 0, `${bad} must not become a script`)
  }
  const none = fakeDocument(null)
  assert.equal(loadAdScript(none), false, 'no inert tag, nothing to turn on')
  assert.equal(none.added.length, 0)
})

test('the choice is listed on the cookies page as something kept on the device', () => {
  const item = STORAGE_ITEMS.find(i => i.key === CONSENT_KEY)
  assert.ok(item, 'the choice about ads must be one of the items on the Cookies page')
  assert.equal(item.kind, 'local')
  assert.equal(item.file, 'src/lib/adsense.js')
  assert.ok(read(item.file).includes(item.proof))
})

test('the code that shows the choice is only reachable when ads are live, and loads nothing before then', () => {
  const footer = read(PAGES.footer)
  assert.match(footer, /const AdChoice = lazy\(\(\) => import\('\.\/AdChoice'\)\)/, 'AdChoice is loaded on demand, not shipped to everyone')
  const uses = [...footer.matchAll(/<AdChoice\b/g)].length
  assert.equal(uses, 1)
  // "any ads live" is Google's switch or Adsterra's banner switch (src/lib/adsterra.js, tests/adsterra.test.mjs): the box and the button exist for either company and for no other reason
  assert.match(footer, /\{ANY_ADS_LIVE && <Suspense fallback=\{null\}><AdChoice \/><\/Suspense>\}/)
  assert.match(footer, /\{ANY_ADS_LIVE && col\.heading === 'Legal' && \(/, 'the "Cookie settings" button exists only when ads are live')
  assert.match(read('src/lib/adsterra.js'), /export const ANY_ADS_LIVE = ADS_LIVE \|\| ADSTERRA_LIVE\b/, 'ANY_ADS_LIVE is exactly Google\'s switch or Adsterra\'s, nothing else')
  // nobody else imports it
  for (const file of ['src/App.jsx', 'src/main.jsx', 'src/components/game/PublicShell.jsx', 'src/components/trust/Doc.jsx']) assert.ok(!/AdChoice/.test(read(file)), `${file} must not use AdChoice directly`)
  const choice = read(PAGES.choice)
  assert.ok(!/\bfetch\(|XMLHttpRequest|sendBeacon|document\.cookie/.test(choice), 'the choice box never sends anything anywhere and never writes a cookie')
  assert.ok(/shouldLoadAds\(\{ live: ADS_LIVE, choice, pathname \}\)\) loadAdScript\(\)/.test(choice), 'the only call that loads Google\'s code is guarded by shouldLoadAds')
  assert.equal([...read('src/components/AdChoice.jsx').matchAll(/loadAdScript\(/g)].length, 1)
})

// ── what the pages say, with ads off ─────────────────────────────────────────────────────────────

test('with ads off, the pages say Google ads are connected but switched off, and the footer has no cookie button', async () => {
  const privacy = await text(PAGES.privacy, { route: '/privacy' })
  assert.ok(privacy.includes('Ads from Google'))
  assert.ok(privacy.includes('connected to Google AdSense'))
  assert.ok(privacy.includes('no Google ad code is loaded or run on any page'))
  assert.ok(privacy.includes('no advertising or tracking code runs on this site'))
  assert.ok(privacy.includes('We set no cookies of our own, we do not use advertising or tracking cookies, and we do not run analytics scripts from other companies.'))
  assert.ok(!privacy.includes('Allow ads') && !privacy.includes('Cookie settings'), 'there is no choice to describe while ads are off')

  const cookiesHtml = await renderPage(PAGES.cookies, { route: '/cookies' })
  const cookies = visibleText(cookiesHtml)
  assert.ok(cookies.includes('does not set cookies of its own'))
  assert.ok(cookies.includes('Ads from Google are connected but switched off, so no advertising cookies are set'))
  assert.match(cookiesHtml, /<h2[^>]*>Why there is no cookie banner<\/h2>/)
  assert.ok(!/<h2[^>]*>(Your choice about ads|Cookies from Google, if you allow ads)<\/h2>/.test(cookiesHtml), 'the sections about the live choice are not shown while ads are off')
  assert.ok(!cookies.includes('Cookie settings'))
  // the item that would remember the choice is listed either way, and says it is only written when ads are on
  assert.ok(cookies.includes('ellt-consent') && cookies.includes('only written when the site asks (when ads are switched on)'))

  const help = await text(PAGES.help, { route: '/help' })
  assert.ok(help.includes('Does ELLTPulse show ads?') && help.includes('Ads from Google are connected but switched off'))

  const footer = await text(PAGES.footer, { route: '/privacy' })
  assert.ok(!footer.includes('Cookie settings'))
})

test('the terms mention ads in both states, and describe Google\'s as opt-in', async () => {
  for (const env of [OFF, LIVE]) {
    const terms = await text(PAGES.terms, { env, route: '/terms' })
    assert.ok(terms.includes('ads from Google that load only if you allow them'), JSON.stringify(env))
    assert.ok(terms.includes('Later units could cost a one-time payment'))
  }
})

// ── what the pages say, with ads on ──────────────────────────────────────────────────────────────

test('with ads on, the privacy page describes the cookies, the choice and how to opt out, and the old "no advertising" claims are gone', async () => {
  const html = await renderPage(PAGES.privacy, { env: LIVE, route: '/privacy' })
  const privacy = visibleText(html)
  for (const phrase of [
    'Ads from Google', 'Google AdSense', 'Allow ads', 'No thanks', 'Cookie settings', 'ellt-consent', 'cookies and similar identifiers',
    'based on your earlier visits to this site and to other websites', 'We do not give Google your name, your email address, your results or your answers',
    'We set no cookies of our own and we do not run analytics scripts from other companies', 'Google, if you allow ads',
  ]) assert.ok(privacy.includes(phrase), `the privacy page should say "${phrase}" when ads are on`)
  for (const gone of ['no advertising or tracking code runs on this site', 'we do not use advertising or tracking cookies', 'there are no advertising trackers', 'we do not share it with advertisers', 'no Google ad code is loaded or run on any page']) {
    assert.ok(!privacy.includes(gone), `"${gone}" is not true once Google ads can run`)
  }
  for (const url of ['https://adssettings.google.com', 'https://www.aboutads.info', 'https://policies.google.com/technologies/partner-sites']) {
    assert.ok(html.includes(`href="${url}"`), `opt-out link ${url}`)
  }
  for (const [tag] of html.matchAll(/<a\b[^>]*href="https?:\/\/[^"]+"[^>]*>/g)) assert.ok(/rel="noopener noreferrer"/.test(tag), `an outside link needs rel="noopener noreferrer": ${tag}`)
  assert.ok(html.includes('id="google-ads"') && html.includes('id="ads"'), 'both ad sections have an address to link to')
})

test('with ads on, the cookies and help pages explain the choice', async () => {
  const html = await renderPage(PAGES.cookies, { env: LIVE, route: '/cookies' })
  const cookies = visibleText(html)
  for (const phrase of ['does not set cookies of its own', 'Cookie settings', 'Allow ads', 'No thanks', 'the page reloads so that Google\'s code is gone']) {
    assert.ok(cookies.includes(phrase), `the cookies page should say "${phrase}" when ads are on`)
  }
  for (const heading of ['Cookies from Google, if you allow ads', 'Your choice about ads']) assert.match(html, new RegExp(`<h2[^>]*>${heading}</h2>`), `the section "${heading}" is shown when ads are on`)
  for (const gone of ['Ads from Google are connected but switched off', 'Why there is no cookie banner', 'There are no advertising or tracking cookies']) assert.ok(!cookies.includes(gone), gone)
  for (const [tag] of html.matchAll(/<a\b[^>]*href="https?:\/\/[^"]+"[^>]*>/g)) assert.ok(/rel="noopener noreferrer"/.test(tag), tag)
  assert.ok(cookies.includes('ellt-consent'), 'the choice itself is one of the listed items')

  const help = await text(PAGES.help, { env: LIVE, route: '/help' })
  assert.ok(help.includes('Does ELLTPulse show ads?') && help.includes('Sometimes.') && help.includes('Allow ads'))
})

test('with ads on, the footer gets a Cookie settings button in the Legal column, and only there', async () => {
  const html = await renderPage(PAGES.footer, { env: LIVE, route: '/privacy' })
  const buttons = [...html.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)]
  assert.equal(buttons.length, 1)
  assert.equal(buttons[0][1], 'Cookie settings')
  assert.ok(/<button type="button" class="sf-btn">/.test(buttons[0][0]))
  const legal = html.slice(html.indexOf('>Legal<'))
  assert.ok(legal.includes('Cookie settings'), 'the button belongs to the Legal column')
  assert.ok(!html.slice(0, html.indexOf('>Legal<')).includes('Cookie settings'))
})

// ── the choice box ───────────────────────────────────────────────────────────────────────────────

test('the choice box appears only on pages that can carry ads, only when ads are live, with two equal buttons', async () => {
  for (const route of ['/library', '/library/', '/library/present-perfect']) {
    const html = await renderPage(PAGES.choice, { env: LIVE, route })
    assert.ok(html.includes('role="dialog"'), route)
    const buttons = [...html.matchAll(/<button\b[^>]*>([^<]*)<\/button>/g)].map(m => m[1])
    assert.deepEqual(buttons, ['Allow ads', 'No thanks'], `${route}: both answers, in the same style, and no Close button on a first visit`)
    assert.ok(html.includes('href="/cookies"'), 'the box links to the cookies page')
  }
  for (const route of ['/', '/play', '/privacy', '/cookies', '/terms', '/help', '/today', '/learn/unit-1', '/practice/writing', '/mentor', '/library-old']) {
    assert.equal(await renderPage(PAGES.choice, { env: LIVE, route }), '', `${route} must never show the box on its own`)
  }
  assert.equal(await renderPage(PAGES.choice, { env: OFF, route: '/library' }), '', 'with ads off there is nothing to ask')
  // the two buttons carry the same style, so "No thanks" is as easy to tap as "Allow ads"
  const source = read(PAGES.choice)
  assert.ok(/style=\{button\} onClick=\{\(\) => choose\('yes'\)\}/.test(source) && /style=\{button\} onClick=\{\(\) => choose\('no'\)\}/.test(source))
})

test('the notes for the owner exist and say how to switch ads on', () => {
  assert.ok(existsSync(new URL('docs/ADSENSE.md', root)))
  const doc = read('docs/ADSENSE.md')
  for (const word of ['VITE_ADSENSE_LIVE', 'ads.txt', 'Meta tag', 'AD_PAGE_PREFIXES', 'consent']) assert.ok(doc.includes(word), `docs/ADSENSE.md should mention ${word}`)
  assert.ok(read('.env.example').includes('VITE_ADSENSE_LIVE'), 'the build variable is listed in .env.example')
})
