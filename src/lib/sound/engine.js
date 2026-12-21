// Plays the sounds in src/lib/sound/recipes.js with Web Audio (the browser's own sound maker). Nothing here touches the page, so the
// rules can be tested with a pretend sound maker, and the same scheduling is used to render the sounds for checking.
//
// What it takes care of:
//  - The sound maker is only created when it is first wanted, and woken by a tap: browsers keep sound quiet until the person has
//    touched the page, and iPhones until a tap or a key press wakes it.
//  - Every sound goes through one master level and a compressor, so two sounds together can never be harsh or clip.
//  - It is put back to sleep a few seconds after the last sound or tap. An awake sound maker keeps a phone's speaker (and a
//    Bluetooth speaker) switched on for nothing.
//  - A sound that cannot start on time is dropped, never played late.
import { SOUNDS, recipeLength } from './recipes.js'

export const MASTER_GAIN = 0.55
const FLOOR = 0.0001                 // exponential fades cannot reach zero
const START_DELAY = 0.012            // seconds: a moment to get everything scheduled before the first note
const IDLE_SECONDS = 5               // how long after the last sound it stays awake
const LATE_MS = 400                  // a sound that had to wait this long for the sound maker to wake is not played
const MAX_HZ = 9000                  // no squeal: partials above this are left out
const BELL = [{ r: 1, g: 1, d: 1 }, { r: 2.76, g: 0.45, d: 0.6 }, { r: 5.4, g: 0.22, d: 0.4 }, { r: 8.93, g: 0.1, d: 0.25 }]

/** Master level and compressor: where every sound ends up. Returns the node sounds are connected to. */
export function buildChain(ctx) {
  const master = ctx.createGain()
  master.gain.value = MASTER_GAIN
  const comp = ctx.createDynamicsCompressor()
  comp.threshold.value = -14
  comp.knee.value = 12
  comp.ratio.value = 6
  comp.attack.value = 0.003
  comp.release.value = 0.15
  master.connect(comp)
  comp.connect(ctx.destination)
  return master
}

/** Half a second of hiss for the confetti pop. The same every time, so a test can render it twice and get the same sound. */
export function makeNoise(ctx, seconds = 0.5) {
  const n = Math.max(1, Math.floor(ctx.sampleRate * seconds))
  const buffer = ctx.createBuffer(1, n, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 22222
  for (let i = 0; i < n; i++) {
    seed = (seed * 1664525 + 1013904223) >>> 0
    data[i] = (seed / 4294967296) * 2 - 1
  }
  return buffer
}

function playTone(ctx, out, v, at) {
  const osc = ctx.createOscillator()
  osc.type = v.wave || 'triangle'
  osc.frequency.setValueAtTime(v.f, at)
  if (v.to) osc.frequency.exponentialRampToValueAtTime(v.to, at + v.dur)
  const env = ctx.createGain()
  const attack = v.attack || 0.008
  env.gain.setValueAtTime(FLOOR, at)
  env.gain.linearRampToValueAtTime(v.gain, at + attack)
  if (v.hold) env.gain.setValueAtTime(v.gain, at + attack + v.hold)
  env.gain.exponentialRampToValueAtTime(FLOOR, at + v.dur)
  osc.connect(env)
  env.connect(out)
  osc.start(at)
  osc.stop(at + v.dur + 0.03)
}

function playNoise(ctx, out, v, at, noise) {
  const src = ctx.createBufferSource()
  src.buffer = noise
  const filter = ctx.createBiquadFilter()
  filter.type = 'bandpass'
  filter.Q.value = v.q
  filter.frequency.setValueAtTime(v.from, at)
  filter.frequency.exponentialRampToValueAtTime(v.to, at + v.dur)
  const env = ctx.createGain()
  env.gain.setValueAtTime(FLOOR, at)
  env.gain.linearRampToValueAtTime(v.gain, at + 0.004)
  env.gain.exponentialRampToValueAtTime(FLOOR, at + v.dur)
  src.connect(filter)
  filter.connect(env)
  env.connect(out)
  src.start(at)
  src.stop(at + v.dur + 0.03)
}

/** Writes one sound into the sound maker, starting at `when` (seconds on its clock). `out` is where it is connected. */
export function scheduleRecipe(ctx, out, recipe, when, noise) {
  for (const v of recipe.voices) {
    const at = when + v.at
    if (v.kind === 'tone') playTone(ctx, out, v, at)
    else if (v.kind === 'bell') {
      for (const p of BELL) {
        const f = v.f * p.r
        if (f <= MAX_HZ) playTone(ctx, out, { wave: 'sine', f, dur: v.dur * p.d, gain: v.gain * p.g, attack: 0.004 }, at)
      }
    } else if (v.kind === 'noise' && noise) playNoise(ctx, out, v, at, noise)
  }
}

/**
 * The player. `getContextClass()` gives the browser's AudioContext (or null where there is none: the server, an old browser).
 * play(name) returns true when the sound was started, false when it was not (no sound maker, not awake yet, unknown name).
 * It never throws: a sound is a nicety, and the page must not break because the speaker did.
 */
export function createEngine({ getContextClass, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id), now = () => Date.now() } = {}) {
  let ctx = null
  let master = null
  let noise = null
  let idle = null
  let fresh = false                     // made a moment ago and not yet given the silent note
  const lanes = {}

  function ensure() {
    if (ctx) return ctx
    let Context = null
    try { Context = getContextClass ? getContextClass() : null } catch { Context = null }
    if (!Context) return null
    try { ctx = new Context({ latencyHint: 'interactive' }) } catch {
      try { ctx = new Context() } catch { ctx = null; return null }
    }
    try { master = buildChain(ctx); noise = makeNoise(ctx) } catch { ctx = null; master = null; return null }
    fresh = true
    return ctx
  }

  /** iPhones want something played inside a tap before they will play anything later: one silent sample, the first time only. */
  function prime(c) {
    if (!fresh) return
    fresh = false
    try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0) } catch { /* not needed everywhere */ }
  }

  /** Put it back to sleep in a few seconds, replacing any earlier plan to. */
  function sleepSoon(c, seconds) {
    clearTimer(idle)
    idle = setTimer(() => { try { c.suspend && c.suspend() } catch { /* nothing to do */ } }, seconds * 1000)
  }

  function wake(c) {
    try {
      const p = c.resume && c.resume()
      if (p && typeof p.then === 'function') p.then(() => {}, () => {})
      return p
    } catch { return null }
  }

  function start(c, recipe) {
    const t = c.currentTime
    const bus = c.createGain()
    bus.gain.value = 1
    bus.connect(master)
    const before = lanes[recipe.lane]
    if (before) {                       // a new sound in the same lane takes over: the old one fades out in a few thousandths of a second
      try { before.gain.cancelScheduledValues(t); before.gain.setTargetAtTime(0, t, 0.02) } catch { /* it has already ended */ }
    }
    lanes[recipe.lane] = bus
    scheduleRecipe(c, bus, recipe, t + START_DELAY, noise)
    sleepSoon(c, recipeLength(recipe) + IDLE_SECONDS)
  }

  return {
    /** Wake the sound maker (making it the first time). Call it from a tap or a key press. It goes back to sleep a few seconds later unless a sound keeps it up. */
    unlock() {
      const c = ensure()
      if (!c) return false
      if (c.state !== 'running') wake(c)
      prime(c)
      sleepSoon(c, IDLE_SECONDS)        // every sound is shorter than this, so a tap in the middle of one never cuts it off
      return true
    },
    play(name) {
      try {
        const recipe = SOUNDS[name]
        if (!recipe) return false
        const c = ensure()
        if (!c) return false
        prime(c)
        if (c.state === 'running') { start(c, recipe); return true }
        const asked = now()             // asleep: wake it, and play only if it is up in time
        const p = wake(c)
        if (p && typeof p.then === 'function') p.then(() => { if (c.state === 'running' && now() - asked < LATE_MS) start(c, recipe) }, () => {})
        return false
      } catch { return false }
    },
    get running() { return !!ctx && ctx.state === 'running' },
  }
}
