import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import { Flame, Share2, MessageCircle, ChevronDown, AlertTriangle, Zap } from 'lucide-react'
import Confetti from '../Confetti'
import { Squares, prefersReducedMotion } from './parts'
import { prettyDate, shareText } from '../../lib/daily5Days'
import { sfx } from '../../lib/feedback'
import { dailyCue } from '../../lib/sound/cues'

// The review pulls in the question bank, so it loads only when someone asks for it
const Daily5Review = lazy(() => import('./Daily5Review'))

const HEADLINES = ['Tomorrow is a fresh five', 'Tomorrow is a fresh five', 'A good start', 'Nice work', 'Great job', 'Perfect score!']

/**
 * What you see after a Daily 5: the squares, the score, the streak, a share button and the review.
 * `saveState` is only given in the app: 'saving', 'saved' or 'failed' (then `onRetry` tries again).
 */
export default function Daily5Result({ dateKey, ok, ids = [], streak = 0, xp = null, shareUrl = '', celebrate = false, saveState = null, onRetry, compact = false, children }) {
  const score = ok.filter(Boolean).length
  const text = useMemo(() => shareText({ dateKey, ok, streak, url: shareUrl }), [dateKey, ok, streak, shareUrl])
  const [confetti, setConfetti] = useState(() => celebrate && score >= 4 && !prefersReducedMotion())
  const [note, setNote] = useState('')
  const [manual, setManual] = useState(false)
  const [review, setReview] = useState(false)
  // A Daily 5 just finished gets its sound: a win for 4 or 5 right, a plain finish for 1 to 3, a calm one for none. Looking at one again is silent.
  useEffect(() => { if (celebrate) sfx(dailyCue(score)) }, [])  // eslint-disable-line react-hooks/exhaustive-deps

  async function copy() {
    try {
      await navigator.clipboard.writeText(text)
      setManual(false)
      setNote('Copied. Paste it into WhatsApp, a story or a message.')
    } catch {
      setManual(true)
      setNote('Select the text below and copy it.')
    }
  }

  async function share() {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try { await navigator.share({ text }); return } catch (e) { if (e?.name === 'AbortError') return }
    }
    await copy()
  }

  const chip = { display: 'inline-flex', alignItems: 'center', gap: 5, padding: '5px 11px', borderRadius: 99, fontSize: 13, fontWeight: 900 }

  return (
    <div>
      <Confetti active={confetti} onDone={() => setConfetti(false)} />

      <div style={{ textAlign: 'center', marginBottom: compact ? 12 : 18 }}>
        {!compact && <img src="/brand/mascot.webp" alt="" width="72" height="58" style={{ display: 'block', margin: '0 auto 6px', width: 72, height: 58 }} />}
        <div style={{ fontSize: 11, fontWeight: 900, color: 'var(--textM)', textTransform: 'uppercase', letterSpacing: '0.7px' }}>Daily 5 · {prettyDate(dateKey)}</div>
        <h2 style={{ fontSize: compact ? 18 : 24, fontWeight: 900, color: 'var(--text)', margin: '4px 0 2px' }}>{HEADLINES[score] || HEADLINES[0]}</h2>
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--textM)' }}>{score} out of {ok.length} correct</div>
      </div>

      <Squares ok={ok} size={compact ? 36 : 44} />

      <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap', margin: '14px 0 16px' }}>
        {xp !== null && saveState !== 'failed' && (
          <span style={{ ...chip, background: 'var(--purpleBg)', color: 'var(--purpleT)', border: '2px solid var(--purpleBdr)' }}><Zap size={14} fill="currentColor" aria-hidden="true" /> +{xp} XP</span>
        )}
        {streak >= 2 && (
          <span style={{ ...chip, background: 'var(--amberBg)', color: 'var(--amberT)', border: '2px solid var(--amberBdr)' }}><Flame size={14} fill="currentColor" aria-hidden="true" /> {streak}-day streak</span>
        )}
      </div>

      {saveState === 'failed' && (
        <div role="alert" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginBottom: 14, padding: '10px 12px', borderRadius: 12, border: '2px solid var(--coral)', background: 'var(--coralBg)' }}>
          <AlertTriangle size={18} color="var(--coral)" style={{ flexShrink: 0 }} aria-hidden="true" />
          <div style={{ flex: 1, minWidth: 160, fontSize: 13, fontWeight: 700, color: 'var(--text)', lineHeight: 1.45 }}>This result is not saved to your account yet, so it will not count towards your XP.</div>
          {onRetry && <button type="button" onClick={onRetry} className="duo-btn duo-btn-outline" style={{ padding: '9px 14px', fontSize: 12 }}>Try again</button>}
        </div>
      )}

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button type="button" className="duo-btn duo-btn-green" onClick={share} style={{ flex: '1 1 160px', minHeight: 50 }}>
          <Share2 size={17} aria-hidden="true" /> Share my result
        </button>
        <a className="duo-btn duo-btn-outline" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer" style={{ flex: '1 1 160px', minHeight: 50, textDecoration: 'none' }}>
          <MessageCircle size={17} aria-hidden="true" /> WhatsApp
        </a>
      </div>
      <div aria-live="polite" style={{ minHeight: 20, marginTop: 8, textAlign: 'center', fontSize: 12, fontWeight: 700, color: 'var(--textM)' }}>{note}</div>
      {manual && (
        <textarea readOnly value={text} aria-label="Your result, ready to copy" onFocus={e => e.target.select()} rows={4} style={{ minHeight: 0, marginTop: 4, fontSize: 14 }} />
      )}

      {children}

      <div style={{ marginTop: 16 }}>
        <button type="button" onClick={() => setReview(r => !r)} aria-expanded={review}
          style={{ width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, minHeight: 46, padding: '0 14px', borderRadius: 12, border: '2px solid var(--border)', borderBottom: '3px solid var(--borderB)', background: 'var(--bg2)', color: 'var(--text)', fontFamily: 'Nunito, sans-serif', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}>
          Review the questions and answers
          <ChevronDown size={16} aria-hidden="true" style={{ transform: review ? 'rotate(180deg)' : 'none', transition: 'transform .2s' }} />
        </button>
        {review && (
          <div style={{ marginTop: 10 }}>
            <Suspense fallback={<div style={{ fontSize: 13, fontWeight: 700, color: 'var(--textM)' }}>Loading…</div>}>
              <Daily5Review ids={ids} ok={ok} />
            </Suspense>
          </div>
        )}
      </div>
    </div>
  )
}
