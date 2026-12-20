// What search engines and link previews are told about each page, plus robots.txt and sitemap.xml.
//
// Pure code (no browser, no Node), so the build (vite.config.js and scripts/prerender.mjs), the app (src/App.jsx), the
// Worker (worker/router.js) and the tests all read the same list. Add a public page here and it gets its own title,
// description, canonical address, share card, structured data and sitemap line; a test fails if one is missing.
//
// Public pages (PAGES) are listed for search engines. The signed-in app (APP_PATHS) is not: its pages carry "noindex"
// and the Worker answers any other unknown address with a real 404 (see docs/SEO.md).

import { TRUST_PAGES } from './trust.js'
import { TOPIC_PAGES, TOPICS_PUBLISHED } from './topics.js'

export const SITE_NAME = 'ELLTPulse'

/** The real address of the site. SITE_URL (a build variable) replaces it, for example to try the site on another domain. */
export const DEFAULT_ORIGIN = 'https://elltpulse.com'

/** The picture link previews show (public/og-image.jpg). */
export const SHARE_IMAGE = { path: '/og-image.jpg', width: 1200, height: 630, alt: 'ELLTPulse: free English exam practice' }

/** The logo for structured data: a square PNG, at least 112 pixels wide, as Google asks. */
export const LOGO_PATH = '/icon-512.png'

const ORIGIN_SHAPE = /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?$/i

/** The address of the site: `value` (SITE_URL) when it is a plain https address, otherwise the real domain. No slash at the end. */
export function siteOrigin(value) {
  const raw = String(value ?? '').trim().replace(/\/+$/, '')
  return ORIGIN_SHAPE.test(raw) ? raw : DEFAULT_ORIGIN
}

// ── the public pages ─────────────────────────────────────────────────────────────────────────────────────────────
// `title` is what the browser tab and search results show (about 60 characters), `description` is the snippet (about 120
// to 160). `label` is the page's name in the breadcrumb. `modified` is the day the page's content last changed in a way
// a reader would notice (the sitemap's lastmod; the pages that print "Last updated" must agree, and a test checks that).
// Write each text for people first, make every one different, and never promise what the site does not do.

const MODIFIED = '2026-12-19'

const HOME = {
  path: '/', label: 'Home', schema: 'WebPage', modified: MODIFIED,
  title: 'ELLTPulse: free English exam practice (ELLT, IELTS, DET)',
  description: 'Free English exam practice for ELLT, IELTS and the Duolingo English Test: guided lessons, practice tests, mock tests, AI feedback and a daily 5-question game.',
}

const PLAY = {
  path: '/play', label: 'Daily 5', schema: 'WebPage', modified: MODIFIED,
  title: 'Daily 5: five free English questions a day | ELLTPulse',
  description: 'Five quick English questions, the same for everyone each day. Free, no sign-up needed, about two minutes. Share your result with friends.',
}

const PRIVACY = {
  path: '/privacy', label: 'Privacy', schema: 'WebPage', modified: MODIFIED,
  title: 'Privacy policy | ELLTPulse',
  description: 'What ELLTPulse stores about you, who can see it, and how to ask for it to be changed or deleted.',
}

// The information pages (src/lib/trust.js gives their paths and names)
const TRUST_SEO = {
  '/about': {
    schema: 'AboutPage', title: 'About ELLTPulse: free English exam practice',
    description: 'ELLTPulse is a study site for English exams: guided lessons, practice tests, mock tests, Duolingo English Test practice and a daily five-question game.',
  },
  '/whats-new': {
    schema: 'WebPage', title: "What's new: latest changes | ELLTPulse",
    description: 'What has changed on ELLTPulse lately: new units, new practice, and fixes you can see.',
  },
  '/help': {
    schema: 'WebPage', title: 'Help centre and FAQ | ELLTPulse',
    description: 'Answers to common questions about ELLTPulse: accounts, passwords, lessons, the Daily 5, XP, speaking practice and your information.',
  },
  '/contact': {
    schema: 'ContactPage', title: 'Contact us | ELLTPulse',
    description: 'How to reach ELLTPulse, report a problem, ask about your information, or tell us about a mistake in a lesson.',
  },
  '/terms': {
    schema: 'WebPage', title: 'Terms of use | ELLTPulse',
    description: 'The rules for using ELLTPulse, in plain language: who can use it, how to use it fairly, what your scores mean and what we cannot promise.',
  },
  '/cookies': {
    schema: 'WebPage', title: 'Cookies and storage | ELLTPulse',
    description: "ELLTPulse sets no cookies of its own. This page lists everything it keeps in your browser's storage, why, and for how long.",
  },
  '/ai': {
    schema: 'WebPage', title: 'How we use AI | ELLTPulse',
    description: 'Where ELLTPulse uses AI, what it sends, who sees the feedback and why you should treat it as a second opinion, not an examiner.',
  },
  '/disclaimer': {
    modified: '2026-12-20', schema: 'WebPage', title: 'Exam disclaimer | ELLTPulse',
    description: 'ELLTPulse is an independent study tool, not an exam board. What your practice scores mean, where the questions come from, and who owns what.',
  },
  '/accessibility': {
    schema: 'WebPage', title: 'Accessibility | ELLTPulse',
    description: 'What ELLTPulse does for people who use it in different ways, what it does not do yet, and how to tell us what would help.',
  },
}

// The study guides (src/lib/topics.js gives their paths, names and text): articles, with their own heading and dates
const TOPIC_SEO = TOPIC_PAGES.map(p => ({ ...p, schema: 'Article', published: TOPICS_PUBLISHED, modified: p.modified || TOPICS_PUBLISHED }))

/** Every page search engines may list, in sitemap order. */
export const PAGES = [
  HOME, PLAY, PRIVACY,
  ...TRUST_PAGES.map(p => ({ path: p.path, label: p.title, modified: MODIFIED, ...TRUST_SEO[p.path] })),
  ...TOPIC_SEO,
]

export const PUBLIC_PATHS = PAGES.map(p => p.path)

// The signed-in app. Prefix matches on whole path pieces: '/det' covers '/det/speaking' but not '/detail'. Keep these in
// step with the routes in src/App.jsx (a test does). '/api/' is the server.
export const PRIVATE_PATHS = ['/today', '/learn', '/profile', '/practice', '/mock', '/det', '/progress', '/plan', '/mentor', '/admin', '/api/']
export const APP_PATHS = PRIVATE_PATHS.filter(p => p !== '/api/')

/** The address without ?query, #hash or a closing slash: '/about/' and '/about?x=1' are '/about', and the home page is '/'. */
export function cleanPath(pathname) {
  const p = String(pathname ?? '/').split(/[?#]/)[0].replace(/\/+$/, '')
  return p === '' ? '/' : p
}

/** The registry entry for an address, or null when it is not a public page. */
export function pageFor(pathname) {
  const p = cleanPath(pathname)
  return PAGES.find(page => page.path === p) || null
}

/** True for the signed-in app's addresses (/today, /learn/lesson/…, /det/speaking and so on). */
export function isAppPath(pathname) {
  const p = cleanPath(pathname)
  return APP_PATHS.some(prefix => p === prefix || p.startsWith(`${prefix}/`))
}

/** The full address of a page: the home page keeps its slash, the others have none. */
export function canonicalUrl(origin, path) {
  return path === '/' ? `${origin}/` : `${origin}${path}`
}

// ── what goes in <head> ──────────────────────────────────────────────────────────────────────────────────────────

/** The text for the signed-in app and the "not found" page, which no search engine should list. */
export const SHELL_TEXT = {
  title: 'ELLTPulse — English exam practice (ELLT & IELTS)',
  description: 'Free English exam practice for Listening, Reading, Writing and Speaking, with explanations and AI feedback. Independent site, not affiliated with Oxford University Press or any exam board.',
}
export const NOT_FOUND_TEXT = {
  title: 'Page not found | ELLTPulse',
  description: 'This page does not exist on ELLTPulse. It may have moved, or the address may have a typo.',
}

const ROBOTS_INDEX = 'index, follow, max-image-preview:large'
const ROBOTS_NONE = 'noindex, nofollow'

const withoutBrand = title => title.replace(/\s*\|\s*ELLTPulse$/, '')

function shareTags(origin, title, description, url, type = 'website') {
  const image = `${origin}${SHARE_IMAGE.path}`
  return {
    og: [
      ['og:type', type], ['og:site_name', SITE_NAME],
      ['og:title', title], ['og:description', description],
      ...(url ? [['og:url', url]] : []),
      ['og:image', image], ['og:image:width', String(SHARE_IMAGE.width)], ['og:image:height', String(SHARE_IMAGE.height)], ['og:image:alt', SHARE_IMAGE.alt],
    ],
    twitter: [
      ['twitter:card', 'summary_large_image'], ['twitter:title', title], ['twitter:description', description],
      ['twitter:image', image], ['twitter:image:alt', SHARE_IMAGE.alt],
    ],
  }
}

/** The structured data (schema.org) for a public page. Only things that are true: no ratings, reviews or social profiles. */
export function buildJsonLd(page, origin = DEFAULT_ORIGIN) {
  const url = canonicalUrl(origin, page.path)
  const org = { '@type': 'Organization', '@id': `${origin}/#organization`, name: SITE_NAME, url: `${origin}/`, logo: `${origin}${LOGO_PATH}` }
  const site = { '@type': 'WebSite', '@id': `${origin}/#website`, url: `${origin}/`, name: SITE_NAME, description: HOME.description, inLanguage: 'en', publisher: { '@id': org['@id'] } }
  const article = page.schema === 'Article'
  const webpage = { '@type': page.schema || 'WebPage', '@id': `${url}#${article ? 'article' : 'webpage'}`, url, name: page.title, description: page.description, inLanguage: 'en', dateModified: page.modified }
  if (article) {
    // A guide is an article written and published by the site itself, so the site is the author: nobody is named who did not write it
    const orgRef = { '@type': 'Organization', '@id': org['@id'], name: SITE_NAME, url: `${origin}/`, logo: org.logo }
    Object.assign(webpage, {
      headline: page.headline, mainEntityOfPage: { '@type': 'WebPage', '@id': url }, image: [`${origin}${SHARE_IMAGE.path}`],
      datePublished: page.published, author: orgRef, publisher: orgRef,
    })
  }
  if (page.path === '/') {
    webpage.isPartOf = { '@id': site['@id'] }
    return { '@context': 'https://schema.org', '@graph': [org, site, webpage] }
  }
  const crumbs = {
    '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: HOME.label, item: `${origin}/` },
      { '@type': 'ListItem', position: 2, name: page.label, item: url },
    ],
  }
  webpage.isPartOf = { '@type': 'WebSite', '@id': site['@id'], url: `${origin}/`, name: SITE_NAME }
  webpage.breadcrumb = { '@id': crumbs['@id'] }
  return { '@context': 'https://schema.org', '@graph': [webpage, crumbs] }
}

/**
 * Everything the <head> of a page says, as plain data: { title, description, robots, canonical, og, twitter, jsonLd }.
 * A public page gets its own text, canonical address and structured data. Anything else (the signed-in app, a page that
 * does not exist) is told "noindex", has no canonical address and no structured data. `notFound` picks the 404 wording.
 */
export function buildHead(pathname, origin = DEFAULT_ORIGIN, { notFound = false } = {}) {
  const page = notFound ? null : pageFor(pathname)
  if (page) {
    const url = canonicalUrl(origin, page.path)
    const shareTitle = page.path === '/' ? page.title : withoutBrand(page.title)
    return { title: page.title, description: page.description, robots: ROBOTS_INDEX, canonical: url, ...shareTags(origin, shareTitle, page.description, url, page.schema === 'Article' ? 'article' : 'website'), jsonLd: buildJsonLd(page, origin) }
  }
  const text = notFound ? NOT_FOUND_TEXT : SHELL_TEXT
  return { title: text.title, description: text.description, robots: ROBOTS_NONE, canonical: '', ...shareTags(origin, withoutBrand(text.title), text.description, ''), jsonLd: null }
}

const escapeAttr = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
const escapeText = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** JSON for a <script>: "<" is written as \u003c so that nothing in it can close the tag. */
export function jsonLdText(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029')
}

/** The head tags as HTML text, one per line, for the build to write into each page. */
export function headHtml(head, { verification = '' } = {}) {
  const meta = (attr, key, value) => `<meta ${attr}="${escapeAttr(key)}" content="${escapeAttr(value)}" />`
  const lines = [
    `<title>${escapeText(head.title)}</title>`,
    meta('name', 'description', head.description),
    meta('name', 'robots', head.robots),
    ...(head.canonical ? [`<link rel="canonical" href="${escapeAttr(head.canonical)}" />`] : []),
    ...(verification ? [meta('name', 'google-site-verification', verification)] : []),
    ...head.og.map(([k, v]) => meta('property', k, v)),
    ...head.twitter.map(([k, v]) => meta('name', k, v)),
    ...(head.jsonLd ? [`<script type="application/ld+json" data-ellt-ld>${jsonLdText(head.jsonLd)}</script>`] : []),
  ]
  return lines.join('\n    ')
}

// A few lines to change the same tags in a page that is already open (the app moves between pages without loading a new document)
function setMeta(doc, attr, key, value) {
  let el = doc.head.querySelector(`meta[${attr}="${key}"]`)
  if (!value) { if (el) el.remove(); return }
  if (!el) { el = doc.createElement('meta'); el.setAttribute(attr, key); doc.head.appendChild(el) }
  if (el.getAttribute('content') !== value) el.setAttribute('content', value)
}

/** Writes a head (see buildHead) into an open page, so that the tab title, the canonical link and the share tags follow the address. */
export function applyHead(doc, head) {
  if (doc.title !== head.title) doc.title = head.title
  setMeta(doc, 'name', 'description', head.description)
  setMeta(doc, 'name', 'robots', head.robots)
  let link = doc.head.querySelector('link[rel="canonical"]')
  if (!head.canonical) { if (link) link.remove() } else {
    if (!link) { link = doc.createElement('link'); link.setAttribute('rel', 'canonical'); doc.head.appendChild(link) }
    if (link.getAttribute('href') !== head.canonical) link.setAttribute('href', head.canonical)
  }
  const wanted = new Map([...head.og, ...head.twitter].map(([k, v]) => [k, v]))
  for (const key of ['og:url', 'og:type', 'og:site_name', 'og:title', 'og:description', 'og:image', 'og:image:width', 'og:image:height', 'og:image:alt']) setMeta(doc, 'property', key, wanted.get(key))
  for (const key of ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image', 'twitter:image:alt']) setMeta(doc, 'name', key, wanted.get(key))
  const text = head.jsonLd ? jsonLdText(head.jsonLd) : ''
  let script = doc.head.querySelector('script[data-ellt-ld]')
  if (!text) { if (script) script.remove(); return }
  if (!script) { script = doc.createElement('script'); script.setAttribute('type', 'application/ld+json'); script.setAttribute('data-ellt-ld', ''); doc.head.appendChild(script) }
  if (script.textContent !== text) script.textContent = text
}

// ── robots.txt and sitemap.xml ───────────────────────────────────────────────────────────────────────────────────

const escapeXml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/**
 * The robots.txt text. Only the server's own addresses are closed: robots.txt is a request to polite crawlers, not a lock,
 * and a page that is blocked here can never be asked to leave the index. The signed-in pages are kept out of search results
 * with "noindex" (in the page and in a header, see worker/router.js) and with the sign-in itself. The sitemap line is only
 * written when the address of the site is known.
 */
export function buildRobots(origin = '') {
  const lines = ['User-agent: *', 'Disallow: /api/']
  if (origin) lines.push('', `Sitemap: ${origin}/sitemap.xml`)
  return `${lines.join('\n')}\n`
}

/** The sitemap.xml text: one line for each public page, with the day it last changed. Empty without an address (a sitemap needs full ones). */
export function buildSitemap(origin = '', pages = PAGES) {
  if (!origin) return ''
  const urls = pages.map(p => `  <url><loc>${escapeXml(canonicalUrl(origin, p.path))}</loc>${p.modified ? `<lastmod>${p.modified}</lastmod>` : ''}</url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}
