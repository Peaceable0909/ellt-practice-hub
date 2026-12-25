// Plays the sounds with Web Audio (the browser's own sound maker). Nothing here touches the page, so the rules can be tested with a pretend
// sound maker, and the same scheduling is used to render the sounds for checking.
//
// A sound is a recording (the mp3 files in src/lib/sound/files/, see src/lib/sound/sources.js) when its file has been fetched and decoded,
// and the synthesised version in src/lib/sound/recipes.js until then, and wherever a file cannot be had (offline on the very first visit, a
// browser that cannot decode it). So there is always a sound, and a student never waits for one.
//
// What it takes care of:
//  - The sound maker is only created when it is first wanted, and woken by a tap: browsers keep sound quiet until the person has
//    touched the page, and iPhones until a tap or a key press wakes it. The files are fetched at that same first tap and not before, so
//    nobody who keeps the sounds off downloads them.
//  - Every sound goes through one master level and a soft limiter that does nothing at normal levels and rounds off a pile-up of
//    sounds instead of crackling. There is no compressor: on short sounds it pumps and adds a rough edge.
//  - A little room (a short, dark reverb made in code) is added to every synthesised sound. It is what makes a plain synthesised note
//    sound finished. A recording already has its own space, so it goes through dry.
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
const RETRY_MS = 60000               // a sound file that could not be fetched is tried again on a tap after this long, not on every tap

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

/** Turn the bytes of a sound file into a buffer the sound maker can play. Older Safari wants callbacks, newer browsers return a promise: both work. */
function decode(ctx, data) {
  return new Promise((resolve, reject) => {
    const p = ctx.decodeAudioData(data, resolve, reject)
    if (p && typeof p.then === 'function') p.then(resolve, reject)
  })
}

/**
 * The player. `getContextClass()` gives the browser's AudioContext (or null where there is none: the server, an old browser).
 * `samples` says where each sound's file is ({ correct: '/assets/correct-1a2b.mp3', ... }) and `loadFile(url)` fetches one as bytes (a promise);
 * leave them out and every sound is the synthesised one.
 * play(name) returns true when the sound was started, false when it was not (no sound maker, not awake yet, unknown name).
 * It never throws: a sound is a nicety, and the page must not break because the speaker did.
 */
export function createEngine({ getContextClass, setTimer = (fn, ms) => setTimeout(fn, ms), clearTimer = id => clearTimeout(id), now = () => Date.now(), samples = null, loadFile = null } = {}) {
  let ctx = null
  let master = null
  let idle = null
  let fresh = false                     // made a moment ago and not yet given the silent note
  const lanes = {}
  const buffers = {}                    // the decoded files, by sound name
  const loading = {}                    // names being fetched right now
  const failedAt = {}                   // when a name last failed to load
  let jobs = []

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

  /**
   * Fetch and decode every sound file that is not here yet. Called from the first tap (and from any later one: a file that failed is tried
   * again then, but not more than once a minute). Until a file is decoded its sound plays from the recipe, so nothing waits for this.
   */
  function loadFiles(c) {
    if (!samples || typeof loadFile !== 'function' || typeof c.decodeAudioData !== 'function') return
    for (const name of Object.keys(samples)) {
      if (!SOUNDS[name] || buffers[name] || loading[name]) continue
      if (failedAt[name] !== undefined && now() - failedAt[name] < RETRY_MS) continue
      loading[name] = true
      let job
      try { job = Promise.resolve(loadFile(samples[name])).then(data => decode(c, data)) } catch (e) { job = Promise.reject(e) }
      job = job.then(
        buffer => { if (buffer && buffer.duration > 0) { buffers[name] = buffer; delete failedAt[name] } else failedAt[name] = now() },
        () => { failedAt[name] = now() },
      ).then(() => { loading[name] = false })
      jobs.push(job)
    }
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

  /** A new sound in a lane takes over: the old one fades out in a few hundredths of a second, and its recording (if it is one) is stopped after that. */
  function takeOver(lane, bus, source, t) {
    const before = lanes[lane]
    if (before) {
      try { before.bus.gain.cancelScheduledValues(t); before.bus.gain.setTargetAtTime(0, t, 0.015) } catch { /* it has already ended */ }
      try { if (before.source) before.source.stop(t + 0.3) } catch { /* it has already ended */ }
    }
    lanes[lane] = { bus, source }
  }

  // A speaker that has only just started needs a moment before the first note is clean, so a sound that had to wait for it waits a little more.
  const startAt = (t, late) => t + START_DELAY + (late ? 0.04 : 0)

  function startRecipe(c, recipe, late) {
    const t = c.currentTime
    const bus = c.createGain()
    connectBus(bus, master, recipe)
    takeOver(recipe.lane, bus, null, t)
    scheduleRecipe(c, bus, recipe, startAt(t, late))
    sleepSoon(c, recipeLength(recipe) + ROOM_SECONDS + IDLE_SECONDS)
  }

  /** A recording: straight to the master level, at the level it was made to be (the files are already balanced), with no extra room. */
  function startFile(c, recipe, buffer, late) {
    const t = c.currentTime
    const bus = c.createGain()
    bus.gain.value = 1
    bus.connect(master)
    const source = c.createBufferSource()
    source.buffer = buffer
    source.connect(bus)
    takeOver(recipe.lane, bus, source, t)
    source.start(startAt(t, late))
    sleepSoon(c, buffer.duration + IDLE_SECONDS)
  }

  function start(c, name, late = false) {
    const recipe = SOUNDS[name]
    const buffer = buffers[name]
    if (buffer) {
      try { startFile(c, recipe, buffer, late); return } catch { /* a recording that will not play: the recipe does */ }
    }
    startRecipe(c, recipe, late)
  }

  return {
    /** Wake the sound maker (making it the first time). Call it from a tap or a key press. It goes back to sleep a while later unless a sound keeps it up. */
    unlock() {
      const c = ensure()
      if (!c) return false
      if (c.state !== 'running') wake(c)
      prime(c)
      loadFiles(c)
      sleepSoon(c, IDLE_SECONDS)        // every sound is shorter than this, so a tap in the middle of one never cuts it off
      return true
    },
    play(name) {
      try {
        if (!SOUNDS[name]) return false
        const c = ensure()
        if (!c) return false
        prime(c)
        loadFiles(c)
        if (c.state === 'running') { start(c, name); return true }
        const asked = now()             // asleep: wake it, and play only if it is up in time
        const p = wake(c)
        if (p && typeof p.then === 'function') p.then(() => { if (c.state === 'running' && now() - asked < LATE_MS) start(c, name, true) }, () => {})
        return false
      } catch { return false }
    },
    get running() { return !!ctx && ctx.state === 'running' },
    /** The sounds whose recording has arrived, so they play from it and not from the recipe (for the checks). */
    get recordings() { return Object.keys(buffers) },
    /** Resolves when every file that has been started loading has either arrived or failed (for the checks; the app never waits for it). */
    settled() { const all = jobs; jobs = []; return Promise.all(all).then(() => undefined) },
  }
}
