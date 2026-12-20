// A stand-in for what Cloudflare gives the Worker as env.ASSETS: the built site (dist/) served from a folder, the way the host
// serves it: /about is about.html, / is index.html, a name with an ending is that file, anything else is a 404.
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join, normalize } from 'node:path'

const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.xml': 'application/xml', '.txt': 'text/plain', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' }

export function siteAssets(dir) {
  const seen = []
  const fileFor = pathname => {
    const clean = normalize(decodeURIComponent(pathname)).replace(/^([/\\])+/, '')
    if (clean.startsWith('..')) return null
    const candidates = clean === '' ? ['index.html'] : [clean, `${clean}.html`]
    return candidates.map(c => join(dir, c)).find(f => existsSync(f) && statSync(f).isFile()) || null
  }
  return {
    seen,
    fetch: async request => {
      const { pathname } = new URL(request.url)
      seen.push(pathname)
      // /about.html is sent to /about, as the host does
      if (pathname.endsWith('.html')) return new Response(null, { status: 308, headers: { Location: pathname.replace(/\.html$/, '') } })
      const file = fileFor(pathname)
      if (!file) return new Response('Not found', { status: 404 })
      const ext = file.slice(file.lastIndexOf('.'))
      return new Response(request.method === 'HEAD' ? null : readFileSync(file), { status: 200, headers: { 'Content-Type': TYPES[ext] || 'application/octet-stream' } })
    },
  }
}

/** Runs `fn` with these process.env values and this fetch (the database stand-in), then puts everything back. */
export async function withWorld({ env = {}, fetch: fetchImpl } = {}, fn) {
  const before = {}
  for (const k of Object.keys(env)) { before[k] = process.env[k]; if (env[k] === undefined) delete process.env[k]; else process.env[k] = env[k] }
  const realFetch = globalThis.fetch
  globalThis.fetch = fetchImpl || (async () => { throw new Error('unexpected outgoing call') })
  try { return await fn() } finally {
    globalThis.fetch = realFetch
    for (const k of Object.keys(env)) { if (before[k] === undefined) delete process.env[k]; else process.env[k] = before[k] }
  }
}
