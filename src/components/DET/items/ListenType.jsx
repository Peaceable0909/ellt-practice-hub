import { useMemo, useState } from 'react'
import { Volume2 } from 'lucide-react'
import { ItemHead, TimerPill, useCountdown, ActionBar, Btn, Note, AlignedText, panel } from '../parts'
import { alignWords } from '../../../lib/det/text'
import { useLimitedAudio } from '../../../lib/det/speech'

const LIMIT = 60

export default function ListenType({ item, onDone, index, count, last, meta }) {
  const audio = useLimitedAudio(item.audio, 3)
  const [text, setText] = useState('')
  const [checked, setChecked] = useState(false)
  const [used, setUsed] = useState(0)
  const left = useCountdown(LIMIT, { running: !checked })
  const res = useMemo(() => (checked ? alignWords(item.text, text) : null), [checked]) // eslint-disable-line react-hooks/exhaustive-deps

  const check = () => { setUsed(LIMIT - left); audio.stop(); setChecked(true) }
  const pct = res ? Math.round(res.score * 100) : 0

  return (
    <div className="anim-fadeUp">
      <ItemHead label={meta.title} sub={`Sentence ${index + 1} of ${count} · type what you hear`} color="var(--blueT)" right={!checked && <TimerPill left={left} />} />

      <div style={{ ...panel, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '22px 16px' }}>
        <button
          type="button" onClick={() => audio.play(checked)} disabled={audio.playing || (!checked && audio.left === 0)}
          aria-label={checked ? 'Play the sentence again' : `Play the sentence, ${audio.left} plays left`}
          style={{ width: 84, height: 84, borderRadius: '50%', border: 'none', borderBottom: '5px solid var(--blueD)', background: 'var(--blue)', color: '#fff', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: !checked && audio.left === 0 ? 0.4 : 1 }}
        >
          {audio.playing ? <span className="det-eq" aria-hidden="true"><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /><i style={{ background: '#fff' }} /></span> : <Volume2 size={36} />}
        </button>
        {!checked ? (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 800, color: 'var(--textM)' }}>
            {[0, 1, 2].map(i => <span key={i} style={{ width: 10, height: 10, borderRadius: '50%', background: i < audio.left ? 'var(--blue)' : 'var(--border)' }} />)}
            {audio.left} {audio.left === 1 ? 'play' : 'plays'} left
          </div>
        ) : <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)' }}>Listen again as often as you like</div>}
        {audio.failed && <Note tone="warn">The clip would not play. Check your volume and connection, then press play again.</Note>}
        {index === 0 && !checked && <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', textAlign: 'center' }}>Turn your sound on. Spelling counts, and small words like &ldquo;a&rdquo; and &ldquo;the&rdquo; count too.</div>}
      </div>

      {!checked ? (
        <textarea
          value={text} onChange={e => setText(e.target.value)} rows={3} placeholder="Type the sentence here"
          aria-label="Type the sentence you hear"
          spellCheck={false} autoCorrect="off" autoCapitalize="off" autoComplete="off"
          style={{ marginTop: 14, minHeight: 96, fontSize: 18 }}
        />
      ) : (
        <div style={{ ...panel, marginTop: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div>
            <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>Your answer, checked</div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--textM)', marginBottom: 6 }}>Struck-through words are what you typed. Green words are what was said.</div>
            <div style={{ fontSize: 19, fontWeight: 700, lineHeight: 1.9 }}>
              {text.trim() === '' ? <span style={{ color: 'var(--textM)' }}>(nothing typed)</span> : <AlignedText ops={res.ops} />}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px', marginBottom: 6 }}>The sentence</div>
            <div style={{ fontSize: 17, fontWeight: 800, lineHeight: 1.6 }}>{item.text}</div>
          </div>
        </div>
      )}

      {!checked ? (
        <ActionBar>
          <Btn kind="outline" onClick={check}>Skip</Btn>
          <Btn onClick={check} disabled={!text.trim()}>Check</Btn>
        </ActionBar>
      ) : (
        <ActionBar tone={pct >= 90 ? 'ok' : pct < 50 ? 'bad' : undefined}
          title={pct >= 90 ? 'Excellent!' : pct >= 50 ? 'Close' : 'Not quite'}
          text={`${res.ok} of ${res.targetLen} words right${res.near ? `, ${res.near} with a small spelling slip` : ''}.`}>
          <Btn onClick={() => onDone({ score: res.score * res.targetLen, total: res.targetLen, elapsed: used })}>{last ? 'Finish' : 'Continue'}</Btn>
        </ActionBar>
      )}
    </div>
  )
}

