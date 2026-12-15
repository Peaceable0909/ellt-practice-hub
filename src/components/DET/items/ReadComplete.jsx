import { useMemo, useRef, useState } from 'react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, panel, bodyText } from '../parts'
import { GapField, GapResult, finePointer } from './Gap'
import { fmtTime } from '../../../lib/det/text'

const LIMIT = 180

export default function ReadComplete({ item, onDone, index, count, last, meta }) {
  const gapIdx = useMemo(() => item.parts.map((p, i) => (typeof p === 'object' ? i : -1)).filter(i => i >= 0), [item])
  const [vals, setVals] = useState({})
  const [checked, setChecked] = useState(false)
  const [used, setUsed] = useState(0)
  const refs = useRef({})
  const left = useCountdown(LIMIT, { running: !checked })

  const focusGap = k => refs.current[gapIdx[k]]?.focus()
  const filled = gapIdx.filter(i => (vals[i] || '').length === item.parts[i].m.length).length
  const score = gapIdx.filter(i => vals[i] === item.parts[i].m).length
  const total = gapIdx.length
  const pct = Math.round((score / total) * 100)

  const check = () => { setUsed(LIMIT - left); setChecked(true) }

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub={`Passage ${index + 1} of ${count}`} color="var(--amberT)" right={!checked && <TimerPill left={left} />} />
      {!checked && (
        <div style={{ marginBottom: 14 }}>
          <Note>Some words are unfinished. Type the missing letters to complete each one. You move to the next word on your own.</Note>
        </div>
      )}
      <div style={panel}>
        <p style={{ ...bodyText, lineHeight: 2.2 }}>
          {item.parts.map((p, i) => {
            if (typeof p === 'string') return <span key={i}>{p}</span>
            const k = gapIdx.indexOf(i)
            return checked
              ? <GapResult key={i} prefix={p.p} missing={p.m} typed={vals[i] || ''} />
              : (
                <GapField
                  key={i} ref={el => { refs.current[i] = el }}
                  prefix={p.p} missing={p.m} value={vals[i] || ''}
                  autoFocus={k === 0 && finePointer()}
                  label={`Missing letters ${k + 1} of ${total}, the word starts with ${p.p}`}
                  onChange={v => setVals(s => ({ ...s, [i]: v }))}
                  onFull={() => focusGap(k + 1)}
                  onBack={() => focusGap(k - 1)}
                  onEnter={() => (k + 1 < total ? focusGap(k + 1) : filled === total && check())}
                />
              )
          })}
        </p>
      </div>
      {checked && (
        <div style={{ marginTop: 12, fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>
          &ldquo;{item.title}&rdquo; · Time {fmtTime(used)} of {fmtTime(LIMIT)}{used >= LIMIT ? ' (over the limit)' : ''}
        </div>
      )}
      {!checked ? (
        <ActionBar text={`${filled} of ${total} words filled in`}>
          <Btn onClick={check}>Check</Btn>
        </ActionBar>
      ) : (
        <ActionBar tone={pct >= 80 ? 'ok' : pct < 50 ? 'bad' : undefined} title={`${score} of ${total} words correct`}
          text={score === total ? 'Every word is right.' : pct >= 80 ? 'Strong work. Red words show what you typed and the correct ending.' : 'Red words show what you typed and the correct ending in green.'}>
          <Btn onClick={() => onDone({ score, total, elapsed: used })}>{last ? 'Finish' : 'Continue'}</Btn>
        </ActionBar>
      )}
    </div>
  )
}
