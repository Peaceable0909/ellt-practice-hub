import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// The public address of the site, once it is known: SITE_URL (set it when you connect your own domain),
// or the production address Vercel already provides. Social previews and the canonical link need an
// absolute address, so those tags are only added when this is set. Nothing breaks without it.
function publicOrigin(env = process.env) {
  const raw = String(env.SITE_URL || (env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${env.VERCEL_PROJECT_PRODUCTION_URL}` : '')).trim().replace(/\/+$/, '')
  return /^https:\/\/[a-z0-9]([a-z0-9.-]*[a-z0-9])?(:\d{2,5})?$/i.test(raw) ? raw : ''
}

function siteTags() {
  return {
    name: 'ellt-site-tags',
    transformIndexHtml() {
      const origin = publicOrigin()
      if (!origin) return []
      return [
        { tag: 'link', attrs: { rel: 'canonical', href: `${origin}/` }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:url', content: `${origin}/` }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image', content: `${origin}/og-image.jpg` }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:width', content: '1200' }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:height', content: '630' }, injectTo: 'head' },
        { tag: 'meta', attrs: { property: 'og:image:alt', content: 'ELLTPulse: free English exam practice' }, injectTo: 'head' },
        { tag: 'meta', attrs: { name: 'twitter:image', content: `${origin}/og-image.jpg` }, injectTo: 'head' },
      ]
    },
  }
}

export default defineConfig({
  plugins: [react(), siteTags()],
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
