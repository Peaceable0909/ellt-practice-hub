import { useCallback, useEffect, useMemo, useRef } from 'react'
import gsap from 'gsap'
import './Cubes.css'

// Cubes (from React Bits; the idea is from Can Tastemel's lambda.ai page), adapted for a hero background:
//  - it follows the pointer anywhere on the page, not only over the grid, so text and buttons on top do not block it
//  - it sleeps while `paused`, and only animates cubes whose tilt actually changes
//  - it never blocks a finger from scrolling (the original cancelled touch moves)
//  - a click on empty space sends a ripple across the grid; a click on a link or button does not

const INTERACTIVE = 'a, button, input, textarea, select, summary, label, [role="button"]'

export default function Cubes({
  gridSize = 8,
  maxAngle = 45,
  radius = 3,
  easing = 'power3.out',
  duration = { enter: 0.3, leave: 0.6 },
  cellGap,
  borderStyle = '1px solid #fff',
  faceColor = '#120F17',
  shadow = false,
  autoAnimate = true,
  rippleOnClick = true,
  rippleColor = '#fff',
  rippleSpeed = 2,
  paused = false,
}) {
  const sceneRef = useRef(null)
  const cubesRef = useRef([])        // { el, faces, r, c, angle }
  const activeRef = useRef(false)    // a person is steering: the idle wandering waits
  const idleRef = useRef(0)
  const pausedRef = useRef(paused)
  pausedRef.current = paused

  const colGap = typeof cellGap === 'number' ? `${cellGap}px` : cellGap?.col !== undefined ? `${cellGap.col}px` : '5%'
  const rowGap = typeof cellGap === 'number' ? `${cellGap}px` : cellGap?.row !== undefined ? `${cellGap.row}px` : '5%'

  const tiltAt = useCallback((rowCenter, colCenter) => {
    for (const cube of cubesRef.current) {
      const dist = Math.hypot(cube.r - rowCenter, cube.c - colCenter)
      const angle = dist <= radius ? (1 - dist / radius) * maxAngle : 0
      if (angle === cube.angle || (angle !== 0 && Math.abs(angle - cube.angle) < 0.6)) continue   // too small a change to bother
      cube.angle = angle
      gsap.to(cube.el, {
        duration: angle > 0 ? duration.enter : duration.leave,
        ease: angle > 0 ? easing : 'power3.out',
        overwrite: true, rotateX: -angle, rotateY: angle,
      })
    }
  }, [radius, maxAngle, easing, duration.enter, duration.leave])

  const resetAll = useCallback(() => {
    for (const cube of cubesRef.current) {
      if (cube.angle === 0) continue
      cube.angle = 0
      gsap.to(cube.el, { duration: duration.leave, rotateX: 0, rotateY: 0, ease: 'power3.out', overwrite: true })
    }
  }, [duration.leave])

  // Collect the cubes once the grid is drawn (this effect has to come before the ones that use them)
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return undefined
    cubesRef.current = [...scene.querySelectorAll('.lp-cube')].map(el => ({
      el, r: +el.dataset.row, c: +el.dataset.col, angle: 0, faces: [...el.querySelectorAll('.lp-cube-face')],
    }))
    return () => { cubesRef.current.forEach(c => gsap.killTweensOf(c.el)); cubesRef.current = [] }
  }, [gridSize])

  // Follow the pointer (a mouse or a pen; a finger is left alone so the page can scroll) and ripple on a click
  useEffect(() => {
    const scene = sceneRef.current
    if (!scene) return undefined
    let frame = 0

    const onMove = e => {
      if (e.pointerType === 'touch' || pausedRef.current) return
      const rect = scene.getBoundingClientRect()
      const col = (e.clientX - rect.left) / (rect.width / gridSize)
      const row = (e.clientY - rect.top) / (rect.height / gridSize)
      activeRef.current = true
      clearTimeout(idleRef.current)
      idleRef.current = setTimeout(() => { activeRef.current = false }, 2500)
      if (frame) cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => { frame = 0; tiltAt(row, col) })
    }

    const onClick = e => {
      if (!rippleOnClick || pausedRef.current) return
      if (e.target?.closest?.(INTERACTIVE)) return
      const rect = scene.getBoundingClientRect()
      if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) return
      const colHit = Math.floor((e.clientX - rect.left) / (rect.width / gridSize))
      const rowHit = Math.floor((e.clientY - rect.top) / (rect.height / gridSize))
      const spread = 0.15 / rippleSpeed
      const anim = 0.3 / rippleSpeed
      const hold = 0.6 / rippleSpeed
      const rings = {}
      for (const cube of cubesRef.current) {
        const ring = Math.round(Math.hypot(cube.r - rowHit, cube.c - colHit))
        ;(rings[ring] ||= []).push(...cube.faces)
      }
      Object.keys(rings).map(Number).sort((a, b) => a - b).forEach(ring => {
        const delay = ring * spread
        gsap.to(rings[ring], { backgroundColor: rippleColor, duration: anim, delay, ease: 'power3.out' })
        gsap.to(rings[ring], { backgroundColor: faceColor, duration: anim, delay: delay + anim + hold, ease: 'power3.out' })
      })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('click', onClick)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('click', onClick)
      if (frame) cancelAnimationFrame(frame)
      clearTimeout(idleRef.current)
    }
  }, [gridSize, tiltAt, rippleOnClick, rippleColor, rippleSpeed, faceColor])

  // When nobody is steering, an invisible pointer wanders over the grid (about 30 frames a second is plenty)
  useEffect(() => {
    if (!autoAnimate) return undefined
    let raf = 0
    let last = 0
    const pos = { x: Math.random() * gridSize, y: Math.random() * gridSize }
    let target = { x: Math.random() * gridSize, y: Math.random() * gridSize }
    const loop = ts => {
      raf = requestAnimationFrame(loop)
      if (pausedRef.current || activeRef.current || document.hidden || ts - last < 32) return
      last = ts
      pos.x += (target.x - pos.x) * 0.04
      pos.y += (target.y - pos.y) * 0.04
      tiltAt(pos.y, pos.x)
      if (Math.hypot(pos.x - target.x, pos.y - target.y) < 0.15) target = { x: Math.random() * gridSize, y: Math.random() * gridSize }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [autoAnimate, gridSize, tiltAt])

  // Leaving the page for another tab lets the cubes settle
  useEffect(() => { if (paused) resetAll() }, [paused, resetAll])

  const cells = useMemo(() => Array.from({ length: gridSize }), [gridSize])
  const style = {
    '--cube-face-border': borderStyle,
    '--cube-face-bg': faceColor,
    '--cube-face-shadow': shadow === true ? '0 0 6px rgba(0,0,0,.5)' : shadow || 'none',
  }
  const sceneStyle = {
    gridTemplateColumns: `repeat(${gridSize}, 1fr)`,
    gridTemplateRows: `repeat(${gridSize}, 1fr)`,
    columnGap: colGap,
    rowGap,
  }

  return (
    <div className="lp-cubes" style={style}>
      <div ref={sceneRef} className="lp-cubes-scene" style={sceneStyle}>
        {cells.map((_, r) => cells.map((__, c) => (
          <div key={`${r}-${c}`} className="lp-cube" data-row={r} data-col={c}>
            <div className="lp-cube-face lp-cube-face--top" />
            <div className="lp-cube-face lp-cube-face--bottom" />
            <div className="lp-cube-face lp-cube-face--left" />
            <div className="lp-cube-face lp-cube-face--right" />
            <div className="lp-cube-face lp-cube-face--front" />
            <div className="lp-cube-face lp-cube-face--back" />
          </div>
        )))}
      </div>
    </div>
  )
}
