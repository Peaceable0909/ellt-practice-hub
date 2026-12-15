// Message templates and exports used by the mentor screens: plain functions, so plain tests.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { TEMPLATES, TEMPLATE_ORDER, draftFor, csvCell, studentsCsv, weeklyDigest } from '../src/components/Mentor/templates.js'
import { summarizeStudent } from '../src/lib/mentorInsights.js'

const NOW = Date.parse('2026-12-15T12:00:00Z')
const DAY = 86400000
const at = d => new Date(NOW - d * DAY).toISOString()
const row = (user_id, skill, d, o = {}) => ({ user_id, skill, test_id: `${skill}-${d}-${Math.random()}`, score: o.score ?? 7, total: o.band ? null : 10, band_score: o.band ?? null, completed_at: at(d) })

function student(name, { joined = 30, rows = [], exam, id = name } = {}) {
  return summarizeStudent({
    user: { id, email: `${name.toLowerCase().replace(/\W+/g, '.')}@example.test`, created_at: at(joined), user_metadata: { full_name: name, ...(exam ? { exam } : {}) }, app_metadata: {} },
    rows: rows.map(r => ({ ...r, user_id: id })), now: NOW,
  })
}

// ── csvCell ──────────────────────────────────────────────────────────────────

test('csvCell: plain values are left alone, empty and null become empty', () => {
  assert.equal(csvCell('Ada'), 'Ada')
  assert.equal(csvCell(7), '7')
  assert.equal(csvCell(0), '0')
  assert.equal(csvCell(null), '')
  assert.equal(csvCell(undefined), '')
})

test('csvCell: commas, quotes and line breaks are quoted', () => {
  assert.equal(csvCell('a,b'), '"a,b"')
  assert.equal(csvCell('say "hi"'), '"say ""hi"""')
  assert.equal(csvCell('two\nlines'), '"two\nlines"')
})

test('csvCell: a leading = + - @ tab or CR cannot run as a spreadsheet formula', () => {
  for (const evil of ['=1+1', '+1', '-1', '@SUM(A1)', '\tcmd', '\rcmd', '=HYPERLINK("http://x","y")']) {
    const out = csvCell(evil)
    assert.ok(out.replace(/^"/, '').startsWith("'"), `${JSON.stringify(evil)} -> ${out}`)
  }
  assert.equal(csvCell('a=1'), 'a=1')           // only the first character matters
})

// ── studentsCsv ──────────────────────────────────────────────────────────────

test('studentsCsv: one header, one line per student, CRLF separated', () => {
  const list = [student('Ada Obi', { rows: [row('x', 'reading', 0)] }), student('Kofi, Jr', { rows: [] })]
  const csv = studentsCsv(list)
  const lines = csv.split('\r\n')
  assert.equal(lines.length, 3)
  assert.match(lines[0], /^Name,Email,Last active/)
  assert.ok(lines[2].startsWith('"Kofi, Jr",'), lines[2])
})

test('studentsCsv: missing exam, plan and activity give empty cells, not "undefined" or "null"', () => {
  const csv = studentsCsv([student('Nina Q', { joined: 1 })])
  assert.ok(!/undefined|null|NaN/.test(csv), csv)
})

test('studentsCsv: a name that looks like a formula is neutralised', () => {
  const csv = studentsCsv([student('=cmd|x', { rows: [row('x', 'reading', 0)] })])
  assert.ok(csv.split('\r\n')[1].startsWith("'=cmd|x,"), csv)
})

test('studentsCsv: no students gives just the header', () => {
  assert.equal(studentsCsv([]).split('\r\n').length, 1)
})

// ── weeklyDigest ─────────────────────────────────────────────────────────────

const DATE = new Date('2026-12-15T12:00:00Z')

test('weeklyDigest: counts who practised in the last 7 days', () => {
  const list = [
    student('A One', { rows: [row('x', 'reading', 0)] }),
    student('B Two', { rows: [row('x', 'reading', 6)] }),
    student('C Three', { rows: [row('x', 'reading', 9)] }),
    student('D Four', { rows: [] }),
  ]
  const text = weeklyDigest(list, { mentorName: 'Ada', date: DATE })
  assert.match(text, /2 of 4 students practised in the last 7 days \(50%\)\./)
  assert.match(text, /15 December 2026/)
  assert.match(text.trimEnd(), /- Ada$/)
})

test('weeklyDigest: empty list does not divide by zero or crash', () => {
  const text = weeklyDigest([], { date: DATE })
  assert.match(text, /0 of 0 students practised in the last 7 days\./)
  assert.ok(!/NaN|Infinity/.test(text))
})

test('weeklyDigest: sections appear only when they have people', () => {
  const quiet = student('Quiet Q', { rows: [row('x', 'reading', 9)] })
  const streaker = student('Streak S', { rows: Array.from({ length: 7 }, (_, d) => row('x', 'reading', d)) })
  const exam = student('Exam E', { rows: [row('x', 'reading', 0)], exam: { type: 'IELTS', date: '2026-12-20', target: 'Band 7' } })
  const text = weeklyDigest([quiet, streaker, exam], { date: DATE })
  assert.match(text, /Longest streaks: Streak S \(7\)/)
  assert.match(text, /Worth celebrating:\n- Streak S: Practised 7 days in a row\./)
  assert.match(text, /Need a nudge:\n- Quiet Q: Last practised 9 days ago\./)
  assert.match(text, /Exams in the next two weeks:\n- Exam E: in 5 days, aiming for Band 7/)
  const none = weeklyDigest([student('Fine F', { rows: [row('x', 'reading', 0)] })], { date: DATE })
  assert.ok(!/Need a nudge|Worth celebrating|Exams in the next/.test(none), none)
})

test('weeklyDigest: long lists are capped so the summary stays pasteable', () => {
  const many = Array.from({ length: 40 }, (_, i) => student(`Quiet ${i}`, { id: `q${i}`, rows: [row('x', 'reading', 9)] }))
  const lines = weeklyDigest(many, { date: DATE }).split('\n').filter(l => l.startsWith('- Quiet'))
  assert.equal(lines.length, 10)
})

// ── message templates ────────────────────────────────────────────────────────

test('every template key the coach view can suggest exists, and every template is offered', () => {
  const src = readFileSync(new URL('../src/lib/mentorInsights.js', import.meta.url), 'utf8')
  const used = new Set([...src.matchAll(/template: '([a-z_]+)'/g)].map(m => m[1]))
  assert.ok(used.size >= 8, `found ${used.size} template keys in suggestionsFor`)
  for (const k of used) assert.ok(TEMPLATES[k], `suggestionsFor can return "${k}" but TEMPLATES has no such key`)
  for (const k of TEMPLATE_ORDER) assert.ok(TEMPLATES[k], `TEMPLATE_ORDER lists unknown "${k}"`)
  for (const k of Object.keys(TEMPLATES)) assert.ok(TEMPLATE_ORDER.includes(k), `"${k}" is never shown in the message window`)
})

test('every template names the student, signs off with the mentor and stays short enough for WhatsApp', () => {
  const s = student('Ada Obi', { rows: [row('x', 'reading', 4, { score: 5 }), row('x', 'listening', 4, { score: 8 })], exam: { type: 'IELTS', date: '2026-12-18', target: '' } })
  for (const k of Object.keys(TEMPLATES)) {
    const { subject, body } = draftFor(k, s, 'Kemi')
    assert.ok(subject && subject.length <= 80, `${k}: subject "${subject}"`)
    assert.ok(body.startsWith('Hi Ada,'), `${k}: ${body}`)
    assert.ok(body.length <= 480, `${k}: ${body.length} characters`)
    assert.ok(!/undefined|null|NaN|\{name\}/.test(body + subject), `${k}: ${body}`)
    if (k !== 'blank') assert.ok(/Kemi|you|your/i.test(body), `${k}: ${body}`)
  }
})

test('comeback says how long it has been; exam says how many days are left', () => {
  const quiet = student('Kofi M', { rows: [row('x', 'reading', 8)] })
  assert.match(draftFor('comeback', quiet, 'Kemi').body, /8 days since your last practice/)
  const one = student('One O', { rows: [row('x', 'reading', 1)] })
  assert.match(draftFor('comeback', one, 'Kemi').body, /1 day since/)
  const soon = student('Soon S', { rows: [row('x', 'reading', 0)], exam: { type: 'IELTS', date: '2026-12-18', target: '' } })
  assert.match(draftFor('exam', soon, 'Kemi').body, /exam is in 3 days/)
  const today = student('Today T', { rows: [row('x', 'reading', 0)], exam: { type: 'IELTS', date: '2026-12-15', target: '' } })
  assert.match(draftFor('exam', today, 'Kemi').body, /exam is today/)
  const nodate = student('No D', { rows: [row('x', 'reading', 0)] })
  assert.match(draftFor('exam', nodate, 'Kemi').body, /exam is coming up/)
})

test('focus names the weakest skill when it is known, and still reads well when it is not', () => {
  const s = student('Foc F', { rows: [row('x', 'reading', 1, { score: 9 }), row('x', 'listening', 1, { score: 3 })] })
  assert.equal(s.weakest, 'listening')
  assert.match(draftFor('focus', s, 'Kemi').body, /focus on listening\. Do three short listening practices/)
  const fresh = student('New N', { joined: 1 })
  assert.match(draftFor('focus', fresh, 'Kemi').body, /focus on one skill\./)
})

test('celebrate names the actual win', () => {
  const streaker = student('Streak S', { rows: Array.from({ length: 7 }, (_, d) => row('x', 'reading', d)) })
  assert.match(draftFor('celebrate', streaker, 'Kemi').body, /7 days in a row/)
  const plain = student('Plain P', { rows: [row('x', 'reading', 0)] })
  assert.match(draftFor('celebrate', plain, 'Kemi').body, /putting in real work/)
})

test('try_skill lists skills they have not tried; unknown keys fall back to a blank note', () => {
  const s = student('Try T', { rows: [row('x', 'reading', 0), row('x', 'reading', 1), row('x', 'listening', 2)] })
  assert.match(draftFor('try_skill', s, 'Kemi').body, /writing or speaking/)
  assert.equal(draftFor('nope', s, 'Kemi').subject, 'A note from your mentor')
})

test('a student with no name falls back to a friendly greeting', () => {
  const { body } = draftFor('welcome', { name: '', flags: [], untried: [] }, 'Kemi')
  assert.ok(body.startsWith('Hi there,'), body)
})
