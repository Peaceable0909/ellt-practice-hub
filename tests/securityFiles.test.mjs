// The files that carry the security work outside the website's own pages: the database check (its text on the System screen and the
// promise that it only reads), the policy for reporting a problem, the contact file and the dependency updates. Nothing here starts a
// server or a database; the script itself was run on a scratch PostgreSQL (docs/SECURITY.md says what it showed).
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { renderPage, visibleText } from './helpers/render.mjs'
import { ADMIN_SQL } from '../src/lib/adminSql.js'
import { SECURITY_CHECK_SQL } from '../src/lib/securityCheckSql.js'

const read = path => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const file = read('docs/sql/security-check.sql')
const emoji = /\p{Extended_Pictographic}/u
const anEmailAddress = /[\w.+-]+@[\w-]+(\.[\w-]+)+/

// What is left of the script when its comments and its quoted words are taken away: the statements themselves.
const statements = SECURITY_CHECK_SQL
  .split('\n').filter(line => !/^\s*--/.test(line)).join('\n')
  .replace(/'(?:[^']|'')*'/g, "''")

// ── the database check ──────────────────────────────────────────────────

test('the text on the System screen is the text of docs/sql/security-check.sql, to the letter', () => {
  assert.equal(SECURITY_CHECK_SQL, file)
  assert.ok(file.endsWith('\n'))
  assert.ok(!file.includes('\t') && !/[^\x00-\x7F]/.test(file), 'plain ASCII, no tabs: it survives copy and paste on any phone')
  assert.ok(!emoji.test(file))
})

test('the database check only reads: it makes one helper that lives for the visit, and its two trial changes are undone at once', () => {
  // Only one thing is created, and it is the temporary helper (pg_temp disappears when the visit ends)
  assert.deepEqual(statements.match(/\bcreate\b[^;(]*/gi).map(s => s.replace(/\s+/g, ' ').trim()), ['create or replace function pg_temp.ellt_security_check'])
  // Nothing else that writes or changes a setting, outside the quoted words
  assert.ok(!/\b(insert|update|delete|truncate|drop|alter|grant|revoke|commit|rollback|savepoint|vacuum|analyze|copy|do)\b/i.test(statements), 'no statement that writes')
  assert.ok(!/\bset\s+(?!local\s+role\b)/i.test(statements.replace(/set_config/gi, '')), 'the only "set" is "set local role"')
  assert.ok(!/\breset\s+(?!role\b)/i.test(statements), 'the only "reset" is "reset role"')
  const settings = file.split('\n').filter(line => !/^\s*--/.test(line) && line.includes('set_config('))
  assert.ok(settings.length >= 3, 'the trial steps do set who is asking')
  for (const line of settings) assert.match(line, /, true\);\s*$/, `set_config lasts only for the step: ${line.trim()}`)
  // The two trial changes, each in its own step and each followed at once by the undo
  const tries = [...file.matchAll(/execute format\('(update|insert)\b[^\n]*\n(?:[^\n]*\n){0,2}?\s*raise exception using errcode = 'P0001', message = 'undo';/g)]
  assert.deepEqual(tries.map(m => m[1]), ['update', 'insert'])
  assert.equal(file.match(/execute format\('(update|insert|delete)/g).length, 2, 'no other trial change')
  assert.equal(file.match(/message = 'undo'/g).length, 2)
  // It ends by showing the answer, and says so at the top
  assert.match(file, /\nselect area, item, result, detail\nfrom \(/)
  assert.match(file.split('\n')[0], /READ-ONLY/)
  assert.match(file, /counter[\s\S]{0,80}number/, 'the one thing a database does not undo is said')
})

test('the check looks at every area the doc promises, and names the three tables the browser opens', () => {
  for (const area of ['Tables', 'Policies', 'Functions', 'Views', 'Storage', 'Realtime', 'Roles', 'Test']) assert.ok(file.includes(`'${area}'`), area)
  for (const table of ['profiles', 'student_schedules', 'ellt_test_results']) assert.ok(file.includes(`'${table}'`), table)
  for (const word of ['PROBLEM', 'WARNING', 'OK', 'INFO']) assert.ok(file.includes(`'${word}'`), word)
})

test('the System screen always offers the check, with its own steps, and the other setup boxes keep theirs', async () => {
  const source = read('src/components/Admin/System.jsx')
  assert.match(source, /import \{ SECURITY_CHECK_SQL \} from '\.\.\/\.\.\/lib\/securityCheckSql'/)
  const line = source.split('\n').find(l => l.includes('sql={SECURITY_CHECK_SQL}'))
  assert.ok(line, 'the card is there')
  assert.ok(!line.includes('&&'), 'it is not hidden behind a condition: the check is useful at any time')
  assert.ok(line.includes('Check the database locks (read-only, safe any time)') && line.includes('steps={SECURITY_CHECK_STEPS}'))

  const usual = visibleText(await renderPage('src/components/Admin/ui.jsx', { named: 'SqlSetup', props: { title: 'Turn something on', intro: 'Hello.', sql: ADMIN_SQL } }))
  for (const step of ['Press Copy.', 'Open your project in Supabase and choose SQL Editor.', 'Paste, then press Run. It is safe to run twice.', 'Come back and press Refresh.']) assert.ok(usual.includes(step), step)

  const steps = ['Press Copy.', 'Open Supabase.', 'Read the table.']
  const own = visibleText(await renderPage('src/components/Admin/ui.jsx', { named: 'SqlSetup', props: { title: 'Check it', intro: 'Hello.', sql: SECURITY_CHECK_SQL, steps } }))
  for (const step of steps) assert.ok(own.includes(step), step)
  assert.ok(!own.includes('Come back and press Refresh.'), 'the usual fourth step is not there')
  assert.ok(own.includes('ELLTPulse: database security check'), 'the text to copy is on screen')
  assert.ok(!emoji.test(own) && !emoji.test(source))

  // The words the owner reads: the steps say what to look for
  const stepsText = source.slice(source.indexOf('const SECURITY_CHECK_STEPS'), source.indexOf(']', source.indexOf('const SECURITY_CHECK_STEPS')))
  for (const word of ['SQL Editor', 'Run', 'PROBLEM', 'WARNING']) assert.ok(stepsText.includes(word), word)
})

// ── reporting a problem, the contact file, dependency updates ───────────────

test('SECURITY.md tells a researcher how to report privately, what is covered and what to avoid, with no email address in it', () => {
  const text = read('SECURITY.md')
  assert.match(text, /^# Security policy/)
  for (const part of ['Report a vulnerability', 'privately', 'Do not put the details in a public issue', 'Use only accounts you made yourself', 'docs/SECURITY.md', 'docs/sql/security-check.sql']) assert.ok(text.includes(part), part)
  assert.ok(!anEmailAddress.test(text), 'no email address anywhere')
  assert.ok(!emoji.test(text))
  assert.ok(existsSync(new URL('../docs/SECURITY.md', import.meta.url)) && existsSync(new URL('../docs/sql/security-check.sql', import.meta.url)), 'the files it points to exist')
})

test('security.txt has the fields the standard asks for, points nowhere private, and is served from /.well-known/', () => {
  const text = read('public/.well-known/security.txt')
  const fields = Object.fromEntries(text.trim().split('\n').map(l => [l.slice(0, l.indexOf(':')), l.slice(l.indexOf(':') + 1).trim()]))
  assert.ok(text.endsWith('\n') && !text.includes('\r'))
  assert.match(fields.Contact, /^https:\/\/github\.com\/[\w-]+\/ellt-practice-hub\/security\/advisories\/new$/)
  assert.match(fields.Expires, /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/)
  assert.ok(Date.parse(fields.Expires) > Date.parse('2027-01-01T00:00:00Z'), 'the date is a real one, after this file was written')
  assert.ok(Date.parse(fields.Expires) < Date.parse('2028-01-01T00:00:00Z'), 'and less than a year ahead of when it was written')
  assert.equal(fields.Canonical, 'https://elltpulse.com/.well-known/security.txt')
  assert.ok(!anEmailAddress.test(text) && !/mailto:/i.test(text), 'no email address')
  assert.ok(existsSync(new URL('../public/.well-known/assetlinks.json', import.meta.url)), 'the same folder still holds the Android link file')
})

test('dependabot.yml asks for one grouped pull request a month for small updates and leaves big jumps alone', () => {
  const text = read('.github/dependabot.yml')
  assert.match(text, /^version: 2$/m)
  assert.match(text, /package-ecosystem: "npm"/)
  assert.match(text, /directory: "\/"/)
  assert.match(text, /interval: "monthly"/)
  assert.match(text, /open-pull-requests-limit: 2/)
  assert.match(text, /update-types: \["minor", "patch"\]/)
  assert.match(text, /version-update:semver-major/)
  assert.ok(!anEmailAddress.test(text) && !/^\s*(reviewers|assignees):/m.test(text), 'nobody is named')
})

test('docs/SECURITY.md explains the check, the policy, the contact file and the dependency file, and what the owner must switch on', () => {
  const text = read('docs/SECURITY.md')
  for (const part of ['security-check.sql', 'Admin → System', 'SQL Editor', 'It only reads', 'PostgreSQL 16', 'not been run against the real Supabase project',
    'security.txt', 'Renew it once a year', 'dependabot.yml', 'npm test', 'Private vulnerability reporting', 'Dependabot alerts', 'Secret scanning', 'Push protection']) assert.ok(text.includes(part), part)
  assert.ok(!anEmailAddress.test(text))
})

test('the Daily 5 page tells a first-time visitor and a search engine what it is, in true words, and links on', async () => {
  const html = await renderPage('src/components/game/Play.jsx', { route: '/play', props: { loggedIn: false, dark: false, setDark() {} } })
  const text = visibleText(html)
  for (const part of ['How the Daily 5 works', 'the same five', 'vocabulary', 'word choice', 'grammar', 'fixing a sentence', 'reading a short text', 'a short reason why',
    'you do not need an account', 'stays on your own device', 'A new Daily 5 opens at midnight']) assert.ok(text.includes(part), part)
  assert.match(html, /<section class="d5-about"[^>]*aria-labelledby="d5-about-h"><h2 id="d5-about-h">/)
  assert.match(html, /href="\/english-learning"/)
  assert.match(html, /href="\/today\?signup=1"/)
  assert.ok(text.split(' ').length > 190, 'more than a hundred words were added to a page that had 113')
  const signedIn = await renderPage('src/components/game/Play.jsx', { route: '/play', props: { loggedIn: true, dark: false, setDark() {} } })
  assert.match(signedIn, /href="\/today"[^>]*>open the app</)
  assert.ok(!emoji.test(text))
  // the explanation sits after the first screen's start button, outside the grid that holds the mascot
  assert.ok(html.indexOf('Start') < html.indexOf('d5-about'))
  assert.ok(read('src/components/game/play.css').includes('.d5-about'))
})
