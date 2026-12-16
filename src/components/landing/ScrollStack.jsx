import { Children, cloneElement, isValidElement, useEffect, useRef } from 'react'
import { stackCoverage, stackScale } from '../../lib/landing'
import { prefersReducedMotion } from './hooks'
import './ScrollStack.css'

// ScrollStack (from React Bits), adapted for a whole page: cards pile up as you scroll. The original moves every card with
// JavaScript on each scroll event, which wobbles on phones. Here the browser pins the cards itself (position: sticky) and
// JavaScript only shrinks and dims the cards that are being covered, which is gentle enough to lag a frame without anyone noticing.

export const ScrollStackItem = ({ children, itemClassName = '', ...rest }) => (
  <div className={`scroll-stack-card ${itemClassName}`.trim()} {...rest}>{children}</div>
)

export default function ScrollStack({
  children,
  className = '',
  stackPosition = 92,        // px from the top of the window where the first card comes to rest (clear of the header)
  itemStackDistance = 20,    // px each later card rests lower than the one before, so the pile shows its edges
  itemDistance = 36,         // px of space between cards before they pile up
  baseScale = 0.92,          // how small the first card gets when covered
  itemScale = 0.02,          // how much less each later card shrinks
  dimAmount = 0.22,          // how dark a fully covered card gets (0 to 1)
  endSpace = 120,            // px of rest after the last card before the page moves on
  onStackComplete,
}) {
  const rootRef = useRef(null)
  const items = Children.toArray(children).filter(isValidElement)

  useEffect(() => {
    const root = rootRef.current
    if (!root || prefersReducedMotion()) return undefined
    const cards = [...root.querySelectorAll(':scope > .scroll-stack-card')]
    if (cards.length < 2) return undefined

    let frame = 0
    let near = true
    let completed = false

    const reset = () => cards.forEach(c => { c.style.transform = ''; c.style.setProperty('--dim', '0') })

    const update = () => {
      frame = 0
      // On a short window the cards are not pinned (see the CSS), so there is nothing to shrink
      if (getComputedStyle(cards[0]).position !== 'sticky') { reset(); return }
      // Measure everything first, then change styles, so the page is not re-measured between cards
      const tops = cards.map(c => c.getBoundingClientRect().top)
      const heights = cards.map(c => c.offsetHeight)
      let lastCoverage = 0
      cards.forEach((card, i) => {
        if (i === cards.length - 1) return
        const stuck = stackPosition + i * itemStackDistance
        const nextStuck = stackPosition + (i + 1) * itemStackDistance
        const c = stackCoverage(tops[i + 1], stuck, heights[i], nextStuck)
        if (i === cards.length - 2) lastCoverage = c
        card.style.transform = c > 0 ? `scale(${stackScale(c, i, baseScale, itemScale).toFixed(4)})` : ''
        card.style.setProperty('--dim', (c * dimAmount).toFixed(3))
      })
      const done = lastCoverage >= 1
      if (done && !completed) { completed = true; onStackComplete?.() } else if (!done && completed) completed = false
    }
    const request = () => { if (near && !frame) frame = requestAnimationFrame(update) }

    const io = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(([e]) => { near = e.isIntersecting; if (near) request() }, { rootMargin: '200px 0px' })
    io?.observe(root)
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    update()
    return () => {
      io?.disconnect()
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      if (frame) cancelAnimationFrame(frame)
      reset()
    }
  }, [stackPosition, itemStackDistance, baseScale, itemScale, dimAmount, onStackComplete])

  return (
    <div
      ref={rootRef}
      className={`scroll-stack ${className}`.trim()}
      style={{ '--stack-top': `${stackPosition}px`, '--stack-gap': `${itemStackDistance}px`, '--stack-space': `${itemDistance}px`, '--stack-end': `${endSpace}px` }}
    >
      {items.map((child, i) => cloneElement(child, { key: child.key ?? i, style: { ...child.props.style, '--i': i } }))}
    </div>
  )
}
