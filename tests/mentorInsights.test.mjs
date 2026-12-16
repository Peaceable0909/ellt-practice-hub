import test from 'node:test'
import assert from 'node:assert/strict'
import {
  dayKey, shiftDay, daysBetween, rowPct, isELLT, activityDays, streakFrom, longestStreak, lastActivityMs,
  skillStats, detSummary, planInfo, examInfo, cleanMentorNote, summarizeStudent, attentionScore, suggestionsFor,
} from '../src/lib/mentorInsights.js'

const DAY = 86400000
const NOW = Date.parse('2026-12-15T12:00:00Z')            // a Tuesday, noon UTC
const at = (daysAgo, hour = 10) => new Date(Date.parse('2026-12-15T00:00:00Z') - daysAgo * DAY + hour * 3600000).toISOString()
const row = (daysAgo, skill = 'listening', extra = {}) => ({ skill, test_id: `T-${skill}-${daysAgo}-${Math.random()}`, completed_at: at(daysAgo), ...extra })
const scored = (daysAgo, skill, score, total = 10) => row(daysAgo, skill, { score, total })
const student = (over = {}) => summarizeStudent({
  user: { id: 'u1', email: 'amina@example.com', created_at: at(30), user_metadata: { full_name: 'Amina Yusuf' }, ...over.user },
  schedule: over.schedule ?? null, rows: over.rows ?? [], now: NOW, tz: over.tz ?? 0,
})
const keys = s => s.flags.map(f => f.key)

test('a student\'s buddy reaches the mentor cleaned to known parts, and is null until they choose one', () => {
  const buddy = (avatar, name = 'Amina Yusuf') => student({ user: { user_metadata: { full_name: name, avatar } } }).avatar
  assert.equal(student().avatar, null)                                                         // never chose
  const chosen = { v: 1, buddy: 'cat', fur: 'teal', face: 'grin', gear: 'crown', bg: 'sky' }
  assert.deepEqual(buddy(chosen), chosen)
  // user_metadata is writable by the student, so whatever they stored is treated as hostile text
  assert.deepEqual(buddy({ v: 1, buddy: '<img src=x onerror=alert(1)>', fur: { main: 'red' }, face: 'grin', gear: '__proto__', bg: 'javascript:alert(1)', extra: 'x' }),
    { v: 1, buddy: 'husky', fur: 'blue', face: 'grin', gear: 'none', bg: 'lime' })
  assert.equal(buddy('cat'), null)                                                             // not an object
  assert.equal(buddy([1, 2]), null)
  assert.equal(buddy({ v: 2, buddy: 'cat' }), null)                                            // a version this code does not know
  assert.equal(buddy(null), null)
  assert.deepEqual(Object.keys(buddy(chosen)).sort(), ['bg', 'buddy', 'face', 'fur', 'gear', 'v'])   // nothing extra is passed on
})

test('day keys follow the offset from UTC', () => {
  assert.equal(dayKey('2026-12-15T23:30:00Z', 0), '2026-12-15')
  assert.equal(dayKey('2026-12-15T23:30:00Z', 60), '2026-12-16')      // 00:30 next day in UTC+1
  assert.equal(dayKey('2026-12-15T00:30:00Z', -300), '2026-12-14')    // 19:30 the day before in UTC-5
  assert.equal(dayKey('not a date'), null)
  assert.equal(shiftDay('2026-12-31', 1), '2027-01-01')
  assert.equal(daysBetween('2026-12-01', '2026-12-15'), 14)
  assert.equal(daysBetween('2026-12-15', '2026-12-01'), -14)
})

test('rowPct prefers band, then score/total, else null', () => {
  assert.equal(rowPct({ band_score: 4.5 }), 50)
  assert.equal(rowPct({ score: 15, total: 20 }), 75)
  assert.equal(rowPct({ band_score: 0, score: 3, total: 4 }), 75)
  assert.equal(rowPct({}), null)
})

test('DET practice, games and local-only rows are not ELLT attempts', () => {
  assert.equal(isELLT({ skill: 'reading', test_id: 'R1' }), true)
  assert.equal(isELLT({ skill: 'reading', test_id: 'det:rc:abc' }), false)
  assert.equal(isELLT({ skill: 'reading', test_id: 'game:wordhunt:abc' }), false)
  assert.equal(isELLT({ skill: 'listening', test_id: 'daily_challenge' }), false)
  assert.equal(isELLT({ skill: 'vocab', test_id: 'vocab_daily' }), false)
})

test('streak counts back from today, or from yesterday while today is still empty', () => {
  const days = new Set(['2026-12-15', '2026-12-14', '2026-12-13', '2026-12-10'])
  assert.equal(streakFrom(days, '2026-12-15'), 3)
  assert.equal(streakFrom(new Set(['2026-12-14', '2026-12-13']), '2026-12-15'), 2)   // today not started yet
  assert.equal(streakFrom(new Set(['2026-12-13']), '2026-12-15'), 0)                 // missed yesterday too
  assert.equal(longestStreak(new Set(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05', '2026-12-06'])), 3)
  assert.equal(longestStreak(new Set()), 0)
})

test('plan sessions count as activity, local-only rows do not', () => {
  const days = activityDays(
    [row(0), { skill: 'listening', test_id: 'daily_challenge', completed_at: at(5) }],
    { day_1_morning: at(2), day_1_evening: 'bad', day_2_morning: null }, 0)
  assert.deepEqual([...days].sort(), ['2026-12-13', '2026-12-15'])
  assert.equal(lastActivityMs([row(3)], { day_1_morning: at(1) }), Date.parse(at(1)))
  assert.equal(lastActivityMs([], null), null)
})

test('skillStats: averages, trend over 3 vs 3, best earlier score', () => {
  const rows = [
    scored(12, 'listening', 8), scored(11, 'listening', 8), scored(10, 'listening', 8),     // 80%
    scored(3, 'listening', 5), scored(2, 'listening', 5), scored(1, 'listening', 5),        // 50%
    row(4, 'writing', { band_score: 6.5 }), row(2, 'writing', { band_score: 5.5 }),
    row(1, 'reading', { test_id: 'det:rc:s1', score: 1, total: 10 }),                       // DET: ignored here
  ]
  const s = skillStats(rows)
  assert.equal(s.listening.n, 6)
  assert.equal(s.listening.avgPct, 65)
  assert.equal(s.listening.trend, -30)
  assert.equal(s.listening.recentPct, 50)
  assert.equal(s.listening.bestBeforePct, 80)
  assert.equal(s.writing.avgBand, 6)
  assert.equal(s.writing.trend, null)                       // fewer than 6 attempts
  assert.equal(s.reading.n, 0)
})

test('detSummary counts sessions, not rows, and averages scored rows', () => {
  const rows = [
    { skill: 'reading', test_id: 'det:rc:s1', score: 8, total: 10 },
    { skill: 'reading', test_id: 'det:fb:s1', score: 6, total: 10 },
    { skill: 'writing', test_id: 'det:wap:s2', },
    { skill: 'writing', test_id: 'det:wap:s2-1', },
    { skill: 'listening', test_id: 'T1', score: 1, total: 2 },
  ]
  assert.deepEqual(detSummary(rows), { sessions: 2, items: 4, avgPct: 70 })
  assert.deepEqual(detSummary([]), { sessions: 0, items: 0, avgPct: null })
})

test('planInfo: day number, state and adherence', () => {
  const sch = { period: '2_weeks', start_date: '2026-12-10', completed_sessions: { day_1_morning: 'x', day_1_evening: 'x', day_2_morning: 'x', day_4_evening: 'x' } }
  const p = planInfo(sch, NOW)
  assert.equal(p.dayNum, 6)
  assert.equal(p.totalDays, 14)
  assert.equal(p.state, 'active')
  assert.equal(p.daysTouched, 3)
  assert.equal(p.adherence, 0.5)
  assert.equal(p.daysLeft, 8)
  assert.equal(planInfo({ ...sch, start_date: '2026-12-20' }, NOW).state, 'upcoming')
  assert.equal(planInfo({ ...sch, start_date: '2026-11-01' }, NOW).state, 'finished')
  assert.equal(planInfo(null, NOW), null)
})

test('examInfo validates the date and counts days', () => {
  assert.deepEqual(examInfo({ type: 'IELTS', date: '2026-12-25', target: 'Band 7' }, NOW), { type: 'IELTS', date: '2026-12-25', target: 'Band 7', daysLeft: 10 })
  assert.equal(examInfo({ date: 'soon' }, NOW), null)
  assert.equal(examInfo(null, NOW), null)
})

test('mentor notes are trimmed and capped', () => {
  assert.equal(cleanMentorNote(null), null)
  assert.equal(cleanMentorNote({ focus: '  ', note: '' }), null)
  const n = cleanMentorNote({ focus: 'x'.repeat(500), note: 'y'.repeat(900), at: '2026-12-15T10:00:00Z' })
  assert.equal(n.focus.length, 160)
  assert.equal(n.note.length, 400)
})

test('a student who never started is flagged once enough days have passed', () => {
  assert.ok(keys(student({ user: { created_at: at(1) } })).includes('new_student'))
  assert.ok(!keys(student({ user: { created_at: at(1) } })).includes('not_started'))
  const s3 = student({ user: { created_at: at(3) } })
  assert.equal(s3.flags.find(f => f.key === 'not_started').severity, 'medium')
  const s6 = student({ user: { created_at: at(6) } })
  assert.equal(s6.flags.find(f => f.key === 'not_started').severity, 'high')
  assert.equal(s6.daysSinceActive, null)
})

test('a quiet student is flagged, and a broken streak is mentioned', () => {
  const rows = [8, 9, 10, 11, 12, 13].map(d => row(d))        // six days in a row, then silence
  const s = student({ rows })
  const q = s.flags.find(f => f.key === 'quiet')
  assert.equal(q.severity, 'high')                              // 8 days
  assert.match(q.reason, /8 days ago/)
  assert.match(q.reason, /6-day streak ended/)
  const slipping = student({ rows: [row(3)] }).flags.find(f => f.key === 'quiet')
  assert.equal(slipping.severity, 'medium')
  assert.equal(slipping.title, 'Slipping')
  assert.ok(!keys(student({ rows: [row(2)] })).includes('quiet'))
})

test('nobody is nagged after their exam, but the mentor is told to ask how it went', () => {
  const s = student({ user: { user_metadata: { full_name: 'A', exam: { type: 'IELTS', date: '2026-12-10' } } }, rows: [row(9)] })
  assert.ok(!keys(s).includes('quiet'))
  assert.ok(keys(s).includes('exam_done'))
  assert.match(s.flags.find(f => f.key === 'exam_done').reason, /5 days ago/)
})

test('exam countdown flags escalate as the date nears', () => {
  const sev = d => student({ user: { user_metadata: { exam: { type: 'ELLT', date: shiftDay('2026-12-15', d), target: 'Band 6.5' } } }, rows: [row(0)] }).flags.find(f => f.key === 'exam_soon')
  assert.equal(sev(2).severity, 'high')
  assert.equal(sev(6).severity, 'medium')
  assert.equal(sev(12).severity, 'low')
  assert.equal(sev(20), undefined)
  assert.match(sev(6).reason, /aiming for Band 6.5/)
  assert.equal(sev(0).title, 'Exam today')
})

test('dropping scores and low scores are flagged separately', () => {
  const dropping = student({ rows: [scored(12, 'reading', 9), scored(11, 'reading', 9), scored(10, 'reading', 9), scored(3, 'reading', 6), scored(2, 'reading', 6), scored(0, 'reading', 6)] })
  const d = dropping.flags.find(f => f.key === 'dropping')
  assert.equal(d.title, 'Reading scores dropping')
  assert.match(d.reason, /30 points lower/)
  assert.ok(!keys(dropping).includes('stuck_low'))              // 60% is not "low"
  const low = student({ rows: [scored(2, 'writing', 3), scored(1, 'writing', 4), scored(0, 'writing', 4)] })
  assert.ok(keys(low).includes('stuck_low'))
  assert.equal(low.weakest, null)                               // only one skill has data, so nothing is "weakest"
})

test('behind plan is flagged from day 4 when under half the plan days were touched', () => {
  const sch = { period: '1_month', start_date: '2026-12-10', completed_sessions: { day_1_morning: at(5) } }
  const s = student({ schedule: sch, rows: [row(0)] })
  assert.ok(keys(s).includes('behind_plan'))
  const early = student({ schedule: { ...sch, start_date: '2026-12-13' }, rows: [row(0)] })
  assert.ok(!keys(early).includes('behind_plan'))
})

test('celebrations: streak milestones, personal best, consistency', () => {
  const week = [0, 1, 2, 3, 4, 5, 6].map(d => row(d))
  const s7 = student({ rows: week })
  assert.ok(keys(s7).includes('streak'))
  assert.ok(keys(s7).includes('consistent'))
  assert.equal(s7.streak, 7)
  assert.ok(!keys(student({ rows: [0, 1, 2, 3, 4, 5, 6, 7].map(d => row(d)) })).includes('streak'))   // 8 is not a milestone

  const best = student({ rows: [scored(9, 'listening', 5), scored(8, 'listening', 5), scored(7, 'listening', 6), scored(1, 'listening', 9)] })
  const b = best.flags.find(f => f.key === 'best')
  assert.ok(b)
  assert.match(b.reason, /90%/)
  const old = student({ rows: [scored(20, 'listening', 5), scored(19, 'listening', 5), scored(18, 'listening', 6), scored(8, 'listening', 9)] })
  assert.ok(!keys(old).includes('best'))                        // the high score is too old to celebrate now
})

test('DET practice and games keep a student active but stay out of ELLT scores', () => {
  const s = student({ rows: [
    { skill: 'reading', test_id: 'det:rc:s1', score: 9, total: 10, completed_at: at(0) },
    { skill: 'reading', test_id: 'game:wordhunt:s1', score: 20, total: 25, completed_at: at(1) },
  ] })
  assert.equal(s.streak, 2)
  assert.equal(s.skills.reading.n, 0)
  assert.equal(s.det.sessions, 1)
  assert.equal(s.attemptsTotal, 2)
})

test('weakest and strongest need at least two skills with data', () => {
  const s = student({ rows: [scored(1, 'listening', 9), scored(1, 'writing', 5)] })
  assert.equal(s.weakest, 'writing')
  assert.equal(s.strongest, 'listening')
  assert.deepEqual(s.untried, ['reading', 'speaking'])
})

test('attention score orders by severity, then by days of silence', () => {
  const gone = student({ rows: [row(12)] })
  const slip = student({ rows: [row(4)] })
  const fine = student({ rows: [row(0)] })
  assert.ok(attentionScore(gone) > attentionScore(slip))
  assert.ok(attentionScore(slip) > attentionScore(fine))
})

test('suggestions point to a template and never exceed four', () => {
  const s = student({ user: { user_metadata: { exam: { type: 'IELTS', date: '2026-12-18' } } }, rows: [row(8)] })
  const sug = suggestionsFor(s)
  assert.ok(sug.length >= 2 && sug.length <= 4)
  assert.ok(sug.every(x => x.template && x.text))
  assert.ok(sug.some(x => x.template === 'comeback'))
  assert.ok(sug.some(x => x.template === 'exam'))
})

test('names fall back sensibly', () => {
  assert.equal(student().name, 'Amina Yusuf')
  assert.equal(student({ user: { user_metadata: {} } }).name, 'amina')
  assert.equal(summarizeStudent({ user: {}, schedule: { user_id: 's1', user_email: 'kofi@example.com', start_date: '2026-12-10', period: '1_week' }, rows: [], now: NOW }).name, 'kofi')
})
