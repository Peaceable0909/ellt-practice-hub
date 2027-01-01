// The addresses a web host gives a site before it has a domain of its own: Cloudflare's workers.dev and pages.dev, Vercel's vercel.app,
// Netlify's netlify.app. They reach the same pages as the real domain, but they are never the address the site announces: the canonical
// links, the sitemap, the share cards and the links in emails are always the real domain (src/lib/seo.js, src/lib/email/brand.js).
//
// So a SITE_URL setting that still holds one, left over from the days before the domain was connected, is ignored. Without this the
// library pages and the sitemap told search engines that the temporary address was the site's real one.
//
// Pure code with no imports, so the search engine code, the email code and the tests can all read it.

const TEMPORARY = /(^|\.)(workers\.dev|pages\.dev|vercel\.app|netlify\.app)$/i

/** True when `hostname` (no port, no scheme) is one of those temporary addresses, or a name under one. */
export const isTemporaryHost = hostname => TEMPORARY.test(String(hostname ?? '').trim())
