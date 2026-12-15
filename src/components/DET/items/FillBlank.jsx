import { useState } from 'react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, panel } from '../parts'
import { GapField, GapResult, finePointer } from './Gap'

const LIMIT = 20

export default function FillBlank({ item, onDone, index, count, last, meta }) {
  const [val, setVal] = useState('')
  const [checked, setChecked] = useState(false)
  const [used, setUsed] = useState(0)
  const left = useCountdown(LIMIT, { running: !checked })
  const full = val.length === item.m.length
  const ok = val === item.m

  const check = () => { setUsed(LIMIT - left); setChecked(true) }

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub={`Sentence ${index + 1} of ${count} · type the missing letters`} color="var(--amberT)" right={!checked && <TimerPill left={left} />} />
      <div style={{ ...panel, padding: '26px 18px' }}>
        <p style={{ fontSize: 21, lineHeight: 2, fontWeight: 700 }}>
          {item.before}
          {checked
            ? <GapResult prefix={item.p} missing={item.m} typed={val} />
            : <GapField prefix={item.p} missing={item.m} value={val} onChange={setVal} onEnter={() => full && check()} autoFocus={finePointer()} label={`Missing letters, the word starts with ${item.p}`} />}
          {item.after}
        </p>
      </div>
      {!checked ? (
        <ActionBar>
          <Btn onClick={check} disabled={!val}>Check</Btn>
        </ActionBar>
      ) : (
        <ActionBar tone={ok ? 'ok' : 'bad'} title={ok ? 'Correct!' : 'Not quite'}
          text={ok ? undefined : <>The word is <b>{item.p}{item.m}</b>.</>}>
          <Btn onClick={() => onDone({ score: ok ? 1 : 0, total: 1, elapsed: used })}>{last ? 'Finish' : 'Continue'}</Btn>
        </ActionBar>
      )}
    </div>
  )
}
