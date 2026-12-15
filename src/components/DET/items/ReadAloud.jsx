import { useEffect, useMemo, useRef, useState } from 'react'
import { Mic, Square, MicOff } from 'lucide-react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, AlignedText, panel } from '../parts'
import { alignWords } from '../../../lib/det/text'
import { useSpeechRecognition } from '../../../lib/det/speech'

const LIMIT = 20

export default function ReadAloud({ item, onDone, index, count, last, meta }) {
  const sr = useSpeechRecognition()
  const [phase, setPhase] = useState('ready')       // ready | rec | done
  const [heard, setHeard] = useState('')
  const [attempt, setAttempt] = useState(0)
  const stopping = useRef(false)

  const stop = async () => {
    if (stopping.current) return
    stopping.current = true
    const text = await sr.stop()
    stopping.current = false
    setHeard(text)
    setPhase('done')
  }
  const left = useCountdown(LIMIT, { running: phase === 'rec', resetKey: attempt, onExpire: stop })
  const res = useMemo(() => (phase === 'done' ? alignWords(item.text, heard) : null), [phase, heard, item.text])

  // Microphone refused or speech service unreachable: go back to the start screen, which explains it
  useEffect(() => {
    if (phase === 'rec' && (sr.error === 'denied' || sr.error === 'network')) { sr.stop(); setPhase('ready') }
  }, [phase, sr.error]) // eslint-disable-line react-hooks/exhaustive-deps

  const begin = () => {
    if (!sr.start()) return
    setAttempt(a => a + 1)
    setPhase('rec')
  }
  const again = () => { sr.reset(); setHeard(''); setPhase('ready') }

  const nothingHeard = phase === 'done' && !heard.trim()
  const pct = res ? Math.round(res.score * 100) : 0
  const unsupported = !sr.supported

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub={`Sentence ${index + 1} of ${count} · read it out loud`} color="var(--coralT)" right={phase === 'rec' && <TimerPill left={left} />} />

      <div style={{ ...panel, padding: '26px 18px' }}>
        {phase === 'done' && res && !nothingHeard
          ? <p style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.7 }}><AlignedText ops={res.ops} /></p>
          : <p style={{ fontSize: 22, fontWeight: 700, lineHeight: 1.7 }}>{item.text}</p>}
        {phase === 'rec' && (
          <div style={{ marginTop: 14, minHeight: 24, fontSize: 14, fontWeight: 600, color: 'var(--textM)' }} aria-live="polite">
            {(sr.transcript + ' ' + sr.interim).trim() || 'Listening…'}
          </div>
        )}
      </div>

      {phase === 'ready' && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {unsupported && <Note tone="warn">Your browser cannot turn speech into text (Chrome, Edge and Safari can). Read the sentence out loud anyway, then mark it done. This sentence will not be scored.</Note>}
          {sr.error === 'denied' && <Note tone="bad">The microphone is blocked. Allow it from the lock icon next to the address bar, then try again.</Note>}
          {sr.error === 'network' && <Note tone="warn">Your browser&apos;s speech service could not be reached. Check your connection and try again.</Note>}
          {!unsupported && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', lineHeight: 1.55 }}>Your browser&apos;s own speech recognition listens to you (Chrome sends the audio to Google to turn it into text). ELLTPulse never receives or stores your voice.</div>}
        </div>
      )}

      {phase === 'done' && (
        <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
          {nothingHeard
            ? <Note tone="warn"><MicOff size={14} style={{ verticalAlign: -2 }} /> We could not hear you. Check that the right microphone is selected and the volume is up, then try again.</Note>
            : <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)', lineHeight: 1.6 }}>We heard: &ldquo;{heard}&rdquo;. Green words were heard correctly, red words were missed or misheard. Speech recognition is not perfect, so a clearly spoken word is sometimes marked wrong.</div>}
        </div>
      )}

      {phase === 'ready' && (
        <ActionBar>
          {unsupported
            ? <Btn onClick={() => onDone({ score: 0, total: 0, unscored: true })}>{last ? 'Finish' : 'Continue'}</Btn>
            : <Btn onClick={begin}><Mic size={16} /> Start speaking</Btn>}
        </ActionBar>
      )}
      {phase === 'rec' && (
        <ActionBar>
          <span className="det-rec" aria-hidden="true" style={{ width: 14, height: 14, borderRadius: '50%', background: 'var(--coral)', marginRight: 'auto' }} />
          <Btn onClick={stop}><Square size={14} /> Done</Btn>
        </ActionBar>
      )}
      {phase === 'done' && (
        <ActionBar tone={nothingHeard ? 'bad' : pct >= 85 ? 'ok' : pct < 50 ? 'bad' : undefined}
          title={nothingHeard ? 'Nothing heard' : pct >= 85 ? 'Well said!' : pct >= 50 ? 'Nearly there' : 'Try once more'}
          text={nothingHeard ? undefined : `${res.ok} of ${res.targetLen} words recognised${res.near ? `, ${res.near} nearly` : ''}.`}>
          <Btn kind="outline" onClick={again}>Try again</Btn>
          <Btn onClick={() => (nothingHeard ? onDone({ score: 0, total: 0, unscored: true }) : onDone({ score: res.score * res.targetLen, total: res.targetLen }))}>
            {nothingHeard ? 'Skip' : last ? 'Finish' : 'Continue'}
          </Btn>
        </ActionBar>
      )}
    </div>
  )
}
