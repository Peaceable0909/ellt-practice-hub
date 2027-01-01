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
import { LIBRARY_PATH, categoryLabel, isoDay, newestDay } from './libraryCore.js'
import { isTemporaryHost } from './siteHosts.js'

export const SITE_NAME = 'ELLTPulse'

/** The real address of the site. SITE_URL (a build variable) replaces it, for example to try the site on another domain. */
export const DEFAULT_ORIGIN = 'https://elltpulse.com'

/** The picture link previews show (public/og-image.jpg). */
export const SHARE_IMAGE = { path: '/og-image.jpg', width: 1200, height: 630, alt: 'ELLTPulse: free English exam practice' }

/** The logo for structured data: a square PNG, at least 112 pixels wide, as Google asks. */
export const LOGO_PATH = '/icon-512.png'

const ORIGIN_SHAPE = /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?$/i

/**
 * The address of the site: `value` (SITE_URL) when it is a plain https address, otherwise the real domain. No slash at the end.
 * A host's temporary address (workers.dev, vercel.app, ...) is never the site's address, whatever the setting says (src/lib/siteHosts.js).
 */
export function siteOrigin(value) {
  const raw = String(value ?? '').trim().replace(/\/+$/, '')
  if (!ORIGIN_SHAPE.test(raw)) return DEFAULT_ORIGIN
  return isTemporaryHost(raw.replace(/^https:\/\//i, '').replace(/:\d+$/, '')) ? DEFAULT_ORIGIN : raw
}

// ── the public pages ─────────────────────────────────────────────────────────────────────────────────────────────
// `title` is what the browser tab and search results show (about 60 characters), `description` is the snippet (about 120
// to 160). `label` is the page's name in the breadcrumb. `modified` is the day the page's content last changed in a way
// a reader would notice (the sitemap's lastmod; the pages that print "Last updated" must agree, and a test checks that).
// Write each text for people first, make every one different, and never promise what the site does not do.

const MODIFIED = '2026-12-19'

const HOME = {
  path: '/', label: 'Home', schema: 'WebPage', modified: '2026-12-31',
  title: 'ELLTPulse: free practice for any English test',
  description: 'Free practice for IELTS, Duolingo English Test, Oxford ELLT, Pearson PTE, TOEFL and any English test: guided lessons, AI feedback and a daily 5-question game.',
}

const PLAY = {
  path: '/play', label: 'Daily 5', schema: 'WebPage', modified: MODIFIED,
  title: 'Daily 5: five free English questions a day | ELLTPulse',
  description: 'Five quick English questions, the same for everyone each day. Free, no sign-up needed, about two minutes. Share your result with friends.',
}

const PRIVACY = {
  path: '/privacy', label: 'Privacy', schema: 'WebPage', modified: '2027-01-01',
  title: 'Privacy policy | ELLTPulse',
  description: 'What ELLTPulse stores about you, who can see it, and how to ask for it to be changed or deleted.',
}

// The information pages (src/lib/trust.js gives their paths and names)
const TRUST_SEO = {
  '/about': {
    modified: '2026-12-31', schema: 'AboutPage', title: 'About ELLTPulse: free practice for any English test',
    description: 'ELLTPulse is a study site for any English test: guided lessons, practice tests, mock tests, Duolingo English Test practice and a daily five-question game.',
  },
  '/whats-new': {
    schema: 'WebPage', title: "What's new: latest changes | ELLTPulse",
    description: 'What has changed on ELLTPulse lately: new lessons and units, new practice, improvements to the app, and fixes you can see.',
  },
  '/help': {
    modified: '2026-12-30', schema: 'WebPage', title: 'Help centre and FAQ | ELLTPulse',
    description: 'Answers to common questions about ELLTPulse: accounts, passwords, lessons, the Daily 5, XP, speaking practice and your information.',
  },
  '/contact': {
    modified: '2026-12-24', schema: 'ContactPage', title: 'Contact ELLTPulse: ask a question or report a problem',
    description: 'How to reach ELLTPulse, report a problem, ask about your information, or tell us about a mistake in a lesson.',
  },
  '/delete-account': {
    modified: '2026-12-30', schema: 'WebPage', title: 'Delete your account | ELLTPulse',
    description: 'How to delete your ELLTPulse account and everything kept on it: what is removed, what is kept for a short time, and what to do if you cannot log in.',
  },
  '/terms': {
    modified: '2026-12-30', schema: 'WebPage', title: 'Terms of use: the rules for using ELLTPulse',
    description: 'The rules for using ELLTPulse, in plain language: who can use it, how to use it fairly, what your scores mean and what we cannot promise.',
  },
  '/cookies': {
    modified: '2027-01-01', schema: 'WebPage', title: 'Cookies and storage | ELLTPulse',
    description: "ELLTPulse sets no cookies of its own. This page lists everything it keeps in your browser's storage, why, and for how long.",
  },
  '/ai': {
    schema: 'WebPage', title: 'How ELLTPulse uses AI, and how far to trust it',
    description: 'Where ELLTPulse uses AI, what it sends, who sees the feedback and why you should treat it as a second opinion, not an examiner.',
  },
  '/disclaimer': {
    modified: '2026-12-31', schema: 'WebPage', title: 'Exam disclaimer | ELLTPulse',
    description: 'ELLTPulse is an independent study tool, not an exam board. What your practice scores mean, where the questions come from, and who owns what.',
  },
  '/accessibility': {
    schema: 'WebPage', title: 'Accessibility: how ELLTPulse works for different users',
    description: 'What ELLTPulse does for people who use it in different ways, what it does not do yet, and how to tell us what would help.',
  },
}

// The study guides (src/lib/topics.js gives their paths, names and text): articles, with their own heading and dates
const TOPIC_SEO = TOPIC_PAGES.map(p => ({ ...p, schema: 'Article', published: TOPICS_PUBLISHED, modified: p.modified || TOPICS_PUBLISHED }))

// The Learning Library (docs/LIBRARY.md). Its articles live in the database, so the list changes without a new build: the Worker
// (worker/library.js) draws this page and every article page for each visit and adds them to the sitemap. `dynamic` says so. The
// file the build writes for it (library.html) is only what is shown while the database cannot be reached, and it says "noindex".
// The articles themselves are not in this list; buildArticleHead (below) gives each its own head.
const LIBRARY = {
  path: LIBRARY_PATH, label: 'Library', schema: 'CollectionPage', dynamic: true, modified: '2026-12-20',
  title: 'Learning Library: English study articles | ELLTPulse',
  description: 'Free articles on English grammar, vocabulary, reading, listening, writing and speaking, and on getting ready for your exam. Search by topic.',
}

/** Every page search engines may list, in sitemap order. */
export const PAGES = [
  HOME, PLAY, PRIVACY,
  ...TRUST_PAGES.map(p => ({ path: p.path, label: p.title, modified: MODIFIED, ...TRUST_SEO[p.path] })),
  ...TOPIC_SEO,
  LIBRARY,
]

export const PUBLIC_PATHS = PAGES.map(p => p.path)

// The signed-in app. Prefix matches on whole path pieces: '/det' covers '/det/speaking' but not '/detail'. Keep these in
// step with the routes in src/App.jsx (a test does). '/api/' is the server.
export const PRIVATE_PATHS = ['/today', '/learn', '/profile', '/practice', '/mock', '/det', '/progress', '/league', '/plan', '/mentor', '/admin', '/api/']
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
  title: 'ELLTPulse — practice for any English test',
  description: 'Free practice for any English test: Listening, Reading, Writing and Speaking, with explanations and AI feedback. Independent site, not affiliated with Oxford University Press, Pearson or any exam board.',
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
      ...(page.section ? { articleSection: page.section } : {}), ...(page.wordCount ? { wordCount: page.wordCount } : {}),
    })
  }
  if (page.path === '/') {
    webpage.isPartOf = { '@id': site['@id'] }
    return { '@context': 'https://schema.org', '@graph': [org, site, webpage] }
  }
  // Home, then the pages above this one (an article of the library has "Library"), then this page
  const trail = [{ name: HOME.label, item: `${origin}/` }, ...(page.trail || []).map(t => ({ name: t.label, item: canonicalUrl(origin, t.path) })), { name: page.label, item: url }]
  const crumbs = {
    '@type': 'BreadcrumbList', '@id': `${url}#breadcrumb`,
    itemListElement: trail.map((t, i) => ({ '@type': 'ListItem', position: i + 1, ...t })),
  }
  webpage.isPartOf = { '@type': 'WebSite', '@id': site['@id'], url: `${origin}/`, name: SITE_NAME }
  webpage.breadcrumb = { '@id': crumbs['@id'] }
  return { '@context': 'https://schema.org', '@graph': [webpage, crumbs] }
}

/**
 * Everything the <head> of a page says, as plain data: { title, description, robots, canonical, og, twitter, jsonLd }.
 * A public page gets its own text, canonical address and structured data. Anything else (the signed-in app, a page that
 * does not exist) is told "noindex", has no canonical address and no structured data. `notFound` picks the 404 wording.
 * A page whose content comes from the database (`dynamic`: the library's index) is only listed when `listed` says there is
 * something on it; the file the build writes for it is the empty one, so it is not.
 */
export function buildHead(pathname, origin = DEFAULT_ORIGIN, { notFound = false, listed = false, modified = '' } = {}) {
  const page = notFound ? null : pageFor(pathname)
  if (page) {
    const url = canonicalUrl(origin, page.path)
    const shareTitle = page.path === '/' ? page.title : withoutBrand(page.title)
    const robots = page.dynamic && !listed ? ROBOTS_NONE : ROBOTS_INDEX
    return { title: page.title, description: page.description, robots, canonical: url, ...shareTags(origin, shareTitle, page.description, url, page.schema === 'Article' ? 'article' : 'website'), jsonLd: buildJsonLd(modified ? { ...page, modified } : page, origin) }
  }
  const text = notFound ? NOT_FOUND_TEXT : SHELL_TEXT
  return { title: text.title, description: text.description, robots: ROBOTS_NONE, canonical: '', ...shareTags(origin, withoutBrand(text.title), text.description, ''), jsonLd: null }
}

/**
 * The head of /library: listed by search engines only when there is at least one published article. `updated` is the day the newest
 * article changed (newestDay), so the page's "modified" date follows what is on it.
 */
export function buildLibraryHead(origin = DEFAULT_ORIGIN, { count = 0, updated = '' } = {}) {
  return buildHead(LIBRARY_PATH, origin, { listed: count > 0, modified: updated })
}

/**
 * The head of one library article (from its public fields: slug, title, description, category, words, published, updated).
 * The title carries the site's name when that still fits in a search result. The structured data names the site as the
 * publisher and the author, as it does for the study guides: nobody is named who did not write the article.
 */
export function buildArticleHead(article, origin = DEFAULT_ORIGIN) {
  const path = `${LIBRARY_PATH}/${article.slug}`
  const url = canonicalUrl(origin, path)
  const published = isoDay(article.published ?? article.published_at)
  const updated = isoDay(article.updated ?? article.updated_at) || published
  const branded = `${article.title} | ${SITE_NAME}`
  const title = branded.length <= 65 ? branded : article.title
  const page = {
    path, label: article.title, title, headline: article.title, description: article.description, schema: 'Article',
    published: published || updated, modified: updated, trail: [{ label: LIBRARY.label, path: LIBRARY_PATH }],
    section: categoryLabel(article.category) || undefined, wordCount: Number(article.words ?? article.word_count) || undefined,
  }
  return { title, description: article.description, robots: ROBOTS_INDEX, canonical: url, ...shareTags(origin, article.title, article.description, url, 'article'), jsonLd: buildJsonLd(page, origin) }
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

/**
 * The sitemap.xml text: one line for each public page, with the day it last changed. Empty without an address (a sitemap needs full ones).
 * The pages that come from the database (`dynamic`) are not in the file the build writes: the Worker adds them (see libraryPages).
 */
export function buildSitemap(origin = '', pages = PAGES) {
  if (!origin) return ''
  const urls = pages.filter(p => !p.dynamic).map(p => `  <url><loc>${escapeXml(canonicalUrl(origin, p.path))}</loc>${p.modified ? `<lastmod>${p.modified}</lastmod>` : ''}</url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}

/**
 * The sitemap lines for the library: its index page and each published article, with the day it last changed. Nothing when there is
 * no article yet (an empty library is not worth a visit from a search engine). `articles` are summaries (see summary() in library.js).
 */
export function libraryPages(articles) {
  if (!articles.length) return []
  const day = a => a.updated || a.published || ''
  return [{ path: LIBRARY_PATH, modified: newestDay(articles) }, ...articles.map(a => ({ path: `${LIBRARY_PATH}/${a.slug}`, modified: day(a) }))]
}
