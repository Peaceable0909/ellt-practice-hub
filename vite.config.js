import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { siteOrigin } from './src/lib/seo.js'
import prerender from './scripts/prerender.mjs'

// The public address of the site: the real domain, unless SITE_URL (a build variable) says another one. It decides the
// canonical links, the share cards, sitemap.xml and the structured data (src/lib/seo.js). GOOGLE_SITE_VERIFICATION is
// optional: the token Google Search Console gives for the "HTML tag" way of proving the site is yours (docs/SEO.md).
const origin = siteOrigin(process.env.SITE_URL)

export default defineConfig({
  // CSP_MODE (a build variable, optional): "enforce" (the default), "report-only" or "off" for the content security policy (docs/SECURITY.md)
  plugins: [react(), prerender({ origin, verification: process.env.GOOGLE_SITE_VERIFICATION, cspMode: process.env.CSP_MODE })],
  // The app reads this to keep its canonical link right while it moves between pages
  define: { __SITE_ORIGIN__: JSON.stringify(origin) },
  build: {
    chunkSizeWarningLimit: 1000,
    // The sound files (src/lib/sound/files/) are always files of their own, even the small ones: Vite would otherwise write a file under 4 kB into
    // the script as text, and then the page would carry it whether or not anyone ever turns the sound on. The same goes for the typefaces
    // (src/fonts/): a font that is a file of its own is cached on its own, and the site's content security policy can then let fonts come
    // from the site only, with no data: addresses.
    assetsInlineLimit: file => (/\.(mp3|woff2)$/.test(file) ? false : undefined),
    rollupOptions: {
      output: {
        // Which library goes in which file. Every page needs React and the database client, so each has a file of its own (cached between
        // releases). The charts library is not listed: it is only used by the big screens, which load on first visit (src/App.jsx), so the
        // build puts it inside their files and the public pages never download it. (An earlier list named it as a chunk, and React, which
        // it shares, was put inside it: every page then carried the charts library.) The test questions are one more file for those
        // screens alone. tests/first-screen.test.mjs holds all this to the built site.
        manualChunks(id) {
          const file = id.split('?')[0].replace(/\\/g, '/')
          if (/\/node_modules\/(react|react-dom|scheduler)\//.test(file)) return 'react-vendor'
          if (/\/node_modules\/@supabase\//.test(file)) return 'supabase'
          if (/\/src\/data\/(reading|listening|writing|speaking)\.js$/.test(file)) return 'data-tests'
          return undefined
        },
      },
    },
  },
})
