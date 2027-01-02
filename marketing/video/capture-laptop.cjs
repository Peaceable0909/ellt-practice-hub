// Takes the laptop-size screens of the app that the moving-text video (kinetic.html) shows inside a laptop frame.
// Like capture.cjs, it needs no real database: a stand-in backend answers, so no real account or student data is ever involved.
//
// How to run it (the README next to this file says where the pictures are used):
//   1. Build the app against a stand-in backend and serve it:
//        VITE_SUPABASE_URL=https://fake.supabase.test VITE_SUPABASE_ANON_KEY=fake-anon-key npx vite build --outDir /tmp/promo-dist --emptyOutDir
//        npx vite preview --config /dev/null --outDir /tmp/promo-dist --port 4181 --strictPort --host 127.0.0.1
//   2. BASE=http://127.0.0.1:4181 node marketing/video/capture-laptop.cjs
//
// It writes laptop-today.jpg, laptop-learn.jpg, laptop-practice.jpg, laptop-progress.jpg and laptop-daily.jpg into screens/ (1200 x 750 CSS pixels, drawn at
// twice that size, in the dark theme the video uses). The screens show the app as it looks from 1000 px wide up (see docs/DESKTOP.md).

const { chromium } = require('playwright')
const fs = require('fs')
const path = require('path')

const BASE = process.env.BASE || 'http://127.0.0.1:4181'
const OUT = process.env.OUT || path.join(__dirname, 'screens')
const SUPA = 'fake.supabase.test'
const UID = '11111111-1111-4111-8111-111111111111'
const W = 1200, H = 750
// The pictures are taken as if it were a Saturday evening in December, whatever day it really is, so they always look the same
// (a plan on its fourth day, the morning session open, "Good evening"). Set CAPTURE_NOW to take them at another time.
const NOW = new Date(process.env.CAPTURE_NOW || '2026-12-26T19:30:00')
fs.mkdirSync(OUT, { recursive: true })

// Units 1 to 3 finished, so the path shows progress and Unit 4 is next
const lessonRow = (id, n) => ({
  id: 1000 + n, user_id: UID, skill: 'reading', test_id: `game:learn:${id}`, test_title: `Lesson ${id}`, score: 8, total: 9,
  completed_at: `2026-12-${String(1 + Math.floor(n / 4)).padStart(2, '0')}T10:00:00Z`, answers: { game: true, type: 'lesson', concepts: {}, wrong: [] },
})
const ROWS = ['f1', 'f2', 'f3'].flatMap((u, ui) => [1, 2, 3, 4].map(n => lessonRow(`${u}-l${n}`, ui * 4 + n)))

// A few finished practice tests in each skill, so Practice and Progress have scores and a trend to show
const testRow = (n, skill, title, score, total, band, day) => ({
  id: 2000 + n, user_id: UID, skill, test_id: `demo-${skill}-${n}`, test_title: title, score, total, band_score: band,
  completed_at: `2026-12-${String(day).padStart(2, '0')}T18:00:00Z`, answers: null,
})
const TEST_ROWS = [
  testRow(1, 'listening', 'Listening Test 1', 24, 40, 5.5, 3), testRow(2, 'listening', 'Listening Test 2', 27, 40, 6.0, 8), testRow(3, 'listening', 'Listening Test 3', 30, 40, 6.5, 14),
  testRow(4, 'reading', 'Reading Passage 1', 22, 40, 5.5, 4), testRow(5, 'reading', 'Reading Passage 2', 26, 40, 6.0, 9), testRow(6, 'reading', 'Reading Passage 3', 31, 40, 7.0, 15),
  testRow(7, 'writing', 'Writing Task 2', 0, 0, 6.0, 6), testRow(8, 'writing', 'Writing Task 1', 0, 0, 6.5, 12),
  testRow(9, 'speaking', 'Speaking Part 2', 0, 0, 6.0, 7), testRow(10, 'speaking', 'Speaking Part 1', 0, 0, 6.5, 13),
]
const ALL_ROWS = [...ROWS, ...TEST_ROWS]

// A study plan that began three days ago, so Today shows "Day 4" with a session to do
const pad = n => String(n).padStart(2, '0')
const d3 = new Date(NOW.getTime() - 3 * 86400000)
const PLAN = {
  user_id: UID, user_email: 'student@example.com', period: '1_month', start_date: `${d3.getFullYear()}-${pad(d3.getMonth() + 1)}-${pad(d3.getDate())}`,
  morning_time: '08:00', evening_time: '19:00', timezone: 'UTC', email_reminders: true,
  completed_sessions: { day_1_morning: true, day_1_evening: true, day_2_morning: true }, updated_at: NOW.toISOString(),
}

const session = {
  access_token: 'fake.access.token', token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(NOW.getTime() / 1000) + 86400, refresh_token: 'fake-refresh',
  user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'student@example.com', email_confirmed_at: '2026-01-01T00:00:00Z', app_metadata: {}, user_metadata: { full_name: 'Student' }, created_at: '2026-01-01T00:00:00Z' },
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': '*' }
const json = (route, status, body) => route.fulfill({ status, contentType: 'application/json', headers: cors, body: JSON.stringify(body) })

async function newContext(browser, { signedIn }) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 2, colorScheme: 'dark' })
  await ctx.clock.setFixedTime(NOW)
  await ctx.addInitScript(([key, value, theme]) => {
    try { if (value) localStorage.setItem(key, value); localStorage.setItem('ellt-theme', theme) } catch (e) { /* storage off: fine */ }
  }, ['sb-fake-auth-token', signedIn ? JSON.stringify(session) : '', 'dark'])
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
      if (url.pathname.startsWith('/rest/v1/ellt_test_results')) return req.method() === 'GET' ? json(route, 200, ALL_ROWS) : json(route, 201, [])
      if (url.pathname.startsWith('/rest/v1/student_schedules')) return json(route, req.method() === 'GET' ? 200 : 201, [PLAN])
      if (url.pathname.startsWith('/auth/v1/user')) return json(route, 200, session.user)
      return json(route, 200, [])
    }
    return route.abort()
  })
  return ctx
}

async function shot(page, name) {
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => window.scrollTo(0, 0))
  await page.mouse.move(2, 2)         // keep the pointer off the buttons so no button shows its hover colour
  await page.waitForTimeout(1200)     // let entrance animations finish
  await page.screenshot({ path: path.join(OUT, `laptop-${name}.jpg`), type: 'jpeg', quality: 90 })
  console.log('saved', `laptop-${name}`)
}

;(async () => {
  const browser = await chromium.launch()
  const errors = []
  for (const [signedIn, screens] of [[true, [['today', '/today'], ['learn', '/learn'], ['practice', '/practice/reading'], ['progress', '/progress']]], [false, [['daily', '/play']]]]) {
    const ctx = await newContext(browser, { signedIn })
    for (const [name, route] of screens) {
      const page = await ctx.newPage()
      page.on('pageerror', e => errors.push(name + ': ' + e.message))
      await page.goto(BASE + route, { waitUntil: 'domcontentloaded' })
      await page.waitForTimeout(1500)
      await shot(page, name)
      await page.close()
    }
    await ctx.close()
  }
  await browser.close()
  if (errors.length) console.log('page errors:', errors)
  console.log('done')
})().catch(e => { console.error('FAILED', e); process.exit(1) })
