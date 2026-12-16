import { useRef } from 'react'
import { Check, Mic, Play } from 'lucide-react'
import { useInView, useStepper } from './hooks'

// The little pictures of the four skills inside the stacked cards. They are drawings of what the app does, not the app itself,
// so they are hidden from screen readers (the card's own text says the same thing in words). Each one sleeps while off screen.

const WAVE = [38, 62, 46, 80, 58, 92, 70, 44, 66, 84, 52, 74, 40, 60, 88, 54, 72, 48, 82, 64, 42, 76, 56, 90, 50, 68]

function useLive() {
  const ref = useRef(null)
  return [ref, useInView(ref)]
}

function Wave({ speaking }) {
  return (
    <div className="demo-wave" data-speaking={speaking}>
      {WAVE.map((h, i) => <i key={i} style={{ '--h': h, '--d': `${(i % 9) * 90}ms` }} />)}
    </div>
  )
}

export function ListeningDemo() {
  const [ref, live] = useLive()
  return (
    <div ref={ref} className="demo demo-listen" data-live={live} aria-hidden="true">
      <div className="demo-player">
        <span className="demo-play"><Play size={16} fill="currentColor" /></span>
        <Wave speaking />
        <span className="demo-time">0:23</span>
      </div>
      <p className="demo-q">What time does the tour start?</p>
      <div className="demo-opts"><span>9:15</span><span className="demo-pick">10:30</span><span>11:00</span></div>
      <p className="demo-why"><Check size={14} /> The speaker changes 10:15 to 10:30.</p>
    </div>
  )
}

export function ReadingDemo() {
  const [ref, live] = useLive()
  return (
    <div ref={ref} className="demo demo-read" data-live={live} aria-hidden="true">
      <p className="demo-passage">
        The library closes at six on weekdays, but <mark className="demo-mark">on Saturdays it stays open until noon</mark>.
      </p>
      <p className="demo-q">When does the library close on Saturdays?</p>
      <div className="demo-opts"><span>At six</span><span className="demo-pick">At noon</span></div>
      <p className="demo-why"><Check size={14} /> The text says it stays open until noon.</p>
    </div>
  )
}

const SENTENCE = 'I am living here since 2019.'
const FLAG_FROM = 2    // "am living" is the part the feedback flags
const FLAG_TO = 11

export function WritingDemo() {
  const [ref, live] = useLive()
  const n = useStepper(SENTENCE.length, { stepMs: 55, startMs: 700, holdMs: 5600, active: live })
  const typed = SENTENCE.slice(0, n)
  const done = n === SENTENCE.length
  return (
    <div ref={ref} className="demo demo-write" data-live={live} aria-hidden="true">
      <div className="demo-label">Your answer</div>
      <div className="demo-editor">
        <span>{typed.slice(0, FLAG_FROM)}<u data-flag={done}>{typed.slice(FLAG_FROM, FLAG_TO)}</u>{typed.slice(FLAG_TO)}</span>
        <i className="demo-caret" data-on={!done} />
      </div>
      <div className="demo-fb" data-on={done}>
        <span className="demo-tag">Grammar</span>
        <span>Use the present perfect with “since”: <b>I have lived here since 2019.</b></span>
      </div>
    </div>
  )
}

const WORDS = 'I usually study in the evening because it is quiet.'.split(' ')

export function SpeakingDemo() {
  const [ref, live] = useLive()
  const n = useStepper(WORDS.length, { stepMs: 300, startMs: 800, holdMs: 4800, active: live })
  const talking = n > 0 && n < WORDS.length
  return (
    <div ref={ref} className="demo demo-speak" data-live={live} aria-hidden="true">
      <div className="demo-mic" data-on={talking}>
        <span className="demo-ring" /><span className="demo-ring" /><span className="demo-ring" />
        <span className="demo-mic-btn"><Mic size={24} /></span>
      </div>
      <Wave speaking={talking} />
      <p className="demo-transcript">{WORDS.map((w, i) => <span key={i} data-on={i < n}>{w} </span>)}</p>
      <div className="demo-chips" data-on={n === WORDS.length}>
        <span><Check size={12} /> Clear</span><span><Check size={12} /> Good pace</span><span>Tip: add an example</span>
      </div>
    </div>
  )
}
