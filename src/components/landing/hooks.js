import { useEffect, useRef, useState } from 'react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'

// Small helpers for the home page's motion. Everything here stands still for people who ask their device to reduce motion,
// and the page still reads in full without any of it.

export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// A mouse or trackpad (not a finger): smooth wheel scrolling and cursor effects only make sense there
export const hasFinePointer = () =>
  typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches

/** Anything with data-rv fades in once, the first time it scrolls into view (CSS in landing.css does the moving). */
export function useReveal(rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const items = [...root.querySelectorAll('[data-rv]')]
    if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') {
      items.forEach(el => el.setAttribute('data-in', ''))
      return undefined
    }
    const io = new IntersectionObserver(entries => {
      for (const e of entries) {
        if (!e.isIntersecting) continue
        e.target.setAttribute('data-in', '')
        io.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -9% 0px', threshold: 0.1 })
    items.forEach(el => io.observe(el))
    return () => io.disconnect()
  }, [rootRef])
}

/**
 * What moves with the scroll position, written straight to the few elements that use it (nothing is stored in React state, and no
 * variable is set on the page root, so a scroll does not make the browser re-check every element):
 *  - [data-progress]: the bar under the header grows from 0 to 100% down the page
 *  - [data-drift="-0.06"]: drifts at that fraction of the scroll speed near the top of the page (a little depth in the hero)
 *  - [data-fill]: gets --fill, 0 to 1, as it passes through the window (the lesson path)
 * and the page root gets data-scrolled="true" once the page has moved, so the header can turn solid.
 */
export function useScrollVars(rootRef) {
  useEffect(() => {
    const root = rootRef.current
    if (!root) return undefined
    const fills = [...root.querySelectorAll('[data-fill]')]
    const bar = root.querySelector('[data-progress]')
    const drifting = prefersReducedMotion() ? [] : [...root.querySelectorAll('[data-drift]')]
    let scrolled = null
    let frame = 0
    const update = () => {
      frame = 0
      const y = window.scrollY || 0
      const vh = window.innerHeight || 1
      if (bar) {
        const max = Math.max(1, document.documentElement.scrollHeight - vh)
        bar.style.transform = `scaleX(${Math.min(1, y / max).toFixed(4)})`
      }
      const moved = y > 24
      if (moved !== scrolled) { scrolled = moved; root.dataset.scrolled = String(moved) }
      if (y < vh * 1.6) for (const el of drifting) el.style.transform = `translate3d(0, ${(y * Number(el.dataset.drift)).toFixed(1)}px, 0)`
      for (const el of fills) {
        const r = el.getBoundingClientRect()
        const p = (vh * 0.62 - r.top) / Math.max(1, r.height)
        el.style.setProperty('--fill', Math.min(1, Math.max(0, p)).toFixed(4))
      }
    }
    const request = () => { if (!frame) frame = requestAnimationFrame(update) }
    update()
    window.addEventListener('scroll', request, { passive: true })
    window.addEventListener('resize', request)
    return () => {
      window.removeEventListener('scroll', request)
      window.removeEventListener('resize', request)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [rootRef])
}

/** Follows a media query (for example '(max-width: 640px)'), so a prop can change with the window. */
export function useMedia(query) {
  const get = () => typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia(query).matches
  const [matches, setMatches] = useState(get)
  useEffect(() => {
    if (!window.matchMedia) return undefined
    const mq = window.matchMedia(query)
    const on = () => setMatches(mq.matches)
    on()
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return matches
}

/** True while the element is on screen (with a margin), so loops can sleep when nobody can see them. */
export function useInView(ref, margin = '120px') {
  const [inView, setInView] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return undefined
    if (typeof IntersectionObserver === 'undefined') { setInView(true); return undefined }
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { rootMargin: margin })
    io.observe(el)
    return () => io.disconnect()
  }, [ref, margin])
  return inView
}

/**
 * Counts 0..total on a loop while `active`: type a letter, reveal a word. It waits at the end, then starts again.
 * With reduced motion it simply returns the finished state.
 */
export function useStepper(total, { stepMs = 60, startMs = 700, holdMs = 4200, active = true } = {}) {
  const reduced = prefersReducedMotion()
  const [n, setN] = useState(0)
  useEffect(() => {
    if (reduced) return undefined
    if (!active) { setN(0); return undefined }
    let alive = true
    let timer = 0
    const tick = i => {
      if (!alive) return
      setN(i)
      timer = setTimeout(() => tick(i < total ? i + 1 : 0), i < total ? stepMs : holdMs)
    }
    timer = setTimeout(() => tick(1), startMs)
    return () => { alive = false; clearTimeout(timer) }
  }, [active, total, stepMs, startMs, holdMs, reduced])
  return reduced ? total : n
}

/**
 * Smooth wheel scrolling for a mouse or trackpad, and nothing at all for touch screens (a finger keeps its own native
 * scrolling) or for people who asked for less motion. Returns a ref to the Lenis instance, or null when it is off.
 */
export function useSmoothScroll() {
  const lenis = useRef(null)
  useEffect(() => {
    if (prefersReducedMotion() || !hasFinePointer()) return undefined
    const instance = new Lenis({ lerp: 0.11, wheelMultiplier: 0.95, smoothWheel: true, syncTouch: false })
    lenis.current = instance
    let raf = requestAnimationFrame(function loop(t) { instance.raf(t); raf = requestAnimationFrame(loop) })
    return () => { cancelAnimationFrame(raf); instance.destroy(); lenis.current = null }
  }, [])
  return lenis
}
