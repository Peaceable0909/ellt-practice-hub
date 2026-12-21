import { Lightbulb, ArrowRight } from 'lucide-react'
import { quietCard } from '../PlanBits'
import Rich from './Rich'

/** The rule, its examples and the tip. Used on the teach card of a lesson and, folded away, as "Show the rule" during practice. */
export function TeachBody({ teach }) {
  return (
    <div>
      <p style={{ fontSize: 16, lineHeight: 1.6, fontWeight: 700, color: 'var(--text)', margin: '0 0 14px' }}><Rich text={teach.intro} /></p>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {teach.rules.map((rule, i) => (
          <div key={i}>
            <div style={{ fontSize: 15, fontWeight: 900, color: 'var(--text)', marginBottom: 6 }}><Rich text={rule.head} /></div>
            <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6, margin: 0, padding: 0 }}>
              {rule.eg.map((line, j) => (
                <li key={j} style={{ padding: '9px 12px', background: 'var(--bg3)', borderLeft: '4px solid var(--green)', borderRadius: '0 12px 12px 0', fontSize: 16, lineHeight: 1.5, fontWeight: 700, color: 'var(--text)' }}>
                  <Rich text={line} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 14, padding: '11px 13px', borderRadius: 14, background: 'var(--amberBg)', border: '2px solid var(--amberBdr)' }}>
        <Lightbulb size={18} color="var(--amber)" style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
        <div style={{ fontSize: 14, lineHeight: 1.55, fontWeight: 700, color: 'var(--text)' }}><Rich text={teach.tip} color="var(--amberT)" /></div>
      </div>
    </div>
  )
}

/** The first thing in a lesson: a short rule to read before any question. */
export default function Teach({ label, title, minutes, teach, onStart, xp = null }) {
  return (
    <section aria-label="The rule" style={{ ...quietCard, padding: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 4 }}>{label}{minutes ? ` · about ${minutes} min` : ''}</div>
          <h1 style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', lineHeight: 1.2, margin: 0 }}>{title}</h1>
        </div>
        <img src="/brand/mascot.webp" alt="" width="64" height="52" style={{ display: 'block', width: 64, height: 52, flexShrink: 0 }} />
      </div>
      <TeachBody teach={teach} />
      <button type="button" className="duo-btn duo-btn-green" onClick={onStart} style={{ marginTop: 18, minHeight: 52 }}>
        Start practice <ArrowRight size={18} aria-hidden="true" />
      </button>
      <div style={{ marginTop: 10, textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
        {xp > 0 && <div data-testid="lesson-xp" style={{ marginBottom: 3, fontWeight: 900, color: 'var(--purpleT)' }}>Worth up to {xp} XP when every answer is right the first time.</div>}
        Anything you miss comes back at the end until you get it right.
      </div>
    </section>
  )
}
