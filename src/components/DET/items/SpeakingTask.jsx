import { useMemo, useRef, useState } from 'react'
import { Mic, Square, Volume2, RotateCcw, Keyboard } from 'lucide-react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, FeedbackCard, ScoredExample, ClipPlayer, panel } from '../parts'
import { gradeResponse } from '../../../lib/det/feedback'
import { useSpeechRecognition, useLimitedAudio } from '../../../lib/det/speech'
import { wordCount } from '../../../lib/det/text'

// Times come from the official booklet's key information for each task.
const CFG = {
  'photo-speak':     { fb: 'speak-photo',       plan: 20, seconds: 90,  min: 10 },
  'read-speak':      { fb: 'read-then-speak',   plan: 20, seconds: 90,  min: 15 },
  'listen-speak':    { fb: 'listen-then-speak', plan: 0,  seconds: 90,  min: 15, listen: true },
  'speaking-sample': { fb: 'speaking-sample',   plan: 30, seconds: 180, min: 25 },
}
const COLOR = 'var(--coralT)'

export default function SpeakingTask({ item, onDone, meta }) {
  const cfg = CFG[meta.id]
  const sr = useSpeechRecognition()
  const audio = useLimitedAudio(cfg.listen ? item.audio : '', 3)
  const [phase, setPhase] = useState('ready')        // ready | plan | rec | review | grade
  const [typeMode, setTypeMode] = useState(false)
  const [transcript, setTranscript] = useState('')
  const [fb, setFb] = useState(null)
  const [round, setRound] = useState(0)
  const started = useRef(Date.now())
  const stopping = useRef(false)

  const speechOk = sr.supported && !typeMode
  const promptText = item.scored?.prompt || item.prompt || item.text

  const planLeft = useCountdown(cfg.plan || 1, { running: phase === 'plan', resetKey: round })
  const stop = async () => {
    if (stopping.current) return
    stopping.current = true
    const text = await sr.stop()
    stopping.current = false
    setTranscript(text)
    setPhase('review')
  }
  const left = useCountdown(cfg.seconds, { running: phase === 'rec', resetKey: round, onExpire: () => (speechOk ? stop() : undefined) })

  // Switch to typing, keeping whatever the microphone had already caught
  const typeInstead = () => { sr.stop().then(text => { setTranscript(text); setTypeMode(true) }) }

  const beginRecording = () => {
    started.current = Date.now()
    setRound(r => r + 1)
    if (speechOk) {
      if (!sr.start()) { setTypeMode(true) }
    }
    setPhase('rec')
  }

  const grade = async (text, typed) => {
    setPhase('grade'); setFb(null)
    const parts = []
    if (meta.id === 'read-speak' || meta.id === 'speaking-sample') parts.push(['Question', promptText])
    if (meta.id === 'listen-speak') parts.push(['Question the test taker heard', item.text])
    parts.push([typed ? 'Test taker answer (typed)' : 'Test taker answer (speech-to-text transcript)', text, true])
    setFb(await gradeResponse(cfg.fb, parts, { imageUrl: meta.id === 'photo-speak' ? item.img : undefined, typed }))
  }

  const finish = () => {
    const parsed = fb?.ok ? fb.parsed : null
    onDone({
      ai: parsed?.score ? parsed : null, unscored: !parsed?.score,
      raw: fb?.text, response: [transcript], typed: !speechOk,
      elapsed: Math.round((Date.now() - started.current) / 1000),
    })
  }

  const stimulus = useMemo(() => {
    if (meta.id === 'photo-speak') {
      return (
        <div style={{ ...panel, padding: 10, textAlign: 'center' }}>
          <img src={item.img} alt="Speak about this photo" style={{ maxWidth: '100%', maxHeight: 360, borderRadius: 12, display: 'block', margin: '0 auto' }} />
        </div>
      )
    }
    if (cfg.listen) return null
    return <div style={panel}><p style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.7 }}>{promptText}</p></div>
  }, [item, meta.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // ---- ready ---------------------------------------------------------------------------------------
  if (phase === 'ready') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={meta.time} color={COLOR} />
        {stimulus}
        {cfg.listen && (
          <div style={{ ...panel, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '22px 16px' }}>
            <button type="button" onClick={() => audio.play()} disabled={audio.playing || audio.left === 0} aria-label={`Play the question, ${audio.left} plays left`}
              style={{ width: 84, height: 84, borderRadius: '50%', border: 'none', borderBottom: '5px solid var(--blueD)', background: 'var(--blue)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: audio.left === 0 ? 0.4 : 1 }}>
              {audio.playing ? <span className="det-eq" aria-hidden="true"><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /></span> : <Volume2 size={36} />}
            </button>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--textM)' }}>
              {[0, 1, 2].map(i => <span key={i} style={{ width: 10, height: 10, borderRadius: '50%', background: i < audio.left ? 'var(--blue)' : 'var(--border)' }} />)}
              {audio.left} {audio.left === 1 ? 'play' : 'plays'} left
            </div>
            {audio.failed && <Note tone="warn">The question would not play. Check your volume and connection and press play again, or read it here instead: &ldquo;{item.text}&rdquo;</Note>}
          </div>
        )}
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <p style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.7, color: 'var(--textM)' }}>{meta.how} {meta.tips}</p>
          {!sr.supported && <Note tone="warn">Your browser cannot turn speech into text (Chrome, Edge and Safari can). You can type your answer instead, and the AI examiner will still give feedback.</Note>}
          {sr.supported && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55 }}>Your browser&apos;s own speech recognition listens to you (Chrome sends the audio to Google to turn it into text). ELLTPulse never receives or stores your voice, only the text you approve.</div>}
        </div>
        <ActionBar>
          {cfg.plan
            ? <Btn onClick={() => { setRound(r => r + 1); setPhase('plan') }}>Start planning</Btn>
            : <Btn onClick={beginRecording} disabled={cfg.listen && audio.plays === 0 && !audio.failed}>{speechOk ? <><Mic size={16} /> Start speaking</> : <><Keyboard size={16} /> Start typing</>}</Btn>}
        </ActionBar>
      </div>
    )
  }

  // ---- plan -----------------------------------------------------------------------------------------
  if (phase === 'plan') {
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub="Plan what you will say" color={COLOR} right={<TimerPill left={planLeft} label="Planning time left" />} />
        {stimulus}
        <div style={{ marginTop: 12 }}><Note>Think about your main points and an example. The real test asks you not to take notes.</Note></div>
        <ActionBar>
          <Btn onClick={beginRecording}>{planLeft === 0 ? 'Start now' : speechOk ? <><Mic size={16} /> Start speaking now</> : 'Start typing now'}</Btn>
        </ActionBar>
      </div>
    )
  }

  // ---- recording / typing -----------------------------------------------------------------------------
  if (phase === 'rec') {
    const live = (sr.transcript + ' ' + sr.interim).trim()
    const broken = speechOk && (sr.error === 'denied' || sr.error === 'network')
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub={speechOk ? 'Speak now' : 'Type your answer'} color={COLOR} right={<TimerPill left={left} />} />
        {meta.id !== 'listen-speak' && stimulus}
        {cfg.listen && <div style={{ ...panel, background: 'var(--bg3)', fontSize: 14, fontWeight: 700, color: 'var(--textM)' }}>Answer the question you heard.</div>}

        {speechOk ? (
          <div style={{ ...panel, marginTop: 12, minHeight: 130 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
              <span className={sr.listening ? 'det-rec' : ''} aria-hidden="true" style={{ width: 14, height: 14, borderRadius: '50%', background: sr.listening ? 'var(--coral)' : 'var(--borderB)' }} />
              <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)' }}>{broken ? 'Microphone problem' : sr.listening ? 'Listening… your words appear here' : 'Starting the microphone…'}</span>
            </div>
            <p style={{ fontSize: 16, fontWeight: 600, lineHeight: 1.75 }} aria-live="polite">{live || <span style={{ color: 'var(--textM)' }}>…</span>}</p>
            {sr.error === 'denied' && <div style={{ marginTop: 10 }}><Note tone="bad">The microphone is blocked. Allow it from the lock icon next to the address bar, or type your answer instead.</Note></div>}
            {sr.error === 'network' && <div style={{ marginTop: 10 }}><Note tone="warn">Your browser&apos;s speech service could not be reached. Type your answer instead, or check your connection and re-record.</Note></div>}
          </div>
        ) : (
          <textarea value={transcript} onChange={e => setTranscript(e.target.value)} rows={9} placeholder="Type what you would say…" aria-label="Your answer"
            spellCheck={false} autoCorrect="off" autoCapitalize="sentences" autoComplete="off" autoFocus style={{ marginTop: 12, fontSize: 16 }} />
        )}

        <ActionBar text={speechOk ? undefined : `${wordCount(transcript)} words`}>
          {speechOk && !broken && <Btn kind="outline" onClick={typeInstead}><Keyboard size={15} /> Type instead</Btn>}
          {speechOk
            ? (broken
              ? <Btn onClick={typeInstead}><Keyboard size={15} /> Type instead</Btn>
              : <Btn onClick={stop}><Square size={14} /> Done speaking</Btn>)
            : <Btn onClick={() => grade(transcript.trim(), true)} disabled={wordCount(transcript) < cfg.min}>Submit</Btn>}
        </ActionBar>
      </div>
    )
  }

  // ---- review the transcript --------------------------------------------------------------------------
  if (phase === 'review') {
    const words = wordCount(transcript)
    return (
      <div className="anim-fadeUp">
        <ItemHead label={meta.title} sub="Check what we heard" color={COLOR} />
        {words === 0 && <div style={{ marginBottom: 12 }}><Note tone="warn">We did not hear anything. Check that the right microphone is selected and allowed, then record again, or type your answer.</Note></div>}
        <div style={{ marginBottom: 10 }}>
          <Note>Speech recognition makes mistakes. Fix any words it got wrong below, so the examiner marks what you actually said. Punctuation does not matter.</Note>
        </div>
        <textarea value={transcript} onChange={e => setTranscript(e.target.value)} rows={8} aria-label="What you said, as text" spellCheck={false} style={{ fontSize: 16 }} />
        <ActionBar text={`${words} ${words === 1 ? 'word' : 'words'}${words < cfg.min ? ` · at least ${cfg.min} needed for feedback` : ''}`}>
          <Btn kind="outline" onClick={() => { sr.reset(); setTranscript(''); setPhase('ready') }}><RotateCcw size={14} /> Record again</Btn>
          <Btn onClick={() => grade(transcript.trim(), false)} disabled={words < cfg.min}>Get feedback</Btn>
        </ActionBar>
      </div>
    )
  }

  // ---- grade ------------------------------------------------------------------------------------------
  const scored = item.scored
  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub="Feedback" color={COLOR} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <FeedbackCard res={fb} accent="var(--coral)" onRetry={() => grade(transcript.trim(), !speechOk)} />
        <div style={panel}>
          <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>{speechOk ? 'What you said' : 'Your answer'} ({wordCount(transcript)} words)</div>
          <p style={{ fontSize: 15, fontWeight: 600, lineHeight: 1.75, whiteSpace: 'pre-wrap' }}>{transcript}</p>
          {cfg.listen && <div style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)', fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>The question was: &ldquo;{item.text}&rdquo;</div>}
        </div>
        <ScoredExample scored={scored} kind="answer">
          {scored?.audio && <div style={{ marginBottom: 10 }}><ClipPlayer src={scored.audio} /></div>}
        </ScoredExample>
      </div>
      <ActionBar>
        <Btn onClick={finish} disabled={fb === null}>{fb && !fb.ok ? 'Finish without feedback' : 'Finish'}</Btn>
      </ActionBar>
    </div>
  )
}
