import { useEffect, useMemo, useRef, useState } from 'react'
import { Check, X, RotateCcw } from 'lucide-react'
import { optionsFor, wordBank, isCorrect, modelAnswer } from '../../lib/learn/engine'
import { BlankStem } from '../game/parts'

// One exercise at a time. The three kinds share a contract: the student answers once, `onAnswer(ok, response)` is called, and the
// parent then passes `result` ({ ok, response }) so the exercise can show what was right. The parent gives each asking its own
// `key`, so nothing carries over from the last question (or from the same question being asked again).

const LETTERS = ['A', 'B', 'C', 'D']

const passageStyle = { margin: '0 0 12px', padding: '12px 14px', borderLeft: '4px solid var(--blue)', background: 'var(--bg3)', borderRadius: '0 12px 12px 0', fontSize: 15, lineHeight: 1.6, color: 'var(--text)', fontWeight: 600 }
const stemStyle = { fontSize: 18, fontWeight: 800, lineHeight: 1.5, color: 'var(--text)', marginBottom: 16 }

function ChooseView({ ex, seed, result, onAnswer }) {
  const options = useMemo(() => optionsFor(ex, seed), [ex, seed])
  const answered = !!result
  const right = modelAnswer(ex)
  return (
    <div>
      {ex.passage && <blockquote style={passageStyle}>{ex.passage}</blockquote>}
      <div style={stemStyle}><BlankStem q={ex} filled={answered ? right : ''} /></div>
      <div role="group" aria-label="Answers" style={{ display: 'flex', flexDirection: 'column', gap: 9, marginBottom: 14 }}>
        {options.map((opt, i) => {
          const isRight = answered && opt === right
          const isWrong = answered && opt === result.response && opt !== right
          const style = {
            textAlign: 'left', fontFamily: 'Nunito, sans-serif', fontSize: 16, lineHeight: 1.4, minHeight: 52, color: 'var(--text)',
            ...(isRight ? { borderColor: 'var(--green)', background: 'var(--greenBg)' } : {}),
            ...(isWrong ? { borderColor: 'var(--coral)', background: 'var(--coralBg)' } : {}),
            ...(answered && !isRight && !isWrong ? { opacity: 0.6 } : {}),
            ...(answered ? { cursor: 'default' } : {}),
          }
          return (
            <button key={opt} type="button" className="q-option" disabled={answered} onClick={() => onAnswer(isCorrect(ex, opt), opt)} style={style}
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
    </div>
  )
}

function TypeView({ ex, result, onAnswer }) {
  const [value, setValue] = useState('')
  const inputRef = useRef(null)
  const answered = !!result
  useEffect(() => { if (!answered) inputRef.current?.focus({ preventScroll: true }) }, [answered])
  const submit = () => { if (value.trim() && !answered) onAnswer(isCorrect(ex, value), value) }
  const tone = !answered ? 'var(--border)' : result.ok ? 'var(--green)' : 'var(--coral)'
  return (
    <div>
      {ex.passage && <blockquote style={passageStyle}>{ex.passage}</blockquote>}
      <div style={stemStyle}><BlankStem q={ex} filled={answered ? modelAnswer(ex) : ''} /></div>
      <label htmlFor="learn-typed" style={{ display: 'block', fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 6 }}>Type the missing word or words</label>
      <input id="learn-typed" ref={inputRef} type="text" value={value} readOnly={answered} onChange={e => setValue(e.target.value)}
        onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); submit() } }}
        autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false} placeholder="Your answer"
        style={{ fontSize: 18, fontWeight: 800, minHeight: 52, borderColor: tone, background: answered ? (result.ok ? 'var(--greenBg)' : 'var(--coralBg)') : undefined }} />
      {!answered && (
        <button type="button" className="duo-btn duo-btn-green" onClick={submit} disabled={!value.trim()} style={{ marginTop: 12, minHeight: 52, opacity: value.trim() ? 1 : 0.5 }}>
          Check
        </button>
      )}
    </div>
  )
}

function ArrangeView({ ex, seed, result, onAnswer }) {
  const bank = useMemo(() => wordBank(ex, seed), [ex, seed])
  const [placed, setPlaced] = useState([])               // tile ids, in the order the student put them
  const answered = !!result
  const byId = useMemo(() => new Map(bank.map(t => [t.id, t])), [bank])
  const left = bank.filter(t => !placed.includes(t.id))
  const words = placed.map(id => byId.get(id).text)

  const place = id => { if (!answered) setPlaced(p => [...p, id]) }
  const remove = id => { if (!answered) setPlaced(p => p.filter(x => x !== id)) }
  const submit = () => { if (placed.length >= 2 && !answered) onAnswer(isCorrect(ex, words), words) }

  const tile = { fontFamily: 'Nunito, sans-serif', fontSize: 17, fontWeight: 800, minHeight: 46, padding: '0 14px', borderRadius: 12, cursor: 'pointer', color: 'var(--text)',
    background: 'var(--bg2)', border: '2px solid var(--border)', borderBottom: '4px solid var(--borderB)' }
  const tone = !answered ? null : result.ok ? { borderColor: 'var(--green)', background: 'var(--greenBg)' } : { borderColor: 'var(--coral)', background: 'var(--coralBg)' }

  return (
    <div>
      <div style={{ ...stemStyle, marginBottom: 12 }}>{ex.q}</div>
      <div role="group" aria-label="Your sentence" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignContent: 'flex-start', minHeight: 74, padding: '12px 10px', marginBottom: 12, borderRadius: 14, border: `2px dashed ${answered ? (result.ok ? 'var(--green)' : 'var(--coral)') : 'var(--borderB)'}`, background: 'var(--bg)' }}>
        {placed.length === 0 && <span style={{ alignSelf: 'center', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>Tap the words below to build the sentence</span>}
        {placed.map(id => (
          <button key={id} type="button" onClick={() => remove(id)} disabled={answered} style={{ ...tile, ...(tone || {}) }}
            aria-label={answered ? byId.get(id).text : `${byId.get(id).text}, tap to take it out`}>
            {byId.get(id).text}
          </button>
        ))}
      </div>
      <div role="group" aria-label="Words to choose from" style={{ display: 'flex', flexWrap: 'wrap', gap: 8, minHeight: 54, marginBottom: 14 }}>
        {left.map(t => (
          <button key={t.id} type="button" onClick={() => place(t.id)} disabled={answered} style={tile} aria-label={`${t.text}, tap to add it`}>{t.text}</button>
        ))}
      </div>
      {!answered && (
        <div style={{ display: 'flex', gap: 10 }}>
          <button type="button" className="duo-btn duo-btn-outline" onClick={() => setPlaced([])} disabled={!placed.length} style={{ flex: '0 0 auto', width: 'auto', minHeight: 52, opacity: placed.length ? 1 : 0.5 }} aria-label="Clear the sentence">
            <RotateCcw size={16} aria-hidden="true" />
          </button>
          <button type="button" className="duo-btn duo-btn-green" onClick={submit} disabled={placed.length < 2} style={{ flex: 1, minHeight: 52, opacity: placed.length >= 2 ? 1 : 0.5 }}>
            Check
          </button>
        </div>
      )}
    </div>
  )
}

export default function Exercise({ ex, seed, result, onAnswer }) {
  if (ex.type === 'type') return <TypeView ex={ex} result={result} onAnswer={onAnswer} />
  if (ex.type === 'arrange') return <ArrangeView ex={ex} seed={seed} result={result} onAnswer={onAnswer} />
  return <ChooseView ex={ex} seed={seed} result={result} onAnswer={onAnswer} />
}
