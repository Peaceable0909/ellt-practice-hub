import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { renderPage, visibleText } from './helpers/render.mjs'
import { ADMIN_SQL } from '../src/lib/adminSql.js'
import { accountRow, buildOverview, campaignId, statsByUser, usersCsv } from '../src/lib/adminInsights.js'

const ENV = { VITE_SUPABASE_URL: 'https://example.supabase.co', VITE_SUPABASE_ANON_KEY: 'anon-key' }
const NOW = Date.parse('2026-12-28T12:00:00Z')
const at = (daysAgo, hour = 10) => new Date(Date.parse('2026-12-28T00:00:00Z') - daysAgo * 86400000 + hour * 3600000).toISOString()
const user = (n, email, daysAgo, extra = {}) => ({ id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`, email, created_at: at(daysAgo), email_confirmed_at: at(daysAgo), user_metadata: { full_name: email.split('@')[0] }, app_metadata: {}, ...extra })

const AMINA = user(2, 'amina@example.com', 40, { last_sign_in_at: at(0) })
const KOFI = user(3, 'kofi@example.com', 12, { user_metadata: { full_name: 'Kofi <b>Mensah</b>' } })
const FRESH = user(5, 'fresh@example.com', 0)
const rows = [{ user_id: AMINA.id, skill: 'reading', test_id: 'game:learn:u1:l2', test_title: 'Unit 1 lesson 2', score: 4, total: 5, completed_at: at(0) }]
const overview = () => ({ ok: true, ...buildOverview({ users: [AMINA, KOFI, FRESH], rows, schedules: [], now: NOW, tz: 0, staff: new Set() }), meta: { truncated: false } })

const page = (file, opts) => renderPage(file, { env: ENV, ...opts })
const shown = html => visibleText(html)

// ── the shell ────────────────────────────────────────────────────────────────

test('the Admin area shows its sections and, until data arrives, says it is counting', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'AdminInApp', route: '/admin', props: { info: { level: 'owner', service: true, mailer: true, canSend: true, source: 'ADMIN_EMAILS', siteSet: true } } })
  const t = shown(html)
  for (const tab of ['Overview', 'New people', 'People', 'Activity', 'Email', 'System']) assert.ok(t.includes(tab), tab)
  assert.ok(t.includes('Counting everyone'))
  assert.ok(!t.includes('View only'))
  assert.match(html, /href="\/admin\/users"/)
  assert.match(html, /<h1[^>]*>Admin<\/h1>/)
})

test('a mentor who is only looking is told so, and told how to become the owner', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'AdminInApp', route: '/admin/system', props: { info: { level: 'viewer', service: true, mailer: false, canSend: false, source: 'the mentor list', siteSet: false } } })
  const t = shown(html)
  assert.ok(t.includes('View only'))
  assert.ok(t.includes('ADMIN_EMAILS is not set yet'))
})

test('without the service key the area explains the one missing setting instead of showing empty screens', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'AdminInApp', route: '/admin', props: { info: { level: 'owner', service: false, mailer: false, canSend: false, source: 'ADMIN_EMAILS', siteSet: false } } })
  const t = shown(html)
  assert.ok(t.includes('One setting is missing'))
  assert.ok(t.includes('SUPABASE_SERVICE_ROLE_KEY'))
  assert.ok(!t.includes('Counting everyone'))
  assert.ok(!html.includes('aria-label="Admin sections"'), 'no sections to open until it works')
})

test('the gate says it is checking before the server has answered', async () => {
  const t = shown(await page('src/components/Admin/Gate.jsx', { route: '/admin', props: { user: { id: 'x' } } }))
  assert.ok(t.includes('Checking access'))
})

// ── overview ─────────────────────────────────────────────────────────────────

test('the overview shows the numbers, the newest people and the latest practice, with charts a screen reader can read', async () => {
  const html = await page('src/components/Admin/Overview.jsx', { named: 'OverviewBody', props: { o: overview() } })
  const t = shown(html)
  for (const s of ['Overview', 'People', 'New this week', 'Practised this week', 'Never practised', 'Gone quiet', 'Not confirmed', 'What people practise', 'Newest people', 'Latest practice']) assert.ok(t.includes(s), s)
  assert.ok(t.includes('amina did a Learn lesson: Unit 1 lesson 2'))
  assert.equal((html.match(/role="img"/g) || []).length, 3, 'three charts, each described')
  assert.match(html, /aria-label="New people each day, last 30 days, oldest first: /)
  assert.match(html, /href="\/admin\/users\/00000000-0000-4000-8000-000000000002"/, 'a person links to their page')
  assert.match(html, /href="\/admin\/users\?filter=notstarted"/)
})

test('a name that contains markup is shown as text, never as markup', async () => {
  const html = await page('src/components/Admin/Overview.jsx', { named: 'OverviewBody', props: { o: overview() } })
  assert.ok(!html.includes('<b>Mensah'), 'not drawn as bold')
  assert.ok(html.includes('Kofi &lt;b&gt;Mensah&lt;/b&gt;'))
})

test('an empty site gets friendly words instead of blanks', async () => {
  const o = { ok: true, ...buildOverview({ users: [], rows: [], now: NOW, tz: 0 }), meta: {} }
  const t = shown(await page('src/components/Admin/Overview.jsx', { named: 'OverviewBody', props: { o } }))
  assert.ok(t.includes('Nobody has signed up yet'))
  assert.ok(t.includes('Nobody has practised yet'))
})

// ── one person ───────────────────────────────────────────────────────────────

const person = (u, over = {}) => {
  const account = { ...accountRow(u, { now: NOW, tz: 0, staff: new Set(), stat: statsByUser(rows, 0).get(u.id) || null }), ...over.account }
  return {
    ok: true, account, level: 'owner', isSelf: false, isStaff: false,
    details: { confirmedAt: u.email_confirmed_at, bannedUntil: null, providers: ['email'], emailOffAt: null, welcomedAt: null, unlock: null, mentorNote: null, buddy: null, planReminders: null, ...over.details },
    student: { streak: 3, longest: 5, plan: null, exam: null, flags: [], ...over.student },
    history: [{ at: at(0), kind: 'learn', what: 'a Learn lesson', title: 'Unit 1 lesson 2', score: '4/5', skill: 'reading' }],
    work: [{ at: at(1), skill: 'writing', title: 'Task 2', band: 6, text: 'My essay <script>alert(1)</script>', feedback: 'Good start' }],
    log: { ready: true, missing: false, rows: [{ at: at(2), admin: 'owner@example.com', kind: 'note', detail: { text: 'Asked for a call' } }, { at: at(3), admin: 'owner@example.com', kind: 'block', detail: {} }] },
    ...over.top,
  }
}
const body = (d, opts = {}) => page('src/components/Admin/UserPage.jsx', { named: 'UserBody', props: { d, ...opts } })

test('the owner sees a person in full and can act on their account', async () => {
  const html = await body(person(KOFI))
  const t = shown(html)
  for (const s of ['kofi@example.com', 'Joined', 'Last signed in', 'Recent practice', 'Writing and speaking', 'Private notes', 'Asked for a call', 'What admins did about this person', 'Blocked an account', 'Block', 'Give the full course', 'Delete this account', 'Email this person', 'Open in mentor tools']) assert.ok(t.includes(s), s)
  assert.ok(!html.includes('<script>alert'), 'their own words are shown as text')
  assert.match(html, /<button[^>]*disabled=""[^>]*>[^<]*(<svg[\s\S]*?<\/svg>)?\s*Delete for good/, 'deleting waits for the address to be typed')
  assert.match(html, /href="\/admin\/email\?person=00000000-0000-4000-8000-000000000003"/)
})

test('a blocked person can be unblocked, and cannot be emailed', async () => {
  const d = person(KOFI, { account: { blocked: true }, details: { bannedUntil: '2099-01-01T00:00:00Z' } })
  const t = shown(await body(d))
  assert.ok(t.includes('Unblock'))
  assert.ok(t.includes('This person cannot sign in.'))
  assert.ok(t.includes('This person cannot be emailed: they is blocked.') || t.includes('cannot be emailed'))
})

test('someone who has not confirmed can be confirmed by hand', async () => {
  const t = shown(await body(person(KOFI, { account: { confirmed: false } })))
  assert.ok(t.includes('Mark as confirmed'))
  assert.ok(t.includes('has not confirmed their email address'))
})

test('a paid course is left alone, and a gifted one can be taken back', async () => {
  const paid = shown(await body(person(AMINA, { account: { course: 'paid' }, details: { unlock: { at: at(30), provider: 'stripe' } } })))
  assert.ok(paid.includes('This person paid for the full course.'))
  assert.ok(!paid.includes('Take it back') && !paid.includes('Give the full course'))
  const gift = shown(await body(person(AMINA, { account: { course: 'gift' }, details: { unlock: { at: at(5), provider: 'mentor' } } })))
  assert.ok(gift.includes('Take it back'))
})

test('staff, yourself and a view-only look get no buttons that change anything', async () => {
  for (const [label, d, why, also] of [
    ['staff', person(KOFI, { top: { isStaff: true } }), 'staff account', []],
    ['self', person(KOFI, { top: { isSelf: true } }), 'your own account', []],
    ['viewer', person(KOFI, { top: { level: 'viewer' } }), 'only the people in ADMIN_EMAILS', ['Save note']],     // a private note is the owner's too
  ]) {
    const t = shown(await body(d))
    assert.ok(t.includes(why), label)
    for (const word of ['Give the full course', 'Delete for good', 'Yes, block', 'Mark as confirmed', ...also]) assert.ok(!t.includes(word), `${label}: ${word}`)
  }
})

test('without the history table a person page says what to do instead of offering notes', async () => {
  const t = shown(await body(person(KOFI, { top: { log: { ready: false, missing: true, rows: [] } } })))
  assert.ok(t.includes('One small setup step first'))
  assert.ok(!t.includes('Save note'))
})

// ── system ───────────────────────────────────────────────────────────────────

const system = (over = {}) => ({
  ok: true, generatedAt: '2026-12-28T12:00:00Z', runtime: 'cloudflare',
  access: { level: 'owner', source: 'ADMIN_EMAILS', admins: 1, mentors: 2 },
  database: { serviceKey: 'ok', tables: { results: 'ok', schedules: 'ok', profiles: 'ok', library: 'ok', adminLog: 'ok' } },
  email: { configured: true, replyTo: true, siteSet: true, linkSecret: true, ownLinkSecret: true, allowance: 80, dailyCap: 500, lifecycle: ['welcome', 'comeback'] },
  cron: { enabled: true, secret: true }, ai: { key: true, dailyLimit: 40 },
  payments: { enabled: false, ready: false, provider: null, test: false, price: null, webhook: false, problems: [] },
  ads: { enabled: false, custom: false, seconds: 5, sponsor: '', problems: [] },
  ...over,
})

test('the system screen says what is working and what is not, in words', async () => {
  const good = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s: system() } }))
  for (const s of ['Owner', 'Cloudflare', 'Supabase service key', 'Email sender', 'Daily job', 'Payments', 'Not switched on'.replace('Not switched on', 'The full course is not for sale.')]) assert.ok(good.includes(s), s)
  const bad = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s: system({
    access: { level: 'viewer', source: 'the mentor list', admins: 0, mentors: 1 },
    database: { serviceKey: 'rejected', tables: { results: 'ok', schedules: 'missing', profiles: 'ok', library: 'missing', adminLog: 'missing' } },
    email: { configured: false, replyTo: false, siteSet: false, linkSecret: false, ownLinkSecret: false, allowance: null, dailyCap: 500, lifecycle: [] },
    cron: { enabled: false, secret: false }, ai: { key: false, dailyLimit: 40 },
  }) } }))
  for (const s of ['View only', 'Supabase did not accept SUPABASE_SERVICE_ROLE_KEY', 'Study plans table', 'Missing', 'APPS_SCRIPT_URL and APPS_SCRIPT_SECRET are not both set', 'EMAIL_REPLY_TO is not set', 'CRON_ENABLED is not "true"', 'GEMINI_API_KEY is not set']) assert.ok(bad.includes(s), s)
})

test('the history box gives the one-time setup text when the table is missing, and the list when it is there', async () => {
  const none = { status: 'ready', reload() {}, data: { ok: true, missing: true, ready: false, rows: [] } }
  const html = await page('src/components/Admin/System.jsx', { named: 'HistoryCard', props: { state: none } })
  assert.ok(shown(html).includes('Turn on notes and history'))
  assert.ok(html.includes('create table if not exists public.admin_log'))
  const rowsState = { status: 'ready', reload() {}, data: { ok: true, missing: false, ready: true, rows: [
    { at: at(1), admin: 'owner@example.com', kind: 'email', target: null, detail: { subject: 'Unit 8 is open' } },
    { at: at(2), admin: 'owner@example.com', kind: 'block', target: AMINA.id, detail: {} },
  ] } }
  const t = shown(await page('src/components/Admin/System.jsx', { named: 'HistoryCard', props: { state: rowsState } }))
  assert.ok(t.includes('Sent an email: Unit 8 is open'))
  assert.ok(t.includes('Blocked an account'))
})

test('the SQL on screen is the SQL in docs/sql/admin.sql', () => {
  const file = readFileSync(new URL('../docs/sql/admin.sql', import.meta.url), 'utf8')
  assert.ok(file.includes(ADMIN_SQL), 'the screen and the docs must not drift apart')
  assert.match(ADMIN_SQL, /enable row level security/)
  assert.match(ADMIN_SQL, /revoke all on public\.admin_log from anon, authenticated/)
})

// ── email ────────────────────────────────────────────────────────────────────

const AUDIENCES = [
  { key: 'all', label: 'Everyone', hint: 'Every confirmed person.', total: 9, count: 6 },
  { key: 'new7', label: 'Joined this week', hint: 'Welcome them.', total: 4, count: 2 },
]
const mail = (over = {}) => ({ configured: true, allowance: 80, usedToday: 0, dailyCap: 500, batch: 25, replyTo: true, linkSecret: true, ...over })

test('the email screen offers groups with how many can be reached, a preview, and a test', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', route: '/admin/email?audience=new7', props: { level: 'owner', mail: mail(), audiences: AUDIENCES } })
  const t = shown(html)
  assert.ok(t.includes('Everyone: 6 people'))
  assert.ok(t.includes('Joined this week: 2 people'))
  assert.match(html, /<option value="new7" selected="">/, 'a group chosen from the People screen is already selected')
  assert.ok(t.includes('Send me a test'))
  assert.ok(t.includes('Write a subject and a message first.'))
  assert.match(html, /<iframe title="Preview of the email" sandbox=""/, 'the preview can run nothing')
  assert.ok(t.includes('Each person sees their own first name'))
})

test('only the owner can send to people; a viewer is told why', async () => {
  const t = shown(await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', props: { level: 'viewer', mail: mail(), audiences: AUDIENCES } }))
  assert.ok(t.includes('View only'))
  assert.ok(t.includes('Only the owner can send to people.'))
})

test('without a mailer the screen says so, and still lets the owner write and preview', async () => {
  const t = shown(await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', props: { level: 'owner', mail: mail({ configured: false }), audiences: AUDIENCES } }))
  assert.ok(t.includes('Email is not set up yet'))
  assert.ok(t.includes('APPS_SCRIPT_URL and APPS_SCRIPT_SECRET'))
})

test('an email to one person shows who it is for', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', route: '/admin/email?person=00000000-0000-4000-8000-000000000003', props: { level: 'owner', mail: mail(), audiences: AUDIENCES } })
  assert.ok(shown(html).includes('write to a group instead'))
  assert.ok(!html.includes('id="email-audience"'))
})

// ── small helpers ────────────────────────────────────────────────────────────

test('the spreadsheet download never lets a name run as a formula, and quotes what needs it', () => {
  const csv = usersCsv([{ name: '=HYPERLINK("http://evil")', email: 'a@b.co', joinedAt: '2026-01-01', attempts: 2, confirmed: true, blocked: false, course: 'gift', emailOff: false, staff: false, provider: 'email' },
    { name: 'Smith, Ann', email: 'ann@b.co', confirmed: false }])
  const lines = csv.split('\n')
  assert.equal(lines.length, 3)
  assert.ok(lines[0].startsWith('Name,Email,Joined'))
  assert.ok(lines[1].startsWith(`"'=HYPERLINK(""http://evil"")",a@b.co,2026-01-01`))
  assert.ok(lines[2].startsWith('"Smith, Ann",ann@b.co'))
})

test('the same words always make the same campaign id, and different words make a different one', async () => {
  const a = await campaignId(['Subject', 'Message', 'Open', '/learn'])
  assert.match(a, /^[0-9a-f]{16}$/)
  assert.equal(a, await campaignId(['Subject', 'Message', 'Open', '/learn']))
  assert.notEqual(a, await campaignId(['Subject', 'Message!', 'Open', '/learn']))
  assert.notEqual(await campaignId(['ab', 'c']), await campaignId(['a', 'bc']), 'where one part ends and the next starts matters')
})

// ── wiring ───────────────────────────────────────────────────────────────────

test('/admin opens the Admin area, the account menu links to it only for admins, and the old #admin link still goes to the mentor tools', () => {
  const app = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8')
  assert.match(app, /<Route path="\/admin\/\*" element={<AdminRoute /)
  assert.ok(!/path="\/admin" element={<RedirectTo/.test(app), 'the old redirect is gone')
  assert.match(app, /isAdmin={mentorAccess\.status === 'mentor' && !!mentorAccess\.info\?\.admin}/)
  assert.match(app, /location\.hash === '#admin'\) navigate\('\/mentor'/)
  const nav = readFileSync(new URL('../src/components/Nav.jsx', import.meta.url), 'utf8')
  assert.match(nav, /{isAdmin && \(/)
  assert.match(nav, /<Link to="\/admin"/)
})
