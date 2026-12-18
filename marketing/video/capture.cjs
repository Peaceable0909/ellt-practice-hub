// Takes the real screens of the app that the promo video uses, at phone size, from a built copy of the app.
// It does not need the real database: a stand-in backend answers, so no real account or student data is ever involved.
//
// How to run it (the README next to this file has the whole recipe):
//   1. Build the app against a stand-in backend and serve it:
//        VITE_SUPABASE_URL=https://fake.supabase.test VITE_SUPABASE_ANON_KEY=fake-anon-key npx vite build --outDir /tmp/promo-dist --emptyOutDir
//        npx vite preview --config /dev/null --outDir /tmp/promo-dist --port 4181 --strictPort --host 127.0.0.1
//   2. BASE=http://127.0.0.1:4181 node marketing/video/capture.cjs

const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE || 'http://127.0.0.1:4181'
const OUT = process.env.OUT || path.join(__dirname, 'screens')
const SUPA = 'fake.supabase.test'
const UID = '11111111-1111-4111-8111-111111111111'
fs.mkdirSync(OUT, { recursive: true })

// Units 1 to 3 finished, so the path shows progress and Unit 4 is next
const lessonRow = (id, n) => ({
  id: 1000 + n, user_id: UID, skill: 'reading', test_id: `game:learn:${id}`, test_title: `Lesson ${id}`, score: 8, total: 9,
  completed_at: `2026-12-${String(1 + Math.floor(n / 4)).padStart(2, '0')}T10:00:00Z`, answers: { game: true, type: 'lesson', concepts: {}, wrong: [] },
})
const ROWS = ['f1', 'f2', 'f3'].flatMap((u, ui) => [1, 2, 3, 4].map(n => lessonRow(`${u}-l${n}`, ui * 4 + n)))

const session = {
  access_token: 'fake.access.token', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, refresh_token: 'fake-refresh',
  user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'student@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: { full_name: 'Student' }, created_at: '2026-01-01T00:00:00Z' },
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })

async function newContext(browser, { signedIn }) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, colorScheme: 'light' })
  await ctx.addInitScript(([key, value, theme]) => {
    try { if (value) localStorage.setItem(key, value); localStorage.setItem('ellt-theme', theme) } catch (e) { /* storage off: fine */ }
  }, ['sb-fake-auth-token', signedIn ? JSON.stringify(session) : '', 'light'])
  await ctx.route('**/*', async route => {
    const req = route.request()
    const url = new URL(req.url())
    if (url.origin === new URL(BASE).origin) {
      if (url.pathname === '/api/unlock') return json(route, 200, { ok: true, enabled: false, unlocked: false, exempt: false, gift: false })
      if (url.pathname.startsWith('/api/')) return json(route, 403, { ok: false })
      return route.continue()
    }
    if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') return route.continue()   // the app's own fonts
    if (url.hostname === SUPA) {
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors })
      if (url.pathname.startsWith('/rest/v1/ellt_test_results')) return req.method() === 'GET' ? json(route, 200, ROWS) : json(route, 201, [])
      if (url.pathname.startsWith('/auth/v1/user')) return json(route, 200, session.user)
      return json(route, 200, [])
    }
    return route.abort()
  })
  return ctx
}

async function settle(page) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.mouse.move(2, 2)         // keep the pointer off the buttons so no button shows its hover colour
  await page.waitForTimeout(800)      // let entrance animations finish
}

async function shot(page, name, opts = {}) {
  await settle(page)
  await page.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 92, ...opts })
  console.log('saved', name)
}

// Where a button sits on the screen, in CSS pixels, so the video can show a finger tapping it
async function centre(locator) {
  const b = await locator.boundingBox()
  return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w: Math.round(b.width), h: Math.round(b.height) }
}

;(async () => {
  const browser = await chromium.launch()
  const meta = { viewport: { w: 390, h: 844, scale: 3 }, taps: {} }
  const errors = []

  // ── 1. One lesson (signed in): the rule, a question, and the answer with its reason ──
  {
    const ctx = await newContext(browser, { signedIn: true })
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(e.message))

    await page.goto(BASE + '/learn/lesson/f4-l1', { waitUntil: 'domcontentloaded' })
    const start = page.getByRole('button', { name: /Start practice/ })
    await start.waitFor({ timeout: 20000 })
    await shot(page, 'lesson-rule')
    await start.click()

    await page.waitForSelector('button.q-option', { timeout: 15000 })
    await shot(page, 'lesson-q')
    const texts = await page.$$eval('button.q-option', els => els.map(e => (e.querySelector('span:last-child')?.textContent || '').trim()))
    const at = texts.indexOf('at')
    if (at < 0) throw new Error('could not find the answer "at" in ' + JSON.stringify(texts))
    const option = page.locator('button.q-option').nth(at)
    meta.taps.answer = await centre(option)
    await option.click()
    await page.waitForSelector('text=Use at with clock times', { timeout: 10000 })
    await shot(page, 'lesson-right')
    await ctx.close()
  }

  // ── 2. The Daily 5 (nobody signed in) ─────────────────────────────────────────
  {
    const ctx = await newContext(browser, { signedIn: false })
    const page = await ctx.newPage()
    page.on('pageerror', e => errors.push(e.message))
    const daily = await import('file://' + path.resolve(__dirname, '../../src/lib/daily5.js'))
    const today = daily.todayOnDevice()
    const questions = daily.questionsFor(today)

    await page.goto(BASE + '/play', { waitUntil: 'domcontentloaded' })
    const go = page.getByRole('button', { name: /Start|Play|Begin/ }).first()
    await go.waitFor({ timeout: 20000 })
    await shot(page, 'daily-intro')
    await go.click()

    for (let i = 0; i < questions.length; i++) {
      await page.waitForSelector('button.q-option', { timeout: 10000 })
      if (i === 0) await shot(page, 'daily-q')
      const option = page.locator('button.q-option').nth(questions[i].answer)
      if (i === 0) meta.taps.daily = await centre(option)
      await option.click()
      if (i === 0) { await page.waitForTimeout(300); await shot(page, 'daily-right') }
      const next = page.getByRole('button', { name: /Next|Finish|See/ }).first()
      await next.waitFor({ timeout: 5000 })
      await next.click()
    }
    await page.waitForTimeout(1200)
    await shot(page, 'daily-result')
    await ctx.close()
  }

  await browser.close()
  fs.writeFileSync(path.join(OUT, 'meta.json'), JSON.stringify(meta, null, 2) + '\n')
  fs.writeFileSync(path.join(OUT, 'meta.js'), '// Where the buttons are on each screen picture (CSS pixels). Written by capture.cjs.\nwindow.SCREEN_META = ' + JSON.stringify(meta, null, 2) + '\n')
  if (errors.length) console.log('page errors:', errors)
  console.log('done')
})().catch(e => { console.error('FAILED', e); process.exit(1) })
