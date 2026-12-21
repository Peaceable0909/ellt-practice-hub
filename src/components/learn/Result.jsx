import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { Zap, AlertTriangle, CloudOff, Trophy, ArrowRight, RotateCcw, Repeat, LockKeyhole, Megaphone } from 'lucide-react'
import Confetti from '../Confetti'
import { Squares, prefersReducedMotion } from '../game/parts'
import { quietCard } from '../PlanBits'
import { INDEX, verdict } from '../../lib/learn/engine'
import { CONCEPTS } from '../../lib/learn/outline'
import { sfx } from '../../lib/feedback'
import { lessonCue } from '../../lib/sound/cues'

const chip = { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 99, fontSize: 13, fontWeight: 900 }
const KIND = { lesson: 'Lesson complete', challenge: 'Unit challenge', review: 'Review done', fix: 'Practice done' }

/**
 * The end of a run.
 *   saveState  'saving', 'saved', 'queued' (kept on the device, uploads later), 'lost' (not even the device would keep it)
 *              or 'practice' (the student had finished this one before, so nothing was saved)
 *   next       the lesson to offer next (after a lesson or a passed challenge), or null
 *   nextPaid   that lesson is behind the one-time payment and this student has not paid: offer the unlock instead of "Next"
 *   nextAd     that lesson is in a unit that starts with a short ad (src/lib/learn/ads.js): say so, and "Next" leads to the ad
 *   watch      ideas that had a miss: each links back to its lesson
 *   name       what a challenge is called when it is not "Unit challenge" (the Checkpoint test)
 *   wholeSection  the challenge asked about the whole section, so what a pass shows is that the section is known, not one unit
 */
export default function Result({ mode, title, ok, score, total, xp = 0, saveState, onRetry, passed = false, testedOut = 0, watch = [], next = null, nextPaid = false, nextAd = false, priceLabel = '', firstLesson = false, onAgain, name = '', wholeSection = false }) {
  const [confetti, setConfetti] = useState(() => !prefersReducedMotion() && saveState !== 'practice' && (mode === 'challenge' ? passed : total > 0 && score === total))
  const head = useRef(null)
  useEffect(() => { window.scrollTo(0, 0); head.current?.focus({ preventScroll: true }) }, [])
  // The sound for how it went: a win, a plain finish, or (a challenge not passed) a calm one. Said once, when the result appears.
  useEffect(() => { sfx(lessonCue({ mode, passed, score, total })) }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  const called = name || 'Unit challenge'
  const headline = mode === 'challenge' ? (passed ? `${called} passed!` : 'Not this time, and that is fine') : verdict(score, total)
  const goesOn = next && (mode === 'lesson' || (mode === 'challenge' && passed))
  const offer = !!goesOn && nextPaid                  // the way on is the unlock page, not the next lesson
  const ad = !!goesOn && nextAd && !offer             // the way on is a short ad, then the next lesson
  const nextUnit = next ? INDEX.byUnit.get(next.unit) : null
  const needed = Math.ceil(total * 0.8)

  return (
    <section aria-label="Your result" style={{ ...quietCard, padding: 20 }}>
      <Confetti active={confetti} onDone={() => setConfetti(false)} />
      <div style={{ textAlign: 'center', marginBottom: 14 }}>
        <img src="/brand/mascot.webp" alt="" width="72" height="58" style={{ display: 'block', margin: '0 auto 6px', width: 72, height: 58 }} />
        <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>{mode === 'challenge' ? called : KIND[mode]}{title && title !== called ? ` · ${title}` : ''}</div>
        <h1 ref={head} tabIndex={-1} style={{ fontSize: 24, fontWeight: 900, color: 'var(--text)', margin: '4px 0 2px', outline: 'none' }}>{headline}</h1>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--textM)' }}>{score} of {total} right the first time</div>
      </div>

      <Squares ok={ok} size={total > 8 ? 28 : 36} />

      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', margin: '14px 0', minHeight: 30 }} aria-live="polite">
        {saveState === 'saving' && <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--textM)' }}>Saving…</span>}
        {saveState === 'saved' && xp > 0 && (
          <span style={{ ...chip, background: 'var(--purpleBg)', color: 'var(--purpleT)', border: '2px solid var(--purpleBdr)' }}><Zap size={14} fill="currentColor" aria-hidden="true" /> +{xp} XP</span>
        )}
        {mode === 'challenge' && passed && (
          <span style={{ ...chip, background: 'var(--amberBg)', color: 'var(--amberT)', border: '2px solid var(--amberBdr)' }}><Trophy size={14} aria-hidden="true" /> {wholeSection ? 'Section mastered' : 'Unit mastered'}</span>
        )}
      </div>

      {saveState === 'practice' && (
        <p style={{ margin: '0 0 14px', textAlign: 'center', fontSize: 13, fontWeight: 700, lineHeight: 1.5, color: 'var(--textM)' }}>
          You had already finished this one, so this round was just practice. Nothing was changed.
        </p>
      )}

      {mode === 'challenge' && (
        <p style={{ margin: '0 0 14px', textAlign: 'center', fontSize: 14, fontWeight: 700, lineHeight: 1.55, color: 'var(--text)' }}>
          {passed
            ? `${wholeSection ? 'You have shown you know this whole section.' : testedOut > 0 ? '' : 'You have shown you know this unit.'}${testedOut > 0 ? `${wholeSection ? ' ' : ''}Every lesson in this unit now counts as done${testedOut === 1 ? ' (1 you had not taken)' : ` (${testedOut} you had not taken)`}.` : ''}`
            : `You need ${needed} of ${total} to pass. Nothing is lost: look at the ideas below, then try again with new questions.`}
        </p>
      )}

      {mode === 'lesson' && firstLesson && saveState !== 'practice' && (
        <p style={{ margin: '0 0 14px', fontSize: 13, fontWeight: 700, lineHeight: 1.5, color: 'var(--textM)', textAlign: 'center' }}>
          <Repeat size={14} aria-hidden="true" style={{ verticalAlign: '-2px', marginRight: 6 }} />A quick review of this lesson will be waiting for you tomorrow.
        </p>
      )}

      {offer && (
        <div data-offer="result" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 14, padding: '12px 14px', borderRadius: 14, border: '2px solid var(--purpleBdr)', background: 'var(--purpleBg)' }}>
          <LockKeyhole size={20} color="var(--purpleT)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.5, color: 'var(--purpleT)' }}>
            The lessons after this are part of the full course. {priceLabel ? `One payment of ${priceLabel}` : 'One payment'} opens every unit, for good.
          </div>
        </div>
      )}

      {ad && (
        <div data-offer="ad" style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginBottom: 14, padding: '12px 14px', borderRadius: 14, border: '2px solid var(--border)', background: 'var(--bg3)' }}>
          <Megaphone size={20} color="var(--textM)" aria-hidden="true" style={{ flexShrink: 0, marginTop: 1 }} />
          <div style={{ fontSize: 13, fontWeight: 800, lineHeight: 1.5, color: 'var(--text)' }}>
            Unit {nextUnit?.n} is next. A short ad comes first, then it opens.
          </div>
        </div>
      )}

      {saveState === 'queued' && (
        <div role="status" style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 14, padding: '10px 12px', borderRadius: 12, border: '2px solid var(--amber)', background: 'var(--amberBg)' }}>
          <CloudOff size={18} color="var(--amber)" style={{ flexShrink: 0 }} aria-hidden="true" />
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.45 }}>No connection right now. This is kept on your device and will upload by itself. Your XP will count once it does.</div>
        </div>
      )}
      {saveState === 'lost' && (
        <div role="alert" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14, padding: '10px 12px', borderRadius: 12, border: '2px solid var(--coral)', background: 'var(--coralBg)' }}>
          <AlertTriangle size={18} color="var(--coral)" style={{ flexShrink: 0 }} aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 160, fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.45 }}>This could not be saved, and your browser would not keep it either. Try again while you are online, or it will not count.</div>
          <button type="button" onClick={onRetry} className="duo-btn duo-btn-outline" style={{ padding: '9px 14px', fontSize: 12 }}>Try again</button>
        </div>
      )}

      {watch.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.6px', marginBottom: 8 }}>Worth another look</div>
          <ul style={{ display: 'flex', gap: 8, flexWrap: 'wrap', listStyle: 'none', margin: 0, padding: 0 }}>
            {watch.map(id => CONCEPTS[id] && (
              <li key={id}>
                <Link to={`/learn/lesson/${CONCEPTS[id].lesson}`} style={{ ...chip, minHeight: 40, textDecoration: 'none', background: 'var(--bg3)', color: 'var(--text)', border: '2px solid var(--border)' }}>
                  {CONCEPTS[id].label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        {mode === 'challenge' && !passed && onAgain && (
          <button type="button" className="duo-btn duo-btn-green" onClick={onAgain} style={{ flex: '1 1 180px', minHeight: 52 }}>
            <RotateCcw size={17} aria-hidden="true" /> Try again
          </button>
        )}
        {goesOn && !offer && (
          <Link className="duo-btn duo-btn-green" to={ad ? `/learn/ad/${next.unit}` : `/learn/lesson/${next.id}`} data-ad={ad ? 'next' : undefined} style={{ flex: '1 1 180px', minHeight: 52, textDecoration: 'none' }}>
            {ad ? <>Watch a short ad, then Unit {nextUnit?.n}</> : <>Next: {next.title}</>} <ArrowRight size={17} aria-hidden="true" />
          </Link>
        )}
        {offer && (
          <Link className="duo-btn duo-btn-green" to="/learn/unlock" data-unlock="result" style={{ flex: '1 1 180px', minHeight: 52, textDecoration: 'none' }}>
            <LockKeyhole size={17} aria-hidden="true" /> Unlock{priceLabel ? ` for ${priceLabel}` : ''}
          </Link>
        )}
        <Link className={`duo-btn ${goesOn || (mode === 'challenge' && !passed) ? 'duo-btn-outline' : 'duo-btn-green'}`} to="/learn" style={{ flex: '1 1 180px', minHeight: 52, textDecoration: 'none' }}>
          Back to the path
        </Link>
      </div>
    </section>
  )
}
