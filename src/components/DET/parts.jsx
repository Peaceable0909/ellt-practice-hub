// Small shared pieces for the DET drills: timers, the sticky action bar, AI feedback card, etc.
import { useEffect, useRef, useState } from 'react'
import { Clock, Info, ChevronDown, Loader2, AlertTriangle, Lightbulb } from 'lucide-react'
import { fmtTime } from '../../lib/det/text'
import { CEFR_FOR } from '../../lib/det/feedback'
import { sfx } from '../../lib/feedback'

/**
 * Counts down from `seconds` while `running` and calls onExpire once at zero. Pausing keeps the
 * time already used; a new resetKey (or seconds) starts again from the top.
 */
export function useCountdown(seconds, { running = true, onExpire, resetKey = 0 } = {}) {
  const [left, setLeft] = useState(seconds)
  const cb = useRef(onExpire)
  cb.current = onExpire
  const used = useRef(0)                       // ms used before the current run
  const fired = useRef(false)
  const lastKey = useRef(resetKey + ':' + seconds)

  useEffect(() => {
    const key = resetKey + ':' + seconds
    if (lastKey.current !== key) { lastKey.current = key; used.current = 0; fired.current = false; setLeft(seconds) }
    if (!running) return undefined
    const t0 = Date.now()
    const tick = () => {
      const rem = Math.max(0, Math.ceil(seconds - (used.current + Date.now() - t0) / 1000))
      setLeft(rem)
      if (rem === 0 && !fired.current) { fired.current = true; cb.current?.() }
    }
    const id = setInterval(tick, 250)
    tick()
    return () => { clearInterval(id); used.current += Date.now() - t0 }
  }, [running, seconds, resetKey])

  return left
}

export function TimerPill({ left, label }) {
  const low = left > 0 && left <= 10
  const over = left === 0
  const color = over ? 'var(--coralT)' : low ? 'var(--amberT)' : 'var(--textM)'
  return (
    <span role="timer" aria-label={label || 'Time left'} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, padding: '4px 10px', borderRadius: 99, border: `2px solid ${over ? 'var(--coral)' : low ? 'var(--amber)' : 'var(--border)'}`, background: 'var(--bg2)', color, fontWeight: 900, fontSize: 13, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}>
      <Clock size={13} /> {over ? "Time's up" : fmtTime(left)}
    </span>
  )
}

/** Title row at the top of an item: small label on the left, optional timer on the right. */
export function ItemHead({ label, sub, color = 'var(--blueT)', right }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12, marginBottom: 14 }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 11, fontWeight: 900, color, textTransform: 'uppercase', letterSpacing: '0.7px' }}>{label}</div>
        {sub && <div style={{ fontSize: 13, color: 'var(--textM)', fontWeight: 700, marginTop: 2, lineHeight: 1.45 }}>{sub}</div>}
      </div>
      {right}
    </div>
  )
}

export const panel = { background: 'var(--bg2)', border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)', borderRadius: 16, padding: 16 }

export const bodyText = { fontSize: 17, lineHeight: 2, fontWeight: 600, color: 'var(--text)' }

/**
 * Sticky bar at the bottom of the screen. With a tone it doubles as the Correct / Not quite banner.
 */
export function ActionBar({ tone, title, children, text }) {
  // The banner that says Correct or Not quite also says it with a sound, once, when it appears
  useEffect(() => { if (tone === 'ok') sfx('correct'); else if (tone === 'bad') sfx('wrong') }, [tone])
  const titleColor = tone === 'ok' ? 'var(--greenT)' : tone === 'bad' ? 'var(--coralT)' : 'var(--text)'
  return (
    <div className="det-bar" data-tone={tone || undefined} role={tone ? 'status' : undefined}>
      {(title || text) && (
        <div style={{ marginBottom: 10 }}>
          {title && <div style={{ fontWeight: 900, fontSize: 17, color: titleColor }}>{title}</div>}
          {text && <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55, marginTop: 2 }}>{text}</div>}
        </div>
      )}
      <div className="det-bar-btns">{children}</div>
    </div>
  )
}

export function Btn({ children, onClick, disabled, kind = 'green', style }) {
  return (
    <button type="button" className={`duo-btn ${kind === 'green' ? 'duo-btn-green' : 'duo-btn-outline'}`} onClick={onClick} disabled={disabled} style={style}>
      {children}
    </button>
  )
}

export function Note({ children, tone = 'info', icon: Icon }) {
  const c = tone === 'warn' ? 'var(--amber)' : tone === 'bad' ? 'var(--coral)' : tone === 'ok' ? 'var(--green)' : 'var(--blue)'
  const I = Icon || (tone === 'warn' || tone === 'bad' ? AlertTriangle : Info)
  return (
    <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', borderRadius: 12, border: `2px solid color-mix(in srgb, ${c} 40%, var(--border))`, background: `color-mix(in srgb, ${c} 9%, var(--bg2))`, fontSize: 13, fontWeight: 600, color: 'var(--text)', lineHeight: 1.55 }}>
      <I size={16} color={c} style={{ flexShrink: 0, marginTop: 2 }} />
      <div style={{ minWidth: 0 }}>{children}</div>
    </div>
  )
}

export function Spinner({ label }) {
  return (
    <div role="status" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '18px 4px', color: 'var(--textM)', fontWeight: 700, fontSize: 14 }}>
      <Loader2 size={18} className="det-spin" /> {label}
    </div>
  )
}

/** A native <details> block: used for tips and the official scored examples. */
export function More({ title, children, icon: Icon = Lightbulb, color = 'var(--amberT)' }) {
  return (
    <details className="det-more" style={{ ...panel, padding: '4px 14px' }}>
      <summary style={{ color: 'var(--text)' }}>
        <Icon size={15} color={color} /> <span style={{ flex: 1 }}>{title}</span> <ChevronDown size={16} className="det-chev" color="var(--textM)" />
      </summary>
      <div style={{ padding: '4px 0 12px', fontSize: 13, fontWeight: 600, lineHeight: 1.65, color: 'var(--text)' }}>{children}</div>
    </details>
  )
}

const LEVEL_COLOR = { A1: 'var(--coral)', A2: 'var(--coral)', B1: 'var(--amber)', B2: 'var(--blue)', C1: 'var(--green)', C2: 'var(--green)' }

export function ScorePill({ score, level }) {
  const lv = level || CEFR_FOR(score)
  const c = LEVEL_COLOR[lv] || 'var(--blue)'
  return (
    <span style={{ display: 'inline-flex', alignItems: 'baseline', gap: 6, padding: '6px 14px', borderRadius: 14, border: `2px solid ${c}`, borderBottom: `4px solid ${c}`, background: `color-mix(in srgb, ${c} 10%, var(--bg2))` }}>
      <span style={{ fontSize: 26, fontWeight: 900, color: 'var(--text)', lineHeight: 1 }}>{score}</span>
      <span style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)' }}>/ 160</span>
      <span style={{ fontSize: 13, fontWeight: 900, color: 'var(--text)', marginLeft: 4 }}>{lv}</span>
    </span>
  )
}

const label = { fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }

/** AI examiner feedback. `res` is the result of gradeResponse(), or null while it is loading. */
export function FeedbackCard({ res, accent = 'var(--purple)', onRetry }) {
  if (!res) return <Spinner label="The examiner is reading your answer…" />
  if (!res.ok) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <Note tone="warn">{res.text}</Note>
        {onRetry && <div><Btn kind="outline" onClick={onRetry}>Try again</Btn></div>}
      </div>
    )
  }
  const p = res.parsed
  const structured = p && p.score && (p.strengths.length || p.improve.length || p.task)
  return (
    <div style={{ ...panel, borderColor: `color-mix(in srgb, ${accent} 45%, var(--border))`, borderBottomColor: `color-mix(in srgb, ${accent} 60%, var(--borderB))` }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div style={{ fontSize: 11, fontWeight: 900, color: accent, textTransform: 'uppercase', letterSpacing: '0.8px' }}>AI examiner feedback</div>
        {p?.score ? <ScorePill score={p.score} level={p.level} /> : null}
      </div>
      {structured ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {p.task && <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.6 }}>{p.task}</div>}
          {p.strengths.length > 0 && <FbList title="What worked" items={p.strengths} color="var(--green)" />}
          {p.improve.length > 0 && <FbList title="Fix next" items={p.improve} color="var(--amber)" />}
          {p.upgrade && (
            <div>
              <div style={label}>Stronger version</div>
              <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.6, padding: '10px 12px', borderRadius: 12, background: 'var(--bg3)', borderLeft: '4px solid var(--purple)' }}>{p.upgrade}</div>
            </div>
          )}
          {p.next && (
            <div>
              <div style={label}>Next step</div>
              <div style={{ fontSize: 14, fontWeight: 700, lineHeight: 1.6 }}>{p.next}</div>
            </div>
          )}
        </div>
      ) : (
        <div style={{ whiteSpace: 'pre-wrap', fontSize: 14, fontWeight: 600, lineHeight: 1.7 }}>{res.text}</div>
      )}
      <div style={{ marginTop: 14, fontSize: 11, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.5 }}>
        A practice estimate from an AI examiner. It is not an official Duolingo score.
      </div>
    </div>
  )
}

function FbList({ title, items, color }) {
  return (
    <div>
      <div style={label}>{title}</div>
      <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: 6 }}>
        {items.map((t, i) => (
          <li key={i} style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.6, paddingLeft: 12, borderLeft: `3px solid ${color}` }}>{t}</li>
        ))}
      </ul>
    </div>
  )
}

/** Show the official booklet's scored example for a writing or speaking item. */
export function ScoredExample({ scored, children, kind = 'response' }) {
  if (!scored) return null
  const answers = scored.answers || (scored.answer ? [scored.answer] : [])
  return (
    <More title={`See an official scored example (${scored.score} / 160)`} icon={Lightbulb}>
      {children}
      {answers.map((a, i) => (
        <div key={i} style={{ margin: '4px 0 10px' }}>
          <div style={label}>Example {kind}{answers.length > 1 ? ` ${i + 1}` : ''}</div>
          <div style={{ whiteSpace: 'pre-wrap', padding: '10px 12px', borderRadius: 12, background: 'var(--bg3)', fontSize: 14, lineHeight: 1.7 }}>{a}</div>
        </div>
      ))}
      {scored.comments && (
        <div>
          <div style={label}>Why it scored {scored.score}</div>
          <div style={{ lineHeight: 1.7 }}>{scored.comments}</div>
        </div>
      )}
      <div style={{ marginTop: 10, fontSize: 11, color: 'var(--textM)' }}>From the official Duolingo English Test sample questions booklet.</div>
    </More>
  )
}

/** Plays an <audio> element whose src we control (used for the example answer). */
export function ClipPlayer({ src }) {
  return <audio controls preload="none" src={src} style={{ width: '100%' }} />
}

/** Words of a target sentence coloured by how the typed or spoken words lined up (see alignWords). */
export function AlignedText({ ops }) {
  return (
    <>
      {ops.map((o, i) => {
        if (o.t === 'ok') return <span key={i} style={{ color: 'var(--greenT)' }}>{o.w} </span>
        if (o.t === 'near') return <span key={i} style={{ color: 'var(--amberT)' }}><s style={{ opacity: 0.8 }}>{o.u}</s> {o.w} </span>
        if (o.t === 'sub') return <span key={i} style={{ color: 'var(--coralT)' }}><s>{o.u}</s> <span style={{ color: 'var(--greenT)' }}>{o.w}</span> </span>
        if (o.t === 'miss') return <span key={i}><span style={{ color: 'var(--coralT)', borderBottom: '2px dotted var(--coral)' }} title="Missed">{o.w}</span> </span>
        return <span key={i} style={{ color: 'var(--textM)' }}><s>{o.u}</s> </span>
      })}
    </>
  )
}
