// A short guide to mentoring well, plus a checklist that resets every week.
import { useEffect, useState } from 'react'
import { Check } from 'lucide-react'
import { quietCard, sectionLabel } from './ui'

const WEEK_TASKS = [
  { id: 'nudges', text: 'Message the top three under "Needs a nudge" on the Today tab' },
  { id: 'shout', text: 'Send one specific shout-out to someone who earned it' },
  { id: 'focus', text: 'Pin a focus for students whose scores are dropping' },
  { id: 'exams', text: 'Check in with anyone whose exam is in the next 14 days' },
  { id: 'replies', text: 'Reply to everyone who wrote back, ideally the same day' },
  { id: 'digest', text: 'Copy the weekly summary from Reports and share it with your group' },
]

// 2026-W51 style key, so the checklist starts fresh every Monday.
function weekKey(d = new Date()) {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()))
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7))
  const week = Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 86400000 + 1) / 7)
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}
const PREFIX = 'ellt_mentor_week_'

function loadDone(key) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {   // forget old weeks
      const k = localStorage.key(i)
      if (k && k.startsWith(PREFIX) && k !== PREFIX + key) localStorage.removeItem(k)
    }
    const v = JSON.parse(localStorage.getItem(PREFIX + key) || '[]')
    return Array.isArray(v) ? v.filter(x => WEEK_TASKS.some(t => t.id === x)) : []
  } catch { return [] }
}

const GUIDE = [
  {
    title: 'The first week with a new student',
    body: [
      ['Day 0', 'Send a short welcome. Ask three things: when is your exam, what score do you want, and how many minutes a day can you really give?'],
      ['Day 1', 'Give one tiny task: a single 10-minute session. Small wins build the habit faster than a big plan.'],
      ['Day 2', 'If they did it, name exactly what they did. If not, ask what got in the way. Never ask "why didn\'t you".'],
      ['Day 3', 'Agree on a rhythm they can keep, for example five days of 15 minutes, and which time of day.'],
      ['Day 7', 'Have a short review: what felt easy, what felt hard. Set their first weekly focus.'],
    ],
  },
  {
    title: 'A weekly rhythm that fits in 30 minutes',
    body: [
      ['Monday', 'Open the Today tab. Message the top three students who need a nudge. Check exams in the next two weeks.'],
      ['Wednesday', 'Send one shout-out. Pin a focus for anyone whose scores are dropping and read one piece of writing or speaking.'],
      ['Friday', 'Copy the weekly summary from Reports. Share the wins with your group (with permission) and reply to anything still waiting.'],
    ],
    note: 'Fixed days beat good intentions. Put it in your calendar.',
  },
  {
    title: 'Feedback that works',
    body: [
      ['The pattern', 'One thing done well, one thing to fix, one next step. Keep it under five lines.'],
      ['Be specific', '"Your listening answers were accurate when you wrote full sentences" teaches more than "Good job".'],
      ['One fix at a time', 'Choose the mistake that costs the most points and leave the rest. Too many corrections freeze people.'],
      ['End with a step', '"Next time, check plural endings before you submit. Send me the result." Then follow up.'],
    ],
  },
  {
    title: 'A 15-minute call, minute by minute',
    body: [
      ['0 to 2', 'Warm up. How is life, and what did you practise this week?'],
      ['2 to 6', 'Look at one real answer together. Ask them what they would change before you say anything.'],
      ['6 to 11', 'Fix one habit and practise it right now, out loud or on paper.'],
      ['11 to 14', 'Plan next week: three sessions, which days, which times.'],
      ['14 to 15', 'Ask them to say the plan back to you. A promise said out loud is kept more often.'],
    ],
  },
  {
    title: 'When a student goes quiet',
    body: [
      ['Day 3', 'A friendly check-in. No guilt. "We miss you, is everything okay?"'],
      ['Day 7', 'Ask what is in the way and offer a lighter plan: one short session a day.'],
      ['Day 14', 'A last, no-pressure message: the door is open and their progress is saved.'],
      ['After that', 'Stop messaging unless they reply. Too many messages make people leave for good.'],
    ],
    note: 'Many students ignore email. If they have given you WhatsApp, use it, but only with their permission.',
  },
  {
    title: 'Reading the numbers',
    body: [
      ['Practice days', 'How many different days they practised matters more than how many questions they answered in one sitting.'],
      ['Trends', 'A trend needs at least six attempts in a skill. One bad score is a bad day, not a pattern.'],
      ['Bands and percent', 'Writing and speaking use a band from 0 to 9. Listening and reading show the share answered correctly. They are compared fairly on a 0 to 100 scale.'],
      ['Duolingo practice', 'It has its own scale, so it is kept out of the ELLT averages and shown separately.'],
      ['Practice is not the exam', 'Scores here are for guidance. Never promise a result on exam day.'],
    ],
  },
  {
    title: 'Boundaries and privacy',
    body: [
      ['Say it up front', 'Students are told when they sign up that their mentor can see their practice progress. Remind new students in your welcome message.'],
      ['Keep it about learning', 'Do not share names, scores or screenshots in a group without the student\'s permission.'],
      ['Set reply hours', 'Tell students when you answer, for example "evenings, within a day". It protects you from burning out.'],
      ['Protect their data', 'Do not forward the student list or the CSV export. Delete exports when you are done with them.'],
    ],
  },
  {
    title: 'Growing your group',
    body: [
      ['Ask for one referral', 'Happy students bring friends. Ask each student who reached a milestone for a single introduction.'],
      ['A weekly challenge', 'One small shared goal each week, announced in your group, keeps everyone moving together.'],
      ['Group sessions', 'When Reports shows a weak skill across the group, run a free 20-minute session on it.'],
      ['Collect proof', 'With permission, keep two or three kind sentences from students. They help the next person decide to start.'],
    ],
  },
]

export default function Playbook() {
  const key = weekKey()
  const [done, setDone] = useState(() => loadDone(key))
  useEffect(() => { try { localStorage.setItem(PREFIX + key, JSON.stringify(done)) } catch { /* private mode */ } }, [done, key])
  const toggle = id => setDone(d => (d.includes(id) ? d.filter(x => x !== id) : [...d, id]))

  return (
    <>
      <section style={{ ...quietCard, padding: '14px 16px', marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 8, marginBottom: 8 }}>
          <h2 style={{ ...sectionLabel, margin: 0 }}>This week</h2>
          <span style={{ fontSize: 12, fontWeight: 900, color: done.length === WEEK_TASKS.length ? 'var(--greenT)' : 'var(--textM)' }}>{done.length} of {WEEK_TASKS.length} done</span>
        </div>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column' }}>
          {WEEK_TASKS.map(t => {
            const on = done.includes(t.id)
            return (
              <li key={t.id}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '9px 0', cursor: 'pointer', borderTop: '1px solid var(--border)' }}>
                  <input type="checkbox" checked={on} onChange={() => toggle(t.id)} style={{ position: 'absolute', opacity: 0, width: 1, height: 1 }} />
                  <span aria-hidden="true" style={{ width: 24, height: 24, borderRadius: 8, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: `2px solid ${on ? 'var(--green)' : 'var(--border)'}`, background: on ? 'var(--green)' : 'var(--bg)' }}>
                    {on && <Check size={15} color="#fff" strokeWidth={3} />}
                  </span>
                  <span style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.45, color: on ? 'var(--textM)' : 'var(--text)', textDecoration: on ? 'line-through' : 'none' }}>{t.text}</span>
                </label>
              </li>
            )
          })}
        </ul>
        {done.length === WEEK_TASKS.length && <div style={{ fontSize: 13, fontWeight: 900, color: 'var(--greenT)', marginTop: 8 }}>All done. Your students are lucky to have you.</div>}
      </section>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {GUIDE.map(g => (
          <details key={g.title} style={{ ...quietCard, padding: '12px 16px' }}>
            <summary style={{ cursor: 'pointer', fontSize: 15, fontWeight: 900, color: 'var(--text)' }}>{g.title}</summary>
            <dl style={{ margin: '12px 0 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {g.body.map(([term, text]) => (
                <div key={term} style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                  <dt style={{ flex: '0 0 96px', fontSize: 13, fontWeight: 900, color: 'var(--blueT)' }}>{term}</dt>
                  <dd style={{ flex: '1 1 220px', margin: 0, fontSize: 13.5, fontWeight: 600, lineHeight: 1.6, color: 'var(--textD)' }}>{text}</dd>
                </div>
              ))}
            </dl>
            {g.note && <div style={{ marginTop: 12, fontSize: 12.5, fontWeight: 800, lineHeight: 1.55, color: 'var(--amberT)' }}>{g.note}</div>}
          </details>
        ))}
      </div>
    </>
  )
}
