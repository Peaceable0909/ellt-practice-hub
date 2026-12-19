import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { sponsorConfig, SPONSOR_LIMITS } from '../src/lib/sponsor.js'
import { buildRobots, buildSitemap, PUBLIC_PATHS, PRIVATE_PATHS } from '../src/lib/seo.js'
import { contactAddress } from '../src/lib/contact.js'

// ── the sponsor slot ─────────────────────────────────────────────────────────

test('nothing is shown unless a sponsor is set', () => {
  assert.equal(sponsorConfig(), null)
  assert.equal(sponsorConfig({}), null)
  assert.equal(sponsorConfig(undefined), null)
  assert.equal(sponsorConfig(null), null)
  assert.equal(sponsorConfig({ VITE_SPONSOR_TITLE: 'Study abroad fair' }), null, 'a headline with nowhere to go')
  assert.equal(sponsorConfig({ VITE_SPONSOR_URL: 'https://example.org/offer' }), null, 'a link with no headline')
  assert.equal(sponsorConfig({ VITE_SPONSOR_URL: 'https://example.org/offer', VITE_SPONSOR_TITLE: '   ' }), null)
})

test('a sponsor with a link and a headline is enough, and the rest is optional', () => {
  assert.deepEqual(sponsorConfig({ VITE_SPONSOR_URL: 'https://example.org/offer', VITE_SPONSOR_TITLE: 'Study abroad fair' }), {
    url: 'https://example.org/offer', title: 'Study abroad fair', text: '', name: '', image: null,
  })
  assert.deepEqual(sponsorConfig({
    VITE_SPONSOR_URL: 'https://example.org/offer?ref=ellt', VITE_SPONSOR_TITLE: 'Study abroad fair',
    VITE_SPONSOR_TEXT: 'Meet universities in person.', VITE_SPONSOR_NAME: 'Example Fair', VITE_SPONSOR_IMAGE: '/sponsor/logo.png',
  }), {
    url: 'https://example.org/offer?ref=ellt', title: 'Study abroad fair', text: 'Meet universities in person.', name: 'Example Fair', image: '/sponsor/logo.png',
  })
})

test('only https links with a real host are accepted', () => {
  const base = { VITE_SPONSOR_TITLE: 'Offer' }
  for (const bad of [
    'http://example.org', 'javascript:alert(1)', 'data:text/html,hi', '//example.org', '/relative', 'example.org', 'ftp://example.org',
    'https://localhost/x', 'https://user:pass@example.org/', 'https://', 'not a url', '', `https://example.org/${'a'.repeat(600)}`,
  ]) assert.equal(sponsorConfig({ ...base, VITE_SPONSOR_URL: bad }), null, bad)
  assert.equal(sponsorConfig({ ...base, VITE_SPONSOR_URL: '  https://example.org/a b  ' }).url, 'https://example.org/a%20b')
})

test('images are an https address or a file of this site, nothing else', () => {
  const base = { VITE_SPONSOR_URL: 'https://example.org', VITE_SPONSOR_TITLE: 'Offer' }
  assert.equal(sponsorConfig({ ...base, VITE_SPONSOR_IMAGE: 'https://cdn.example.org/logo.png' }).image, 'https://cdn.example.org/logo.png')
  assert.equal(sponsorConfig({ ...base, VITE_SPONSOR_IMAGE: '/sponsor/logo.png' }).image, '/sponsor/logo.png')
  for (const bad of ['http://cdn.example.org/logo.png', 'javascript:alert(1)', 'data:image/png;base64,AAAA', '//cdn.example.org/logo.png', '/../secret.png', '/a b.png', 'logo.png', '/x"onerror="y'])
    assert.equal(sponsorConfig({ ...base, VITE_SPONSOR_IMAGE: bad }).image, null, bad)
})

test('text is trimmed, flattened to one line, stripped of angle brackets and cut to length', () => {
  const s = sponsorConfig({
    VITE_SPONSOR_URL: 'https://example.org',
    VITE_SPONSOR_TITLE: `  Big\n  <b>sale</b>\t today ${'x'.repeat(100)}`,
    VITE_SPONSOR_TEXT: 'y'.repeat(300),
    VITE_SPONSOR_NAME: 'z'.repeat(100),
  })
  assert.ok(!/[<>\n\t]/.test(s.title) && !/\s{2,}/.test(s.title))
  assert.ok(s.title.startsWith('Big b sale /b today x'))
  assert.ok(s.title.length <= SPONSOR_LIMITS.title && s.text.length <= SPONSOR_LIMITS.text && s.name.length <= SPONSOR_LIMITS.name)
  assert.equal(s.text.length, SPONSOR_LIMITS.text)
})

// ── robots.txt and sitemap.xml ───────────────────────────────────────────────

test('robots.txt keeps the signed-in app and the API away from crawlers, and leaves the public pages open', () => {
  const text = buildRobots()
  assert.ok(text.startsWith('User-agent: *\n'))
  for (const p of PRIVATE_PATHS) assert.ok(text.includes(`Disallow: ${p}\n`), p)
  for (const p of PUBLIC_PATHS) assert.ok(!text.split('\n').some(l => l === `Disallow: ${p}`), `${p} must stay open`)
  assert.ok(!/^Disallow: \/$/m.test(text), 'never block the whole site')
  assert.ok(!/Sitemap/i.test(text), 'no sitemap line without a known address')
  assert.ok(text.endsWith('\n'))
})

test('the public pages are not hidden by a prefix of a private path', () => {
  const blocks = path => PRIVATE_PATHS.some(p => path.startsWith(p))
  for (const p of PUBLIC_PATHS) assert.equal(blocks(p), false, `${p} would be blocked`)
})

test('every signed-in page in App.jsx is kept away from crawlers (a new tab cannot be forgotten)', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  const routes = [...app.matchAll(/<Route\s+path="([^"]+)"/g)].map(m => m[1])
  assert.ok(routes.length >= 8, 'the routes were not found: update this test with App.jsx')
  const blocked = path => PRIVATE_PATHS.some(p => path.startsWith(p))
  for (const path of routes) {
    if (path === '*' || PUBLIC_PATHS.includes(path)) continue
    assert.ok(blocked(path), `${path} is a signed-in page: add it to PRIVATE_PATHS in src/lib/seo.js`)
  }
  assert.ok(routes.includes('/learn/*') && blocked('/learn/lesson/f1-l1'), 'Learn must be listed')
})

test('robots.txt points to the sitemap once the address is known', () => {
  assert.ok(buildRobots('https://practice.example.org').trimEnd().endsWith('Sitemap: https://practice.example.org/sitemap.xml'))
})

test('the sitemap lists the public pages with full addresses, and does not exist without one', () => {
  assert.equal(buildSitemap(''), '')
  assert.equal(buildSitemap(), '')
  const xml = buildSitemap('https://practice.example.org')
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'))
  const listed = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m => m[1])
  // the home page, the Daily 5 and the privacy page come first; the information pages (src/lib/trust.js) follow
  assert.deepEqual(listed.slice(0, 3), ['https://practice.example.org/', 'https://practice.example.org/play', 'https://practice.example.org/privacy'])
  assert.deepEqual(listed, PUBLIC_PATHS.map(p => `https://practice.example.org${p}`))
  assert.ok(xml.trimEnd().endsWith('</urlset>'))
  assert.ok(buildSitemap('https://a.example.org', ['/x?a=1&b=2']).includes('<loc>https://a.example.org/x?a=1&amp;b=2</loc>'), 'special characters are escaped')
})

// ── the contact address on the privacy page ──────────────────────────────────

test('the privacy page shows a contact address only when it looks like one', () => {
  assert.equal(contactAddress('  hello@example.org '), 'hello@example.org')
  assert.equal(contactAddress('first.last+tag@mail.example.co.uk'), 'first.last+tag@mail.example.co.uk')
  for (const bad of ['', undefined, null, 'nope', 'a@b', '@example.org', 'a b@example.org', 'a@example..org', 'a@-example.org', '<a@example.org>', 'a@example.org, b@example.org', 'javascript:alert(1)//@x.org', `${'a'.repeat(250)}@example.org`, 42])
    assert.equal(contactAddress(bad), '', String(bad))
})
