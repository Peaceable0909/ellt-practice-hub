import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Avatar from '../Avatar'
import Confetti from '../Confetti'
import { levelUpWords } from '../../lib/levelUp'
import { prefersReducedMotion } from './parts'

/**
 * The level-up message: the student's buddy wearing what the new level gave, the level's name, and two buttons.
 * It is a real dialog: focus moves into it and stays there, Escape or a tap outside closes it, and focus goes back where it was.
 * Confetti only when the device has not asked for less motion. "Try it on" opens the buddy editor with the new part already on.
 */
export default function LevelUpDialog({ from, to, avatar, onClose }) {
  const navigate = useNavigate()
  const root = useRef(null)
  const words = levelUpWords(from, to)
  const [confetti, setConfetti] = useState(() => !prefersReducedMotion())
  const wearing = words.wear ? { ...avatar, [words.wear.key]: words.wear.id } : avatar

  useEffect(() => {
    const before = document.activeElement
    const box = root.current
    box?.querySelector('[data-autofocus]')?.focus()
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return }
      if (e.key !== 'Tab' || !box) return
      const items = [...box.querySelectorAll('button, a[href]')].filter(el => !el.disabled)
      if (!items.length) return
      const first = items[0], last = items[items.length - 1]
      if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus() }
      else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
    }
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      before?.focus?.()
    }
  }, [onClose])

  function tryOn() {
    onClose()
    navigate('/profile', { state: { tryOn: { key: words.wear.key, id: words.wear.id } } })
  }

  return (
    <div className="lvlup-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose() }} data-testid="level-up">
      <Confetti active={confetti} onDone={() => setConfetti(false)} />
      <div ref={root} role="dialog" aria-modal="true" aria-labelledby="lvlup-title" aria-describedby="lvlup-line" className="lvlup">
        <div className="lvlup-kicker">Level up!</div>
        <div className="lvlup-art">
          <Avatar avatar={wearing} size={132} />
        </div>
        <h2 id="lvlup-title">{words.headline}</h2>
        <p id="lvlup-line">{words.line}</p>
        <div className="lvlup-actions">
          {words.wear && (
            <button type="button" className="duo-btn duo-btn-green" data-autofocus="" onClick={tryOn}>Try it on</button>
          )}
          <button type="button" className={`duo-btn ${words.wear ? 'duo-btn-outline' : 'duo-btn-green'}`} data-autofocus={words.wear ? undefined : ''} onClick={onClose}>Keep going</button>
        </div>
      </div>
    </div>
  )
}
