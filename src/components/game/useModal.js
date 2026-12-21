import { useEffect, useRef } from 'react'

/**
 * What makes a message over the page a real dialog, for the level-up, achievement and weekly goal messages:
 * focus moves into it (to the first thing marked data-autofocus) and stays there (Tab and Shift+Tab go round inside it),
 * Escape closes it, the page behind stops scrolling, and focus goes back to where it was when it closes.
 * `root` is a ref to the dialog box.
 */
export default function useModal(root, onClose) {
  const close = useRef(onClose)
  close.current = onClose          // the newest one, without setting everything up again when a parent draws again

  useEffect(() => {
    const before = document.activeElement
    const box = root.current
    box?.querySelector('[data-autofocus]')?.focus()
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); close.current?.(); return }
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
  }, [root])
}
