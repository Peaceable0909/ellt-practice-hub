// What search engines and link previews are told about each public page (src/lib/seo.js), and how the app starts on a page that came
// ready-made (src/lib/boot.js, src/lib/lazyPage.js). Pure code, no browser. The built site itself is checked in tests/seo-build.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { TRUST_PAGES, TRUST_PATHS } from '../src/lib/trust.js'
import { TOPIC_PAGES, TOPIC_PATHS, TOPICS_PUBLISHED } from '../src/lib/topics.js'
import {
  APP_PATHS, DEFAULT_ORIGIN, NOT_FOUND_TEXT, PAGES, PRIVATE_PATHS, PUBLIC_PATHS, SHELL_TEXT,
  applyHead, buildHead, buildJsonLd, buildRobots, buildSitemap, canonicalUrl, cleanPath, headHtml, isAppPath, jsonLdText, pageFor, siteOrigin,
} from '../src/lib/seo.js'
import { canShowAtOnce, consumeTakeOver, hasStoredSession, markTakeOver, pageKind } from '../src/lib/boot.js'
import lazyPage from '../src/lib/lazyPage.js'
import { isTemporaryHost } from '../src/lib/siteHosts.js'
import { fileOf, verificationToken } from '../scripts/prerender.mjs'

const read = rel => readFileSync(new URL(`../${rel}`, import.meta.url), 'utf8')

// ── the address of the site ───────────────────────────────────────────────────────────────────────

test('the site address is the real domain unless SITE_URL is a plain https address', () => {
  assert.equal(DEFAULT_ORIGIN, 'https://elltpulse.com')
  assert.equal(siteOrigin(undefined), DEFAULT_ORIGIN)
  assert.equal(siteOrigin(''), DEFAULT_ORIGIN)
  assert.equal(siteOrigin('https://staging.example.org'), 'https://staging.example.org')
  assert.equal(siteOrigin(' https://staging.example.org/// '), 'https://staging.example.org', 'spaces and closing slashes go')
  assert.equal(siteOrigin('https://localhost:8443'), 'https://localhost:8443')
  for (const bad of ['http://elltpulse.com', 'elltpulse.com', 'https://a.test/path', 'https://a.test?x=1', 'https://a.test#x', 'https://user:pw@a.test', '//a.test', 'javascript:alert(1)', 'https://exa mple.test', 'https://', null, 42]) {
    assert.equal(siteOrigin(bad), DEFAULT_ORIGIN, `${bad} must not become the site address`)
  }
})

test('a host\'s temporary address is never the site address, even when SITE_URL says so', () => {
  // The Cloudflare setting SITE_URL once held the workers.dev address, and for a while the library pages and the sitemap named it as the site
  for (const temporary of ['https://my-site.someone.workers.dev', 'https://my-site.pages.dev', 'https://my-site.vercel.app', 'https://my-site.netlify.app', 'https://MY-SITE.Workers.Dev/', 'https://my-site.someone.workers.dev:8443', 'https://workers.dev']) {
    assert.equal(siteOrigin(temporary), DEFAULT_ORIGIN, `${temporary} is a temporary address`)
  }
  for (const real of ['https://workers.dev.example.org', 'https://notworkers.dev', 'https://vercel.app.example.org', 'https://practice.example.org']) {
    assert.equal(siteOrigin(real), real, `${real} is a real domain`)
  }
  assert.ok(isTemporaryHost('a.b.workers.dev') && isTemporaryHost('A.VERCEL.APP') && !isTemporaryHost('elltpulse.com') && !isTemporaryHost('') && !isTemporaryHost(undefined))
})

// ── the list of public pages ──────────────────────────────────────────────────────────────────────

test('every public page is in the list, once, in the order the sitemap uses', () => {
  // the Learning Library's index is last: it is drawn from the database for each visit (src/lib/seo.js, worker/library.js), so it is `dynamic`
  assert.deepEqual(PUBLIC_PATHS, ['/', '/play', '/privacy', ...TRUST_PATHS, ...TOPIC_PATHS, '/library'])
  assert.deepEqual(PAGES.filter(p => p.dynamic).map(p => p.path), ['/library'], 'only the library is drawn from the database')
  assert.equal(new Set(PUBLIC_PATHS).size, PUBLIC_PATHS.length)
  for (const p of TRUST_PAGES) {
    const page = pageFor(p.path)
    assert.ok(page && page.title && page.description, `${p.path} needs a title and a description in src/lib/seo.js`)
    assert.equal(page.label, p.title, `${p.path}: the breadcrumb says the same as the footer link`)
  }
  for (const t of TOPIC_PAGES) {
    const page = pageFor(t.path)
    assert.ok(page, `${t.path} (a study guide) is missing from the list of public pages`)
    for (const key of ['title', 'description', 'label']) assert.equal(page[key], t[key], `${t.path}: ${key} in src/lib/seo.js differs from src/lib/topics.js`)
    assert.equal(page.schema, 'Article', `${t.path}: a study guide is an Article`)
    assert.equal(page.headline, t.headline); assert.equal(page.published, TOPICS_PUBLISHED)
  }
  assert.deepEqual(PAGES.map(p => p.path), PUBLIC_PATHS)
})

test('titles and descriptions are the right length, different on every page, and written for people', () => {
  const titles = new Set(), descriptions = new Set()
  for (const p of PAGES) {
    assert.ok(p.title.length >= 15 && p.title.length <= 60, `${p.path}: the title is ${p.title.length} characters (15 to 60)`)
    assert.ok(p.description.length >= 80 && p.description.length <= 160, `${p.path}: the description is ${p.description.length} characters (80 to 160)`)
    assert.ok(!titles.has(p.title.toLowerCase()), `${p.path}: the title is used twice`)
    assert.ok(!descriptions.has(p.description.toLowerCase()), `${p.path}: the description is used twice`)
    titles.add(p.title.toLowerCase()); descriptions.add(p.description.toLowerCase())
    assert.ok(p.title.includes('ELLTPulse'), `${p.path}: the title names the site`)
    assert.ok(!/[<>"]/.test(p.title + p.description), `${p.path}: no markup characters`)
    assert.ok(!/\s{2,}|^\s|\s$/.test(p.title + p.description), `${p.path}: stray spaces`)
    assert.equal((p.title.match(/\|/g) || []).length <= 1, true, `${p.path}: more than one "|" in the title`)
    assert.ok(!/best|#1|guaranteed|official|certified|approved by|partner/i.test(p.title + p.description), `${p.path}: do not promise what the site cannot, or claim a connection to an exam board`)
    assert.ok(['WebPage', 'AboutPage', 'ContactPage', 'Article', 'CollectionPage'].includes(p.schema), `${p.path}: unknown schema type ${p.schema}`)
  }
  assert.notEqual(pageFor('/').title, SHELL_TEXT.title)
  assert.ok(![...titles].includes(NOT_FOUND_TEXT.title.toLowerCase()))
})

test('the day each page changed is a real, past day, and matches the "Last updated" line where the page prints one', () => {
  const today = new Date().toISOString().slice(0, 10)
  for (const p of PAGES) {
    assert.match(p.modified, /^\d{4}-\d{2}-\d{2}$/, `${p.path}: modified must be YYYY-MM-DD`)
    assert.ok(!Number.isNaN(Date.parse(`${p.modified}T00:00:00Z`)) && p.modified >= '2026-01-01' && p.modified <= today, `${p.path}: ${p.modified} is not a day between 2026-01-01 and today`)
  }
  const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
  const files = { '/privacy': 'src/components/game/Privacy.jsx', '/terms': 'src/components/trust/Terms.jsx', '/cookies': 'src/components/trust/Cookies.jsx', '/ai': 'src/components/trust/AiUse.jsx', '/disclaimer': 'src/components/trust/Disclaimer.jsx', '/accessibility': 'src/components/trust/Accessibility.jsx', '/delete-account': 'src/components/trust/DeleteAccount.jsx' }
  for (const [path, file] of Object.entries(files)) {
    const m = read(file).match(/const UPDATED = '(\d{1,2}) ([A-Za-z]+) (\d{4})'/)
    assert.ok(m, `${file} no longer has a UPDATED date: update this test`)
    const iso = `${m[3]}-${String(months.indexOf(m[2]) + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
    assert.equal(pageFor(path).modified, iso, `${path} says "Last updated ${m[0].slice(18, -1)}", so its lastmod in src/lib/seo.js must be ${iso}`)
  }
})

// ── paths ─────────────────────────────────────────────────────────────────────────────────────────

test('cleanPath, pageFor, isAppPath and canonicalUrl', () => {
  assert.equal(cleanPath('/about/'), '/about')
  assert.equal(cleanPath('/about?x=1#y'), '/about')
  assert.equal(cleanPath(''), '/')
  assert.equal(cleanPath(undefined), '/')
  assert.equal(cleanPath('/'), '/')
  assert.equal(pageFor('/privacy/')?.path, '/privacy')
  assert.equal(pageFor('/Privacy'), null, 'addresses are case-sensitive')
  assert.equal(pageFor('/today'), null)
  assert.equal(pageFor('/'), PAGES[0])
  assert.equal(canonicalUrl('https://a.test', '/'), 'https://a.test/')
  assert.equal(canonicalUrl('https://a.test', '/about'), 'https://a.test/about')
  for (const p of APP_PATHS) { assert.ok(isAppPath(p)); assert.ok(isAppPath(`${p}/x/y`)); assert.ok(!isAppPath(`${p}x`)) }
  assert.ok(!isAppPath('/api/x'), 'the API is not the app')
  assert.deepEqual(PRIVATE_PATHS, [...APP_PATHS, '/api/'])
})

// ── the head of a page ────────────────────────────────────────────────────────────────────────────

const ORIGIN = 'https://elltpulse.com'
const FORBIDDEN_LD = /aggregateRating|"review"|"rating|ratingValue|reviewCount|"offers"|"sameAs"|"contactPoint"|"founder"|"award"/

test('a public page is told to be indexed, and has its own canonical address, share card and structured data', () => {
  for (const p of PAGES) {
    // a page that comes from the database is only listed once there is something on it ({ listed }); without that it says "noindex"
    const h = buildHead(p.path, ORIGIN, { listed: true })
    if (p.dynamic) assert.match(buildHead(p.path, ORIGIN).robots, /^noindex/, `${p.path}: empty, it must not be listed`)
    const url = p.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${p.path}`
    assert.equal(h.title, p.title)
    assert.equal(h.description, p.description)
    assert.equal(h.canonical, url)
    assert.match(h.robots, /^index, follow/)
    assert.ok(!/noindex|nofollow/.test(h.robots), `${p.path} would be hidden`)
    const og = Object.fromEntries(h.og), tw = Object.fromEntries(h.twitter)
    assert.equal(og['og:url'], url); assert.equal(og['og:type'], p.schema === 'Article' ? 'article' : 'website'); assert.equal(og['og:site_name'], 'ELLTPulse')
    assert.equal(og['og:description'], p.description); assert.ok(og['og:title'] && og['og:title'].length <= p.title.length)
    assert.equal(og['og:image'], `${ORIGIN}/og-image.jpg`); assert.equal(og['og:image:width'], '1200'); assert.equal(og['og:image:height'], '630'); assert.ok(og['og:image:alt'])
    assert.equal(tw['twitter:card'], 'summary_large_image'); assert.equal(tw['twitter:image'], og['og:image']); assert.equal(tw['twitter:title'], og['og:title'])
    assert.ok(h.jsonLd, `${p.path} has no structured data`)
  }
})

test('the signed-in app and the not-found page are told "noindex", with no canonical address and no structured data', () => {
  for (const [h, text] of [[buildHead('/today', ORIGIN), SHELL_TEXT], [buildHead('/learn/lesson/x', ORIGIN), SHELL_TEXT], [buildHead('/404', ORIGIN, { notFound: true }), NOT_FOUND_TEXT], [buildHead('/anything', ORIGIN, { notFound: true }), NOT_FOUND_TEXT]]) {
    assert.equal(h.robots, 'noindex, nofollow')
    assert.equal(h.canonical, '')
    assert.equal(h.jsonLd, null)
    assert.equal(h.title, text.title)
    assert.ok(!h.og.some(([k]) => k === 'og:url'), 'a page nobody should list has no address to share')
  }
  assert.equal(buildHead('/play', ORIGIN, { notFound: true }).robots, 'noindex, nofollow', 'notFound wins')
})

test('structured data says only what is true: a site, a page, a breadcrumb, and no ratings, reviews, prices or profiles', () => {
  const ids = new Set()
  for (const p of PAGES) {
    const ld = buildJsonLd(p, ORIGIN)
    assert.equal(ld['@context'], 'https://schema.org')
    assert.ok(Array.isArray(ld['@graph']) && ld['@graph'].length >= 2)
    const text = JSON.stringify(ld)
    assert.ok(!FORBIDDEN_LD.test(text), `${p.path}: structured data claims something we do not have`)
    const url = p.path === '/' ? `${ORIGIN}/` : `${ORIGIN}${p.path}`
    const types = ld['@graph'].map(n => n['@type'])
    const page = ld['@graph'].find(n => n['@type'] === p.schema)
    assert.ok(page, `${p.path}: no ${p.schema} node`)
    assert.equal(page.url, url); assert.equal(page.name, p.title); assert.equal(page.description, p.description); assert.equal(page.dateModified, p.modified)
    for (const n of ld['@graph']) {
      assert.ok(n['@id'] && !ids.has(n['@id']) || n['@type'] === 'Organization' || n['@type'] === 'WebSite', `${p.path}: duplicate id ${n['@id']}`)
      if (n['@id']) ids.add(n['@id'])
      for (const v of JSON.stringify(n).match(/https?:\/\/[^"]+/g) || []) assert.ok(v.startsWith(ORIGIN), `${p.path}: ${v} is not on this site`)
    }
    if (p.path === '/') {
      assert.deepEqual(types, ['Organization', 'WebSite', 'WebPage'])
      const org = ld['@graph'][0], site = ld['@graph'][1]
      assert.equal(org.name, 'ELLTPulse'); assert.equal(org.url, `${ORIGIN}/`); assert.equal(org.logo, `${ORIGIN}/icon-512.png`)
      assert.equal(site.url, `${ORIGIN}/`); assert.equal(site.publisher['@id'], org['@id'])
      assert.ok(!('potentialAction' in site), 'no search box is claimed: the site has no search yet')
    } else {
      assert.deepEqual(types, [p.schema, 'BreadcrumbList'])
      const crumbs = ld['@graph'][1].itemListElement
      assert.deepEqual(crumbs.map(c => [c.position, c.name, c.item]), [[1, 'Home', `${ORIGIN}/`], [2, p.label, url]])
      assert.equal(page.breadcrumb['@id'], ld['@graph'][1]['@id'])
    }
    if (p.schema === 'Article') {
      // A guide is an article that ELLTPulse itself wrote and published: the site is the author, and nobody else is named
      assert.equal(page.headline, p.headline); assert.ok(page.headline.length <= 110, `${p.path}: the headline is too long for an article`)
      assert.equal(page.datePublished, p.published); assert.ok(page.datePublished <= page.dateModified, `${p.path}: published after it changed`)
      assert.equal(page.mainEntityOfPage['@id'], url)
      assert.deepEqual(page.image, [`${ORIGIN}/og-image.jpg`])
      for (const who of [page.author, page.publisher]) { assert.equal(who['@type'], 'Organization'); assert.equal(who.name, 'ELLTPulse'); assert.equal(who['@id'], `${ORIGIN}/#organization`) }
      assert.ok(!/"Person"/.test(text), `${p.path}: no person is named as the author`)
    } else {
      assert.ok(!('headline' in page) && !('author' in page), `${p.path}: only the guides are articles`)
    }
  }
})

test('head tags are written safely: quotes, angle brackets and "</script>" cannot break out', () => {
  const evil = '</script><img src=x onerror=alert(1)> "quoted" & more'
  const head = { title: evil, description: evil, robots: 'index', canonical: `https://a.test/${evil}`, og: [['og:title', evil]], twitter: [['twitter:title', evil]], jsonLd: { name: evil } }
  const html = headHtml(head, { verification: 'abcdefghijklmnop1234' })
  assert.ok(!html.includes('<img'), 'markup in a value is escaped')
  assert.equal((html.match(/<\/script>/g) || []).length, 1, 'only the real end of the structured data script')
  assert.ok(html.includes('&lt;/script&gt;'))
  assert.ok(html.includes('<meta name="google-site-verification" content="abcdefghijklmnop1234" />'))
  assert.ok(!headHtml({ ...head, jsonLd: null }).includes('application/ld+json'))
  assert.ok(!jsonLdText({ a: '</script>' }).includes('</script>'))
  assert.equal(JSON.parse(jsonLdText({ a: '<b>\u2028' })).a, '<b>\u2028', 'it still reads back the same')
})

test('the Search Console token is only used when it looks like one', () => {
  assert.equal(verificationToken('AbCdEfGhIjKlMnOp_-0123'), 'AbCdEfGhIjKlMnOp_-0123')
  assert.equal(verificationToken('  AbCdEfGhIjKlMnOp_-0123  '), 'AbCdEfGhIjKlMnOp_-0123')
  for (const bad of ['', undefined, null, 'short', '"><script>alert(1)</script>', 'has space in the token here', 'x'.repeat(200)]) assert.equal(verificationToken(bad), '')
})

test('each page is written to a file the host serves at its address', () => {
  assert.equal(fileOf('/'), 'index.html')
  assert.equal(fileOf('/about'), 'about.html')
  assert.equal(fileOf('/whats-new'), 'whats-new.html')
})

// ── changing the head of an open page ────────────────────────────────────────────────────────────

// Just enough of a page to run applyHead: a head with meta, link and script elements found by their attributes
function fakeDocument() {
  const mk = tag => {
    const attrs = new Map()
    return { tag, textContent: '', removed: false, attrs,
      setAttribute: (k, v) => attrs.set(k, String(v)), getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
      remove() { this.removed = true; doc.head.children = doc.head.children.filter(c => c !== this) } }
  }
  const matches = (el, sel) => {
    const m = sel.match(/^([a-z]+)\[([a-z-]+)(?:="([^"]*)")?\]$/)
    return el.tag === m[1] && (m[3] === undefined ? el.attrs.has(m[2]) : el.attrs.get(m[2]) === m[3])
  }
  const doc = { title: 'start', createElement: mk, head: { children: [], appendChild(el) { this.children.push(el) }, querySelector(sel) { return this.children.find(c => matches(c, sel)) || null } } }
  return doc
}
const snapshot = doc => doc.head.children.map(c => [c.tag, ...[...c.attrs].sort(), c.textContent].join('|')).sort()

test('applyHead moves the open page to another page\'s head, and a second call changes nothing', () => {
  const doc = fakeDocument()
  const privacy = buildHead('/privacy', ORIGIN)
  applyHead(doc, privacy)
  assert.equal(doc.title, 'Privacy policy | ELLTPulse')
  assert.equal(doc.head.querySelector('link[rel="canonical"]').getAttribute('href'), `${ORIGIN}/privacy`)
  assert.equal(doc.head.querySelector('meta[property="og:url"]').getAttribute('content'), `${ORIGIN}/privacy`)
  assert.equal(doc.head.querySelector('meta[name="description"]').getAttribute('content'), pageFor('/privacy').description)
  assert.match(doc.head.querySelector('meta[name="robots"]').getAttribute('content'), /^index/)
  assert.ok(JSON.parse(doc.head.querySelector('script[data-ellt-ld]').textContent)['@graph'])
  const once = snapshot(doc)
  applyHead(doc, privacy)
  assert.deepEqual(snapshot(doc), once, 'nothing is added twice')

  applyHead(doc, buildHead('/terms', ORIGIN))
  assert.equal(doc.title, 'Terms of use: the rules for using ELLTPulse')
  assert.equal(doc.head.querySelector('link[rel="canonical"]').getAttribute('href'), `${ORIGIN}/terms`)
  assert.equal(doc.head.children.filter(c => c.tag === 'link').length, 1)

  applyHead(doc, buildHead('/today', ORIGIN))
  assert.equal(doc.head.querySelector('meta[name="robots"]').getAttribute('content'), 'noindex, nofollow')
  assert.equal(doc.head.querySelector('link[rel="canonical"]'), null, 'the app has no canonical address')
  assert.equal(doc.head.querySelector('meta[property="og:url"]'), null)
  assert.equal(doc.head.querySelector('script[data-ellt-ld]'), null)
  assert.equal(doc.title, SHELL_TEXT.title)

  applyHead(doc, buildHead('/', ORIGIN))
  assert.equal(doc.title, pageFor('/').title)
  assert.match(doc.head.querySelector('meta[name="robots"]').getAttribute('content'), /^index/)
  assert.equal(doc.head.children.filter(c => c.attrs.get('name') === 'robots').length, 1)
})

// ── starting on a page that came ready-made ──────────────────────────────────────────────────────

const storage = (...keys) => ({ length: keys.length, key: i => keys[i] ?? null })

test('a stored sign-in is recognised, and storage that cannot be read means "not signed in"', () => {
  assert.equal(hasStoredSession(storage('ellt-theme', 'sb-abcdefgh-auth-token')), true)
  assert.equal(hasStoredSession(storage('sb-abcdefgh-auth-token-code-verifier')), true, 'a Google sign-in under way')
  assert.equal(hasStoredSession(storage('ellt-theme', 'ellt-consent', 'ellt-play-2026-12-19')), false)
  assert.equal(hasStoredSession(storage('sb--auth-token')), false)
  assert.equal(hasStoredSession(storage()), false)
  assert.equal(hasStoredSession(null), false)
  assert.equal(hasStoredSession({ get length() { throw new Error('blocked') } }), false)
})

test('the page is drawn at once only for a visitor who is not signed in, on a page everyone sees', () => {
  const none = storage('ellt-theme'), signedIn = storage('sb-x-auth-token')
  const at = (pathname, search = '', hash = '') => ({ pathname, search, hash })
  for (const ok of [at('/'), at('/play'), at('/privacy'), at('/about'), at('/help/'), at('/whats-new'), at('/play', '?utm_source=x'), at('/nope'), at('/wp-login.php'), at('/privacy', '', '#google-ads'), at('/', '', '#faq')]) {
    assert.equal(canShowAtOnce(ok, none), true, `${ok.pathname}${ok.search}${ok.hash}`)
    assert.equal(canShowAtOnce(ok, signedIn), false, `a signed-in browser waits: ${ok.pathname}`)
  }
  for (const wait of [at('/today'), at('/today', '?signup=1'), at('/learn/lesson/f1-l1'), at('/mentor'), at('/det/speaking'), at('/admin'), at('/', '', '#admin'),
    at('/', '', '#access_token=a&type=recovery'), at('/', '?code=abc'), at('/', '', '#error=access_denied'), at('/', '?error=x')]) {
    assert.equal(canShowAtOnce(wait, none), false, `${wait.pathname}${wait.search}${wait.hash} needs the sign-in decision first`)
  }
  assert.equal(canShowAtOnce(at('/'), null), true, 'no storage at all: nobody is signed in')
  assert.equal(canShowAtOnce(), true)
})

test('each address needs the right ready-made page', () => {
  assert.deepEqual(['/', '/play', '/privacy', '/about', '/terms', '/nope', '/today', '/learn/x', '/Privacy'].map(pageKind), ['home', 'play', 'privacy', 'info', 'info', 'missing', null, null, 'missing'])
  for (const p of TRUST_PATHS) assert.equal(pageKind(p), 'info')
})

test('taking over from a ready-made page is remembered once', () => {
  assert.equal(consumeTakeOver(), false)
  markTakeOver()
  assert.equal(consumeTakeOver(), true)
  assert.equal(consumeTakeOver(), false, 'asked again, the answer is no: later page changes start at the top')
})

test('a page that was loaded first draws at once; one that was not still loads on demand', async () => {
  const Real = props => createElement('p', null, `hello ${props.name}`)
  let loads = 0
  const Page = lazyPage(() => { loads += 1; return Promise.resolve({ default: Real }) })
  assert.equal(typeof Page.preload, 'function')
  await Page.preload()
  assert.equal(loads, 1)
  assert.equal(renderToString(createElement(Page, { name: 'there' })), '<p>hello there</p>', 'no loading step, no extra wrapper')
})
