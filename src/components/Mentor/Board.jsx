// The Today tab: who needs you, who deserves a shout-out, whose exam is close.
import { Flame, Users, AlertTriangle, PartyPopper, Copy, Check } from 'lucide-react'
import { useState } from 'react'
import { suggestionsFor } from '../../lib/mentorInsights'
import { useMentor } from './context'
import Setup from './Setup'
import { Avatar, Banner, Btn, Empty, FlagChip, LinkBtn, Section, lastSeen, quietCard } from './ui'

const PICK = {
  attention: f => f.kind === 'attention',
  celebrate: f => f.kind === 'celebrate',
  exam: f => f.key === 'exam_soon' || f.key === 'exam_done',
  fresh: f => f.key === 'new_student',
}

function StudentCard({ s, kind, template, action }) {
  const { openComposer } = useMentor()
  const flags = s.flags.filter(PICK[kind])
  return (
    <div style={{ ...quietCard, padding: 14 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <Avatar name={s.name} avatar={s.avatar} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <LinkBtn to={`/mentor/students/${s.id}`} tone="quiet" small style={{ padding: 0, minHeight: 0, border: 'none', fontSize: 15, color: 'var(--text)' }}>{s.name}</LinkBtn>
            <span style={{ fontSize: 12, color: 'var(--textM)', fontWeight: 700 }}>Last active: {lastSeen(s.daysSinceActive)}</span>
            {s.streak > 0 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, fontSize: 12, fontWeight: 900, color: 'var(--amberT)' }}><Flame size={13} color="var(--streak)" fill="var(--streak)" aria-hidden="true" />{s.streak}</span>}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', margin: '7px 0 5px' }}>{flags.map(f => <FlagChip key={f.key} flag={f} />)}</div>
          {flags[0] && <div style={{ fontSize: 12.5, color: 'var(--textM)', fontWeight: 600, lineHeight: 1.5 }}>{flags[0].reason}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
        <Btn tone="blue" small onClick={() => openComposer(s, template)}>{action}</Btn>
        <LinkBtn to={`/mentor/students/${s.id}`} small>Open</LinkBtn>
      </div>
    </div>
  )
}

// Shows the first few, with a button for the rest, so a large group does not make an endless page.
function Capped({ items, cap = 8, render }) {
  const [all, setAll] = useState(false)
  return (
    <>
      {(all ? items : items.slice(0, cap)).map(render)}
      {!all && items.length > cap && <Btn small onClick={() => setAll(true)}>Show all {items.length}</Btn>}
    </>
  )
}

function Stat({ icon: Icon, value, label, tone }) {
  return (
    <div style={{ ...quietCard, padding: '12px 10px', textAlign: 'center' }}>
      <Icon size={18} color={`var(--${tone})`} aria-hidden="true" />
      <div style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2 }}>{value}</div>
      <div style={{ fontSize: 11, fontWeight: 800, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '.4px' }}>{label}</div>
    </div>
  )
}

export default function Board() {
  const { students, meta } = useMentor()
  const [copied, setCopied] = useState(false)
  const of = kind => students.filter(s => s.flags.some(PICK[kind]))
  const attention = of('attention')
  const celebrate = of('celebrate')
  const exams = of('exam').sort((a, b) => Math.abs(a.exam.daysLeft) - Math.abs(b.exam.daysLeft))
  const fresh = of('fresh')
  const practised = students.filter(s => s.daysSinceActive != null && s.daysSinceActive <= 6).length
  const streaking = students.filter(s => s.streak >= 7).length

  async function copyInvite() {
    try { await navigator.clipboard.writeText(window.location.origin) } catch { /* the address is also in the browser bar */ }
    setCopied(true); setTimeout(() => setCopied(false), 1800)
  }

  return (
    <>
      <Setup meta={meta} />
      {meta.warning === 'limited_view' && (
        <Banner tone="amber" title="You are only seeing your own account">
          Your database rules do not let a mentor read other students, and the service key is not set. Add SUPABASE_SERVICE_ROLE_KEY (see Setup above) and refresh.
        </Banner>
      )}
      {meta.truncated && <Banner tone="amber" title="Very busy cohort">Only the most recent activity could be loaded, so some older numbers may be low.</Banner>}

      {!students.length ? (
        <Empty icon={Users} title="No students yet">
          Share the app address with your first students, then come back here.
          <div style={{ marginTop: 12 }}><Btn small onClick={copyInvite}>{copied ? <><Check size={14} /> Copied</> : <><Copy size={14} /> Copy app address</>}</Btn></div>
        </Empty>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 10, marginBottom: 22 }}>
            <Stat icon={Users} value={students.length} label="Students" tone="blue" />
            <Stat icon={Flame} value={practised} label="Practised this week" tone="green" />
            <Stat icon={AlertTriangle} value={attention.length} label="Need a nudge" tone="coral" />
            <Stat icon={PartyPopper} value={streaking} label="On a 7+ streak" tone="amber" />
          </div>

          <Section title="Needs a nudge" count={attention.length} hint="Most urgent first. A short, kind message usually works better than a long one.">
            {attention.length
              ? <Capped items={attention} render={s => <StudentCard key={s.id} s={s} kind="attention" template={suggestionsFor(s)[0]?.template || 'comeback'} action="Write a message" />} />
              : <Empty icon={PartyPopper} title="Nobody needs a nudge today">Everyone is on track. A good day to send a shout-out.</Empty>}
          </Section>

          {exams.length > 0 && (
            <Section title="Exams" count={exams.length} hint="Within two weeks, or just finished.">
              <Capped items={exams} render={s => <StudentCard key={s.id} s={s} kind="exam" template={s.exam.daysLeft < 0 ? 'exam_done' : 'exam'} action={s.exam.daysLeft < 0 ? 'Ask how it went' : 'Plan the final days'} />} />
            </Section>
          )}

          {celebrate.length > 0 && (
            <Section title="Worth celebrating" count={celebrate.length} hint="Naming exactly what they did makes them do it again.">
              <Capped items={celebrate} render={s => <StudentCard key={s.id} s={s} kind="celebrate" template="celebrate" action="Send a shout-out" />} />
            </Section>
          )}

          {fresh.length > 0 && (
            <Section title="New students" count={fresh.length} hint="A welcome in the first week doubles the chance they stay.">
              <Capped items={fresh} render={s => <StudentCard key={s.id} s={s} kind="fresh" template="welcome" action="Say welcome" />} />
            </Section>
          )}
        </>
      )}
    </>
  )
}
