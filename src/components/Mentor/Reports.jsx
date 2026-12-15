// How the whole group is doing: engagement, skills, and a weekly summary you can paste anywhere.
import { useMemo, useState } from 'react'
import { Check, Copy, Download, MessageCircle } from 'lucide-react'
import { SKILLS, dayKey } from '../../lib/mentorInsights'
import { SKILL_META } from '../../lib/det/types'
import { useMentor } from './context'
import { studentsCsv, weeklyDigest } from './templates'
import { Btn, Empty, downloadText, fieldStyle, quietCard, sectionLabel } from './ui'

const BUCKETS = [
  { key: 'today', label: 'Today', tone: 'green', test: s => s.daysSinceActive === 0 },
  { key: 'week', label: '1 to 2 days ago', tone: 'green', test: s => s.daysSinceActive >= 1 && s.daysSinceActive <= 2 },
  { key: 'slip', label: '3 to 6 days ago', tone: 'amber', test: s => s.daysSinceActive >= 3 && s.daysSinceActive <= 6 },
  { key: 'quiet', label: '7 to 13 days ago', tone: 'coral', test: s => s.daysSinceActive >= 7 && s.daysSinceActive <= 13 },
  { key: 'gone', label: '14 or more days ago', tone: 'coral', test: s => s.daysSinceActive >= 14 },
  { key: 'never', label: 'Never practised', tone: 'gray', test: s => s.daysSinceActive == null },
]

function Kpi({ value, label, sub }) {
  return (
    <div style={{ ...quietCard, padding: '12px 10px', textAlign: 'center' }}>
      <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2 }}>{value}</div>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.4px' }}>{label}</div>
      {sub && <div style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--textM)', marginTop: 2 }}>{sub}</div>}
    </div>
  )
}

const Bar = ({ pct, color }) => (
  <div style={{ flex: 1, height: 12, borderRadius: 7, background: 'var(--bg3)', overflow: 'hidden' }}>
    <div style={{ width: `${Math.max(0, Math.min(100, pct))}%`, height: '100%', background: color, borderRadius: 7 }} />
  </div>
)

export default function Reports() {
  const { students, cohort, mentor } = useMentor()
  const [copied, setCopied] = useState(false)

  const digest = useMemo(() => weeklyDigest(students, { mentorName: mentor.name }), [students, mentor.name])
  const n = students.length

  if (!n) return <Empty title="Nothing to report yet">Once students sign up and practise, you will see how the group is doing here.</Empty>

  const practised = students.filter(s => s.daysSinceActive != null && s.daysSinceActive <= 6).length
  const attempts7 = students.reduce((sum, s) => sum + s.attempts7, 0)
  const avgDays = Math.round((students.reduce((sum, s) => sum + s.activeDays7, 0) / n) * 10) / 10
  const streakers = students.filter(s => s.streak >= 7).length

  const days = cohort?.activity || []
  const maxDay = Math.max(1, ...days.map(d => d.students))
  const today = dayKey(Date.now(), -new Date().getTimezoneOffset())

  const skillRows = SKILLS.map(k => {
    const c = cohort?.skills?.[k] || { n: 0, avgBand: null, avgPct: null }
    const pct = c.avgBand != null ? (c.avgBand / 9) * 100 : c.avgPct
    return { k, n: c.n, pct, label: c.avgBand != null ? `Band ${c.avgBand}` : c.avgPct != null ? `${c.avgPct}%` : '–' }
  })
  const scored = skillRows.filter(r => r.pct != null && r.n >= 3)
  const lowest = scored.length >= 2 ? [...scored].sort((a, b) => a.pct - b.pct)[0] : null

  async function copyDigest() {
    try { await navigator.clipboard.writeText(digest) } catch { /* it is on screen too */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  }

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 10, marginBottom: 22 }}>
        <Kpi value={n} label="Students" />
        <Kpi value={`${Math.round((practised / n) * 100)}%`} label="Practised this week" sub={`${practised} of ${n}`} />
        <Kpi value={attempts7} label="Attempts, 7 days" />
        <Kpi value={avgDays} label="Avg practice days" sub="of the last 7" />
        <Kpi value={streakers} label="On a 7+ streak" />
      </div>

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 4px' }}>Students practising each day</h2>
        <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginBottom: 10 }}>The last 14 days. Taller means more different students practised that day.</div>
        <div style={{ ...quietCard, padding: '14px 12px 8px' }}>
          <div role="img" aria-label={`Students practising each day for the last 14 days, oldest first: ${days.map(d => d.students).join(', ')}`}
            style={{ display: 'flex', alignItems: 'flex-end', gap: 4, height: 110 }}>
            {days.map(d => (
              <div key={d.day} title={`${d.day}: ${d.students} students, ${d.attempts} attempts`} style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', height: '100%' }}>
                <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--textM)', marginBottom: 2 }}>{d.students || ''}</div>
                <div style={{ width: '100%', maxWidth: 28, height: `${(d.students / maxDay) * 78}%`, minHeight: d.students ? 3 : 1, borderRadius: '5px 5px 0 0', background: d.day === today ? 'var(--blue)' : 'var(--green)', opacity: d.students ? 1 : 0.25 }} />
              </div>
            ))}
          </div>
          <div style={{ display: 'flex', gap: 4, marginTop: 4 }} aria-hidden="true">
            {days.map(d => <div key={d.day} style={{ flex: 1, textAlign: 'center', fontSize: 10, fontWeight: 700, color: 'var(--textM)' }}>{Number(d.day.slice(8))}</div>)}
          </div>
        </div>
      </section>

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 8px' }}>When did people last practise?</h2>
        <div style={{ ...quietCard, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 9 }}>
          {BUCKETS.map(b => {
            const count = students.filter(b.test).length
            return (
              <div key={b.key} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <div style={{ width: 130, flexShrink: 0, fontSize: 12.5, fontWeight: 800, color: 'var(--textD)' }}>{b.label}</div>
                <Bar pct={(count / n) * 100} color={b.tone === 'gray' ? 'var(--textM)' : `var(--${b.tone})`} />
                <div style={{ width: 28, textAlign: 'right', fontSize: 13, fontWeight: 900, color: 'var(--text)' }}>{count}</div>
              </div>
            )
          })}
        </div>
      </section>

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 4px' }}>Skills across the group</h2>
        <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginBottom: 10 }}>Averages of everything saved in the last 120 days. Duolingo practice and games are counted separately.</div>
        <div style={{ ...quietCard, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {skillRows.map(r => (
            <div key={r.k} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 90, flexShrink: 0, fontSize: 13, fontWeight: 800, color: 'var(--text)' }}>{SKILL_META[r.k].label}</div>
              <Bar pct={r.pct || 0} color={SKILL_META[r.k].color} />
              <div style={{ width: 96, textAlign: 'right', fontSize: 12.5, fontWeight: 900, color: 'var(--text)' }}>{r.label} <span style={{ color: 'var(--textM)', fontWeight: 700 }}>({r.n})</span></div>
            </div>
          ))}
        </div>
        {lowest && (
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textD)', lineHeight: 1.55, marginTop: 10 }}>
            <b>{SKILL_META[lowest.k].label}</b> is the group's lowest skill. A 20-minute group session on it would help most people.
          </div>
        )}
      </section>

      <section style={{ marginBottom: 22 }}>
        <h2 style={{ ...sectionLabel, margin: '0 0 4px' }}>Weekly summary</h2>
        <div style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 600, marginBottom: 10 }}>Ready to paste into a WhatsApp group, an email or your own notes.</div>
        <textarea readOnly value={digest} rows={Math.min(18, digest.split('\n').length + 1)} aria-label="Weekly summary" style={{ ...fieldStyle, fontFamily: 'ui-monospace, Menlo, Consolas, monospace', fontSize: 12.5, lineHeight: 1.55, resize: 'vertical' }} />
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 10 }}>
          <Btn tone="blue" small onClick={copyDigest}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy summary</>}</Btn>
          <Btn small href={`https://wa.me/?text=${encodeURIComponent(digest)}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={14} aria-hidden="true" /> WhatsApp</Btn>
          <Btn small onClick={() => downloadText(`students-${new Date().toISOString().slice(0, 10)}.csv`, studentsCsv(students))}><Download size={14} aria-hidden="true" /> All students (CSV)</Btn>
        </div>
      </section>
    </>
  )
}
