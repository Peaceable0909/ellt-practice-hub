// Plays the sounds in src/lib/sound/recipes.js with Web Audio (the browser's own sound maker). Nothing here touches the page, so the
// rules can be tested with a pretend sound maker, and the same scheduling is used to render the sounds for checking.
//
// What it takes care of:
//  - The sound maker is only created when it is first wanted, and woken by a tap: browsers keep sound quiet until the person has
//    touched the page, and iPhones until a tap or a key press wakes it.
//  - Every sound goes through one master level and a soft limiter that does nothing at normal levels and rounds off a pile-up of
//    sounds instead of crackling. There is no compressor: on short sounds it pumps and adds a rough edge.
//  - A little room (a short, dark reverb made in code) is added to every sound. It is what makes a plain synthesised note sound finished.
//  - It stays awake for a while after the last sound, so a run of answers in a lesson is not each started from sleep (starting the
//    speaker up is when clicks and clipped first notes happen), and goes to sleep after that, because an awake sound maker keeps a
//    phone's speaker (and a Bluetooth speaker) switched on for nothing.
//  - A sound that cannot start on time is dropped, never played late.
import { SOUNDS, TIMBRES, recipeLength } from './recipes.js'

export const MASTER_GAIN = 0.9
const FLOOR = 0.0001                 // exponential fades cannot reach zero
const START_DELAY = 0.02             // seconds: a moment to get everything scheduled before the first note
const IDLE_SECONDS = 20              // how long after the last sound it stays awake
const LATE_MS = 400                  // a sound that had to wait this long for the sound maker to wake is not played
const MAX_HZ = 7000                  // no squeal: partials above this are left out
export const ROOM_SECONDS = 0.6      // how long the room rings
export const ROOM_SEND = 0.45        // how much of each sound is sent to the room
const KNEE = 0.6                     // the limiter does nothing below this level

/** The curve of the soft limiter: exactly straight up to KNEE, then it bends towards 1 and never goes past it. */
export function limiterCurve(points = 2049) {
  const curve = new Float32Array(points)
  for (let i = 0; i < points; i++) {
    const x = (i / (points - 1)) * 2 - 1
    const a = Math.abs(x)
    curve[i] = a <= KNEE ? x : Math.sign(x) * (KNEE + (1 - KNEE) * Math.tanh((a - KNEE) / (1 - KNEE)))
  }
  return curve
}

/**
 * A small room: two channels of fading, darkening noise with a hair of silence before it, so the start of every note stays crisp and only the
 * tail has the room in it. The same every time, so a test can render it twice and get the same sound.
 */
export function makeRoom(ctx, seconds = ROOM_SECONDS) {
  const rate = ctx.sampleRate
  const n = Math.max(2, Math.floor(rate * seconds))
  const buffer = ctx.createBuffer(2, n, rate)
  const pre = Math.floor(rate * 0.012)
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c)
    let seed = c ? 90210 : 31337
    let low = 0
    for (let i = pre; i < n; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0
      const white = (seed / 4294967296) * 2 - 1
      const t = (i - pre) / rate
      low += (0.45 * Math.exp(-t / 0.2) + 0.07) * (white - low)           // the room gets darker as it fades
      data[i] = low * Math.exp(-t / 0.12) * (1 - Math.exp(-t / 0.008))
    }
  }
  return buffer
}

/**
 * Master level, soft limiter and room: where every sound ends up. Returns the node sounds are connected to; `.room` is the
 * node to connect to as well to put the sound in the room. Pieces that an old browser lacks are left out, never fatal.
 */
export function buildChain(ctx) {
  const master = ctx.createGain()
  master.gain.value = MASTER_GAIN
  let out = ctx.destination
  try {
    const limit = ctx.createWaveShaper()
    limit.curve = limiterCurve()
    limit.oversample = '2x'
    limit.connect(ctx.destination)
    out = limit
  } catch { out = ctx.destination }
  master.connect(out)
  try {
    const send = ctx.createGain()
    send.gain.value = ROOM_SEND
    const room = ctx.createConvolver()
    room.buffer = makeRoom(ctx)
    send.connect(room)
    room.connect(out)
    master.room = send
  } catch { master.room = null }
  return master
}

/** Wire a new sound's own level control to the master level and to the room. The level control starts at the sound's loudness trim. */
export function connectBus(bus, master, recipe) {
  bus.gain.value = Number.isFinite(recipe?.level) && recipe.level > 0 ? recipe.level : 1
  bus.connect(master)
  if (master.room) bus.connect(master.room)
}

function playTone(ctx, out, v, at) {
  const osc = ctx.createOscillator()
  osc.type = v.wave || 'sine'
  osc.frequency.setValueAtTime(v.f, at)
  if (v.to) osc.frequency.exponentialRampToValueAtTime(v.to, at + v.dur)
  const env = ctx.createGain()
  const attack = v.attack || 0.006
  env.gain.setValueAtTime(FLOOR, at)
  env.gain.linearRampToValueAtTime(v.gain, at + attack)
  if (v.hold) env.gain.setValueAtTime(v.gain, at + attack + v.hold)
  env.gain.exponentialRampToValueAtTime(FLOOR, at + v.dur)
  osc.connect(env)
  env.connect(out)
  osc.start(at)
  osc.stop(at + v.dur + 0.03)
}

function playChime(ctx, out, v, at) {
  for (const [ratio, level, span] of TIMBRES[v.timbre || 'mallet'] || TIMBRES.mallet) {
    const f = v.f * ratio
    if (f <= MAX_HZ) playTone(ctx, out, { wave: 'sine', f, dur: v.dur * span, gain: v.gain * level, attack: ratio === 1 ? 0.008 : 0.005 }, at)
  }
}

/** Writes one sound into the sound maker, starting at `when` (seconds on its clock). `out` is where it is connected. */
export function scheduleRecipe(ctx, out, recipe, when) {
  for (const v of recipe.voices) {
    const at = when + v.at
    if (v.kind === 'tone') playTone(ctx, out, v, at)
    else if (v.kind === 'chime') playChime(ctx, out, v, at)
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
  let idle = null
  let fresh = false                     // made a moment ago and not yet given the silent note
  const lanes = {}

  function ensure() {
    if (ctx) return ctx
    let Context = null
    try { Context = getContextClass ? getContextClass() : null } catch { Context = null }
    if (!Context) return null
    try { ctx = new Context({ latencyHint: 'balanced' }) } catch {
      try { ctx = new Context() } catch { ctx = null; return null }
    }
    try { master = buildChain(ctx) } catch { ctx = null; master = null; return null }
    fresh = true
    return ctx
  }

  /** iPhones want something played inside a tap before they will play anything later: one silent sample, the first time only. */
  function prime(c) {
    if (!fresh) return
    fresh = false
    try { const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, 22050); s.connect(c.destination); s.start(0) } catch { /* not needed everywhere */ }
  }

  /** Put it back to sleep in a while, replacing any earlier plan to. */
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

  function start(c, recipe, late = false) {
    const t = c.currentTime
    const bus = c.createGain()
    connectBus(bus, master, recipe)
    const before = lanes[recipe.lane]
    if (before) {                       // a new sound in the same lane takes over: the old one fades out in a few hundredths of a second
      try { before.gain.cancelScheduledValues(t); before.gain.setTargetAtTime(0, t, 0.015) } catch { /* it has already ended */ }
    }
    lanes[recipe.lane] = bus
    // A speaker that has only just started needs a moment before the first note is clean, so a sound that had to wait for it waits a little more.
    scheduleRecipe(c, bus, recipe, t + START_DELAY + (late ? 0.04 : 0))
    sleepSoon(c, recipeLength(recipe) + ROOM_SECONDS + IDLE_SECONDS)
  }

  return {
    /** Wake the sound maker (making it the first time). Call it from a tap or a key press. It goes back to sleep a while later unless a sound keeps it up. */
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
        if (p && typeof p.then === 'function') p.then(() => { if (c.state === 'running' && now() - asked < LATE_MS) start(c, recipe, true) }, () => {})
        return false
      } catch { return false }
    },
    get running() { return !!ctx && ctx.state === 'running' },
  }
}
