import { useMemo, useRef, useState } from 'react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, panel, bodyText } from '../parts'
import { shuffleOptions, spanScore } from '../../../lib/det/text'

const LIMIT = 450   // the booklet allows 7-8 minutes for the six tasks
const STEPS = ['Complete the sentences', 'Complete the passage', 'Highlight the answer', 'Highlight the answer', 'Identify the idea', 'Title the passage']

export default function InteractiveReading({ item, onDone, meta, last: lastInSession = true }) {
  const [step, setStep] = useState(0)
  const [results, setResults] = useState([])
  const started = useRef(Date.now())
  const left = useCountdown(LIMIT)

  const prepared = useMemo(() => ({
    gap: shuffleOptions(item.gap.options, item.gap.answer),
    idea: shuffleOptions(item.idea.options, item.idea.answer),
    title: shuffleOptions(item.title.options, item.title.answer),
    words: item.passage.trim().split(/\s+/),
  }), [item])

  const next = r => {
    const all = [...results, r]
    if (step < STEPS.length - 1) { setResults(all); setStep(step + 1); return }
    onDone({
      score: all.reduce((s, x) => s + x.score, 0),
      total: all.reduce((s, x) => s + x.total, 0),
      elapsed: Math.round((Date.now() - started.current) / 1000),
    })
  }

  const lastStep = step === STEPS.length - 1
  const hl = item.highlights[step - 2]

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub={`Task ${step + 1} of ${STEPS.length} · ${STEPS[step]}`} color="var(--amberT)" right={<TimerPill left={left} />} />
      <div style={{ display: 'flex', gap: 4, marginBottom: 16 }} aria-hidden="true">
        {STEPS.map((_, i) => <div key={i} style={{ flex: 1, height: 6, borderRadius: 99, background: i < step ? 'var(--green)' : i === step ? 'var(--amber)' : 'var(--bg3)' }} />)}
      </div>

      {step === 0 && <BlanksTask key="b" data={item.blanks} onNext={next} />}
      {step === 1 && <GapTask key="g" data={item.gap} prepared={prepared.gap} onNext={next} />}
      {(step === 2 || step === 3) && <HighlightTask key={'h' + step} words={prepared.words} hl={hl} onNext={next} />}
      {step === 4 && <ChoiceTask key="i" kind="idea" passage={item.passage} prompt="Which sentence best expresses the main idea of the passage?" prepared={prepared.idea} onNext={next} />}
      {lastStep && <ChoiceTask key="t" kind="title" passage={item.passage} prompt="Choose the best title for the passage." prepared={prepared.title} onNext={next} last={lastInSession} />}
    </div>
  )
}

/** Banner + button for one task: Check first, then Continue. */
function TaskBar({ canCheck, checked, score, total, okText, badText, last, onCheck, onNext }) {
  if (!checked) return <ActionBar><Btn onClick={onCheck} disabled={!canCheck}>Check</Btn></ActionBar>
  const ok = score === total
  const none = score === 0
  return (
    <ActionBar tone={ok ? 'ok' : none ? 'bad' : undefined} title={ok ? 'Correct!' : total > 1 ? `${score} of ${total} correct` : 'Not quite'} text={ok ? okText : badText}>
      <Btn onClick={() => onNext({ score, total })}>{last ? 'Finish' : 'Continue'}</Btn>
    </ActionBar>
  )
}

// ---- 1. Complete the sentences: a paragraph with drop-downs -------------------------------
function BlanksTask({ data, onNext }) {
  const pieces = useMemo(() => data.text.split(/\{(\d+)\}/), [data])
  const n = data.answers.length
  const [vals, setVals] = useState({})
  const [checked, setChecked] = useState(false)
  const score = data.answers.filter((a, k) => vals[k] === a).length

  return (
    <>
      {!checked && <div style={{ marginBottom: 12 }}><Note>Choose the best word for each blank.</Note></div>}
      <div style={panel}>
        <p style={{ ...bodyText, lineHeight: 2.3 }}>
          {pieces.map((t, i) => {
            if (i % 2 === 0) return <span key={i}>{t}</span>
            const k = Number(t) - 1
            const state = !checked ? '' : vals[k] === data.answers[k] ? 'ok' : 'bad'
            return (
              <span key={i} style={{ whiteSpace: 'nowrap' }}>
                <select
                  className={`det-sel ${state}`} value={vals[k] ?? ''} disabled={checked} aria-label={`Blank ${k + 1} of ${n}`}
                  onChange={e => setVals(v => ({ ...v, [k]: Number(e.target.value) }))}
                >
                  <option value="" disabled>choose…</option>
                  {data.options[k].map((o, j) => <option key={j} value={j}>{o}</option>)}
                </select>
                {state === 'bad' && <span className="det-gap-done ok" style={{ marginLeft: 2 }}>{data.options[k][data.answers[k]]}</span>}
              </span>
            )
          })}
        </p>
      </div>
      <TaskBar canCheck={Object.keys(vals).length === n} checked={checked} score={score} total={n}
        okText="Every blank is right." badText="The right word is shown in green after each wrong choice."
        onCheck={() => setChecked(true)} onNext={onNext} />
    </>
  )
}

// ---- shared option list ---------------------------------------------------------------------
function OptionList({ options, value, onPick, checked, answer }) {
  return (
    <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      {options.map((o, i) => {
        const cls = checked ? (i === answer ? 'correct' : i === value ? 'incorrect' : '') : value === i ? 'selected' : ''
        return (
          <button key={i} type="button" role="radio" aria-checked={value === i} disabled={checked} className={`q-option ${cls}`}
            onClick={() => onPick(i)} style={{ textAlign: 'left', alignItems: 'flex-start', lineHeight: 1.55, fontWeight: 700, color: cls ? undefined : 'var(--text)', cursor: checked ? 'default' : 'pointer' }}>
            <span style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 8, border: '2px solid currentColor', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, opacity: 0.8 }}>{String.fromCharCode(65 + i)}</span>
            <span style={{ flex: 1, minWidth: 0 }}>{o}</span>
          </button>
        )
      })}
    </div>
  )
}

// ---- 2. Complete the passage: pick the sentence that fits the gap -------------------------
function GapTask({ data, prepared, onNext }) {
  const [pick, setPick] = useState(null)
  const [checked, setChecked] = useState(false)
  const score = pick === prepared.answer ? 1 : 0

  return (
    <>
      <div style={panel}>
        <p style={bodyText}>{data.before}</p>
        <div style={{ margin: '14px 0', padding: 12, borderRadius: 14, border: '2px dashed var(--blueBdr)', background: 'color-mix(in srgb, var(--blue) 6%, var(--bg2))' }}>
          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--blueT)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 10 }}>Which sentence fits here?</div>
          <OptionList options={prepared.options} value={pick} onPick={setPick} checked={checked} answer={prepared.answer} />
        </div>
        <p style={bodyText}>{data.after}</p>
      </div>
      <TaskBar canCheck={pick != null} checked={checked} score={score} total={1}
        okText="That sentence follows from what comes before and leads into what comes after." badText="The green sentence connects the sentences before and after the gap."
        onCheck={() => setChecked(true)} onNext={onNext} />
    </>
  )
}

// ---- 3 and 4. Highlight the answer: tap the first and last word ---------------------------
function HighlightTask({ words, hl, onNext }) {
  const [sel, setSel] = useState(null)       // { a, b, first } (first = waiting for the second tap)
  const [checked, setChecked] = useState(false)
  const key = [hl.start, hl.end]
  const range = sel ? [Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)] : null
  const f1 = range ? spanScore(range, key) : 0
  const score = f1 >= 0.6 ? 1 : 0

  const tap = i => {
    if (checked) return
    if (!sel || !sel.first) setSel({ a: i, b: i, first: true })
    else setSel({ a: sel.a, b: i, first: false })
  }

  const hint = !sel ? 'Tap the first word of the answer.'
    : sel.first ? 'Now tap the last word of the answer. If the answer is a single word, press Check.'
    : 'Tap any word to start again.'

  return (
    <>
      <div style={{ ...panel, marginBottom: 12, background: 'var(--bg3)' }}>
        <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 4 }}>Question</div>
        <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.5 }}>{hl.q}</div>
      </div>
      <div style={panel}>
        <p style={{ ...bodyText, lineHeight: 2.2 }}>
          {words.map((w, i) => {
            const inKey = i >= key[0] && i <= key[1]
            const inSel = range && i >= range[0] && i <= range[1]
            const cls = checked ? (inKey ? 'key' : inSel ? 'miss' : '') : inSel ? `sel${sel.first && i === sel.a ? ' anchor' : ''}` : ''
            return <span key={i}><button type="button" className={`det-w ${cls}`} disabled={checked} onClick={() => tap(i)}>{w}</button>{' '}</span>
          })}
        </p>
      </div>
      <div style={{ marginTop: 10, fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>
        {checked ? 'Green is the answer. Red marks words you selected that are not part of it.' : hint}
      </div>
      <TaskBar canCheck={!!sel} checked={checked} score={score} total={1}
        okText={f1 === 1 ? 'Exactly right.' : 'Your highlight covers the answer.'} badText={<>The answer is: <b>{words.slice(key[0], key[1] + 1).join(' ')}</b></>}
        onCheck={() => setChecked(true)} onNext={onNext} />
    </>
  )
}

// ---- 5 and 6. Identify the idea, Title the passage ----------------------------------------
function ChoiceTask({ kind, passage, prompt, prepared, onNext, last }) {
  const [pick, setPick] = useState(null)
  const [checked, setChecked] = useState(false)
  const score = pick === prepared.answer ? 1 : 0
  return (
    <>
      <div style={{ ...panel, marginBottom: 14 }}>
        <p style={{ ...bodyText, fontSize: 16, lineHeight: 1.85 }}>{passage}</p>
      </div>
      <div style={{ fontSize: 16, fontWeight: 900, marginBottom: 10 }}>{prompt}</div>
      <OptionList options={prepared.options} value={pick} onPick={setPick} checked={checked} answer={prepared.answer} />
      <TaskBar canCheck={pick != null} checked={checked} score={score} total={1} last={last}
        okText={kind === 'idea' ? 'The main idea covers the whole passage, not just one detail.' : 'A good title fits the whole passage.'}
        badText={kind === 'idea' ? 'The green sentence covers the whole passage, not just one detail.' : 'The green title fits the whole passage best.'}
        onCheck={() => setChecked(true)} onNext={onNext} />
    </>
  )
}
