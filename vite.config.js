import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { siteOrigin } from './src/lib/seo.js'
import prerender from './scripts/prerender.mjs'

// The public address of the site: the real domain, unless SITE_URL (a build variable) says another one. It decides the
// canonical links, the share cards, sitemap.xml and the structured data (src/lib/seo.js). GOOGLE_SITE_VERIFICATION is
// optional: the token Google Search Console gives for the "HTML tag" way of proving the site is yours (docs/SEO.md).
const origin = siteOrigin(process.env.SITE_URL)

export default defineConfig({
  plugins: [react(), prerender({ origin, verification: process.env.GOOGLE_SITE_VERIFICATION })],
  // The app reads this to keep its canonical link right while it moves between pages
  define: { __SITE_ORIGIN__: JSON.stringify(origin) },
  build: {
    chunkSizeWarningLimit: 1000,
    // The sound files (src/lib/sound/files/) are always files of their own, even the small ones: Vite would otherwise write a file under 4 kB into
    // the script as text, and then the page would carry it whether or not anyone ever turns the sound on.
    assetsInlineLimit: file => (file.endsWith('.mp3') ? false : undefined),
    rollupOptions: {
      output: {
        manualChunks: {
          'react-vendor':  ['react', 'react-dom'],
          'charts':        ['recharts'],
          'supabase':      ['@supabase/supabase-js'],
          'data-tests':    [
            './src/data/reading.js',
            './src/data/listening.js',
            './src/data/writing.js',
            './src/data/speaking.js',
            './src/data/timetable.js',
          ],
        },
      },
    },
  },
})
