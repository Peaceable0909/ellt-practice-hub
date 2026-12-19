// robots.txt and sitemap.xml, written at build time (see vite.config.js). Pure code so it can be tested.
//
// Search engines and link previews should find the public pages only: the home page (the landing page, for visitors
// who are not signed in), the Daily 5, the privacy page and the information pages (src/lib/trust.js). The signed-in app
// and the API are kept out of the way.

import { TRUST_PATHS } from './trust.js'

export const PUBLIC_PATHS = ['/', '/play', '/privacy', ...TRUST_PATHS]

// Prefix matches, so '/det' also covers '/det/speaking'. Keep these in step with the routes in src/App.jsx.
export const PRIVATE_PATHS = ['/today', '/learn', '/profile', '/practice', '/mock', '/det', '/progress', '/plan', '/mentor', '/admin', '/api/']

const escapeXml = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;')

/** The robots.txt text. The sitemap line is only written once the real address of the site is known. */
export function buildRobots(origin = '') {
  const lines = ['User-agent: *', ...PRIVATE_PATHS.map(p => `Disallow: ${p}`)]
  if (origin) lines.push('', `Sitemap: ${origin}/sitemap.xml`)
  return `${lines.join('\n')}\n`
}

/** The sitemap.xml text, or an empty string when the address of the site is not known (a sitemap needs full addresses). */
export function buildSitemap(origin = '', paths = PUBLIC_PATHS) {
  if (!origin) return ''
  const urls = paths.map(p => `  <url><loc>${escapeXml(`${origin}${p}`)}</loc></url>`)
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`
}
