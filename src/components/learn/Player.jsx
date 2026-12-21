import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowRight, BookOpen, ChevronUp } from 'lucide-react'
import { newRun, answerRun, nextRun, runProgress, modelAnswer, MAX_TRIES } from '../../lib/learn/engine'
import { quietCard } from '../PlanBits'
import Exercise from './Exercise'
import Teach, { TeachBody } from './Teach'
import { perfectXp } from '../../lib/game'
import SoundToggle from '../game/SoundToggle'
import { sfx } from '../../lib/feedback'

/**
 * Plays one run of exercises: the rule first (lessons), then one exercise at a time with a reason after every answer.
 * `requeue`: a missed exercise comes back at the end (lessons). Challenges, reviews and weak-spot practice ask each question once.
 * `xpHint`: say on the rule screen what a perfect run is worth (not for a replay of a finished lesson: that saves nothing).
 * `onFinish(run)` is called with the finished run (src/lib/learn/engine.js) when the last answer has been seen.
 */
export default function Player({ label, title, minutes, teach, showTeachFirst = false, xpHint = false, exercises, requeue = true, onFinish, onQuit }) {
  const ids = useMemo(() => exercises.map(e => e.id), [exercises])
  const byId = useMemo(() => new Map(exercises.map(e => [e.id, e])), [exercises])
  const [seed] = useState(() => Math.random().toString(36).slice(2, 10))     // shuffles options and tiles differently each visit
  const [run, setRun] = useState(() => newRun(ids))
  const [started, setStarted] = useState(!(teach && showTeachFirst))
  const [rule, setRule] = useState(false)
  const [leaving, setLeaving] = useState(false)
  const nextRef = useRef(null)
  const headRef = useRef(null)

  const ex = byId.get(run.queue[run.pos])
  const answered = run.phase === 'feedback'
  const last = run.last
  const lastOne = run.pos + 1 >= run.queue.length
  const again = (run.tries[ex?.id] || 0) > 0 && !answered
  // options and tiles are shuffled again when a missed exercise comes back, but never between the question and its answer
  const attemptNo = answered ? (run.tries[ex?.id] || 1) - 1 : run.tries[ex?.id] || 0

  // Keyboard and screen-reader users land on the Next button once the answer shows, and on the question when a new one opens
  useEffect(() => { if (answered) nextRef.current?.focus() }, [answered])
  useEffect(() => { if (started && run.pos > 0) headRef.current?.focus({ preventScroll: true }) }, [run.pos, started])

  const onAnswer = (ok, response) => { sfx(ok ? 'correct' : 'wrong'); setRun(r => answerRun(r, ok, response, { requeue })) }
  const next = () => {
    const moved = nextRun(run)
    setRule(false)
    if (moved.phase === 'done') onFinish(moved)
    else setRun(moved)
  }
  const leave = () => { if (Object.keys(run.first).length === 0) onQuit(); else setLeaving(true) }
  const pct = Math.round(runProgress(run, exercises.length) * 100)

  const header = (
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 14 }}>
      <div className="xp-bar" style={{ flex: 1, height: 12 }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={started ? pct : 0} aria-label="Progress through this lesson">
        <div className="xp-bar-fill" style={{ width: `${started ? pct : 0}%`, background: 'var(--green)' }} />
      </div>
      <SoundToggle />
      <button type="button" onClick={leave} style={{ background: 'none', border: 'none', color: 'var(--textM)', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 13, cursor: 'pointer', minHeight: 40, padding: '0 6px' }}>
        Leave
      </button>
    </div>
  )

  const leaveBar = leaving && (
    <div role="alertdialog" aria-label="Leave this lesson?" style={{ ...quietCard, padding: '12px 14px', marginBottom: 14, borderColor: 'var(--amber)' }}>
      <div style={{ fontSize: 14, fontWeight: 800, color: 'var(--text)', marginBottom: 10 }}>Leave now? Your answers so far in this one will not be saved.</div>
      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" className="duo-btn duo-btn-green" style={{ flex: 1, minHeight: 46 }} onClick={() => setLeaving(false)} autoFocus>Keep going</button>
        <button type="button" className="duo-btn duo-btn-outline" style={{ flex: 1, minHeight: 46 }} onClick={onQuit}>Leave</button>
      </div>
    </div>
  )

  if (!started) {
    return (
      <div>
        {header}{leaveBar}
        <Teach label={label} title={title} minutes={minutes} teach={teach} onStart={() => setStarted(true)} xp={xpHint ? perfectXp('lesson', exercises.length) : null} />
      </div>
    )
  }

  const total = exercises.length
  const place = ids.indexOf(ex.id) + 1

  return (
    <div>
      {header}{leaveBar}
      <section aria-label="Question" style={{ ...quietCard, padding: 18 }}>
        <div ref={headRef} tabIndex={-1} style={{ outline: 'none', marginBottom: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ fontSize: 11, fontWeight: 900, color: again ? 'var(--amberT)' : 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>
              {again ? 'Try this one again' : `Question ${place} of ${total}`}
            </div>
            {teach && !answered && (
              <button type="button" onClick={() => setRule(v => !v)} aria-expanded={rule}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 5, minHeight: 36, padding: '0 10px', borderRadius: 99, border: '2px solid var(--border)', background: 'var(--bg2)', color: 'var(--textM)', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 12, cursor: 'pointer' }}>
                {rule ? <ChevronUp size={14} aria-hidden="true" /> : <BookOpen size={14} aria-hidden="true" />} {rule ? 'Hide the rule' : 'Show the rule'}
              </button>
            )}
          </div>
        </div>

        {rule && teach && (
          <div style={{ marginBottom: 16, padding: 14, borderRadius: 14, border: '2px solid var(--border)', background: 'var(--bg)' }}>
            <TeachBody teach={teach} />
          </div>
        )}

        <Exercise key={`${run.pos}:${ex.id}`} ex={ex} seed={`${seed}:${attemptNo}`} result={answered ? last : null} onAnswer={onAnswer} />

        <div aria-live="polite">
          {answered && (
            <div style={{ marginBottom: 14, padding: '12px 14px', borderRadius: 14, border: `2px solid ${last.ok ? 'var(--green)' : 'var(--coral)'}`, background: last.ok ? 'var(--greenBg)' : 'var(--coralBg)' }}>
              <div style={{ fontSize: 15, fontWeight: 900, color: last.ok ? 'var(--greenT)' : 'var(--coralT)', marginBottom: 4 }}>
                {last.ok ? 'Correct!' : `Not quite. The answer is "${modelAnswer(ex)}".`}
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, lineHeight: 1.55, color: 'var(--text)' }}>{ex.why}</div>
              {!last.ok && (
                <div style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)', marginTop: 8 }}>
                  {last.again
                    ? "We'll ask this one again at the end."
                    : requeue && last.tries >= MAX_TRIES
                      ? "That is a hard one. You'll meet it again in your review."
                      : 'You will see this idea again in your reviews.'}
                </div>
              )}
            </div>
          )}
        </div>

        {answered && (
          <button ref={nextRef} type="button" className="duo-btn duo-btn-green" onClick={next} style={{ minHeight: 52 }}>
            {lastOne ? 'Finish' : 'Continue'} <ArrowRight size={18} aria-hidden="true" />
          </button>
        )}
      </section>
    </div>
  )
}
