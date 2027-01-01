// The security headers: the policy (src/lib/securityHeaders.js), the file the build writes from it (scripts/headers.mjs) and what the
// Worker adds to the answers it writes itself. Plain Node, no browser. The real-browser check of the whole site under the policy (no
// blocked script, picture or request on any page) is in docs/SECURITY.md; the built site is checked against it in tests/seo-build.test.mjs.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  API_HEADERS, BASE_HEADERS, CLOUDFLARE_BEACON_HOST, CSP_MODES, buildCsp, cspHeaderName, cspMode, headerLines, isScriptHash, pageHeadersFrom,
  supabaseSources, withApiHeaders, withBaseHeaders,
} from '../src/lib/securityHeaders.js'
import { builtPages, checkHeadersFile, headersFile, inlineScripts, scriptHash } from '../scripts/headers.mjs'
import { handle } from '../worker/router.js'

const root = fileURLToPath(new URL('..', import.meta.url))
const read = path => readFileSync(join(root, path), 'utf8')
// Hashes worked out with `openssl dgst -sha256 -binary | base64`, not with this code
const HASH_OF = { 'var a=1': 'WazVQOu5lmXfSreSrMJd1CsaQ4c00fUQpJfBYCuMSIw=', '': '47DEQpj8HBSa+/TImW+5JCeuQeRkm5NMpJWZG3hSuFU=', 'é': 'SplVfkAzw1Od4utlRyAXytX5VX96BiWgnxw/biumnEw=' }
const H1 = `'sha256-${HASH_OF['var a=1']}'`
const H2 = `'sha256-${HASH_OF['']}'`
const directives = csp => Object.fromEntries(csp.split('; ').map(d => { const [name, ...values] = d.split(' '); return [name, values] }))

// ── the policy ───────────────────────────────────────────────────────────────

test('the policy lets a page use this site, the scripts the build wrote and the database, and nothing else', () => {
  const d = directives(buildCsp({ scriptHashes: [H1, H2], supabase: 'https://abcdefgh.supabase.co/' }))
  assert.deepEqual(d['default-src'], ["'self'"])
  assert.deepEqual(d['script-src'], ["'self'", H1, H2, CLOUDFLARE_BEACON_HOST])
  assert.deepEqual(d['connect-src'], ["'self'", 'https://abcdefgh.supabase.co'])
  for (const name of ['font-src', 'worker-src', 'manifest-src']) assert.deepEqual(d[name], ["'self'"], name)
  assert.deepEqual(d['frame-src'], ["'none'"])
  assert.deepEqual(d['object-src'], ["'none'"])
  assert.deepEqual(d['base-uri'], ["'self'"])
  assert.deepEqual(d['form-action'], ["'self'"])
  assert.deepEqual(d['frame-ancestors'], ["'self'"])
  // pictures may come from anywhere over https (a student's own picture link), never as a script
  assert.deepEqual(d['img-src'], ["'self'", 'data:', 'blob:', 'https:'])
})

test('no script that someone managed to put into a page can run: no inline permission, no eval, no wildcard, no other site for scripts', () => {
  const csp = buildCsp({ scriptHashes: [H1], supabase: 'https://abcdefgh.supabase.co' })
  const script = directives(csp)['script-src']
  for (const bad of ["'unsafe-inline'", "'unsafe-eval'", "'unsafe-hashes'", '*', 'data:', 'blob:', 'http:', 'https:', "'strict-dynamic'"]) assert.ok(!script.includes(bad), `script-src has ${bad}`)
  assert.deepEqual(script.filter(s => /^https?:/.test(s)), [CLOUDFLARE_BEACON_HOST], 'the only other site a script may come from is Cloudflare\'s analytics')
  assert.ok(!csp.includes('unsafe-eval'))
  const unsafeInline = Object.entries(directives(csp)).filter(([, v]) => v.includes("'unsafe-inline'")).map(([k]) => k)
  assert.deepEqual(unsafeInline, ['style-src'], 'inline permission is only for styles (the app draws its screens with style attributes)')
  assert.ok(!/default-src[^;]*\*/.test(csp))
})

test('a hash is listed once, and only a real SHA-256 can get into the policy', () => {
  const csp = buildCsp({ scriptHashes: [H1, H1, H2] })
  assert.equal(csp.split(H1).length - 1, 1)
  for (const bad of ["'unsafe-inline'", 'sha256-AAAA', "'sha256-short'", `'sha256-${'A'.repeat(43)}='; script-src *`, `'sha256-${'A'.repeat(43)}=' https://evil.example`, `'sha512-${'A'.repeat(43)}='`, '']) {
    assert.equal(isScriptHash(bad), false, JSON.stringify(bad))
    assert.throws(() => buildCsp({ scriptHashes: [bad] }), /not a script hash/, JSON.stringify(bad))
  }
  assert.equal(isScriptHash(H1), true)
  assert.equal(isScriptHash(`'sha256-${'+/'.repeat(21)}A='`), true)
})

test('the database address in the policy is the origin of the address the build was given, or any Supabase project when there is none', () => {
  assert.deepEqual(supabaseSources('https://abcdefgh.supabase.co'), ['https://abcdefgh.supabase.co'])
  assert.deepEqual(supabaseSources('  https://abcdefgh.supabase.co/rest/v1/?x=1#y '), ['https://abcdefgh.supabase.co'])
  assert.deepEqual(supabaseSources('http://localhost:54321'), ['http://localhost:54321'])
  assert.deepEqual(supabaseSources('https://user:secret@abcdefgh.supabase.co/'), ['https://abcdefgh.supabase.co'], 'a password in the address never reaches a header')
  for (const bad of [undefined, null, '', '   ', 'not an address', 'javascript:alert(1)', 'ftp://example.org', 'data:text/html,x', "https://a.example; script-src *"]) {
    assert.deepEqual(supabaseSources(bad), ['https://*.supabase.co'], String(bad))
  }
  assert.ok(!buildCsp({ supabase: "https://a.example'; script-src *; x='" }).includes('script-src *'))
})

test('while Google ads are switched on the policy keeps only the rules that cannot disturb ads', () => {
  const csp = buildCsp({ adsLive: true, scriptHashes: [H1], supabase: 'https://abcdefgh.supabase.co' })
  assert.equal(csp, "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'")
  for (const word of ['default-src', 'script-src', 'connect-src', 'img-src', 'frame-src']) assert.ok(!csp.includes(word), word)
  // and the same ads-safe policy whatever else is passed in
  assert.equal(buildCsp({ adsLive: true }), csp)
})

test('the policy can run in force, only report, or be off, and anything unknown means in force', () => {
  assert.deepEqual([...CSP_MODES], ['enforce', 'report-only', 'off'])
  for (const [given, want] of [['enforce', 'enforce'], ['report-only', 'report-only'], [' Report-Only ', 'report-only'], ['OFF', 'off'], ['off', 'off'], [undefined, 'enforce'], ['', 'enforce'], ['yes', 'enforce'], ['disabled', 'enforce'], [null, 'enforce']]) {
    assert.equal(cspMode(given), want, String(given))
  }
  assert.equal(cspHeaderName('enforce'), 'Content-Security-Policy')
  assert.equal(cspHeaderName('report-only'), 'Content-Security-Policy-Report-Only')
})

// ── the basic headers ────────────────────────────────────────────────────────

test('every page and file is sent with the basic safety headers, and none of them can break what the site does', () => {
  assert.equal(BASE_HEADERS['X-Content-Type-Options'], 'nosniff')
  assert.equal(BASE_HEADERS['Referrer-Policy'], 'strict-origin-when-cross-origin')
  assert.equal(BASE_HEADERS['X-Frame-Options'], 'SAMEORIGIN')
  assert.equal(BASE_HEADERS['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups')
  assert.equal(BASE_HEADERS['X-Permitted-Cross-Domain-Policies'], 'none')
  const hsts = BASE_HEADERS['Strict-Transport-Security']
  assert.ok(Number(hsts.match(/max-age=(\d+)/)[1]) >= 31536000, 'https for at least a year')
  assert.ok(!/includeSubDomains|preload/i.test(hsts), 'those two are the owner\'s decision: they reach every address under the domain and cannot be taken back quickly')
  const permissions = BASE_HEADERS['Permissions-Policy']
  for (const off of ['camera', 'geolocation', 'payment', 'usb']) assert.match(permissions, new RegExp(`\\b${off}=\\(\\)`), `${off} is switched off`)
  assert.ok(!/bluetooth/.test(permissions), 'Chrome does not know "bluetooth" and writes a warning to the console of every visitor for it')
  assert.match(permissions, /\bmicrophone=\(self\)/, 'the speaking practice needs the microphone (the browser still asks first)')
  for (const kept of ['accelerometer', 'gyroscope', 'magnetometer', 'fullscreen', 'clipboard', 'web-share', 'autoplay', 'vibrate', 'speaker-selection', 'display-capture']) {
    assert.ok(!permissions.includes(kept), `${kept} must stay available: the app uses it (device motion tilts the home page's picture card)`)
  }
})

test('nothing in the basic headers stops the other pages of the site, emails or sign-in from working', () => {
  // emails show pictures from /brand/* and the sign-in pages of Google come back by redirect, so no resource policy and no embedder policy
  for (const name of ['Cross-Origin-Resource-Policy', 'Cross-Origin-Embedder-Policy', 'Content-Security-Policy']) assert.ok(!(name in BASE_HEADERS), `${name} is not a basic header`)
  assert.notEqual(BASE_HEADERS['Cross-Origin-Opener-Policy'], 'same-origin')
  assert.deepEqual(headerLines({ A: '1', B: '2' }), ['  A: 1', '  B: 2'])
  for (const headers of [BASE_HEADERS, API_HEADERS]) for (const [name, value] of Object.entries(headers)) assert.ok(!/[\r\n]/.test(name + value), name)
})

// ── the file the build writes ────────────────────────────────────────────────

test('scriptHash is the SHA-256 of the script\'s exact text, as a browser works it out', () => {
  for (const [text, hash] of Object.entries(HASH_OF)) assert.equal(scriptHash(text), `'sha256-${hash}'`, JSON.stringify(text))
  assert.notEqual(scriptHash('var a=1 '), scriptHash('var a=1'), 'a space more is another script')
})

test('inlineScripts finds the scripts a browser would run from the page itself, and leaves the ones that only hold data', () => {
  const html = [
    '<script>var a=1</script>',
    '<script type="application/ld+json">{"@context":"https://schema.org"}</script>',
    '<script TYPE=\'Application/JSON\' id="library-data">{"a":1}</script>',
    '<script type=text/plain data-ellt-ads>inert</script>',
    '<script src="/assets/index.js" type="module"></script>',
    '<script async src="https://static.example/x.js">ignored text</script>',
    '<script type="module">import("/x.js")</script>',
    '<script type="text/javascript">\n  window.a = 2\n</script>',
    '<script\n  nonce="n">var b=3</script>',
    '<p>&lt;script&gt;not one&lt;/script&gt;</p>',
  ].join('\n')
  assert.deepEqual(inlineScripts(html), ['var a=1', 'import("/x.js")', '\n  window.a = 2\n', 'var b=3'])
  assert.deepEqual(inlineScripts('<h1>No scripts</h1>'), [])
  assert.deepEqual(inlineScripts(''), [])
})

test('the file is the hand-written rules, then one rule for every address with the basic headers and the policy', () => {
  const staticText = '# rules\n/app\n  X-Robots-Tag: noindex, nofollow\n\n/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n'
  const text = headersFile({ staticText, scriptHashes: [H1], supabase: 'https://abcdefgh.supabase.co' })
  assert.ok(text.startsWith(staticText.trimEnd() + '\n'), 'the hand-written rules come first, unchanged')
  assert.equal(text.match(/^\/\*$/gm).length, 1, 'one rule for every address')
  const block = text.slice(text.indexOf('\n/*\n') + 4)
  const lines = block.trimEnd().split('\n')
  assert.ok(lines.every(l => /^  [A-Za-z-]+: \S/.test(l)), 'every line of the rule is an indented "Name: value"')
  for (const [name, value] of Object.entries(BASE_HEADERS)) assert.ok(lines.includes(`  ${name}: ${value}`), name)
  const policy = lines.filter(l => l.startsWith('  Content-Security-Policy'))
  assert.equal(policy.length, 1)
  assert.equal(policy[0], `  Content-Security-Policy: ${buildCsp({ scriptHashes: [H1], supabase: 'https://abcdefgh.supabase.co' })}`)
  assert.ok(text.endsWith('\n') && !text.endsWith('\n\n'))
})

test('the policy can be set to only report, or be left out, while the basic headers stay', () => {
  const on = headersFile({ scriptHashes: [H1], mode: 'enforce' })
  const report = headersFile({ scriptHashes: [H1], mode: 'report-only' })
  const off = headersFile({ scriptHashes: [H1], mode: 'off' })
  assert.match(on, /^  Content-Security-Policy: default-src 'self'/m)
  assert.ok(!/Content-Security-Policy-Report-Only/.test(on))
  assert.match(report, /^  Content-Security-Policy-Report-Only: default-src 'self'/m)
  assert.ok(!/^  Content-Security-Policy:/m.test(report), 'reporting does not also enforce')
  assert.ok(!/Content-Security-Policy/.test(off))
  for (const text of [on, report, off]) for (const [name, value] of Object.entries(BASE_HEADERS)) assert.ok(text.includes(`  ${name}: ${value}`), name)
  assert.equal(headersFile({ scriptHashes: [H1], mode: 'nonsense' }), on, 'a mode nobody knows means the policy is in force')
  assert.equal(headersFile({ scriptHashes: [H1] }), on)
  assert.match(headersFile({ adsLive: true, mode: 'report-only' }), /^  Content-Security-Policy-Report-Only: object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'$/m)
})

test('the hand-written file may not have a rule for every address (two would send every header twice)', () => {
  for (const bad of ['/*\n  X-Frame-Options: DENY\n', '# x\n/*  \n  A: b\n']) assert.throws(() => headersFile({ staticText: bad }), /"\/\*" rule/)
  assert.doesNotThrow(() => headersFile({ staticText: '/assets/*\n  A: b\n/a/*\n  C: d\n# /* in a comment\n' }))
  assert.ok(!/^\/\*[ \t]*$/m.test(read('public/_headers')), 'public/_headers: the rule for every address is written by the build')
})

test('the file stays inside what Cloudflare reads: 100 rules, 2,000 characters a line (a file over them is ignored whole)', () => {
  assert.doesNotThrow(() => checkHeadersFile(Array.from({ length: 100 }, (_, i) => `/p${i}\n  A: b`).join('\n')))
  assert.throws(() => checkHeadersFile(Array.from({ length: 101 }, (_, i) => `/p${i}\n  A: b`).join('\n')), /101 rules/)
  assert.throws(() => checkHeadersFile(`/a\n  A: ${'x'.repeat(2000)}`), /over Cloudflare's limit of 2,000/)
  assert.doesNotThrow(() => checkHeadersFile(`/a\n  A: ${'x'.repeat(1990)}`))
  assert.doesNotThrow(() => checkHeadersFile('# comment\n\n/a\n  A: b\n  C: d\n'))
  // a site with very many inline scripts would outgrow the limit: the build says so instead of shipping a file Cloudflare ignores
  const many = Array.from({ length: 40 }, (_, i) => `'sha256-${String(i).padStart(2, '0')}${'A'.repeat(41)}='`)
  assert.throws(() => headersFile({ scriptHashes: many }), /2,000/)
})

test('builtPages finds the pages, the offline page and the library templates, and not the assets', () => {
  const pages = builtPages(join(root, 'public')).map(p => relative(join(root, 'public'), p))
  assert.ok(pages.includes('offline.html'))
  assert.ok(!pages.some(p => p.startsWith('assets')))
})

// ── what the Worker adds ─────────────────────────────────────────────────────

const req = (path, init) => new Request(`https://example.test${path}`, init)
const POLICY = `default-src 'self'; script-src 'self' 'sha256-${'A'.repeat(43)}='`
/** The built site as the host serves it: every file already carries its headers, the policy among them. */
function site({ policy = true } = {}) {
  const files = { '/about': 'ABOUT', '/app': 'APP SHELL', '/404': 'NOT FOUND PAGE' }
  return {
    ASSETS: {
      fetch: async request => {
        const path = new URL(request.url).pathname
        if (!(path in files)) return new Response('Not found', { status: 404 })
        const headers = { 'Content-Type': 'text/html; charset=utf-8', ...(policy ? { 'Content-Security-Policy': POLICY } : {}) }
        return new Response(request.method === 'HEAD' ? null : files[path], { status: 200, headers })
      },
    },
  }
}
const hasAll = (res, wanted, label) => { for (const [name, value] of Object.entries(wanted)) assert.equal(res.headers.get(name), value, `${label}: ${name}`) }

test('every answer the API gives carries the API\'s safety headers: data, never a page, never framed, never read by another site', async () => {
  const env = site()
  for (const [path, status] of [['/api/mentor', 405], ['/api/feedback/', 405], ['/api/nope', 404], ['/api/', 404], ['/api/__proto__', 404]]) {
    const res = await handle(req(path), env)
    assert.equal(res.status, status, path)
    hasAll(res, API_HEADERS, path)
    assert.equal(res.headers.get('referrer-policy'), 'no-referrer')
    assert.equal(res.headers.get('content-security-policy'), "default-src 'none'; frame-ancestors 'none'")
    await res.text()
  }
})

test('a handler that fails still answers with the API\'s safety headers, and says nothing about what went wrong', async () => {
  const broken = new Proxy({ url: 'https://example.test/api/mentor' }, { get: (target, key) => { if (key === 'url') return target.url; throw new Error('SECRET DETAIL: connection string postgres://user:password@host') } })
  const res = await handle(broken, site())
  assert.equal(res.status, 500)
  hasAll(res, API_HEADERS, 'the error answer')
  const text = await res.text()
  assert.equal(JSON.parse(text).error, 'server_error')
  assert.ok(!/SECRET|password|postgres/i.test(text), 'the answer does not repeat the error')
})

test('a handler that sets a header of its own keeps it (the email pages have their own policy for their own small pages)', () => {
  const own = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'"
  const res = withApiHeaders(new Response('<p>hi</p>', { status: 200, headers: { 'Content-Security-Policy': own, 'Referrer-Policy': 'same-origin', 'Cache-Control': 'private', 'Content-Type': 'text/html' } }))
  assert.equal(res.headers.get('content-security-policy'), own)
  assert.equal(res.headers.get('referrer-policy'), 'same-origin')
  assert.equal(res.headers.get('cache-control'), 'private')
  assert.equal(res.headers.get('content-type'), 'text/html')
  assert.equal(res.headers.get('cross-origin-resource-policy'), 'same-origin', 'the ones it did not set are added')
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff')
})

test('the Worker\'s own answers carry the basic headers, and a page keeps the policy it was stored with', async () => {
  const env = site()
  const notFound = await handle(req('/nope'), env)
  assert.equal(notFound.status, 404)
  assert.equal(await notFound.text(), 'NOT FOUND PAGE')
  hasAll(notFound, BASE_HEADERS, 'the 404 page')
  assert.equal(notFound.headers.get('content-security-policy'), POLICY, 'the policy the host stored with the page comes along')
  assert.equal(notFound.headers.get('x-robots-tag'), 'noindex, nofollow')

  const shell = await handle(req('/today'), env)
  assert.equal(await shell.text(), 'APP SHELL')
  hasAll(shell, BASE_HEADERS, 'the app shell')
  assert.equal(shell.headers.get('content-security-policy'), POLICY)

  const moved = await handle(req('/ABOUT'), env)
  assert.equal(moved.status, 301)
  hasAll(moved, BASE_HEADERS, 'the lower-case redirect')

  const post = await handle(req('/nope', { method: 'POST' }), env)
  assert.equal(post.status, 405)
  hasAll(post, BASE_HEADERS, 'the 405')
  assert.equal(post.headers.get('allow'), 'GET, HEAD')
})

test('the Worker does not make up a policy: without one on the page it sends none (the hashes are only known to the build)', async () => {
  const res = await handle(req('/nope'), site({ policy: false }))
  assert.equal(res.headers.get('content-security-policy'), null)
  assert.equal(res.headers.get('content-security-policy-report-only'), null)
  hasAll(res, BASE_HEADERS, 'the 404 page')
})

test('withBaseHeaders works on an answer whose headers cannot be changed, and changes nothing else about it', async () => {
  const redirect = Response.redirect('https://example.test/x', 302)
  assert.throws(() => redirect.headers.set('A', 'b'), 'a redirect made by Response.redirect has fixed headers')
  const res = withBaseHeaders(redirect)
  assert.equal(res.status, 302)
  assert.equal(res.headers.get('location'), 'https://example.test/x')
  hasAll(res, BASE_HEADERS, 'the redirect')
  const page = withBaseHeaders(new Response('body', { status: 203, statusText: 'Odd', headers: { 'X-Mine': '1', 'X-Frame-Options': 'DENY' } }))
  assert.equal(page.status, 203)
  assert.equal(await page.text(), 'body')
  assert.equal(page.headers.get('x-mine'), '1')
  assert.equal(page.headers.get('x-frame-options'), 'DENY', 'a header the answer already had is not replaced')
})

test('a page made by the Worker takes its safety headers from the template, and nothing else (a template\'s "noindex" must not reach the page)', () => {
  const template = new Response('t', { headers: {
    'Content-Security-Policy': POLICY, 'X-Frame-Options': 'SAMEORIGIN', 'Strict-Transport-Security': 'max-age=31536000',
    'X-Robots-Tag': 'noindex, nofollow', 'Cache-Control': 'max-age=999', 'Content-Type': 'text/plain', 'Set-Cookie': 'a=b',
  } })
  assert.deepEqual(pageHeadersFrom(template), { 'content-security-policy': POLICY, 'x-frame-options': 'SAMEORIGIN', 'strict-transport-security': 'max-age=31536000' })
  assert.deepEqual(pageHeadersFrom(new Response('x')), {})
  assert.deepEqual(pageHeadersFrom(null), {})
  assert.deepEqual(pageHeadersFrom(new Response('x', { headers: { 'Content-Security-Policy-Report-Only': POLICY } })), { 'content-security-policy-report-only': POLICY })
})

// ── the other hosts ──────────────────────────────────────────────────────────

test('vercel.json sends the same basic headers as the Cloudflare file (Vercel sends the https header itself) and no policy that the scripts of a page could not meet', () => {
  const vercel = JSON.parse(read('vercel.json'))
  const all = vercel.headers.find(h => h.source === '/(.*)' && !h.has)
  assert.ok(all, 'a rule for every address')
  const sent = Object.fromEntries(all.headers.map(h => [h.key, h.value]))
  for (const [name, value] of Object.entries(BASE_HEADERS)) if (name !== 'Strict-Transport-Security') assert.equal(sent[name], value, name)
  assert.ok(!('Content-Security-Policy' in sent), 'a policy for pages needs the hash of each inline script, which only the build knows: the Vercel copy of the site (a preview only) goes without one')
  const api = vercel.headers.find(h => h.source === '/api/(.*)')
  assert.deepEqual(api.headers, [{ key: 'Cross-Origin-Resource-Policy', value: 'same-origin' }], 'only the resource policy: the email pages set their own policy, and a second one would break their styles')
})

// ── the source ───────────────────────────────────────────────────────────────

function sourceFiles(dir) {
  const out = []
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) out.push(...sourceFiles(path))
    else if (/\.(js|jsx)$/.test(name)) out.push(path)
  }
  return out
}
const withoutComments = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1')

test('the app\'s code uses nothing the policy would block: no eval, no string timers, no javascript: addresses, no workers or sockets, no other site\'s requests, no frames but the two sandboxed email previews', () => {
  const banned = [
    [/\beval\s*\(/, 'eval('], [/\bnew\s+Function\s*\(/, 'new Function('], [/\bset(?:Timeout|Interval)\s*\(\s*['"`]/, 'a timer given a string to run'],
    [/javascript:/i, 'a javascript: address'], [/\bdocument\.write\s*\(/, 'document.write'], [/\bimportScripts\s*\(/, 'importScripts'],
    [/\bnew\s+WebSocket\s*\(/, 'a WebSocket'], [/\bnew\s+EventSource\s*\(/, 'an EventSource'], [/\bnew\s+(?:Shared)?Worker\s*\(/, 'a web worker'],
    [/<(?:object|embed)\b/, 'an <object> or <embed>'],
    [/\bfetch\s*\(\s*['"`]https?:/, 'a request to another site with fetch'], [/\bsendBeacon\s*\(\s*['"`]https?:/, 'a request to another site with sendBeacon'],
  ]
  const frames = []
  for (const file of sourceFiles(join(root, 'src'))) {
    if (file.endsWith('securityHeaders.js')) continue
    const text = withoutComments(readFileSync(file, 'utf8'))
    const name = relative(root, file)
    for (const [pattern, label] of banned) assert.ok(!pattern.test(text), `${name} uses ${label}: the content security policy (src/lib/securityHeaders.js) would block it. Change the policy on purpose, or do it another way`)
    for (const m of text.matchAll(/<iframe\b[^>]*>/g)) frames.push(`${name}: ${m[0]}`)
  }
  assert.equal(frames.length, 2, `the only frames are the two email previews: ${frames.join(' | ')}`)
  for (const f of frames) assert.ok(/sandbox=""/.test(f) && /srcDoc=/.test(f), `a frame must be sandboxed and use srcDoc: ${f}`)
})

test('docs/SECURITY.md explains the headers, the switch for the policy, the ads exception and how to check', () => {
  const doc = read('docs/SECURITY.md')
  for (const word of ['src/lib/securityHeaders.js', 'CSP_MODE', 'report-only', 'Strict-Transport-Security', 'Permissions-Policy', 'VITE_ADSENSE_LIVE', 'https://support.google.com/adsense/answer/16283098', 'securitypolicyviolation', 'Bot Fight Mode']) {
    assert.ok(doc.includes(word), `docs/SECURITY.md should mention ${word}`)
  }
})
