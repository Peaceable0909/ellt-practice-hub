import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { FALLBACK_SITE } from './src/lib/email/brand.js'
import { buildRobots, buildSitemap } from './src/lib/seo.js'

// The public address of the site: SITE_URL, which you set when you connect your own domain. Vercel's own
// "production domain" variable is not used on purpose, because it also names a domain that was added to the
// project but not pointed at the site yet. Without SITE_URL there is no canonical link, and the share image
// comes from the original Vercel address so that shared links still get a preview.
function publicOrigin(env = process.env) {
  const raw = String(env.SITE_URL || '').trim().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?$/i.test(raw) ? raw : ''
}

function siteTags() {
  return {
    name: 'ellt-site-tags',
    transformIndexHtml() {
      const origin = publicOrigin()
      const image = `${origin || FALLBACK_SITE}/og-image.jpg`
      return [
        ...(origin ? [
          { tag: 'link', attrs: { rel: 'canonical', href: `${origin}/` }, injectTo: 'head' },
          { tag: 'meta', attrs: { property: 'og:url', content: `${origin}/` }, injectTo: 'head' },
        ] : []),
        { tag: 'meta', attrs: { property: 'og:image', content: image }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'ELLTPulse: free English exam practice' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'twitter:image', content: image }, injectTo: 'head' },
      ]
    },
  }
}

// robots.txt is always written. sitemap.xml needs full addresses, so it is only written once SITE_URL is set.
function seoFiles() {
  return {
    name: 'ellt-seo-files',
    generateBundle() {
      const origin = publicOrigin()
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobots(origin) })
      if (origin) this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemap(origin) })
    },
  }
}

export default defineConfig({
  plugins: [react(), siteTags(), seoFiles()],
  build: {
    chunkSizeWarningLimit: 1000,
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
