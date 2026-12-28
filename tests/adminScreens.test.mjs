import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { loadModule, renderPage, visibleText } from './helpers/render.mjs'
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
  assert.ok(t.includes('Exam this week'))
  assert.match(html, /href="\/admin\/users\?filter=exam7"/, 'the exam tile opens the matching list')
})

test('the People screen offers every group in one list under headings, and opens on the one in the address', async () => {
  const html = await page('src/components/Admin/Users.jsx', { route: '/admin/users?filter=exam7' })
  for (const label of ['People', 'Practice', 'Exam date', 'Study plan and course', 'Account']) assert.match(html, new RegExp(`<optgroup label="${label}">`), label)
  assert.match(html, /<option value="exam7" selected="">Exam in 7 days<\/option>/)
  for (const key of ['all', 'new7', 'regulars', 'learn', 'ai', 'exam30', 'examdone', 'noexam', 'hasplan', 'noplan', 'course', 'blocked', 'staff']) assert.match(html, new RegExp(`<option value="${key}"`), key)
  assert.match(html, /href="\/admin\/email\?audience=exam7"|Download list/, 'the screen is drawn')
})

test('the New people screen only offers its own four groups', async () => {
  const html = await page('src/components/Admin/Users.jsx', { route: '/admin/new', props: { preset: 'new30', title: 'New people' } })
  const group = html.slice(html.indexOf('aria-label="Group"'), html.indexOf('</select>', html.indexOf('aria-label="Group"')))
  assert.equal((group.match(/<option value=/g) || []).length, 4, 'new this week, this month, not started, not confirmed')
  assert.ok(!group.includes('value="exam7"') && !group.includes('value="all"'))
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
  { key: 'all', set: 'people', label: 'Everyone', hint: 'Every confirmed person.', total: 9, count: 6 },
  { key: 'new7', set: 'people', label: 'Joined this week', hint: 'Welcome them.', total: 4, count: 2 },
  { key: 'exam7', set: 'exam', label: 'Exam in the next 7 days', hint: 'A good-luck note fits.', total: 1, count: 1 },
]
const mail = (over = {}) => ({ configured: true, allowance: 80, usedToday: 0, dailyCap: 500, batch: 25, replyTo: true, linkSecret: true, ...over })

test('the email screen offers groups with how many can be reached, a preview, and a test', async () => {
  const html = await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', route: '/admin/email?audience=new7', props: { level: 'owner', mail: mail(), audiences: AUDIENCES } })
  const t = shown(html)
  assert.ok(t.includes('Everyone: 6 people'))
  assert.ok(t.includes('Joined this week: 2 people'))
  assert.match(html, /<optgroup label="People">/, 'the groups are listed under headings')
  assert.match(html, /<optgroup label="Exam date"><option value="exam7">Exam in the next 7 days: 1 person<\/option><\/optgroup>/)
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

// ── sending later, and the morning summary ───────────────────────────────────

const QUEUE = { ready: true, missing: false, jobs: true }
/** The first <input …> tag that contains every given piece of text (attribute order is React's business, not the test's). */
const inputTag = (html, ...parts) => (html.match(/<input [^>]*>/g) || []).find(tag => parts.every(p => tag.includes(p))) || null
const later = (over = {}) => page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', route: '/admin/email?when=later&audience=all', props: { level: 'owner', mail: mail(), audiences: AUDIENCES, queue: QUEUE, ...over } })

test('an email goes out right now unless a time is chosen, and "At a set time" shows a date and time field in the person\'s own time', async () => {
  const now = await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', props: { level: 'owner', mail: mail(), audiences: AUDIENCES, queue: QUEUE } })
  assert.ok(shown(now).includes('When should it go out?'))
  assert.ok(shown(now).includes('Right now') && shown(now).includes('At a set time'))
  assert.ok(inputTag(now, 'name="email-when"', 'value="now"', 'checked=""'), '"Right now" is the one chosen')
  assert.ok(!inputTag(now, 'name="email-when"', 'value="later"', 'checked=""'))
  assert.ok(!now.includes('datetime-local'))
  const html = await later()
  assert.ok(inputTag(html, 'name="email-when"', 'value="later"', 'checked=""'), '"At a set time" is the one chosen')
  const field = inputTag(html, 'id="email-at"', 'type="datetime-local"')
  assert.ok(field, 'the date and time field is there')
  assert.match(field, /value="\d{4}-\d\d-\d\dT\d\d:\d\d"/)
  assert.match(field, /min="\d{4}-\d\d-\d\dT\d\d:\d\d"/)
  const t = shown(html)
  assert.ok(t.includes('Date and time (your time'))
  assert.ok(t.includes('someone who joins before it goes out is not included'))
  assert.ok(t.includes('within 10 minutes of this time'))
  assert.ok(t.includes('Schedule for 6 people'), 'the button says what it will do, and for how many')
  assert.ok(!t.includes('Send to 6 people'))
})

test('sending later says plainly when its table is missing or the timed job is off, and keeps the button shut until it can work', async () => {
  const missing = await later({ queue: { ready: false, missing: true, jobs: true } })
  const m = shown(missing)
  assert.ok(m.includes('Turn on sending later (one step, once)'))
  assert.ok(missing.includes('create table if not exists public.admin_scheduled'))
  assert.ok(m.includes('Write a subject and a message first.'), 'with nothing written yet, that is the first thing asked for')
  assert.match(missing, /<button[^>]*disabled=""[^>]*>[^<]*(<svg[\s\S]*?<\/svg>)?\s*Schedule/, 'and the button stays shut')
  const off = shown(await later({ queue: { ...QUEUE, jobs: false } }))
  assert.ok(off.includes('The timed job is off'))
  assert.ok(off.includes('CRON_ENABLED'))
  const checking = await later({ queue: null })
  assert.ok(shown(checking).includes('When should it go out?'), 'before the answer arrives the form still draws')
  assert.ok(!checking.includes('create table if not exists public.admin_scheduled'), 'and does not show the setup box by mistake')
  assert.ok(!shown(checking).includes('The timed job is off'))
})

test('only the owner can schedule, and an email to one person is sent right away, never scheduled', async () => {
  const viewer = shown(await later({ level: 'viewer' }))
  assert.ok(viewer.includes('Only the owner can send to people.'))
  const one = await page('tests/helpers/AdminHarness.jsx', { named: 'ComposeAs', route: '/admin/email?person=00000000-0000-4000-8000-000000000003&when=later', props: { level: 'owner', mail: mail(), audiences: AUDIENCES, queue: QUEUE } })
  assert.ok(!shown(one).includes('When should it go out?'))
  assert.ok(!one.includes('datetime-local'))
  assert.ok(shown(one).includes('Send to this person'))
})

const item = (over = {}) => ({ id: '11111111-1111-4111-8111-111111111111', at: '2026-12-29T18:00:00.000Z', status: 'pending', subject: 'Unit 8 is open', audience: 'all', people: 33, done: 0, sent: 0, skipped: 0, failed: 0, note: '', ...over })
const waiting = (d, level = 'owner') => page('tests/helpers/AdminHarness.jsx', { named: 'WaitingAs', props: { level, d } })

test('the list of emails for later shows each one with where it has got to, and only the owner can cancel', async () => {
  const d = { ready: true, missing: false, jobs: true, items: [
    item({ id: '22222222-2222-4222-8222-222222222222', status: 'done', subject: 'Went out', at: '2026-12-20T09:00:00.000Z', people: 33, sent: 30, skipped: 2, failed: 1 }),
    item({ id: '33333333-3333-4333-8333-333333333333', status: 'sending', subject: 'Half way', people: 33, done: 25, sent: 25, at: '2026-12-28T09:00:00.000Z' }),
    item(),
    item({ id: '44444444-4444-4444-8444-444444444444', status: 'missed', subject: 'Too late', note: 'It was too late to send it by the time the job ran, so nothing was sent.' }),
    item({ id: '55555555-5555-4555-8555-555555555555', status: 'cancelled', subject: 'Changed my mind' }),
  ] }
  const html = await waiting(d)
  const t = shown(html)
  for (const s of ['Emails for later', 'Unit 8 is open', 'To everyone, 33 people. Goes out about', 'Waiting', 'Sending: 25 of 33', '30 sent', '2 skipped', '1 could not be sent', 'Did not go out', 'too late to send it', 'Cancelled', 'Was set for']) assert.ok(t.includes(s), s)
  assert.ok(t.indexOf('Half way') < t.indexOf('Unit 8 is open'), 'the one that goes out first is listed first')
  assert.ok(t.indexOf('Unit 8 is open') < t.indexOf('Went out'), 'the ones still to go come before the finished ones')
  assert.equal((html.match(/>Cancel<\/button>/g) || []).length, 2, 'a waiting and a half-sent email can be cancelled; finished ones cannot')
  const viewer = await waiting(d, 'viewer')
  assert.ok(!/>Cancel<\/button>/.test(viewer))
  assert.equal(await waiting({ items: [] }), '', 'nothing waiting, nothing shown')
  const jobsOff = shown(await waiting({ jobs: false, items: [item()] }))
  assert.ok(jobsOff.includes('Nothing will go out yet'))
})

const digestInfo = (over = {}) => ({ ok: true, on: true, receives: true, jobs: true, canSend: true, hour: 5, ...over })
const digest = (d, level = 'owner') => page('tests/helpers/AdminHarness.jsx', { named: 'DigestAs', props: { level, d } })

test('the morning summary card says what it is, lets the owner turn it off, and says why when it cannot be sent', async () => {
  const html = await digest(digestInfo())
  const t = shown(html)
  for (const s of ['Your morning summary', 'who joined yesterday, who practised, who may need a nudge', 'Send me the morning summary', 'Send me one now', 'marked Test']) assert.ok(t.includes(s), s)
  assert.match(html, /<input type="checkbox" checked=""/)
  assert.ok(!t.includes('Not sent by itself yet'))
  const off = await digest(digestInfo({ on: false }))
  assert.ok(!/<input type="checkbox" checked=""/.test(off))
  const jobs = shown(await digest(digestInfo({ jobs: false })))
  assert.ok(jobs.includes('Not sent by itself yet') && jobs.includes('CRON_ENABLED'))
  const noMail = shown(await digest(digestInfo({ canSend: false })))
  assert.ok(noMail.includes('Email is not set up yet'))
  const viewer = shown(await digest(digestInfo({ receives: false }), 'viewer'))
  assert.ok(viewer.includes('Yours is not on that list'))
  assert.ok(!viewer.includes('Send me the morning summary'))
  const withNote = shown(await page('tests/helpers/AdminHarness.jsx', { named: 'DigestAs', props: { level: 'owner', d: digestInfo(), note: { tone: 'green', title: 'Sent', text: 'One was sent to you.' } } }))
  assert.ok(withNote.includes('One was sent to you.'))
})

test('the system screen reports the timed jobs, the morning summary, the visit counter and the new tables', async () => {
  const later = { scheduled: 'ok', visits: 'ok' }
  const s = system({ database: { serviceKey: 'ok', tables: { results: 'ok', schedules: 'ok', profiles: 'ok', library: 'ok', adminLog: 'ok', ...later } }, timed: { digestHour: 5, tickMinutes: 10, batch: 25 }, visits: { enabled: true } })
  const good = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s } }))
  for (const w of ['Emails for later table', 'Visit counter table', 'Emails for later', 'Looked for every 10 minutes, 25 people at a time', 'Morning summary', 'on the ADMIN_EMAILS list', 'Visit counter', 'Counting visits without cookies']) assert.ok(good.includes(w), w)
  const bad = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s: system({
    database: { serviceKey: 'ok', tables: { results: 'ok', schedules: 'ok', profiles: 'ok', library: 'ok', adminLog: 'ok', scheduled: 'missing', visits: 'missing' } },
    cron: { enabled: false, secret: false }, timed: { digestHour: 5, tickMinutes: 10, batch: 25 }, visits: { enabled: false } }) } }))
  for (const w of ['Not created', 'Waiting', 'nothing sends them until the daily job above is on', 'The daily job above is off', 'VISITS is set to "off"']) assert.ok(bad.includes(w), w)
  const vercel = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s: system({ runtime: 'vercel', timed: { digestHour: 5, tickMinutes: 10, batch: 25 } }) } }))
  assert.ok(vercel.includes('Only the Cloudflare Worker checks every few minutes'))
  assert.ok(vercel.includes('Only the Cloudflare Worker sends it'))
  const old = shown(await page('src/components/Admin/System.jsx', { named: 'SystemBody', props: { s: system() } }))
  assert.ok(!old.includes('Morning summary'), 'an answer from an older server (no timed or visits fields) still draws')
})

test('the setup box is shown when only the newer tables are missing, and never twice', async () => {
  const none = await page('src/components/Admin/System.jsx', { named: 'HistoryCard', props: { state: { status: 'ready', reload() {}, data: { ok: true, missing: false, ready: true, rows: [] } } } })
  assert.ok(!none.includes('create table'))
  const both = await page('src/components/Admin/System.jsx', { named: 'HistoryCard', props: { missing: true, state: { status: 'ready', reload() {}, data: { ok: true, missing: true, ready: false, rows: [] } } } })
  assert.equal((both.match(/create table if not exists public\.admin_log/g) || []).length, 1)
  assert.ok(shown(both).includes('Turn on notes and history'))
})

test('words for how long a big group takes, and the hour of the summary on the person\'s own clock', async () => {
  const { spanWords, finishWords, localHour } = await loadModule('src/components/Admin/Schedule.jsx')
  assert.equal(finishWords(10), '')
  assert.equal(finishWords(25), '')
  assert.equal(finishWords(26), '10 minutes')
  assert.equal(finishWords(60), '20 minutes')
  assert.equal(finishWords(500), 'about 3.2 hours')
  assert.equal(spanWords(45), '45 minutes')
  assert.equal(spanWords(60), 'about 1 hour')
  assert.equal(spanWords(120), 'about 2 hours')
  assert.match(localHour(5), /\d{1,2}:00/)
})
