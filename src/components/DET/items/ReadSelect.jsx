import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, X } from 'lucide-react'
import { ItemHead, ActionBar, Btn, Note, panel } from '../parts'

const SECONDS = 5

export default function ReadSelect({ item, onDone, meta, last = true }) {
  const words = item.words
  const n = words.length
  const [phase, setPhase] = useState('ready')            // ready | run | review
  const [idx, setIdx] = useState(0)
  const [ans, setAns] = useState([])                      // true = "real", false = "not a word", null = ran out of time
  const [timerOn, setTimerOn] = useState(() => { try { return localStorage.getItem('det-rs-timer') !== 'off' } catch { return true } })
  const lastAnswered = useRef(-1)

  const answer = useCallback(v => {
    if (lastAnswered.current === idx) return
    lastAnswered.current = idx
    setAns(a => [...a, v])
    if (idx + 1 < n) setIdx(idx + 1)
    else setPhase('review')
  }, [idx, n])

  // Five seconds per word, like the real test (can be switched off for a gentler start)
  useEffect(() => {
    if (phase !== 'run' || !timerOn) return undefined
    const t = setTimeout(() => answer(null), SECONDS * 1000)
    return () => clearTimeout(t)
  }, [phase, idx, timerOn, answer])

  useEffect(() => {
    if (phase !== 'run') return undefined
    const onKey = e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (e.key === 'ArrowRight' || e.key.toLowerCase() === 'y') { e.preventDefault(); answer(true) }
      else if (e.key === 'ArrowLeft' || e.key.toLowerCase() === 'n') { e.preventDefault(); answer(false) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [phase, answer])

  const toggleTimer = on => {
    setTimerOn(on)
    try { localStorage.setItem('det-rs-timer', on ? 'on' : 'off') } catch { /* private mode */ }
  }

  if (phase === 'ready') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={`${n} words`} color="var(--amberT)" />
        <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <p style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.7 }}>
            You will see one word at a time. Decide whether it is a <b>real English word</b>. Some words are made up and only look real, so do not guess on words you do not know.
          </p>
          <label style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 14, fontWeight: 800, cursor: 'pointer', minHeight: 44 }}>
            <input type="checkbox" checked={timerOn} onChange={e => toggleTimer(e.target.checked)} style={{ width: 20, height: 20, accentColor: 'var(--green)' }} />
            Five-second timer for each word (as in the real test)
          </label>
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>On a keyboard: ← not a word, → real word.</div>
        </div>
        <ActionBar><Btn onClick={() => setPhase('run')}>Start</Btn></ActionBar>
      </div>
    )
  }

  if (phase === 'run') {
    const w = words[idx]
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={`Word ${idx + 1} of ${n}`} color="var(--amberT)" />
        <div className="det-timebar" aria-hidden="true">{timerOn && <i key={idx} />}</div>
        <div style={{ ...panel, margin: '16px 0', padding: '48px 16px', textAlign: 'center' }}>
          <div style={{ fontSize: 'clamp(30px, 8vw, 46px)', fontWeight: 900, letterSpacing: '0.5px', wordBreak: 'break-word' }} aria-live="polite">{w.w}</div>
          <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>Is this a real English word?</div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <button type="button" className="q-option" onClick={() => answer(false)} style={{ justifyContent: 'center', minHeight: 64, fontSize: 16, fontWeight: 900, borderColor: 'var(--coral)', color: 'var(--coralT)' }}>
            <X size={20} /> Not a word
          </button>
          <button type="button" className="q-option" onClick={() => answer(true)} style={{ justifyContent: 'center', minHeight: 64, fontSize: 16, fontWeight: 900, borderColor: 'var(--green)', color: 'var(--greenT)' }}>
            <Check size={20} /> Real word
          </button>
        </div>
      </div>
    )
  }

  // review
  const rows = words.map((w, i) => ({ ...w, said: ans[i], right: ans[i] === w.real }))
  const score = rows.filter(r => r.right).length
  const fakeSaidReal = rows.filter(r => !r.real && r.said === true)
  const realSaidFake = rows.filter(r => r.real && r.said === false)
  const timeouts = rows.filter(r => r.said === null)
  const pct = Math.round((score / n) * 100)
  const sorted = [...rows.filter(r => !r.right), ...rows.filter(r => r.right)]

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub="Round complete" color="var(--amberT)" />
      <div style={{ ...panel, textAlign: 'center', marginBottom: 14 }}>
        <div style={{ fontSize: 44, fontWeight: 900, lineHeight: 1 }}>{score}<span style={{ fontSize: 20, color: 'var(--textM)' }}> / {n}</span></div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', marginTop: 6 }}>words judged correctly</div>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
        {fakeSaidReal.length > 0 && <Note tone="warn">You called {fakeSaidReal.length} made-up {fakeSaidReal.length === 1 ? 'word' : 'words'} real ({fakeSaidReal.map(r => r.w).join(', ')}). This is the costly mistake: only choose &ldquo;real&rdquo; for words you are sure about.</Note>}
        {realSaidFake.length > 0 && <Note>You marked {realSaidFake.length} real {realSaidFake.length === 1 ? 'word' : 'words'} as not a word ({realSaidFake.map(r => r.w).join(', ')}). Add them to your vocabulary list.</Note>}
        {timeouts.length > 0 && <Note>{timeouts.length} {timeouts.length === 1 ? 'word ran' : 'words ran'} out of time. Practise answering faster, or switch the timer off while you build vocabulary.</Note>}
        {score === n && <Note tone="ok">Perfect round.</Note>}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {sorted.map((r, i) => (
          <span key={i} title={r.real ? 'Real word' : 'Not a word'} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 10, fontWeight: 800, fontSize: 14, border: `2px solid ${r.right ? 'var(--border)' : 'var(--coral)'}`, background: r.right ? 'var(--bg2)' : 'color-mix(in srgb, var(--coral) 12%, var(--bg2))', color: r.right ? 'var(--textM)' : 'var(--coralT)' }}>
            {r.right ? <Check size={13} color="var(--green)" /> : <X size={13} />} {r.w}
            <span style={{ fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.4px', opacity: 0.8 }}>{r.real ? 'real' : 'fake'}</span>
          </span>
        ))}
      </div>
      <ActionBar tone={pct >= 80 ? 'ok' : pct < 50 ? 'bad' : undefined} title={`${score} of ${n} correct`}>
        <Btn onClick={() => onDone({ score, total: n, extra: { fakeSaidReal: fakeSaidReal.length, realSaidFake: realSaidFake.length, timeouts: timeouts.length } })}>{last ? 'Finish' : 'Continue'}</Btn>
      </ActionBar>
    </div>
  )
}
