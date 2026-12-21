import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import Confetti from '../Confetti'
import useModal from './useModal'
import { prefersReducedMotion } from './parts'
import { weekWords } from '../../lib/cheers'
import { sfx } from '../../lib/feedback'

/**
 * The message for a weekly goal that was just reached: the seven days of the week, the ones practised filled in, and how many.
 * A real dialog, like the level-up message. Confetti only when the device has not asked for less motion.
 */
export default function WeekDialog({ week, onClose }) {
  const root = useRef(null)
  const words = weekWords(week)
  const [confetti, setConfetti] = useState(() => !prefersReducedMotion())
  useModal(root, onClose)
  useEffect(() => { sfx('goal') }, [])

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="week-up">
      <Confetti active={confetti} onDone={() => setConfetti(false)} />
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="week-title" aria-describedby="week-line" className="lvlup">
        <div className="lvlup-kicker lvlup-kicker-green">Weekly goal</div>
        <ol className="lvlup-week" aria-hidden="true">
          {(week.days || []).map(d => (
            <li key={d.key} className={d.active ? 'on' : ''}>{d.active ? <Check size={16} strokeWidth={4} /> : d.letter}</li>
          ))}
        </ol>
        <h2 id="week-title">{words.headline}</h2>
        <p id="week-line">{words.line}</p>
        <div className="lvlup-actions">
          <button type="button" className="duo-btn duo-btn-green" data-autofocus="" onClick={onClose}>Keep going</button>
        </div>
      </div>
    </div>
  )
}
