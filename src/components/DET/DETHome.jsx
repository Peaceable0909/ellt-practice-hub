import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Type, ListChecks, PenLine, BookOpen, Keyboard, MessageSquare, Volume2, Headphones, Mic, Image, FileText, Zap, ChevronRight, ChevronDown, Sparkles, ShieldCheck } from 'lucide-react'
import { DET_TYPES, SKILL_META, getSeen } from '../../lib/det/types'
import { detStats } from '../../lib/det/stats'
import { CEFR_FOR } from '../../lib/det/feedback'
import { More, panel } from './parts'

const ICONS = { Type, ListChecks, PenLine, BookOpen, Keyboard, MessageSquare, Volume2, Headphones, Mic, Image, FileText }
const SKILL_ORDER = ['reading', 'listening', 'writing', 'speaking']

const RULES = [
  'Keep your eyes on the screen while you answer. A quick glance at the keyboard is fine.',
  'Do not speak during questions that are not speaking questions. Think silently.',
  'Turn off predictive text. All spelling and grammar must be your own.',
  'Do not take notes. Use the 20 to 30 seconds of preparation time to think.',
  'Do not use written prompts or any English text that is not on the screen.',
  'Do not memorise whole answers. Memorise words, grammar and ways to structure an answer, but not entire sentences. Answers too similar to earlier test takers can be disqualified.',
  'Take the test in a quiet room with nobody else present.',
  'Do not wear headphones. Your ears must be uncovered and visible.',
  'Put phones, tablets and smartwatches in another room.',
  'Close every other program on your computer.',
]

export default function DETHome({ results = [] }) {
  const stats = useMemo(() => detStats(results), [results])

  return (
    <div className="anim-fadeUp">
      <div style={{ marginBottom: 18 }}>
        <h2 style={{ fontSize: 22, fontWeight: 900, color: 'var(--text)', marginBottom: 4 }}>Duolingo English Test</h2>
        <p style={{ color: 'var(--textM)', fontSize: 13, fontWeight: 600, lineHeight: 1.6, maxWidth: 640 }}>
          Practise every question type with real sample questions from Duolingo&apos;s official booklet. Reading and listening are marked instantly. Writing and speaking get feedback from an AI examiner.
        </p>
        {stats.sessions > 0 && (
          <p style={{ marginTop: 8, fontSize: 12, fontWeight: 800, color: 'var(--greenT)' }}>
            {stats.sessions} {stats.sessions === 1 ? 'practice session' : 'practice sessions'} so far{stats.last ? ` · last on ${new Date(stats.last).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}` : ''}
          </p>
        )}
      </div>

      <Link to="/det/quick" style={{ textDecoration: 'none', color: 'inherit', display: 'block', marginBottom: 26 }}>
        <div className="skill-card" style={{ display: 'flex', alignItems: 'center', gap: 14, borderColor: 'var(--greenBdr)', borderBottomColor: 'var(--greenD)', background: 'color-mix(in srgb, var(--green) 7%, var(--bg2))' }}>
          <div style={{ width: 52, height: 52, borderRadius: 16, background: 'var(--green)', borderBottom: '4px solid var(--greenD)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
            <Zap size={26} color="#fff" fill="#fff" />
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: 17, fontWeight: 900 }}>Quick Check</div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.5 }}>About 12 minutes. A mix of reading and listening questions, marked instantly. The best place to start.</div>
          </div>
          <ChevronRight size={20} color="var(--textM)" style={{ flexShrink: 0 }} />
        </div>
      </Link>

      {SKILL_ORDER.map(skill => {
        const types = DET_TYPES.filter(t => t.skill === skill)
        const meta = SKILL_META[skill]
        return (
          <section key={skill} style={{ marginBottom: 26 }} aria-labelledby={`det-${skill}`}>
            <h3 id={`det-${skill}`} style={{ fontSize: 12, fontWeight: 900, color: meta.text, textTransform: 'uppercase', letterSpacing: '0.9px', marginBottom: 10, display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: 3, background: meta.color }} /> {meta.label}
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(100%, 320px), 1fr))', gap: 12 }}>
              {types.map(t => <TypeCard key={t.id} t={t} meta={meta} stat={stats.byType[t.id]} />)}
            </div>
          </section>
        )
      })}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }}>
        <More title="The test rules (and why they matter for practice)" icon={ShieldCheck} color="var(--blueT)">
          <p style={{ marginBottom: 10 }}>The real test is taken at home, and it is strict. Practising in the same conditions makes test day easier. These are ten of the most commonly broken rules from Duolingo&apos;s booklet:</p>
          <ol style={{ paddingLeft: 20, display: 'flex', flexDirection: 'column', gap: 6 }}>
            {RULES.map((r, i) => <li key={i}>{r}</li>)}
          </ol>
          <p style={{ marginTop: 10 }}>The full list is at englishtest.duolingo.com/prepare/rules. The questions here are practice material: the real test has different ones, so use them to learn the formats, not to memorise answers.</p>
        </More>
      </div>

      <p style={{ fontSize: 11, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.7 }}>
        Questions and audio come from Duolingo&apos;s official sample questions booklet (March 2025), &copy; Duolingo, Inc. ELLTPulse is an independent practice site and is not affiliated with or endorsed by Duolingo. Scores and AI feedback here are practice estimates, not official Duolingo English Test scores. For a free official practice test, visit englishtest.duolingo.com.
      </p>
    </div>
  )
}

function TypeCard({ t, meta, stat }) {
  const Icon = ICONS[t.icon] || FileText
  const [open, setOpen] = useState(false)
  const seen = useMemo(() => (open && t.prefix ? getSeen(t.id) : null), [open, t])
  const needsMic = t.skill === 'speaking'
  const usesAI = t.ai === true
  const statLine = stat
    ? [`${stat.n} ${stat.n === 1 ? 'session' : 'sessions'}`, stat.avgDet ? `avg ${stat.avgDet} (${CEFR_FOR(stat.avgDet)})` : stat.avgPct != null ? `avg ${stat.avgPct}%` : null].filter(Boolean).join(' · ')
    : null

  return (
    <div className="skill-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
        <div style={{ width: 42, height: 42, borderRadius: 12, background: meta.bg, border: `2px solid color-mix(in srgb, ${meta.color} 40%, var(--border))`, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <Icon size={20} color={meta.color} />
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 16, fontWeight: 900, lineHeight: 1.3 }}>{t.title}</div>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 2 }}>{t.batch} · {t.time}</div>
        </div>
      </div>
      <p style={{ fontSize: 13, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.6 }}>{t.how}</p>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {usesAI && <Tag icon={Sparkles}>AI feedback</Tag>}
        {t.ai === 'optional' && <Tag icon={Sparkles}>AI marks your summary</Tag>}
        {needsMic && <Tag icon={Mic}>Microphone</Tag>}
        {t.id === 'interactive-listening' && <Tag icon={Volume2}>Sound on</Tag>}
        {t.id === 'listen-type' && <Tag icon={Volume2}>Sound on</Tag>}
      </div>
      {statLine && <div style={{ fontSize: 12, fontWeight: 800, color: 'var(--greenT)' }}>{statLine}</div>}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 'auto' }}>
        <Link to={`/det/${t.id}`} className="duo-btn duo-btn-green" style={{ textDecoration: 'none', width: '100%', padding: '11px 16px' }}>Practise</Link>
        {t.prefix && (
          <button type="button" className="duo-btn duo-btn-outline" onClick={() => setOpen(o => !o)} aria-expanded={open} style={{ padding: '11px 14px', width: '100%' }}>
            Choose a number <ChevronDown size={14} className="det-chev" style={{ transform: open ? 'rotate(180deg)' : 'none' }} />
          </button>
        )}
      </div>
      {open && t.prefix && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(46px, 1fr))', gap: 6 }}>
          {Array.from({ length: t.count }, (_, k) => {
            const done = seen?.has(t.prefix + (k + 1))
            return (
              <Link key={k} to={`/det/${t.id}?n=${k + 1}`} aria-label={`${t.title} number ${k + 1}${done ? ', done' : ''}`}
                style={{ textDecoration: 'none', minHeight: 44, display: 'flex', alignItems: 'center', justifyContent: 'center', borderRadius: 10, fontWeight: 900, fontSize: 13, border: `2px solid ${done ? 'var(--green)' : 'var(--border)'}`, borderBottomWidth: 3, background: done ? 'color-mix(in srgb, var(--green) 12%, var(--bg2))' : 'var(--bg2)', color: done ? 'var(--greenT)' : 'var(--text)' }}>
                {k + 1}
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Tag({ icon: Icon, children }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, padding: '3px 8px', borderRadius: 99, border: '1.5px solid var(--border)', background: 'var(--bg3)', fontSize: 11, fontWeight: 800, color: 'var(--textM)' }}>
      <Icon size={11} /> {children}
    </span>
  )
}
