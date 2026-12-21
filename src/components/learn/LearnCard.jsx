import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { GraduationCap, ChevronRight, Repeat, LockKeyhole } from 'lucide-react'
import { INDEX, learnSummary, MOST_LESSON_QUESTIONS } from '../../lib/learn/engine'
import { perfectXp } from '../../lib/game'
import { unitAccess } from '../../lib/learn/access'
import { quietCard } from '../PlanBits'

/**
 * Learn on the Today screen: the next lesson, how far the student is, and reviews that are waiting. It sits in the main bundle
 * (the Learn screens themselves load only when opened), so it uses nothing but the small pieces in src/lib/learn.
 * `gate` and `price` say whether the next lesson is behind the one-time payment (src/lib/learn/access.js); without them nothing is.
 */
export default function LearnCard({ rows = [], ready = true, todayKey, gate, price }) {
  const tz = -new Date().getTimezoneOffset()
  const sum = useMemo(() => (ready ? learnSummary(rows, { todayKey, tz }) : null), [ready, rows, todayKey, tz])
  if (!sum) return null

  const { next, doneCount, lessonCount, reviews, weak } = sum
  const unit = next ? INDEX.byUnit.get(next.unit) : null
  const waiting = reviews.length + (weak.length ? 1 : 0)
  const pct = lessonCount ? Math.round((doneCount / lessonCount) * 100) : 0

  const gated = !!next && unitAccess(gate, next.unit) === 'locked'
  const adFirst = !!next && unitAccess(gate, next.unit) === 'ad'          // the next lesson is in a unit that starts with a short ad
  const label = price?.label || ''
  const best = perfectXp('lesson', MOST_LESSON_QUESTIONS)         // what a lesson with no mistake earns, worked out by the real XP rules

  const title = gated ? 'Unlock the full course' : !next ? 'You have finished every lesson that is ready' : doneCount === 0 ? 'Learn English step by step' : `Next: ${next.title}`
  const sub = gated
    ? `${label ? `One payment of ${label}` : 'One payment'} opens Unit ${unit.n} and every unit after it`
    : !next
      ? 'Revise what you learned, or wait for the next unit.'
      : doneCount === 0
        ? `Start with Lesson 1: ${next.title} · ${next.minutes} min · up to ${best} XP`
        : adFirst
          ? `Unit ${unit.n} · Lesson ${next.n} · starts with a short ad`
          : `Unit ${unit.n} · Lesson ${next.n} · ${next.minutes} min · up to ${best} XP`

  const spoken = [
    `Learn. ${title}.`,
    gated || adFirst ? `${sub}.` : '',
    !gated && !adFirst && next ? `Worth up to ${best} XP.` : '',
    `${doneCount} of ${lessonCount} lessons done.`,
    waiting ? `${waiting} ${waiting === 1 ? 'review' : 'reviews'} waiting.` : '',
  ].filter(Boolean).join(' ')

  return (
    <Link to={gated ? '/learn/unlock' : '/learn'} data-learn-card data-gated={gated ? 'true' : undefined} aria-label={spoken}
      style={{ ...quietCard, display: 'block', padding: '14px 16px', textDecoration: 'none', color: 'inherit' }}>
      <span style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <span aria-hidden="true" style={{ width: 46, height: 46, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--greenD)', borderBottom: '4px solid #2f6d00', color: '#fff' }}>
          {gated ? <LockKeyhole size={24} /> : <GraduationCap size={24} />}
        </span>
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: 'block', fontSize: 11, fontWeight: 900, textTransform: 'uppercase', letterSpacing: '0.7px', color: 'var(--textM)' }}>Learn</span>
          <span style={{ display: 'block', fontSize: 16, fontWeight: 900, color: 'var(--text)', lineHeight: 1.3, marginTop: 1 }}>{title}</span>
          <span style={{ display: 'block', fontSize: 12, fontWeight: 700, color: 'var(--textM)', marginTop: 2, lineHeight: 1.4 }}>{sub}</span>
        </span>
        <ChevronRight size={20} color="var(--textM)" aria-hidden="true" style={{ flexShrink: 0 }} />
      </span>
      <span style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 12 }}>
        <span className="xp-bar" style={{ flex: 1, height: 8, display: 'block' }} role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct} aria-label={`${doneCount} of ${lessonCount} lessons done`}>
          <span className="xp-bar-fill" style={{ display: 'block', width: `${pct}%`, background: 'var(--green)' }} />
        </span>
        <span style={{ fontSize: 12, fontWeight: 800, color: 'var(--textM)', flexShrink: 0 }}>{doneCount}/{lessonCount}</span>
      </span>
      {waiting > 0 && (
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, marginTop: 10, padding: '4px 10px', borderRadius: 99, fontSize: 12, fontWeight: 900, background: 'var(--blueBg)', color: 'var(--blueT)', border: '2px solid var(--blueBdr)' }}>
          <Repeat size={13} aria-hidden="true" /> {waiting} {waiting === 1 ? 'review' : 'reviews'} waiting
        </span>
      )}
    </Link>
  )
}
