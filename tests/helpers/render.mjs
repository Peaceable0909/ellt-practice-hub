// Draws a page of the site to HTML inside Node, so a test can read what a visitor would read (and so that a test can look at the page
// the way a search engine does: as the HTML that is there before any script runs).
//
// How: esbuild bundles the page (and what it imports) into one file, with `import.meta.env` replaced by the values the test
// gives, and React's server renderer draws it inside a static router. Nothing is started and nothing is fetched. The bundle is
// written under node_modules/.cache (which git ignores) so that React and the router resolve from the project's own packages.

import { build } from 'esbuild'
import { createRequire } from 'node:module'
import { mkdirSync, rmSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../../', import.meta.url))
const require = createRequire(path.join(root, 'package.json'))
const React = require('react')
const { renderToStaticMarkup } = require('react-dom/server')
const { StaticRouter } = require('react-router-dom')

const dir = path.join(root, 'node_modules', '.cache', 'ellt-test-render')
const loaded = new Map()
let counter = 0

/** Bundle one component file for the given build variables and return its default export. */
async function load(file, env) {
  const key = `${file}|${JSON.stringify(env)}`
  if (loaded.has(key)) return loaded.get(key)
  mkdirSync(dir, { recursive: true })
  const out = path.join(dir, `p${process.pid}-${++counter}.mjs`)
  await build({
    entryPoints: [path.join(root, file)], outfile: out, absWorkingDir: root, bundle: true, platform: 'node', format: 'esm',
    jsx: 'automatic', logLevel: 'error',
    loader: { '.css': 'empty', '.png': 'empty', '.jpg': 'empty', '.webp': 'empty', '.svg': 'empty', '.mp3': 'empty' },
    define: { 'import.meta.env': JSON.stringify(env) },
    external: ['react', 'react-dom', 'react-router-dom', 'react/jsx-runtime', 'lucide-react', 'recharts', '@supabase/supabase-js'],
  })
  const mod = await import(pathToFileURL(out).href)
  rmSync(out, { force: true })
  loaded.set(key, mod)
  return mod
}

/**
 * The HTML of a page. `file` is the component's path from the project root (its default export is drawn, or the export called `named`,
 * with `props`), `route` is the address the visitor is on, and `env` holds the build variables (for example { VITE_ADSENSE_LIVE: 'true' }).
 */
export async function renderPage(file, { route = '/', props = {}, env = {}, named = null } = {}) {
  const mod = await load(file, env)
  const Component = named ? mod[named] : mod.default
  if (!Component) throw new Error(`${file} has no export called ${named || 'default'}`)
  return renderToStaticMarkup(React.createElement(StaticRouter, { location: route }, React.createElement(Component, props)))
}

/** The words a visitor sees: tags removed, the usual character codes turned back into characters, spaces tidied. */
export function visibleText(html) {
  return html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim()
}

/** The module itself, for a test that reads what a component exports (for example the text of a study guide). */
export async function loadModule(file, env = {}) {
  return load(file, env)
}
