import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, X, ArrowRight } from 'lucide-react'
import { CATEGORIES, questionsFor, resultRow } from '../../lib/daily5'
import { BlankStem } from './parts'
import SoundToggle from './SoundToggle'
import { sfx } from '../../lib/feedback'

// The five questions, one at a time, with the answer and a short reason straight after each one.
// Loaded on demand (it carries the question bank), so the rest of the app does not pay for it.

const LETTERS = ['A', 'B', 'C', 'D']

export default function Daily5Quiz({ dateKey, onFinish, onQuit }) {
  const questions = useMemo(() => questionsFor(dateKey), [dateKey])
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState([])        // the option chosen for each question already finished
  const [chosen, setChosen] = useState(null)    // the option chosen for this question, while its answer is showing
  const nextRef = useRef(null)
  const headRef = useRef(null)

  const q = questions[index]
  const last = index === questions.length - 1
  const answered = chosen !== null
  const right = answered && chosen === q.answer
  const label = CATEGORIES.find(c => c.key === q.cat)?.label || ''

  // Keyboard and screen-reader users: land on the Next button once the answer shows, and on the question when a new one opens
  useEffect(() => { if (answered) nextRef.current?.focus() }, [answered])
  useEffect(() => { if (index > 0) headRef.current?.focus({ preventScroll: true }) }, [index])

  function next() {
    const all = [...picks, chosen]
    if (last) { onFinish({ row: resultRow(dateKey, questions, all), picks: all }); return }
    setPicks(all)
    setIndex(index + 1)
    setChosen(null)
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 12 }}>
        <div aria-hidden="true" style={{ display: 'flex', gap: 5, flex: 1, maxWidth: 220 }}>
          {questions.map((_, i) => {
            const state = i < index ? (picks[i] === questions[i].answer ? 'ok' : 'bad') : i === index ? 'now' : 'todo'
            const bg = { ok: 'var(--green)', bad: 'var(--coral)', now: 'var(--amber)', todo: 'var(--bg3)' }[state]
            return <div key={i} style={{ flex: 1, height: 8, borderRadius: 99, background: bg, transition: 'background .3s' }} />
          })}
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <SoundToggle />
          {onQuit && (
            <button type="button" onClick={onQuit} style={{ background: 'none', border: 'none', color: 'var(--textM)', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 12, cursor: 'pointer', minHeight: 40, padding: '0 6px' }}>
              Leave
            </button>
          )}
        </div>
      </div>

      <div ref={headRef} tabIndex={-1} style={{ outline: 'none' }}>
        <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 8 }}>
          Question {index + 1} of {questions.length} · {label}
        </div>

        {q.passage && (
          <blockquote style={{ margin: '0 0 12px', padding: '12px 14px', borderLeft: '4px solid var(--blue)', background: 'var(--bg3)', borderRadius: '0 12px 12px 0', fontSize: 15, lineHeight: 1.6, color: 'var(--text)', fontWeight: 600 }}>
            {q.passage}
          </blockquote>
        )}

        <div style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.5, color: 'var(--text)', marginBottom: 16 }}>
          <BlankStem q={q} filled={answered ? q.options[q.answer] : ''} />
        </div>
      </div>

      {/* Keyed by the question, so the buttons are new elements each time and the colours of the last answer never fade into the next question */}
      <div key={q.id} role="group" aria-label="Answers" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 14 }}>
        {q.options.map((opt, i) => {
          const isRight = answered && i === q.answer
          const isWrong = answered && i === chosen && i !== q.answer
          const style = {
            textAlign: 'left', fontFamily: 'Nunito, sans-serif', fontSize: 16, lineHeight: 1.4, minHeight: 52, color: 'var(--text)',
            ...(isRight ? { borderColor: 'var(--green)', background: 'var(--greenBg)', color: 'var(--text)' } : {}),
            ...(isWrong ? { borderColor: 'var(--coral)', background: 'var(--coralBg)', color: 'var(--text)' } : {}),
            ...(answered && !isRight && !isWrong ? { opacity: 0.6, cursor: 'default' } : {}),
            ...(answered ? { cursor: 'default' } : {}),
          }
          return (
            <button key={i} type="button" className="q-option" disabled={answered} onClick={() => { setChosen(i); sfx(i === q.answer ? 'correct' : 'wrong') }} style={style}
              aria-label={`${LETTERS[i]}: ${opt}${isRight ? ', correct answer' : isWrong ? ', your answer, not correct' : ''}`}>
              <span aria-hidden="true" style={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900,
                background: isRight ? 'var(--green)' : isWrong ? 'var(--coral)' : 'var(--bg3)', color: isRight || isWrong ? '#fff' : 'var(--textM)', border: '2px solid transparent' }}>
                {isRight ? <Check size={15} strokeWidth={3} /> : isWrong ? <X size={15} strokeWidth={3} /> : LETTERS[i]}
              </span>
              <span style={{ flex: 1, minWidth: 0 }}>{opt}</span>
            </button>
          )
        })}
      </div>

      <div aria-live="polite">
        {answered && (
          <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 14, border: `2px solid ${right ? 'var(--green)' : 'var(--coral)'}`, background: right ? 'var(--greenBg)' : 'var(--coralBg)' }}>
            <div style={{ fontSize: 15, fontWeight: 900, color: right ? 'var(--greenT)' : 'var(--coralT)', marginBottom: 4 }}>
              {right ? 'Correct!' : `Not quite. The answer is "${q.options[q.answer]}".`}
            </div>
            <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--text)' }}>{q.why}</div>
          </div>
        )}
      </div>

      {answered && (
        <button ref={nextRef} type="button" className="duo-btn duo-btn-green" onClick={next} style={{ minHeight: 52 }}>
          {last ? 'See my result' : 'Next question'} <ArrowRight size={18} />
        </button>
      )}
    </div>
  )
}
