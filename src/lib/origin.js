import { siteOrigin } from './seo.js'

// The address the site is really at, as the build was told (vite.config.js sets __SITE_ORIGIN__ from SITE_URL). The app uses it to keep the
// canonical link and the share tags right while it moves between pages. Anywhere the build did not set it (tests, the server build): the real domain.
export const ORIGIN = siteOrigin(typeof __SITE_ORIGIN__ === 'string' ? __SITE_ORIGIN__ : '')
