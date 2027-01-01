// The information pages (About, Help, Contact, Terms, Cookies, AI use, the exam disclaimer, Accessibility, What's new)
// say things about the app. These tests tie those things to the files that could make them untrue, so that a new
// storage key, tracker, AI service or contact address cannot slip in without the page being updated first.
// See docs/TRUST.md.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { TRUST_PAGES, TRUST_PATHS } from '../src/lib/trust.js'
import { STORAGE_ITEMS, WHATS_NEW, footerColumns } from '../src/lib/trustData.js'
import { PUBLIC_PATHS, PRIVATE_PATHS, buildRobots, buildSitemap } from '../src/lib/seo.js'
import { TOPIC_PATHS } from '../src/lib/topics.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')
const page = name => read(`src/components/trust/${name}.jsx`)

/** Source text without comments, so that a note saying "not localStorage" cannot fail a test. Strings and URLs are kept. */
const code = text => text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1')

function sourceFiles(dir, extensions = ['.js', '.jsx'], out = []) {
  for (const name of readdirSync(new URL(`${dir}/`, root))) {
    const rel = `${dir}/${name}`
    if (statSync(new URL(rel, root)).isDirectory()) sourceFiles(rel, extensions, out)
    else if (extensions.some(e => name.endsWith(e))) out.push(rel)
  }
  return out
}

const SRC = sourceFiles('src')
const SERVER = [...sourceFiles('api'), ...sourceFiles('worker')]

// ── the list of pages ───────────────────────────────────────────────────────────────────────────────────────────

test('every information page has its own path, a title, a footer column and a place in the sitemap', () => {
  assert.equal(new Set(TRUST_PATHS).size, TRUST_PATHS.length, 'two pages share a path')
  for (const p of TRUST_PAGES) {
    assert.match(p.path, /^\/[a-z][a-z-]*$/, `${p.path} should be a short lower-case path`)
    assert.ok(p.title.trim(), `${p.path} needs a title`)
    assert.ok(['explore', 'support', 'legal'].includes(p.group), `${p.path} has an unknown group`)
    assert.ok(PUBLIC_PATHS.includes(p.path), `${p.path} is missing from the sitemap list`)
    assert.ok(!PRIVATE_PATHS.some(x => p.path.startsWith(x)), `${p.path} would be hidden from search engines`)
  }
  const robots = buildRobots('https://example.org')
  const sitemap = buildSitemap('https://example.org')
  for (const path of TRUST_PATHS) {
    assert.ok(!robots.split('\n').some(l => l === `Disallow: ${path}`), `${path} is blocked in robots.txt`)
    assert.ok(sitemap.includes(`<loc>https://example.org${path}</loc>`), `${path} is not in sitemap.xml`)
  }
})

test('the page list, the routes and the files agree', () => {
  const routed = [...read('src/components/trust/index.jsx').matchAll(/'(\/[a-z-]+)':\s*[A-Za-z]+/g)].map(m => m[1])
  assert.deepEqual([...routed].sort(), [...TRUST_PATHS].sort(), 'src/components/trust/index.jsx and TRUST_PAGES list different pages')
  const app = read('src/App.jsx')
  assert.ok(/PUBLIC_PAGES = \[[^\]]*\.\.\.TRUST_PATHS/.test(app), 'App.jsx must treat every information page as public (no sign-in)')
  assert.ok(app.includes("TRUST_PATHS.includes(publicPath)") && app.includes('<TrustPage path={publicPath}'), 'App.jsx must show the information pages')
  for (const file of readdirSync(new URL('src/components/trust/', root)).filter(f => f.endsWith('.jsx') && !['index.jsx', 'Doc.jsx'].includes(f))) {
    assert.ok(read('src/components/trust/index.jsx').includes(`'./${file.replace('.jsx', '')}'`), `${file} is not used by the page index`)
  }
})

test('the footer links to every information page, every study guide and the privacy page, in every case, and only to pages that exist', () => {
  const known = new Set(['/', '/play', '/library', '/privacy', '/today', ...TRUST_PATHS, ...TOPIC_PATHS])
  for (const loggedIn of [false, true]) {
    const links = footerColumns(loggedIn).flatMap(c => c.links)
    for (const l of links) assert.ok(known.has(l.to.split('#')[0]), `the footer links to ${l.to}, which is not a page`)
    for (const path of [...TRUST_PATHS, ...TOPIC_PATHS, '/privacy']) assert.ok(links.some(l => l.to === path), `the footer does not link to ${path}`)
  }
  for (const loggedIn of [false, true]) assert.ok(footerColumns(loggedIn).flatMap(c => c.links).some(l => l.to === '/library' && l.label === 'Library'), 'the footer links to the Learning Library')
  assert.ok(footerColumns(false).flatMap(c => c.links).some(l => l.label === 'Log in'))
  assert.ok(footerColumns(true).flatMap(c => c.links).some(l => l.label === 'Open the app'))
  assert.ok(read('src/components/Landing.jsx').includes('<SiteFooter'), 'the home page must use the shared footer')
  assert.ok(read('src/components/game/PublicShell.jsx').includes('<SiteFooter'), 'public pages must use the shared footer')
  assert.ok(read('src/components/SiteFooter.jsx').includes('Not affiliated with Oxford, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board'), 'the footer must keep the independence line')
})

test('every link inside the pages goes to a page that exists, and every #anchor exists', () => {
  const known = new Set(['/', '/play', '/library', '/privacy', '/today', ...TRUST_PATHS, ...TOPIC_PATHS])
  const files = [...readdirSync(new URL('src/components/trust/', root)).filter(f => f.endsWith('.jsx')).map(f => `src/components/trust/${f}`), 'src/lib/trust.js', 'src/lib/trustData.js', 'src/components/game/Privacy.jsx']
  for (const file of files) {
    for (const m of read(file).matchAll(/\bto(?:=|:\s*)["'](\/[^"']*)["']/g)) {
      const [path, hash] = m[1].split('#')
      assert.ok(known.has(path), `${file} links to ${m[1]}, which is not a page`)
      if (hash) {
        const owner = path === '/privacy' ? 'src/components/game/Privacy.jsx' : `src/components/trust/${{ '/contact': 'Contact', '/about': 'About' }[path] || ''}.jsx`
        assert.ok(existsSync(new URL(owner, root)) && read(owner).includes(`id="${hash}"`), `${m[1]}: no heading with id="${hash}" in ${owner}`)
      }
    }
  }
})

// ── what is kept on a device (the Cookies and storage page) ─────────────────────────────────────────────────────

test('the storage list is real: each item is still in the file it names, with a plain description', () => {
  const keys = new Set()
  for (const item of STORAGE_ITEMS) {
    for (const f of ['title', 'key', 'what', 'kept', 'file', 'proof']) assert.ok(String(item[f] || '').trim(), `a storage item has no ${f}: ${JSON.stringify(item).slice(0, 80)}`)
    assert.ok(['local', 'session'].includes(item.kind), `${item.key}: kind must be local or session`)
    assert.ok(!keys.has(item.key), `${item.key} is listed twice`)
    keys.add(item.key)
    assert.ok(existsSync(new URL(item.file, root)), `${item.file} no longer exists: update the storage list`)
    assert.ok(read(item.file).includes(item.proof), `${item.key} is no longer in ${item.file}: remove or update it in src/lib/trustData.js`)
  }
})

test('nothing is kept on a device without being listed on the Cookies and storage page', () => {
  // Files that only hand the browser's storage to others. The keys they are used with are covered by the literals checked below.
  // (src/main.jsx hands it to hasStoredSession, which only looks whether a sign-in is there: it keeps nothing.)
  // (The delete-your-account page hands it to forgetThisDevice, which only removes keys listed here; tests/account.test.mjs checks that.)
  const HANDS_OVER_STORAGE = new Set(['src/components/game/parts.jsx', 'src/main.jsx', 'src/components/trust/DeleteAccount.jsx'])
  // Names that start like a storage key but are not one: the results table in the database, and the class the page gets while the app takes over a page that was already on screen.
  const NOT_STORAGE = new Set(['ellt_test_results', 'ellt-resumed'])
  const listedFiles = new Set(STORAGE_ITEMS.map(i => i.file))
  for (const file of SRC) {
    const text = code(read(file))
    if (/\b(localStorage|sessionStorage)\b/.test(text)) {
      assert.ok(listedFiles.has(file) || HANDS_OVER_STORAGE.has(file), `${file} uses the browser's storage: add what it keeps to STORAGE_ITEMS in src/lib/trustData.js (the Cookies page reads it)`)
    }
    for (const m of text.matchAll(/(['"`])(ellt[-_][A-Za-z0-9_:-]*)/g)) {
      if (NOT_STORAGE.has(m[2])) continue
      assert.ok(STORAGE_ITEMS.some(i => i.proof.includes(m[2])), `${file} has the key ${m[2]}: add it to STORAGE_ITEMS in src/lib/trustData.js`)
    }
  }
  // the one that cannot be seen by looking for "ellt": the sign-in session of the sign-in service
  assert.ok(/persistSession:\s+true/.test(read('src/lib/supabase.js')))
  assert.ok(STORAGE_ITEMS.some(i => i.file === 'src/lib/supabase.js'), 'the sign-in session must be listed')
})

test('the site sets no cookies, in the browser or from the server, and the pages say so', () => {
  for (const file of [...SRC, ...SERVER]) {
    const text = code(read(file))
    assert.ok(!/document\.cookie/.test(text), `${file} touches document.cookie: the Cookies page and the privacy page say the site sets no cookies`)
    assert.ok(!/set-cookie/i.test(text), `${file} sets a cookie from the server: the Cookies page says the site sets none`)
  }
  assert.ok(!/Set-Cookie/i.test(read('public/_headers')))
  assert.ok(page('Cookies').includes('does not set cookies of its own'))
  assert.ok(read('src/components/game/Privacy.jsx').includes('We set no cookies of our own'))
})

test('the exam-date question is put off for the two weeks the page says', () => {
  assert.match(read('src/components/ExamCard.jsx'), /SNOOZE_DAYS = 14\b/)
  assert.ok(STORAGE_ITEMS.find(i => i.key === 'ellt_exam_prompt_snoozed').what.includes('two weeks'))
})

test('no analytics, advertising or tracking service is wired in (adding one needs a consent message and page changes first)', () => {
  const FORBIDDEN = ['googletagmanager', 'google-analytics', 'gtag(', 'adsbygoogle', 'googlesyndication', 'doubleclick', 'connect.facebook.net', 'fbq(',
    'hotjar', 'clarity.ms', 'plausible.io', 'posthog', 'mixpanel', 'amplitude.com', 'fullstory', 'segment.com', 'sentry.io', 'tiktok.com/i18n', 'static.ads-twitter']
  const files = [...SRC, ...SERVER, 'index.html', 'vite.config.js']
  // Google AdSense is the one ad network that is wired in, and only through these two files: the inert tag in index.html and the code that
  // turns it on after the visitor says yes (src/lib/adsense.js). Everything else stays forbidden. tests/adsense.test.mjs holds the rest.
  const ALLOWED = { 'index.html': ['adsbygoogle', 'googlesyndication'], 'src/lib/adsense.js': ['googlesyndication'] }
  for (const file of files) {
    const text = code(read(file)).toLowerCase()
    for (const word of FORBIDDEN) {
      if ((ALLOWED[file] || []).includes(word)) continue
      assert.ok(!text.includes(word), `${file} mentions ${word}. Before adding analytics or ads from a network: add a consent choice, list it on the Cookies page and the privacy page, and update this test (docs/TRUST.md)`)
    }
  }
})

// ── AI ──────────────────────────────────────────────────────────────────────────────────────────────────────────

test('the only AI service the site talks to is the one the AI page names, and it is not sent a name or an email address', () => {
  const providers = /generativelanguage\.googleapis|api\.openai\.com|api\.anthropic\.com|api\.mistral|api\.cohere|openrouter\.ai|api\.groq\.com|huggingface\.co\/api|replicate\.com/i
  const callers = [...SRC, ...SERVER].filter(f => providers.test(code(read(f))))
  assert.deepEqual(callers, ['api/feedback.js'], 'another file talks to an AI service: describe it on the AI page and the privacy page first')
  const server = code(read('api/feedback.js'))
  assert.ok(server.includes('JSON.stringify({ contents: [{ parts }] })'), 'the server must send Google only the text and the images')
  assert.ok(!/user\.email|full_name|userId[^]{0,40}parts|user_metadata/.test(server.slice(server.indexOf('const parts = []'))), 'the AI request must not carry who the student is')
  for (const file of ['src/lib/ai.js', 'src/lib/det/feedback.js']) {
    assert.ok(!/full_name|user_metadata|\.email\b|userEmail/.test(code(read(file))), `${file} builds AI prompts: they must not contain a name or an email address`)
  }
  // the screens that write the prompts: nothing about the student may be put into the text that is sent
  for (const file of ['src/components/Practice/WritingHub.jsx', 'src/components/Practice/SpeakingHub.jsx', 'src/components/FullMockTest.jsx', 'src/lib/ai.js', 'src/lib/det/feedback.js']) {
    const identity = [...code(read(file)).matchAll(/\$\{([^}]*)\}/g)].map(m => m[1]).filter(e => /email|full_name|userEmail|\buser\b|userId|user_id|\bname\b/i.test(e))
    assert.deepEqual(identity, [], `${file} puts something about the student into a text: it would reach the AI service, and the AI page says it does not`)
  }
  const ai = page('AiUse')
  for (const word of ['Gemini', 'Google', 'can be wrong', 'not an exam score', 'do not go to Google']) assert.ok(ai.includes(word), `the AI page should still say "${word}"`)
  assert.ok(server.includes('FEEDBACK_DAILY_LIMIT') && ai.includes('daily limit'), 'the AI page says there is a daily limit; the server must have one')
})

// ── what the pages say about the app ────────────────────────────────────────────────────────────────────────────

test('the accessibility page only claims what the code does', () => {
  const html = read('index.html')
  assert.ok(/<html lang="en"/.test(html), 'the page language must be set')
  assert.ok(!/user-scalable\s*=\s*(no|0)|maximum-scale/i.test(html), 'zooming must stay possible: the accessibility page says so')
  assert.ok(/prefers-reduced-motion/.test(read('src/components/landing/landing.css') + read('src/components/landing/hooks.js')), 'the home page must respect reduced motion')
  assert.ok(read('src/components/Landing.jsx').includes('Skip to the content'), 'the home page must keep its skip link')
  assert.match(read('src/components/Practice/SpeakingHub.jsx'), /Type your response below/, 'speaking practice must offer typing')
  assert.match(read('src/components/DET/items/SpeakingTask.jsx'), /type your answer instead/i, 'DET speaking must offer typing')
  const text = page('Accessibility')
  assert.ok(!/\b(conforms?|compliant|fully accessible|meets (WCAG|the standard))\b/i.test(text), 'do not claim a standard that nobody has checked')
  assert.ok(text.includes('not had the site checked'), 'the page must keep saying what has not been checked')
})

test('the exam disclaimer credits what the site uses, and the credit in the DET area stays', () => {
  const disclaimer = page('Disclaimer')
  assert.ok(read('src/components/DET/DETHome.jsx').includes('&copy; Duolingo, Inc.'), 'the DET area must keep its credit to Duolingo')
  assert.ok(disclaimer.includes('&copy; Duolingo, Inc.') && disclaimer.includes('sample questions booklet'), 'the disclaimer must credit the DET sample questions')
  assert.ok(existsSync(new URL('src/data/det', root)))
  // Material from content-sources/ comes with credit lines (content-sources/CREDITS.md). If the app starts to use any, the page must credit it.
  const sources = [['Tatoeba', /tatoeba/i], ['VOA Learning English', /voa learning english/i], ['OneStopEnglish', /onestopenglish/i], ['NGSL', /ngsl/i], ['NAWL', /nawl/i], ['CEFR-J', /cefr-j/i]]
  const text = SRC.filter(f => !f.startsWith('src/components/trust/')).map(f => code(read(f))).join('\n')
  for (const [name, re] of sources) {
    if (re.test(text)) assert.ok(disclaimer.includes(name), `the app now uses ${name} material: credit it on the exam disclaimer (see content-sources/CREDITS.md)`)
  }
  assert.ok(disclaimer.includes('not affiliated with, endorsed by or sponsored by'))
})

test('the exam disclaimer says so when practice sets carry material from the exam providers', () => {
  // Some sets are labelled with the book or test they came from, and some play a recording that an exam provider hosts.
  // The disclaimer must not call them "not official papers" or "written for this site". If the owner removes or replaces
  // that material, these labels go and the test stops asking; the wording can then be made simpler.
  const data = sourceFiles('src/data').filter(f => !f.includes('/det/') && !f.includes('/learn/')).map(f => read(f)).join('\n')
  const carried = /source:\s*'(Cambridge IELTS|IELTS Official)|https:\/\/oxfordellt\.com\//.test(data)
  const disclaimer = page('Disclaimer')
  assert.ok(!/They are not official papers/.test(disclaimer), 'that sentence is not true while the practice sets carry exam-provider material')
  if (!carried) return
  for (const needed of ['sample tests that exam providers publish', 'published IELTS practice books', 'belongs to its owners, not to ELLTPulse', 'does not give an official result', 'Cambridge IELTS 17']) {
    assert.ok(disclaimer.includes(needed), `the practice sets carry exam-provider material, so the exam disclaimer must say "${needed}"`)
  }
})

test('the help page takes its numbers from the app, and the terms and privacy page agree about age', () => {
  const help = page('Help')
  assert.ok(help.includes('REVIEW_DAYS_SHOWN') && help.includes('CHALLENGE_QUESTIONS') && help.includes('DAILY5_KINDS'), 'numbers in the help page must come from the constants the home page uses')
  assert.ok(page('Terms').includes('You must be 13 or older') && read('src/components/game/Privacy.jsx').includes('13 and over'))
  assert.ok(page('About').includes('13 or older'))
})

test('no email address is written into the pages: the owner sets one with VITE_CONTACT_EMAIL', () => {
  const address = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+/
  for (const file of [...readdirSync(new URL('src/components/trust/', root)).map(f => `src/components/trust/${f}`), 'src/lib/trust.js', 'src/lib/trustData.js']) {
    assert.ok(!address.test(code(read(file))), `${file} contains an email address: use VITE_CONTACT_EMAIL instead`)
  }
  assert.ok(read('src/components/trust/Doc.jsx').includes('import.meta.env.VITE_CONTACT_EMAIL'))
  assert.ok(page('Contact').includes('Our contact address is being set up'), 'until an address is set, the contact page must say so honestly')
})

// ── what's new ──────────────────────────────────────────────────────────────────────────────────────────────────

test("what's new has real dates, newest first, and no repeats", () => {
  assert.ok(WHATS_NEW.length > 0)
  let previous = '9999-12-31'
  const titles = new Set()
  for (const e of WHATS_NEW) {
    assert.match(e.date, /^\d{4}-\d{2}-\d{2}$/)
    assert.equal(new Date(`${e.date}T00:00:00Z`).toISOString().slice(0, 10), e.date, `${e.date} is not a real date`)
    assert.ok(e.date <= previous, `${e.title}: entries must be newest first`)
    assert.ok(Date.parse(`${e.date}T00:00:00Z`) <= Date.now() + 86400000, `${e.date} is in the future`)
    assert.ok(e.title.trim().length > 10 && e.title.trim().endsWith('.'), `${e.date}: write a full sentence`)
    assert.ok(!titles.has(e.title), 'a line is listed twice')
    titles.add(e.title)
    previous = e.date
  }
})

test('the privacy page points to the new pages', () => {
  const privacy = read('src/components/game/Privacy.jsx')
  for (const path of ['/cookies', '/ai', '/terms', '/disclaimer']) assert.ok(privacy.includes(`to="${path}"`), `the privacy page should link to ${path}`)
})
