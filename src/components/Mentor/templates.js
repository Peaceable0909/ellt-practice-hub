// Ready-to-send messages for the situations a mentor meets every week, and the exports
// (weekly digest, spreadsheet) built from the same data. Plain functions, no React.

const first = s => String(s?.name || '').trim().split(/\s+/)[0] || 'there'
const days = n => `${n} ${n === 1 ? 'day' : 'days'}`

/** The one celebration worth naming, taken from the student's flags. */
function winLine(s) {
  const f = s.flags.find(x => x.kind === 'celebrate')
  if (!f) return 'You have been putting in real work lately.'
  if (f.key === 'streak') return `${s.streak} days in a row. That is real discipline.`
  if (f.key === 'best') return `${f.reason.replace(/\.$/, '')}.`
  if (f.key === 'consistent') return `You practised on ${s.activeDays7} of the last 7 days.`
  if (f.key === 'plan_done') return 'You finished your whole plan.'
  return f.reason
}

/**
 * Templates keyed by the same names `suggestionsFor` uses.
 * Each is (student, mentorName) => { label, subject, body }. Messages stay short enough for WhatsApp.
 */
export const TEMPLATES = {
  welcome: {
    label: 'Welcome',
    make: (s, m) => ({ subject: 'Welcome to ELLTPulse',
      body: `Hi ${first(s)}, welcome! I'm ${m}, and I'll be following your progress here. To start, do one 10-minute session today. It does not have to be perfect. When you finish, tell me how it felt and when your exam is.` }),
  },
  not_started: {
    label: "Hasn't started",
    make: (s, m) => ({ subject: 'Quick check-in',
      body: `Hi ${first(s)}, I noticed you have not had a chance to start yet. No pressure at all. What is getting in the way? If time is the problem, try just one 10-minute session today and tell me how it goes. - ${m}` }),
  },
  comeback: {
    label: 'Comeback',
    make: (s, m) => ({ subject: 'We miss you on ELLTPulse',
      body: `Hi ${first(s)}, it has been ${days(s.daysSinceActive ?? 0)} since your last practice. Life gets busy, and that is normal. What would make this week easier? Even 10 minutes a day keeps your English warm. Shall we agree on a small goal for the next 3 days? - ${m}` }),
  },
  behind: {
    label: 'Lighter plan',
    make: (s, m) => ({ subject: "Let's make your plan lighter",
      body: `Hi ${first(s)}, the full plan can feel like a lot. Let's shrink it: pick one session a day, morning or evening, and ignore the rest this week. Small and steady beats big and rare. Which time suits you best? - ${m}` }),
  },
  focus: {
    label: "This week's focus",
    make: (s, m) => {
      const k = s.weakest || 'one skill'
      return { subject: "This week's focus",
        body: `Hi ${first(s)}, this week let's focus on ${k}. Do three short ${s.weakest ? `${k} ` : ''}practices and send me what you got, and we will look at it together. It is the quickest way to move your overall score. - ${m}` }
    },
  },
  exam: {
    label: 'Exam is close',
    make: (s, m) => ({ subject: 'The final stretch',
      body: `Hi ${first(s)}, your exam is ${s.exam ? (s.exam.daysLeft === 0 ? 'today' : `in ${days(s.exam.daysLeft)}`) : 'coming up'}. For the last stretch: practise a little every day, sleep well, and do one timed practice test. Want a 15-minute call to plan the final days? Tell me what time suits you. - ${m}` }),
  },
  exam_date: {
    label: 'Ask exam date',
    make: (s, m) => ({ subject: 'When is your exam?',
      body: `Hi ${first(s)}, when is your exam, and what score are you aiming for? Add it on your Today screen in the app so I can plan your practice around it. - ${m}` }),
  },
  exam_done: {
    label: 'How did it go?',
    make: (s, m) => ({ subject: 'How did your exam go?',
      body: `Hi ${first(s)}, your exam date has passed. How did it go? Whatever the result, I would love to hear. If you want another attempt, we will look at what to change. - ${m}` }),
  },
  celebrate: {
    label: 'Shout-out',
    make: (s, m) => ({ subject: 'Well done!',
      body: `Hi ${first(s)}, ${winLine(s)} I wanted you to know I noticed. Keep it going! - ${m}` }),
  },
  try_skill: {
    label: 'Try a new skill',
    make: (s, m) => ({ subject: 'Try something new',
      body: `Hi ${first(s)}, you are doing well so far. Have you tried ${s.untried.join(' or ') || 'another skill'} yet? One short attempt is enough. It shows us where you really stand. - ${m}` }),
  },
  blank: {
    label: 'Write my own',
    make: (s, m) => ({ subject: 'A note from your mentor', body: `Hi ${first(s)}, ` }),
  },
}

export const TEMPLATE_ORDER = ['comeback', 'not_started', 'behind', 'focus', 'exam', 'exam_date', 'exam_done', 'celebrate', 'welcome', 'try_skill', 'blank']

export function draftFor(templateKey, student, mentorName = 'your mentor') {
  const t = TEMPLATES[templateKey] || TEMPLATES.blank
  return t.make(student, mentorName)
}

// ── exports ──────────────────────────────────────────────────────────────────

/** Spreadsheet-safe text: a leading = + - @ would run as a formula in Excel or Sheets. */
export function csvCell(v) {
  let s = v == null ? '' : String(v)
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function studentsCsv(students) {
  const head = ['Name', 'Email', 'Last active (days ago)', 'Streak', 'Practice days (7d)', 'Attempts (30d)', 'Weakest skill', 'Exam date', 'Exam days left', 'Plan day', 'Flags']
  const rows = students.map(s => [
    s.name, s.email, s.daysSinceActive ?? '', s.streak, s.activeDays7, s.attempts30, s.weakest || '',
    s.exam?.date || '', s.exam?.daysLeft ?? '', s.plan?.state === 'active' ? `${s.plan.dayNum}/${s.plan.totalDays}` : '',
    s.flags.map(f => f.title).join('; '),
  ])
  return [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n')
}

/** A short plain-text weekly summary the mentor can paste anywhere. */
export function weeklyDigest(students, { mentorName = 'Mentor', date = new Date() } = {}) {
  const n = students.length
  const active = students.filter(s => s.daysSinceActive != null && s.daysSinceActive <= 6)
  const attention = students.filter(s => s.flags.some(f => f.kind === 'attention'))
  const wins = students.filter(s => s.flags.some(f => f.kind === 'celebrate'))
  const exams = students.filter(s => s.exam && s.exam.daysLeft >= 0 && s.exam.daysLeft <= 14).sort((a, b) => a.exam.daysLeft - b.exam.daysLeft)
  const top = [...students].sort((a, b) => b.streak - a.streak).filter(s => s.streak >= 3).slice(0, 5)
  const L = []
  L.push(`Weekly summary, ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`)
  L.push('')
  L.push(`${active.length} of ${n} students practised in the last 7 days${n ? ` (${Math.round((active.length / n) * 100)}%).` : '.'}`)
  if (top.length) L.push(`Longest streaks: ${top.map(s => `${s.name} (${s.streak})`).join(', ')}.`)
  if (wins.length) { L.push(''); L.push('Worth celebrating:'); wins.slice(0, 8).forEach(s => L.push(`- ${s.name}: ${s.flags.find(f => f.kind === 'celebrate').reason}`)) }
  if (attention.length) { L.push(''); L.push('Need a nudge:'); attention.slice(0, 10).forEach(s => L.push(`- ${s.name}: ${s.flags.find(f => f.kind === 'attention').reason}`)) }
  if (exams.length) { L.push(''); L.push('Exams in the next two weeks:'); exams.forEach(s => L.push(`- ${s.name}: ${s.exam.daysLeft === 0 ? 'today' : `in ${days(s.exam.daysLeft)}`}${s.exam.target ? `, aiming for ${s.exam.target}` : ''}`)) }
  L.push('')
  L.push(`- ${mentorName}`)
  return L.join('\n')
}
