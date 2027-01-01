// Writes the public pages into the built site, so that they come with their content, title, description, canonical
// address, share card and structured data already in the HTML (search engines, link previews and slow phones read it before
// any script runs), and writes robots.txt and sitemap.xml. Used by vite.config.js; `npm run build` is all it takes.
//
// What it writes into dist/:
//   index.html, play.html, privacy.html, about.html, english-learning.html ... one file per public page (src/lib/seo.js lists them). The host serves
//                 a file named about.html at /about, so the addresses stay without an ending.
//   404.html      the page for addresses that do not exist (worker/router.js sends it with a real 404)
//   app.html      the empty shell of the signed-in app, with "noindex" (worker/router.js sends it for /today, /learn and so on)
//   library.html  the Learning Library with no articles in it, with "noindex": what is shown while the database cannot be reached
//   library.tpl, library-article.tpl   the same two pages with a marker wherever an article's words go. The Worker fills them in for
//                 each visit (worker/library.js), because the articles live in the database and change without a new build.
//   robots.txt, sitemap.xml
//   _headers      the rules public/_headers holds, and the security headers and content security policy for every address (scripts/headers.mjs)
//
// The pages are drawn by src/entry-server.jsx, built here with Vite's server build, then written into the HTML Vite made.
// If any step fails the build fails: a half-written site must never be deployed.

import { build } from 'vite'
import react from '@vitejs/plugin-react'
import { rmSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { PAGES, buildHead, buildRobots, buildSitemap, headHtml, siteOrigin } from '../src/lib/seo.js'
import { TOPIC_PAGES } from '../src/lib/topics.js'
import { LIBRARY_PATH } from '../src/lib/libraryCore.js'
import { adsLive } from '../src/lib/adsense.js'
import { adsterraFrom } from '../src/lib/adsterra.js'
import { writeHeadersFile } from './headers.mjs'

const START = '<!--seo:start-->'
const END = '<!--seo:end-->'
const NOT_FOUND = '/404'

// The component each page is made of, to find its own script and stylesheet in the build
const TRUST_FILE = 'src/components/trust/index.jsx'
const LIBRARY_INDEX_FILE = 'src/components/library/LibraryIndex.jsx'
const LIBRARY_ARTICLE_FILE = 'src/components/library/LibraryArticle.jsx'
const SOURCE = {
  '/': 'src/components/Landing.jsx', '/play': 'src/components/game/Play.jsx', '/privacy': 'src/components/game/Privacy.jsx', [NOT_FOUND]: 'src/components/NotFound.jsx',
  [LIBRARY_PATH]: LIBRARY_INDEX_FILE,
  // each study guide is its own component (src/lib/topics.js names the file)
  ...Object.fromEntries(TOPIC_PAGES.map(t => [t.path, `src/components/topics/${t.file}.jsx`])),
}
const sourceOf = path => SOURCE[path] || TRUST_FILE

/** The file a public page is written to: '/' is index.html, '/about' is about.html. */
export const fileOf = path => (path === '/' ? 'index.html' : `${path.slice(1)}.html`)

// Google's check that the site is yours, as a tag on the home page. Only a plain token is accepted, never anything else.
const TOKEN = /^[A-Za-z0-9_-]{16,128}$/
export const verificationToken = value => (TOKEN.test(String(value ?? '').trim()) ? String(value).trim() : '')

const posix = p => String(p || '').replace(/\\/g, '/')

/** All the scripts a chunk needs at once (itself and what it imports), by file name. */
function closure(bundle, name, seen = new Set()) {
  const chunk = bundle[name]
  if (!chunk || chunk.type !== 'chunk' || seen.has(name)) return seen
  seen.add(name)
  for (const next of chunk.imports || []) closure(bundle, next, seen)
  return seen
}

/** The scripts and stylesheets a page needs beyond what every page loads, by file name. */
function assetsFor(bundle, source) {
  const chunks = Object.values(bundle).filter(c => c.type === 'chunk')
  const entry = chunks.find(c => c.isEntry)
  const page = chunks.find(c => posix(c.facadeModuleId).endsWith(`/${source}`))
  if (!entry || !page) throw new Error(`prerender: could not find ${!entry ? 'the entry script' : source} in the build`)
  const already = closure(bundle, entry.fileName)
  const scripts = [...closure(bundle, page.fileName)].filter(f => !already.has(f))
  const cssOf = files => new Set(files.flatMap(f => [...(bundle[f]?.viteMetadata?.importedCss || [])]))
  const css = [...cssOf(scripts)].filter(f => !cssOf([...already]).has(f))
  return { scripts, css }
}

/**
 * Preload links for the typefaces a page draws its first screen with (the Latin file of each), so the text is drawn once, in its own
 * typeface, instead of first in a system font and then again when the file arrives. The files are the ones src/index.css (Nunito, every
 * page) and src/components/landing/landing.css (Fredoka, the home page's headlines) name; Vite gives them hashed names, so they are found in the
 * build. A font preload always needs `crossorigin`, even from the same site.
 */
function fontPreloads(bundle, base, families) {
  return families.map(family => {
    const file = Object.keys(bundle).find(name => new RegExp(`^assets/${family}-latin-wght-normal-[\\w-]+\\.woff2$`).test(name))
    if (!file) throw new Error(`prerender: the build has no Latin file for the ${family} typeface (src/fonts/)`)
    return `    <link rel="preload" as="font" type="font/woff2" crossorigin href="${base}${file}">`
  })
}

// The home page's hero picture (src/components/Landing.jsx draws it from the same file, public/brand/)
const MASCOT_FILE = 'brand/mascot.webp'

// A page that already holds its content (everything but the app's empty shell) does not need its scripts in order to be seen, so the
// scripts are fetched after the stylesheet, the typefaces and the page's big picture. The app's shell is empty until its script runs, so
// that script keeps its normal priority. Measured on the live site with the same throttled phone (Pixel 7, slow 4G, a processor 4 times
// slower), five runs each, home page: the largest paint moved from 2.46 s (median) to 2.09 s, and the app took over 0.24 s later.
// It matches the two tags as Vite writes them; tests/seo-build.test.mjs fails if a page ends up without the attribute.
export function scriptsLast(html) {
  return html
    .replace(/<script type="module" crossorigin src=/g, '<script type="module" crossorigin fetchpriority="low" src=')
    .replace(/<link rel="modulepreload" crossorigin href=/g, '<link rel="modulepreload" crossorigin fetchpriority="low" href=')
}

// keepMarkers: the page is a template that the Worker finishes (the library's), so the place for the head stays marked
function intoTemplate(template, { head, body, route, tags, keepMarkers = false }) {
  if (!template.includes(START) || !template.includes(END)) throw new Error(`prerender: index.html has lost its ${START} … ${END} markers`)
  if (!template.includes('<div id="root"></div>')) throw new Error('prerender: index.html has lost <div id="root"></div>')
  let html = template.replace(new RegExp(`${START}[\\s\\S]*?${END}`), () => (keepMarkers ? `${START}${head}${END}` : head))
  if (tags) html = html.replace('</head>', () => `${tags}\n  </head>`)
  if (body != null) html = scriptsLast(html.replace('<div id="root"></div>', () => `<div id="root" data-prerendered="${route}">${body}</div>`))
  return html
}

export default function prerender({ origin: rawOrigin, verification: rawVerification = '', cspMode: rawCspMode = '' } = {}) {
  const origin = siteOrigin(rawOrigin)
  const verification = verificationToken(rawVerification)
  let config
  return {
    name: 'ellt-prerender',
    apply: 'build',
    configResolved(c) { config = c },

    // robots.txt and sitemap.xml
    generateBundle() {
      if (config.build.ssr) return
      this.emitFile({ type: 'asset', fileName: 'robots.txt', source: buildRobots(origin) })
      this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: buildSitemap(origin) })
    },

    // The pages, once Vite has written index.html and the scripts
    async writeBundle(options, bundle) {
      if (config.build.ssr) return
      const outDir = resolve(config.root, options.dir || config.build.outDir)
      const template = bundle['index.html']?.source
      if (typeof template !== 'string') throw new Error('prerender: the build has no index.html')
      const base = config.base || '/'
      const serverDir = resolve(config.root, 'node_modules/.cache', `ellt-prerender-${process.pid}`)

      await build({
        root: config.root, mode: config.mode, configFile: false, logLevel: 'warn',
        plugins: [react()],
        // lenis ships a stylesheet the page imports, which Node cannot load, so the build takes it in
        ssr: { noExternal: ['lenis', 'gsap'] },
        build: {
          ssr: 'src/entry-server.jsx', outDir: serverDir, emptyOutDir: true, minify: false, copyPublicDir: false,
          rollupOptions: { output: { entryFileNames: 'entry-server.mjs', format: 'es' } },
        },
      })
      try {
        const { render, renderLibraryTemplate } = await import(`${pathToFileURL(join(serverDir, 'entry-server.mjs')).href}?built=${Date.now()}`)
        const write = (name, html) => writeFileSync(join(outDir, name), html)

        // The signed-in app: an empty shell. It says "noindex", has no canonical address, and the app fills it in.
        write('app.html', intoTemplate(template, { head: headHtml(buildHead('/today', origin)), tags: fontPreloads(bundle, base, ['nunito']).join('\n') }))

        for (const path of [...PAGES.map(p => p.path), NOT_FOUND]) {
          const missing = path === NOT_FOUND
          const { scripts, css } = assetsFor(bundle, sourceOf(path))
          const tags = [
            // the typefaces first: they are small and the first screen's text waits for them
            ...fontPreloads(bundle, base, path === '/' ? ['nunito', 'fredoka'] : ['nunito']),
            // The home page's biggest element is the mascot picture. Chromium asks for an <img> at low priority even with
            // fetchpriority="high" on the tag (tried in Chromium 158: the request went out as Low, the same as without the attribute), but a
            // preload link with the attribute goes out as High. Live home page, same throttled phone, five runs each, largest element:
            // 2.11 s (median) as served, 1.69 s with this link. It has no crossorigin on purpose: an <img> is not a CORS request, and a
            // preload that differs would be fetched twice. tests/seo-build.test.mjs keeps the address equal to the picture's.
            ...(path === '/' ? [`    <link rel="preload" as="image" href="${base}${MASCOT_FILE}" type="image/webp" fetchpriority="high">`] : []),
            ...scripts.map(f => `    <link rel="modulepreload" crossorigin href="${base}${f}">`),
            ...css.map(f => `    <link rel="stylesheet" crossorigin href="${base}${f}">`),
            // Without scripts the home page's "appear as you scroll" items would stay invisible
            ...(path === '/' ? ['    <noscript><style>.lp [data-rv] { opacity: 1 !important; }</style></noscript>'] : []),
          ].join('\n')
          const head = headHtml(buildHead(path, origin, { notFound: missing }), { verification: path === '/' ? verification : '' })
          write(missing ? '404.html' : fileOf(path), intoTemplate(template, { head, body: render(path), route: path, tags }))
        }

        // The library's two templates. Their head is whatever the Worker writes for the visit, so what is here says "noindex": if it
        // were ever served as it is, it would not be listed.
        const placeholderHead = headHtml(buildHead('/library/template', origin, { notFound: true }))
        for (const [name, kind, source] of [['library.tpl', 'index', LIBRARY_INDEX_FILE], ['library-article.tpl', 'article', LIBRARY_ARTICLE_FILE]]) {
          const { scripts, css } = assetsFor(bundle, source)
          const tags = [
            ...fontPreloads(bundle, base, ['nunito']),
            ...scripts.map(f => `    <link rel="modulepreload" crossorigin href="${base}${f}">`),
            ...css.map(f => `    <link rel="stylesheet" crossorigin href="${base}${f}">`),
          ].join('\n')
          const route = kind === 'article' ? `${LIBRARY_PATH}/[[LIB_SLUG]]` : LIBRARY_PATH
          write(name, intoTemplate(template, { head: placeholderHead, body: renderLibraryTemplate(kind), route, tags, keepMarkers: true }))
        }
      } finally {
        rmSync(serverDir, { recursive: true, force: true })
      }

      // Last, because the content security policy names the inline scripts of the pages above by their hash
      // The Adsterra banner (docs/ADSTERRA.md) is on only for a good banner address while Google ads are off. An address that is not right is said out loud, then left out.
      const adsterra = adsterraFrom(config.env, { adsenseLive: adsLive(config.env) })
      if (adsterra.asked && !adsterra.banner) config.logger.warn('VITE_ADSTERRA_BANNER is not a banner address like //host/<32 letters and digits>/invoke.js (or VITE_ADSTERRA_SIZE is not a size Adsterra offers), so the Adsterra banner stays off')
      else if (adsterra.banner && !adsterra.live) config.logger.warn('Google ads are switched on (VITE_ADSENSE_LIVE), so the Adsterra banner stays off: one ad company per page')
      const headers = writeHeadersFile({
        publicDir: config.publicDir, outDir, supabase: config.env?.VITE_SUPABASE_URL, adsLive: adsLive(config.env), adHost: adsterra.live ? adsterra.banner.host : '', mode: rawCspMode,
      })
      config.logger.info(`security headers written; content security policy: ${headers.adsLive ? 'ads are on, so only the rules that cannot disturb ads' : headers.mode}, ${headers.hashes.length} inline script(s) allowed by hash${headers.adHost ? `; the home page alone also allows ${headers.adHost} for the Adsterra banner` : ''}`)
    },
  }
}
