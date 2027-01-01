// Writes dist/_headers: the security headers Cloudflare puts on every file it serves (the policy itself is in src/lib/securityHeaders.js).
// Called at the end of the build (scripts/prerender.mjs), once every page is written, because the content security policy names the scripts
// that may run by their hash, and the only way to know them is to read the finished pages.
//
// The rules in public/_headers (caching, "noindex" for the app shell and so on) are kept as they are; this adds one rule for every address.

import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { BASE_HEADERS, buildCsp, cspHeaderName, cspMode, headerLines } from '../src/lib/securityHeaders.js'

/** Script blocks that hold data, which a browser never runs (JSON-LD, the library's data, Google's inert ad tag): they need no permission. */
const DATA_TYPES = /^(application\/(ld\+)?json|text\/plain|text\/template|text\/x-template)$/i

/** The text of every inline <script> in a page that a browser would run, in page order. */
export function inlineScripts(html) {
  const found = []
  for (const m of String(html).matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script\s*>/gi)) {
    const attrs = m[1]
    if (/\bsrc\s*=/i.test(attrs)) continue
    const t = attrs.match(/\btype\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i)
    if (t && DATA_TYPES.test((t[1] ?? t[2] ?? t[3] ?? '').trim())) continue
    found.push(m[2])
  }
  return found
}

/** The CSP form of a script's hash: 'sha256-<base64 of the SHA-256 of the script's exact text>'. */
export const scriptHash = text => `'sha256-${createHash('sha256').update(text, 'utf8').digest('base64')}'`

/** Every .html and .tpl file of the built site (pages, the app shell, the offline page, the library's templates), below the top folder only: assets are not pages. */
export function builtPages(dir) {
  const out = []
  const walk = (folder, depth) => {
    for (const name of readdirSync(folder)) {
      const path = join(folder, name)
      if (statSync(path).isDirectory()) { if (depth < 3 && name !== 'assets' && name !== 'node_modules') walk(path, depth + 1) } else if (/\.(html|tpl)$/.test(name)) out.push(path)
    }
  }
  walk(dir, 0)
  return out.sort()
}

/** Cloudflare's limits for _headers: 100 rules, and 2,000 characters in a line. A file over them is not read at all, so the build stops instead. */
export function checkHeadersFile(text) {
  let rules = 0
  for (const line of text.split('\n')) {
    if (line.length > 2000) throw new Error(`_headers: a line of ${line.length} characters is over Cloudflare's limit of 2,000`)
    if (line.trim() && !line.trim().startsWith('#') && /^\S/.test(line)) rules += 1
  }
  if (rules > 100) throw new Error(`_headers: ${rules} rules is over Cloudflare's limit of 100`)
}

/**
 * The finished text of _headers: the rules written by hand, then the rule for every address (`/*`).
 *   staticText   public/_headers
 *   scriptHashes the hashes of the inline scripts the pages contain
 *   supabase     the database address the app was built with
 *   adsLive      Google AdSense is switched on (see buildCsp for what that changes)
 *   adHost       Adsterra's banner is switched on and its script comes from this host (src/lib/adsterra.js). The HOME PAGE then gets a policy of its
 *                own, with that host added; every other address keeps the full policy. Ignored while adsLive is on, or when the policy is off.
 *   mode         'enforce' (default), 'report-only' or 'off' (CSP_MODE): whether the content security policy is applied, only reported, or not sent
 *
 * Why three rules and not one for the home page: Cloudflare runs the rules that match an address in the order of their patterns, and it cannot take a
 * header away from a rule that runs later ("/" runs before "/*"), so a header sent by both would be sent twice and both policies would apply. So the
 * rule for every address carries only the basic headers, and the policy is sent by rules whose addresses do not overlap: "/" (the home page),
 * "/:section" (any one-part address, such as /play or /sw.js) and "/:section/*" (anything longer, such as /assets/x.js). Each address matches exactly one.
 */
export function headersFile({ staticText = '', scriptHashes = [], supabase = '', adsLive = false, adHost = '', mode = 'enforce' } = {}) {
  // Two rules for every address would each send the same headers, and a browser ignores a header it is sent twice (X-Frame-Options, for one)
  if (/^\/\*[ \t]*$/m.test(String(staticText))) throw new Error('public/_headers has its own "/*" rule: delete it, the build writes that rule (src/lib/securityHeaders.js)')
  const policy = cspMode(mode)
  const lines = headerLines(BASE_HEADERS)
  const csp = extra => `  ${cspHeaderName(policy)}: ${buildCsp({ scriptHashes, supabase, adsLive, ...extra })}`
  const split = policy !== 'off' && !adsLive && Boolean(adHost)
  let rules
  if (split) {
    rules = `/*
${lines.join('\n')}

# While Adsterra's banner is on, the home page has a policy of its own: the full one plus that one host. Every other address keeps the full policy
# ("/:section" is any address of one part, "/:section/*" any longer one; with "/" they cover every address exactly once). docs/SECURITY.md explains why.
/
${csp({ adHost })}
/:section
${csp()}
/:section/*
${csp()}`
  } else {
    if (policy !== 'off') lines.push(csp())
    rules = `/*
${lines.join('\n')}`
  }
  const text = `${String(staticText).trimEnd()}

# The rule for every address below is written by the build (scripts/headers.mjs). The headers and the content security policy are
# in src/lib/securityHeaders.js, explained in docs/SECURITY.md. Change them there, never here: this file is rewritten on every build.
${rules}
`
  checkHeadersFile(text)
  return text
}

/**
 * Reads the built pages, works out which inline scripts they hold, and writes dist/_headers. Returns what it did, for the build's log and the tests.
 *   root, publicDir   where public/_headers is      outDir   the built site      env   the values the app was built with (VITE_SUPABASE_URL, VITE_ADSENSE_LIVE)
 */
export function writeHeadersFile({ publicDir, outDir, supabase = '', adsLive = false, adHost = '', mode = 'enforce' }) {
  const source = publicDir ? join(publicDir, '_headers') : ''
  const staticText = source && existsSync(source) ? readFileSync(source, 'utf8') : ''
  const hashes = new Set()
  for (const file of builtPages(outDir)) for (const script of inlineScripts(readFileSync(file, 'utf8'))) hashes.add(scriptHash(script))
  const text = headersFile({ staticText, scriptHashes: [...hashes], supabase, adsLive, adHost, mode })
  writeFileSync(join(outDir, '_headers'), text)
  return { hashes: [...hashes], mode: cspMode(mode), adsLive, adHost: !adsLive && cspMode(mode) !== 'off' ? adHost : '' }
}
