import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import Badge from './Badge'
import useModal from './useModal'
import { badgeWords } from '../../lib/achievements'
import { sfx } from '../../lib/feedback'

/**
 * The message for a new achievement (or several earned together): their round pictures, the title and what the student did.
 * A real dialog, like the level-up message: focus moves in and stays, Escape or a tap outside closes it. No confetti: that is for levels.
 */
export default function BadgeDialog({ ids, onClose }) {
  const navigate = useNavigate()
  const root = useRef(null)
  const words = badgeWords(ids)
  useModal(root, onClose)
  useEffect(() => { sfx('achievement') }, [])
  if (!words) return null
  const one = words.badges.length === 1

  function seeAll() {
    onClose()
    navigate('/progress')
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="badge-up">
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="badge-title" aria-describedby="badge-line" className="lvlup">
        <div className="lvlup-kicker lvlup-kicker-gold">{one ? 'Achievement unlocked!' : 'New achievements!'}</div>
        <div className="lvlup-badges" aria-hidden="true">
          {words.badges.slice(0, 6).map(b => <Badge key={b.id} icon={b.icon} tone={b.tone} size={one ? 96 : 64} />)}
        </div>
        <h2 id="badge-title">{words.headline}</h2>
        <p id="badge-line">{words.line}</p>
        <div className="lvlup-actions">
          <button type="button" className="duo-btn duo-btn-green" data-autofocus="" onClick={onClose}>Nice!</button>
          <button type="button" className="duo-btn duo-btn-outline" onClick={seeAll}>See my achievements</button>
        </div>
      </div>
    </div>
  )
}
