import { useMemo, useRef, useState } from 'react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, FeedbackCard, ScoredExample, panel } from '../parts'
import { gradeResponse } from '../../../lib/det/feedback'
import { wordCount, sample } from '../../../lib/det/text'

// Time limits and AI task names come from the official booklet's key information.
const CFG = {
  'photo-write':         { fb: 'write-photo',         plan: 0,  seconds: 60,  min: 5,  color: 'var(--purpleT)' },
  'writing-sample':      { fb: 'writing-sample',      plan: 30, seconds: 300, min: 20, color: 'var(--purpleT)' },
  'interactive-writing': { fb: 'interactive-writing', plan: 0,  seconds: 300, min: 20, second: 180, color: 'var(--purpleT)' },
}

export default function WritingTask({ item, onDone, meta }) {
  const cfg = CFG[meta.id]
  const [phase, setPhase] = useState('ready')       // ready | plan | write | write2 | grade
  const [a1, setA1] = useState('')
  const [a2, setA2] = useState('')
  const [fb, setFb] = useState(null)                 // null while loading
  const started = useRef(Date.now())
  const followUp = useMemo(() => (meta.id === 'interactive-writing'
    ? (item.scored ? item.followUps[item.scored.followUp] : sample(item.followUps, 1)[0])
    : null), [item, meta.id])

  const secondRound = phase === 'write2'
  const limit = secondRound ? cfg.second : cfg.seconds
  const planLeft = useCountdown(cfg.plan || 1, { running: phase === 'plan', onExpire: () => setPhase('write') })
  const left = useCountdown(limit, { running: phase === 'write' || phase === 'write2', resetKey: phase })

  const text = secondRound ? a2 : a1
  const words = wordCount(text)
  const imageUrl = meta.id === 'photo-write' ? item.img : undefined

  const grade = async (t1 = a1, t2 = a2) => {
    setPhase('grade'); setFb(null)
    const parts = meta.id === 'photo-write' ? [['Test taker description', t1, true]]
      : meta.id === 'writing-sample' ? [['Question', item.prompt], ['Test taker answer', t1, true]]
      : [['First question', item.prompt], ['First answer', t1, true], ['Follow-up question', followUp], ['Follow-up answer', t2, true]]
    setFb(await gradeResponse(cfg.fb, parts, { imageUrl }))
  }

  const submit = () => {
    if (meta.id === 'interactive-writing' && phase === 'write') { setPhase('write2'); return }
    grade()
  }

  const finish = () => {
    const parsed = fb?.ok ? fb.parsed : null
    onDone({
      ai: parsed?.score ? parsed : null, unscored: !parsed?.score,
      raw: fb?.text, response: meta.id === 'interactive-writing' ? [a1, a2] : [a1],
      elapsed: Math.round((Date.now() - started.current) / 1000),
    })
  }

  // ---- ready -------------------------------------------------------------------------------------
  if (phase === 'ready') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={meta.time} color={cfg.color} />
        <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <p style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.7 }}>{meta.how}</p>
          <p style={{ fontSize: 13, fontWeight: 600, lineHeight: 1.7, color: 'var(--textM)' }}>{meta.tips}</p>
          <Note>Spell check and autocorrect are off, as in the real test. An AI examiner will read your answer and give feedback.</Note>
        </div>
        <ActionBar><Btn onClick={() => { started.current = Date.now(); setPhase(cfg.plan ? 'plan' : 'write') }}>{cfg.plan ? 'Start planning' : 'Start'}</Btn></ActionBar>
      </div>
    )
  }

  // ---- plan (writing sample) ----------------------------------------------------------------------
  if (phase === 'plan') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub="Plan your answer" color={cfg.color} right={<TimerPill left={planLeft} label="Planning time left" />} />
        <div style={panel}><p style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.7 }}>{item.prompt}</p></div>
        <div style={{ marginTop: 12 }}><Note>Think about your main idea and one or two examples. The real test asks you not to take notes.</Note></div>
        <ActionBar><Btn onClick={() => setPhase('write')}>Start writing now</Btn></ActionBar>
      </div>
    )
  }

  // ---- write ---------------------------------------------------------------------------------------
  if (phase === 'write' || phase === 'write2') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={meta.id === 'interactive-writing' ? (secondRound ? 'Follow-up question' : 'Question 1 of 2') : 'Write your answer'} color={cfg.color} right={<TimerPill left={left} />} />
        {meta.id === 'photo-write' && (
          <div style={{ ...panel, padding: 10, marginBottom: 12, textAlign: 'center' }}>
            <img src={item.img} alt="Describe this photo" style={{ maxWidth: '100%', maxHeight: 360, borderRadius: 12, display: 'block', margin: '0 auto' }} />
            <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>Write as much as you can about this photo.</div>
          </div>
        )}
        {meta.id !== 'photo-write' && (
          <div style={{ ...panel, marginBottom: 12, background: 'var(--bg3)' }}>
            {secondRound && <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginBottom: 8, lineHeight: 1.5 }}>Your first answer: &ldquo;{a1.length > 140 ? a1.slice(0, 140) + '…' : a1}&rdquo;</div>}
            <p style={{ fontSize: 18, fontWeight: 800, lineHeight: 1.6 }}>{secondRound ? followUp : item.prompt}</p>
          </div>
        )}
        <textarea
          key={phase} value={text} onChange={e => (secondRound ? setA2 : setA1)(e.target.value)} rows={meta.id === 'photo-write' ? 5 : 9}
          placeholder="Start typing…" aria-label="Your answer"
          spellCheck={false} autoCorrect="off" autoCapitalize="sentences" autoComplete="off" autoFocus
          style={{ fontSize: 16 }}
        />
        {left === 0 && <div style={{ marginTop: 8 }}><Note tone="warn">Time is up. In the real test your answer would be sent now. Finish your sentence and submit.</Note></div>}
        <ActionBar text={`${words} ${words === 1 ? 'word' : 'words'}${words < cfg.min ? ` · write at least ${cfg.min}` : ''}`}>
          <Btn onClick={submit} disabled={words < cfg.min}>{meta.id === 'interactive-writing' && !secondRound ? 'Next question' : 'Submit'}</Btn>
        </ActionBar>
      </div>
    )
  }

  // ---- grade ---------------------------------------------------------------------------------------
  const scored = item.scored
  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub="Feedback" color={cfg.color} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <FeedbackCard res={fb} accent="var(--purple)" onRetry={() => grade()} />
        <div style={panel}>
          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Your answer ({wordCount(a1) + (a2 ? wordCount(a2) : 0)} words)</div>
          <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>{a1}</p>
          {a2 && <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.75, whiteSpace: 'pre-wrap', marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>{a2}</p>}
        </div>
        <ScoredExample scored={scored} kind="answer" />
      </div>
      <ActionBar>
        <Btn onClick={finish} disabled={fb === null}>{fb && !fb.ok ? 'Finish without feedback' : 'Finish'}</Btn>
      </ActionBar>
    </div>
  )
}
