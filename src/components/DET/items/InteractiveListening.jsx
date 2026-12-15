import { useEffect, useMemo, useRef, useState } from 'react'
import { Eye, EyeOff, Headphones, RotateCcw, SkipForward, Users } from 'lucide-react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, Spinner, FeedbackCard, More, panel } from '../parts'
import { useTTS } from '../../../lib/det/speech'
import { gradeResponse } from '../../../lib/det/feedback'
import { wordCount } from '../../../lib/det/text'

const SUMMARY_SECONDS = 75

/** Chrome stops long utterances after about 15 seconds, so each line is spoken a sentence at a time. */
const sentences = text => text.match(/[^.!?]+[.!?]*\s*/g) || [text]

export default function InteractiveListening({ item, onDone, meta, last = true }) {
  const tts = useTTS()
  const [phase, setPhase] = useState('intro')          // intro | convo | summary | review
  const [ti, setTi] = useState(0)                        // active turn
  const [picks, setPicks] = useState({})                 // turn index -> chosen option
  const [draft, setDraft] = useState(null)               // option highlighted but not sent yet
  const [showText, setShowText] = useState(false)
  const [summary, setSummary] = useState('')
  const [fb, setFb] = useState(undefined)                // undefined: not asked, null: loading, object: result
  const skip = useRef(false)
  const started = useRef(Date.now())
  const voice = item.n % 4

  const turns = item.turns
  const youIdx = useMemo(() => turns.map((t, i) => (t.who === 'you' ? i : -1)).filter(i => i >= 0), [turns])
  const textMode = !tts.supported || showText
  const youLabel = item.with === 'professor' ? 'a professor' : 'a classmate'

  // Partner turns: read the line aloud, then move on. Without speech synthesis the line is shown as
  // text and the student presses Continue.
  const turn = turns[ti]
  useEffect(() => {
    if (phase !== 'convo') return undefined
    if (ti >= turns.length) { setPhase('summary'); return undefined }
    if (turn.who !== 'partner' || !tts.supported) return undefined
    let alive = true
    skip.current = false
    ;(async () => {
      for (const s of sentences(turn.text)) {
        if (!alive || skip.current) break
        await tts.speak(s.trim(), { voice, rate: item.with === 'professor' ? 0.9 : 0.95 })
      }
      if (alive) setTi(x => x + 1)
    })()
    return () => { alive = false; tts.cancel() }
  }, [phase, ti]) // eslint-disable-line react-hooks/exhaustive-deps

  const lastPartner = useMemo(() => {
    for (let i = Math.min(ti, turns.length) - 1; i >= 0; i--) if (turns[i].who === 'partner') return turns[i].text
    return ''
  }, [ti, turns])

  const replay = async () => {
    skip.current = false
    for (const s of sentences(lastPartner)) { if (skip.current) break; await tts.speak(s.trim(), { voice }) }
  }

  const send = () => {
    if (draft == null) return
    tts.cancel()
    setPicks(p => ({ ...p, [ti]: draft }))
    setDraft(null)
    setTi(ti + 1)
  }

  const correct = youIdx.filter(i => picks[i] === turns[i].answer).length
  const transcript = turns.map(t => (t.who === 'partner' ? `${t.speaker}: ${t.text}` : `You: ${t.options[t.answer]}`)).join('\n')

  const submitSummary = async text => {
    setSummary(text)
    setPhase('review')
    if (!text.trim()) return
    setFb(null)
    setFb(await gradeResponse('summarize', [['Situation', item.scenario], ['Conversation', transcript], ['Test taker summary', text, true]]))
  }

  const finish = () => onDone({
    score: correct, total: youIdx.length, elapsed: Math.round((Date.now() - started.current) / 1000),
    extra: summary.trim() && fb?.ok && fb.parsed?.score ? { summary: { text: summary, parsed: fb.parsed, raw: fb.text } } : null,
  })

  // ---- intro ----------------------------------------------------------------------------------
  if (phase === 'intro') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={`Conversation ${item.n}`} color="var(--blueT)" />
        <div style={{ ...panel, display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
            <Users size={20} color="var(--blue)" style={{ flexShrink: 0, marginTop: 2 }} />
            <p style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.7 }}>{item.scenario}</p>
          </div>
          <p style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.7, color: 'var(--textM)' }}>
            You will talk with {youLabel}. Listen, then choose the best reply each time it is your turn. At the end, summarise the conversation in writing.
          </p>
          {!tts.supported && <Note tone="warn">Your browser cannot read the conversation aloud, so each line will be shown as text instead. For the full listening practice, open this page in Chrome, Edge or Safari with an English voice installed.</Note>}
          {tts.supported && <Note icon={Headphones}>Turn your sound on. The other person&apos;s lines are read aloud by your device&apos;s voice, so the voice may sound different from the real test.</Note>}
        </div>
        <ActionBar><Btn onClick={() => { started.current = Date.now(); setPhase('convo') }}>Start conversation</Btn></ActionBar>
      </div>
    )
  }

  // ---- conversation ----------------------------------------------------------------------------
  if (phase === 'convo' && ti < turns.length) {
    const t = turns[ti]
    const history = turns.slice(0, ti)
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={`Your reply ${Math.max(1, youIdx.filter(i => i <= ti).length)} of ${youIdx.length}`} color="var(--blueT)"
          right={tts.supported && (
            <button type="button" onClick={() => setShowText(s => !s)} aria-pressed={showText} className="duo-btn duo-btn-outline" style={{ padding: '6px 12px', fontSize: 11, width: 'auto' }}>
              {showText ? <EyeOff size={14} /> : <Eye size={14} />} {showText ? 'Hide text' : 'Show text'}
            </button>
          )} />
        <div style={{ ...panel, marginBottom: 14, padding: 12, fontSize: 13, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.6 }}>{item.scenario}</div>

        {textMode && history.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 14 }}>
            {history.map((h, i) => h.who === 'partner'
              ? <Bubble key={i} side="left" who={h.speaker}>{h.text}</Bubble>
              : <Bubble key={i} side="right" who="You">{h.options[picks[i]]}</Bubble>)}
          </div>
        )}

        {t.who === 'partner' ? (
          <div style={{ ...panel, textAlign: 'center', padding: '28px 16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
            {tts.supported ? (
              <>
                <span className="det-eq" aria-hidden="true"><i /><i /><i /><i /></span>
                <div style={{ fontSize: 15, fontWeight: 800 }}>{t.speaker} is speaking…</div>
                {textMode && <div style={{ fontSize: 16, fontWeight: 700, lineHeight: 1.6 }}>{t.text}</div>}
                <Btn kind="outline" onClick={() => { skip.current = true; tts.cancel() }}><SkipForward size={15} /> Skip audio</Btn>
              </>
            ) : (
              <>
                <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>{t.speaker}</div>
                <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.65 }}>{t.text}</div>
                <Btn onClick={() => setTi(ti + 1)}>Continue</Btn>
              </>
            )}
          </div>
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginBottom: 10 }}>
              <div style={{ fontSize: 16, fontWeight: 900 }}>Your turn: choose the best reply</div>
              {tts.supported && lastPartner && <button type="button" className="duo-btn duo-btn-outline" onClick={replay} style={{ padding: '6px 12px', fontSize: 11, width: 'auto' }}><RotateCcw size={14} /> Hear again</button>}
            </div>
            <div role="radiogroup" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {t.options.map((o, i) => (
                <button key={`${ti}-${i}`} type="button" role="radio" aria-checked={draft === i} className={`q-option ${draft === i ? 'selected' : ''}`} onClick={() => setDraft(i)}
                  style={{ textAlign: 'left', lineHeight: 1.55, fontWeight: 700, color: draft === i ? undefined : 'var(--text)', alignItems: 'flex-start' }}>
                  <span style={{ flexShrink: 0, width: 26, height: 26, borderRadius: 8, border: '2px solid currentColor', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 900, opacity: 0.8 }}>{String.fromCharCode(65 + i)}</span>
                  <span style={{ flex: 1, minWidth: 0 }}>{o}</span>
                </button>
              ))}
            </div>
            <ActionBar><Btn onClick={send} disabled={draft == null}>Reply</Btn></ActionBar>
          </>
        )}
      </div>
    )
  }

  // ---- summary ---------------------------------------------------------------------------------
  if (phase === 'summary' || (phase === 'convo' && ti >= turns.length)) {
    return <SummaryStep meta={meta} onSubmit={submitSummary} />
  }

  // ---- review -----------------------------------------------------------------------------------
  const pct = Math.round((correct / youIdx.length) * 100)
  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub="Conversation review" color="var(--blueT)" />
      <div style={{ ...panel, textAlign: 'center', marginBottom: 14 }}>
        <div style={{ fontSize: 44, fontWeight: 900, lineHeight: 1 }}>{correct}<span style={{ fontSize: 20, color: 'var(--textM)' }}> / {youIdx.length}</span></div>
        <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', marginTop: 6 }}>best replies chosen</div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
        {turns.map((t, i) => {
          if (t.who === 'partner') return <Bubble key={i} side="left" who={t.speaker}>{t.text}</Bubble>
          const ok = picks[i] === t.answer
          return (
            <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <Bubble side="right" who="You" tone={ok ? 'ok' : 'bad'}>{t.options[picks[i]]}</Bubble>
              {!ok && <Bubble side="right" who="Best reply" tone="best">{t.options[t.answer]}</Bubble>}
            </div>
          )
        })}
      </div>

      {summary.trim() ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={panel}>
            <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Your summary ({wordCount(summary)} words)</div>
            <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{summary}</p>
          </div>
          <FeedbackCard res={fb ?? null} accent="var(--blue)" onRetry={() => submitSummary(summary)} />
        </div>
      ) : (
        <Note>You skipped the summary, so no writing feedback this time.</Note>
      )}
      {item.summary && (
        <div style={{ marginTop: 12 }}>
          <More title="See a sample summary from the booklet">{item.summary}</More>
        </div>
      )}

      <ActionBar tone={pct >= 80 ? 'ok' : pct < 50 ? 'bad' : undefined} title={`${correct} of ${youIdx.length} best replies`}>
        <Btn onClick={finish} disabled={fb === null}>{last ? 'Finish' : 'Continue'}</Btn>
      </ActionBar>
    </div>
  )
}

function SummaryStep({ meta, onSubmit }) {
  const [text, setText] = useState('')
  const left = useCountdown(SUMMARY_SECONDS)
  const words = wordCount(text)
  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub="Summarise the conversation" color="var(--blueT)" right={<TimerPill left={left} />} />
      <div style={{ marginBottom: 12 }}>
        <Note>Write a short summary of the conversation in your own words: what the speakers talked about and what they decided. You cannot see the text again, as in the real test.</Note>
      </div>
      <textarea value={text} onChange={e => setText(e.target.value)} rows={7} placeholder="Write your summary here…" aria-label="Your summary of the conversation"
        spellCheck={false} autoCorrect="off" autoCapitalize="sentences" style={{ fontSize: 16 }} />
      <ActionBar text={`${words} ${words === 1 ? 'word' : 'words'}`}>
        <Btn kind="outline" onClick={() => onSubmit('')}>Skip</Btn>
        <Btn onClick={() => onSubmit(text.trim())} disabled={words < 8}>Submit summary</Btn>
      </ActionBar>
    </div>
  )
}

function Bubble({ side, who, tone, children }) {
  const right = side === 'right'
  const c = tone === 'ok' ? 'var(--green)' : tone === 'bad' ? 'var(--coral)' : tone === 'best' ? 'var(--green)' : 'var(--border)'
  return (
    <div style={{ alignSelf: right ? 'flex-end' : 'flex-start', maxWidth: '92%', marginLeft: right ? 'auto' : 0 }}>
      <div style={{ fontSize: 10, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.6px', textAlign: right ? 'right' : 'left', marginBottom: 3 }}>{who}</div>
      <div style={{ padding: '10px 14px', borderRadius: 14, border: `2px solid ${c}`, background: right ? `color-mix(in srgb, ${tone ? c : 'var(--blue)'} 12%, var(--bg2))` : 'var(--bg2)', fontSize: 14, fontWeight: 600, lineHeight: 1.6 }}>{children}</div>
    </div>
  )
}
