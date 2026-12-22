// Sounds and vibration: the recipes (clean, soft, in range, evenly loud), the player (with a pretend sound maker), the on/off choice kept on
// the device, the buzz for the phone, and that every place in the app asks for a sound that exists. Real playing is checked in a browser
// (the sounds are rendered in Chromium and measured: see docs/GAME.md); this is the part that can be held to rules without one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { SOUNDS, VIBES, SOUND_NAMES, TIMBRES, recipeLength } from '../src/lib/sound/recipes.js'
import { createEngine, scheduleRecipe, buildChain, makeRoom, limiterCurve, connectBus, MASTER_GAIN, ROOM_SECONDS } from '../src/lib/sound/engine.js'
import { lessonCue, dailyCue } from '../src/lib/sound/cues.js'
import { createFeedback, vibrateFor, canVibrate, installUnlock, isTyping } from '../src/lib/feedback.js'
import { readFeedback, writeFeedback, SOUND_KEY, HAPTICS_KEY } from '../src/lib/feedbackChoice.js'

const root = new URL('../', import.meta.url)
const read = p => readFileSync(new URL(p, root), 'utf8')

// ── a pretend sound maker that remembers what it was asked to do ─────────────────────────────────────────────────────
class Param {
  constructor(value = 0) { this.value = value; this.events = [] }
  setValueAtTime(v, t) { this.events.push(['set', v, t]); return this }
  linearRampToValueAtTime(v, t) { this.events.push(['lin', v, t]); return this }
  exponentialRampToValueAtTime(v, t) { this.events.push(['exp', v, t]); return this }
  setTargetAtTime(v, t, k) { this.events.push(['target', v, t, k]); return this }
  cancelScheduledValues(t) { this.events.push(['cancel', t]); return this }
}
class Node {
  constructor(kind, ctx) { this.kind = kind; this.ctx = ctx; this.outputs = []; ctx.nodes.push(this) }
  connect(to) { this.outputs.push(to); return to }
}
class FakeContext {
  constructor({ state = 'running', onResume = null } = {}) {
    this.state = state
    this.onResume = onResume
    this.currentTime = 2
    this.sampleRate = 8000
    this.nodes = []
    this.resumed = 0
    this.suspended = 0
    this.destination = new Node('destination', this)
  }
  of(kind) { return this.nodes.filter(n => n.kind === kind) }
  createGain() { const n = new Node('gain', this); n.gain = new Param(1); return n }
  createOscillator() {
    const n = new Node('osc', this)
    n.type = 'sine'; n.frequency = new Param(440); n.starts = []; n.stops = []
    n.start = t => n.starts.push(t); n.stop = t => n.stops.push(t)
    return n
  }
  createBufferSource() {
    const n = new Node('source', this)
    n.starts = []; n.stops = []; n.start = t => n.starts.push(t); n.stop = t => n.stops.push(t)
    return n
  }
  createBuffer(channels, length, rate) {
    const data = Array.from({ length: channels }, () => new Float32Array(length))
    return { numberOfChannels: channels, length, sampleRate: rate, getChannelData: i => data[i] }
  }
  createWaveShaper() { const n = new Node('shaper', this); n.curve = null; n.oversample = 'none'; return n }
  createConvolver() { const n = new Node('convolver', this); n.buffer = null; return n }
  resume() { this.resumed++; return this.onResume ? this.onResume(this) : Promise.resolve().then(() => { this.state = 'running' }) }
  suspend() { this.suspended++; this.state = 'suspended'; return Promise.resolve() }
}
const engineWith = (ctx, extra = {}) => createEngine({ getContextClass: () => function () { return ctx }, ...extra })

/** The loudness envelope the pretend sound maker was given for one note: the value at time t, following the set / linear / exponential events. */
function envelopeAt(events, t) {
  let value = 0, time = -Infinity
  for (const [kind, v, at] of events) {
    if (kind === 'set') { if (at > t) return value; value = v; time = at }
    else if (kind === 'lin' || kind === 'exp') {
      if (at >= t) { const f = (t - time) / (at - time); return kind === 'lin' ? value + (v - value) * f : value * Math.pow(v / value, f) }
      value = v; time = at
    }
  }
  return value
}

/**
 * A rough, Node-only estimate of how loud a sound is, worked out the way a loudness meter does (EBU R128, "LUFS"): the level over half-second
 * stretches, leaving out the quiet tail so a long fade does not count against a sound. The real check is the Chromium render, in docs/GAME.md.
 */
function estimateLoudness(recipe) {
  const ctx = new FakeContext()
  const out = ctx.createGain()
  scheduleRecipe(ctx, out, recipe, 0)
  const rate = 16000, length = Math.ceil((recipeLength(recipe) + 0.5) * rate)
  // Ears (and the loudness meter) count high notes as louder than low ones of the same size: about 4 dB more from 3 kHz up, none below 500 Hz.
  const ear = f => Math.pow(10, (4 / (1 + Math.pow(1500 / f, 2))) / 20)
  const notes = ctx.of('osc').map(o => ({ f: o.frequency.events[0][1], start: o.starts[0], stop: o.stops[0], env: o.outputs[0].gain.events, ear: ear(o.frequency.events[0][1]) }))
  const trim = recipe.level * MASTER_GAIN
  const squares = new Float64Array(length)
  for (const n of notes) {
    const from = Math.floor(n.start * rate), to = Math.min(length, Math.ceil(n.stop * rate))
    for (let i = from; i < to; i++) squares[i] += n.ear * trim * envelopeAt(n.env, i / rate) * Math.sin(2 * Math.PI * n.f * (i / rate))
  }
  for (let i = 0; i < length; i++) squares[i] *= squares[i]
  const size = Math.round(0.4 * rate), hop = Math.round(0.1 * rate), blocks = []
  for (let s = 0; s + size <= length; s += hop) { let m = 0; for (let i = s; i < s + size; i++) m += squares[i]; blocks.push(m / size) }
  const audible = blocks.filter(m => 10 * Math.log10(m + 1e-20) > -70)
  const mean = a => a.reduce((x, y) => x + y, 0) / a.length
  const kept = audible.filter(m => m >= mean(audible) / 10)       // the relative gate: nothing more than 10 dB under the average
  return 10 * Math.log10(mean(kept))
}

// ── the recipes ──────────────────────────────────────────────────────────────────────────────────────────────────────
test('every sound has a lane and voices, and every number is a real, sensible one', () => {
  assert.deepEqual([...SOUND_NAMES].sort(), ['achievement', 'complete', 'correct', 'done', 'goal', 'levelUp', 'pop', 'win', 'wrong'])
  for (const [name, r] of Object.entries(SOUNDS)) {
    assert.ok(['answer', 'fanfare', 'fx'].includes(r.lane), `${name}: lane`)
    assert.ok(r.voices.length > 0, `${name}: no voices`)
    assert.ok(r.level >= 0.5 && r.level <= 2, `${name}: the loudness trim ${r.level} is outside 0.5 to 2 (a trim that big means a voice is the wrong level)`)
    for (const v of r.voices) {
      assert.ok(['tone', 'chime'].includes(v.kind), `${name}: kind ${v.kind} (no hiss, no buzzy waveforms: they make a small speaker sound rough)`)
      for (const k of ['f', 'at', 'dur', 'gain']) assert.ok(Number.isFinite(v[k]), `${name}: ${k}`)
      assert.ok(v.at >= 0 && v.dur > 0.05 && v.dur <= 1.7, `${name}: timing ${v.at}+${v.dur}`)
      assert.ok(v.gain > 0 && v.gain <= 0.34, `${name}: a single voice is at ${v.gain}, which is too loud (the limit is 0.34 before the loudness trim and the master level)`)
      assert.ok(v.f >= 300 && v.f <= 4100, `${name}: ${v.f} Hz is outside what a phone speaker plays well`)
      if (v.kind === 'tone') {
        assert.equal(v.wave, 'sine', `${name}: ${v.wave}`)
        if (v.to) assert.ok(v.to >= 300 && v.to <= 4100, `${name}: glide to ${v.to}`)
        if (v.hold) assert.ok(v.hold + (v.attack || 0.006) < v.dur, `${name}: it would hold past its own end`)
      } else {
        assert.ok(v.timbre in TIMBRES, `${name}: timbre ${v.timbre}`)
      }
    }
  }
})

test('a chime is the note plus whole-number multiples of it, so nothing clangs and every mix of notes is in tune', () => {
  assert.deepEqual(Object.keys(TIMBRES).sort(), ['glass', 'mallet', 'soft', 'wood'])
  for (const [name, partials] of Object.entries(TIMBRES)) {
    assert.deepEqual(partials[0], [1, 1, 1], `${name}: starts with the note itself`)
    for (const [ratio, level, span] of partials) {
      assert.ok(Number.isInteger(ratio) && ratio >= 1 && ratio <= 6, `${name}: ${ratio}x is not a whole multiple (a real bell's 2.76x is what makes it clang)`)
      assert.ok(level > 0 && level <= 1 && span > 0 && span <= 1, `${name}: ${ratio}x`)
    }
    const ratios = partials.map(p => p[0])
    assert.deepEqual(ratios, [...ratios].sort((a, b) => a - b), `${name}: in order`)
    for (let i = 1; i < partials.length; i++) assert.ok(partials[i][2] <= partials[i - 1][2] + 1e-9, `${name}: higher partials fade sooner, as they do on a struck note`)
  }
})

test('answer sounds are short, every sound is under two and a half seconds', () => {
  for (const [name, r] of Object.entries(SOUNDS)) {
    const len = recipeLength(r)
    assert.ok(len <= 2.3, `${name} is ${len.toFixed(2)} s long`)
    if (r.lane === 'answer') assert.ok(len <= 0.85, `${name} is ${len.toFixed(2)} s until it has died away: answers must be quick, a learner may answer every few seconds`)
  }
  assert.ok(recipeLength(SOUNDS.correct) > 0.3 && recipeLength(SOUNDS.wrong) > 0.3, 'too short to hear as a sound')
  assert.equal(recipeLength({ voices: [] }), 0)
  assert.equal(recipeLength(null), 0)
})

test('the notes that sound together never add up to too much', () => {
  for (const [name, r] of Object.entries(SOUNDS)) {
    const ctx = new FakeContext()
    const bus = ctx.createGain()
    scheduleRecipe(ctx, bus, r, 0)
    const voices = ctx.of('osc').map(n => {
      const peak = Math.max(...n.outputs[0].gain.events.filter(e => e[0] === 'lin').map(e => e[1]))
      return { start: n.starts[0], stop: n.stops[0], peak }
    })
    let worst = 0                                  // every partial of every note at its peak, in step, in the same instant: about four times what the real render peaks at (0.35 to 0.55)
    for (const v of voices) worst = Math.max(worst, voices.filter(w => w.start <= v.start && w.stop > v.start).reduce((s, w) => s + w.peak, 0))
    assert.ok(worst * r.level * MASTER_GAIN <= 2, `${name}: ${(worst * r.level * MASTER_GAIN).toFixed(2)} of full volume at the worst possible moment`)
  }
})

test('every sound is about as loud as the others (answers a little under the fanfares), so none is faint and none blasts', () => {
  // Measured in a real browser render (docs/GAME.md, "Measuring the sounds"): the integrated loudness each sound is trimmed to, in LUFS.
  const target = { correct: -21, wrong: -22, done: -21, complete: -19, win: -17, levelUp: -16.5, achievement: -17.5, goal: -17.5, pop: -27 }
  const estimate = Object.fromEntries(SOUND_NAMES.map(n => [n, estimateLoudness(SOUNDS[n])]))
  // The estimate is only a Node-side stand-in, but it moves with every voice and trim: it has to stay as far apart as the targets are.
  const offsets = SOUND_NAMES.map(n => estimate[n] - target[n])
  const middle = [...offsets].sort((a, b) => a - b)[Math.floor(offsets.length / 2)]
  for (const n of SOUND_NAMES) {
    assert.ok(Math.abs(estimate[n] - target[n] - middle) <= 2.5, `${n} has drifted from its loudness target: re-render the sounds, measure them and set "level" again (it is ${(estimate[n] - target[n] - middle).toFixed(1)} dB off the others)`)
  }
  for (const a of ['correct', 'wrong']) for (const f of ['win', 'levelUp', 'achievement', 'goal']) assert.ok(estimate[a] < estimate[f] + 1, `${a} is not louder than ${f}`)
})

test('the vibrations are short, and every one belongs to a sound', () => {
  for (const [name, pattern] of Object.entries(VIBES)) {
    assert.ok(name in SOUNDS, `${name} has a vibration but no sound`)
    assert.ok(pattern.length % 2 === 1, `${name}: a pattern ends on a buzz, not a pause`)
    assert.ok(pattern.every(n => Number.isInteger(n) && n >= 10 && n <= 300), `${name}: ${pattern}`)
    assert.ok(pattern.reduce((a, b) => a + b, 0) <= 600, `${name}: longer than 0.6 s`)
  }
  assert.ok(!('pop' in VIBES), 'the confetti pop does not buzz: the fanfare that goes with it does')
  assert.ok(VIBES.correct.length === 1 && VIBES.correct[0] <= 25, 'a right answer is one light tick')
  assert.equal(new Set(Object.values(VIBES).map(p => p.join())).size, Object.keys(VIBES).length, 'every vibration is different, so they can be told apart')
})

// ── the player ───────────────────────────────────────────────────────────────────────────────────────────────────────
test('a sound is written into the sound maker note by note, each fading out before it stops', () => {
  const ctx = new FakeContext()
  const out = ctx.createGain()
  scheduleRecipe(ctx, out, SOUNDS.correct, 1)
  const osc = ctx.of('osc')
  assert.equal(osc.length, 8, 'two chimes of four partials each')
  assert.deepEqual(osc.map(o => o.starts[0]), [1, 1, 1, 1, 1.085, 1.085, 1.085, 1.085])
  for (const o of osc) {
    assert.equal(o.type, 'sine')
    assert.ok(o.stops[0] > o.starts[0], 'stops after it starts')
    const env = o.outputs[0]
    assert.equal(env.kind, 'gain')
    assert.deepEqual(env.outputs, [out], 'goes to where it was told')
    const ev = env.gain.events
    assert.equal(ev[0][0], 'set'); assert.ok(ev[0][1] > 0 && ev[0][1] < 0.001, 'starts from nearly nothing, so it cannot click')
    const rise = ev.find(e => e[0] === 'lin')
    assert.ok(rise[2] - o.starts[0] >= 0.0045, 'a fade-in of at least five thousandths of a second: the soft start a real mallet has, not a click')
    assert.equal(ev[ev.length - 1][0], 'exp'); assert.ok(ev[ev.length - 1][1] < 0.001, 'fades back to nearly nothing')
    assert.ok(o.stops[0] >= ev[ev.length - 1][2], 'is not cut off before the fade ends')
  }
  const first = osc.slice(0, 4)
  assert.deepEqual(first.map(o => Math.round(o.frequency.events[0][1] / SOUNDS.correct.voices[0].f)), [1, 2, 3, 4], 'the note and its first three harmonics')
  const stops = first.map(o => o.stops[0])
  assert.ok(stops[0] > stops[1] && stops[1] > stops[2] && stops[2] > stops[3], 'higher partials die away first')
  const levels = first.map(o => o.outputs[0].gain.events.find(e => e[0] === 'lin')[1])
  assert.ok(levels[0] > levels[1] && levels[1] > levels[2] && levels[2] > levels[3], 'and are quieter')
})

test('a slide in pitch and a held chord are scheduled as asked', () => {
  const ctx = new FakeContext()
  scheduleRecipe(ctx, ctx.createGain(), SOUNDS.pop, 0)
  const slid = ctx.of('osc')[0].frequency.events
  assert.deepEqual(slid.map(e => e[0]), ['set', 'exp'], 'the confetti pop slides down')
  assert.ok(slid[1][1] < slid[0][1])
  const ctx2 = new FakeContext()
  scheduleRecipe(ctx2, ctx2.createGain(), { lane: 'fanfare', voices: [{ kind: 'tone', wave: 'sine', f: 500, at: 0, dur: 1, gain: 0.1, attack: 0.03, hold: 0.35 }] }, 0)
  assert.deepEqual(ctx2.of('osc')[0].outputs[0].gain.events.map(e => e[0]), ['set', 'lin', 'set', 'exp'], 'rises, holds, fades')
})

test('a chime plays its harmonics, and nothing squeals above 7 kHz', () => {
  const ctx = new FakeContext()
  scheduleRecipe(ctx, ctx.createGain(), { lane: 'fanfare', voices: [{ kind: 'chime', timbre: 'mallet', f: 1318.51, at: 0, dur: 1, gain: 0.3 }] }, 0)
  const f = ctx.of('osc').map(o => o.frequency.events[0][1])
  assert.equal(f.length, 4)
  f.forEach((hz, i) => assert.ok(Math.abs(hz - 1318.51 * (i + 1)) < 0.01, `partial ${i + 1} is ${hz}`))
  const high = new FakeContext()
  scheduleRecipe(high, high.createGain(), { lane: 'fanfare', voices: [{ kind: 'chime', timbre: 'glass', f: 3951, at: 0, dur: 1, gain: 0.1 }] }, 0)
  assert.equal(high.of('osc').length, 1, 'only the note itself fits under 7 kHz')
  const odd = new FakeContext()
  scheduleRecipe(odd, odd.createGain(), { lane: 'fanfare', voices: [{ kind: 'chime', timbre: 'no-such', f: 800, at: 0, dur: 1, gain: 0.1 }, { kind: 'noise', at: 0, dur: 0.1, gain: 0.1 }] }, 0)
  assert.equal(odd.of('osc').length, 4, 'an unknown mix is played as the everyday one, and an old hiss voice is ignored')
  assert.equal(odd.of('source').length, 0, 'no sound uses hiss')
})

test('the room is the same every time, two channels, quiet at the very start, and fades away', () => {
  const ctx = new FakeContext()
  ctx.sampleRate = 8000
  const a = makeRoom(ctx), b = makeRoom(ctx)
  assert.equal(a.numberOfChannels, 2)
  assert.equal(a.length, Math.floor(8000 * ROOM_SECONDS))
  for (let c = 0; c < 2; c++) assert.deepEqual(Array.from(a.getChannelData(c).slice(0, 400)), Array.from(b.getChannelData(c).slice(0, 400)))
  assert.notDeepEqual(Array.from(a.getChannelData(0).slice(400, 500)), Array.from(a.getChannelData(1).slice(400, 500)), 'the two channels differ, which is what makes it sound like a space')
  const data = a.getChannelData(0)
  assert.ok(data.every(x => x >= -1 && x <= 1))
  assert.ok(data.slice(0, 80).every(x => x === 0), 'a hair of silence first, so the start of every note stays crisp')
  const energy = (from, to) => data.slice(from, to).reduce((s, x) => s + x * x, 0)
  assert.ok(energy(Math.floor(data.length * 0.8), data.length) < energy(Math.floor(data.length * 0.1), Math.floor(data.length * 0.2)) * 0.05, 'the tail is far quieter than the start')
})

test('the soft limiter changes nothing at normal levels and never goes past full volume', () => {
  const curve = limiterCurve()
  const at = x => curve[Math.round(((x + 1) / 2) * (curve.length - 1))]
  for (const x of [-0.6, -0.4, -0.1, 0, 0.05, 0.3, 0.55, 0.6]) assert.ok(Math.abs(at(x) - x) < 0.002, `${x} comes out as ${at(x)}`)
  assert.ok(at(0.8) > 0.6 && at(0.8) < 0.8, 'peaks are bent, not cut')
  assert.ok(at(1) < 1 && at(1) > 0.85)
  assert.ok(at(-1) > -1 && Math.abs(at(-0.8) + at(0.8)) < 1e-6, 'the same on both sides')
  for (let i = 1; i < curve.length; i++) assert.ok(curve[i] >= curve[i - 1], 'never turns back')
})

test('everything goes through one master level, a limiter that does nothing at normal levels, and a little room', () => {
  const ctx = new FakeContext()
  const master = buildChain(ctx)
  assert.equal(master.gain.value, MASTER_GAIN)
  assert.ok(MASTER_GAIN > 0.5 && MASTER_GAIN <= 1)
  const [shaper] = ctx.of('shaper')
  assert.deepEqual(master.outputs, [shaper])
  assert.deepEqual(shaper.outputs, [ctx.destination])
  assert.equal(shaper.oversample, '2x')
  assert.deepEqual(Array.from(shaper.curve), Array.from(limiterCurve()))
  assert.equal(ctx.of('compressor').length, 0, 'no compressor: on short sounds it pumps and adds a rough edge')
  const [room] = ctx.of('convolver')
  assert.equal(master.room.outputs[0], room, 'the room send leads into the room')
  assert.deepEqual(room.outputs, [shaper], 'and comes back before the limiter')
  assert.equal(room.buffer.numberOfChannels, 2)
  assert.ok(master.room.gain.value > 0.1 && master.room.gain.value < 1, 'a little of each sound')
  // each sound's own level control feeds both, starting at the sound's trim
  const bus = ctx.createGain()
  connectBus(bus, master, SOUNDS.pop)
  assert.deepEqual(bus.outputs, [master, master.room])
  assert.equal(bus.gain.value, SOUNDS.pop.level)
  const plain = ctx.createGain()
  connectBus(plain, master, undefined)
  assert.equal(plain.gain.value, 1, 'no trim means no change')
})

test('an old browser without a limiter or a room still plays, just plainer', () => {
  const noShaper = new FakeContext(); noShaper.createWaveShaper = () => { throw new Error('old') }
  const m1 = buildChain(noShaper)
  assert.deepEqual(m1.outputs, [noShaper.destination])
  assert.ok(m1.room, 'the room still works')
  const noRoom = new FakeContext(); noRoom.createConvolver = () => { throw new Error('old') }
  const m2 = buildChain(noRoom)
  assert.equal(m2.room, null)
  const engine = engineWith(noRoom)
  assert.equal(engine.play('win'), true)
  assert.ok(noRoom.of('osc').length > 10)
})

test('play starts a sound when the sound maker is awake, and says so', () => {
  const ctx = new FakeContext()
  const engine = engineWith(ctx)
  assert.equal(engine.play('correct'), true)
  assert.equal(ctx.of('osc').length, 8)
  assert.ok(ctx.of('osc')[0].starts[0] > ctx.currentTime, 'starts a moment from now, never in the past')
  assert.equal(engine.play('no-such-sound'), false)
  assert.equal(engine.running, true)
})

test('with no sound maker (the server, an old browser) or one that breaks, play quietly does nothing', () => {
  assert.equal(createEngine({ getContextClass: () => null }).play('win'), false)
  assert.equal(createEngine({}).play('win'), false)
  assert.equal(createEngine({ getContextClass: () => { throw new Error('no') } }).play('win'), false)
  assert.equal(createEngine({ getContextClass: () => function () { throw new Error('blocked') } }).play('win'), false)
  const broken = new FakeContext(); broken.createGain = () => { throw new Error('nope') }
  assert.equal(engineWith(broken).play('win'), false)
  const half = new FakeContext(); half.createOscillator = () => { throw new Error('nope') }
  assert.equal(engineWith(half).play('win'), false, 'an error while writing the sound is swallowed')
  assert.equal(createEngine({ getContextClass: () => null }).unlock(), false)
})

test('the sound maker is asked for a steady, glitch-free output, and falls back to the plain one', () => {
  const seen = []
  const ctx = new FakeContext()
  createEngine({ getContextClass: () => function (options) { seen.push(options); return ctx } }).unlock()
  assert.deepEqual(seen, [{ latencyHint: 'balanced' }], 'bigger buffers than "interactive": a cheap phone does not crackle')
  let first = true
  const again = new FakeContext()
  createEngine({ getContextClass: () => function (options) { if (first) { first = false; throw new Error('options refused') } seen.push(options); return again } }).unlock()
  assert.equal(seen[1], undefined, 'the second try has no options')
})

test('a sound maker that is asleep is woken, and the sound plays only if it was up in time (a little later than usual, once the speaker has started)', async () => {
  let clock = 1000
  const ctx = new FakeContext({ state: 'suspended' })
  const engine = engineWith(ctx, { now: () => clock })
  assert.equal(engine.play('correct'), false, 'not played right away: it was asleep')
  assert.equal(ctx.resumed, 1)
  await Promise.resolve(); await Promise.resolve()
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.of('osc').length, 8, 'played as soon as it woke')
  const gap = ctx.of('osc')[0].starts[0] - ctx.currentTime
  const awake = engineWith(new FakeContext()); awake.play('correct')
  assert.ok(gap > 0.05 && gap < 0.15, `a speaker that has just started gets ${gap.toFixed(3)} s before the first note`)

  // a wake-up that takes too long is dropped: a sound that comes late is worse than none
  let release
  const slow = new FakeContext({ state: 'suspended', onResume: c => new Promise(res => { release = () => { c.state = 'running'; res() } }) })
  const e2 = engineWith(slow, { now: () => clock })
  e2.play('wrong')
  clock += 900
  release()
  await Promise.resolve(); await Promise.resolve()
  assert.equal(slow.of('osc').length, 0, 'dropped')

  // a wake-up that is refused (iPhones, before a tap) never plays and never throws
  const refused = new FakeContext({ state: 'suspended', onResume: () => Promise.reject(new Error('needs a tap')) })
  assert.equal(engineWith(refused).play('correct'), false)
  await Promise.resolve(); await Promise.resolve()
  assert.equal(refused.of('osc').length, 0)
})

test('a new sound takes over its lane, and a sound in another lane does not', () => {
  const ctx = new FakeContext()
  const engine = engineWith(ctx)
  engine.play('correct')
  const master = ctx.of('gain')[0]                                   // the first thing made is the master level
  const buses = () => ctx.of('gain').filter(g => g.outputs[0] === master)
  const faded = bus => bus.gain.events.some(e => e[0] === 'target' && e[1] === 0)
  assert.equal(buses().length, 1)
  const answer1 = buses()[0]
  engine.play('pop')
  engine.play('win')
  assert.equal(buses().length, 3)
  assert.ok(!faded(answer1), 'a fanfare and the confetti pop are other lanes: the answer keeps ringing')
  engine.play('wrong')
  assert.ok(faded(answer1), 'the next answer fades the last one out, so quick answers never smear together')
  const fanfare1 = buses()[2]
  assert.ok(!faded(fanfare1))
  engine.play('levelUp')
  assert.ok(faded(fanfare1), 'a new fanfare takes over from the last (the result screen\'s win, when the level-up message follows it)')
  assert.ok(!faded(buses()[1]), 'the pop was never replaced')
  assert.deepEqual(buses().map(b => b.gain.value), [SOUNDS.correct.level, SOUNDS.pop.level, SOUNDS.win.level, SOUNDS.wrong.level, SOUNDS.levelUp.level], 'each sound starts at its own loudness trim')
})

test('the sound maker stays awake through a run of answers, goes to sleep a while after the last sound, and a new sound keeps it up', () => {
  const timers = []
  let cleared = 0
  const ctx = new FakeContext()
  const engine = engineWith(ctx, { setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimer: () => { cleared++ } })
  engine.play('win')
  assert.equal(timers.length, 1)
  assert.ok(Math.abs(timers[0].ms - (recipeLength(SOUNDS.win) + ROOM_SECONDS + 20) * 1000) < 1, 'the length of the sound, its room and twenty seconds')
  assert.ok(timers[0].ms >= 20000, 'long enough that a student answering every few seconds is never put to sleep mid-lesson: waking the speaker is when clicks and clipped first notes happen')
  engine.play('correct')
  assert.equal(cleared, 2, 'each sound cancels the earlier wake-up call')
  timers.at(-1).fn()
  assert.equal(ctx.suspended, 1)
})

test('unlock makes the sound maker on the first tap, wakes a sleeping one, and plays the silent note iPhones want only the first time', () => {
  const ctx = new FakeContext({ state: 'suspended' })
  const engine = engineWith(ctx)
  assert.equal(engine.unlock(), true)
  assert.equal(ctx.resumed, 1)
  assert.equal(ctx.of('source').length, 1, 'one silent note')
  assert.equal(ctx.of('source')[0].starts[0], 0)
  ctx.state = 'running'
  engine.unlock()
  assert.equal(ctx.resumed, 1, 'nothing to wake')
  assert.equal(ctx.of('source').length, 1, 'and no second silent note')
})

test('a tap that plays nothing still lets the sound maker go back to sleep, and never cuts a sound short', () => {
  const timers = []
  const ctx = new FakeContext()
  const engine = engineWith(ctx, { setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimer: () => {} })
  engine.unlock()
  assert.equal(timers.length, 1)
  assert.equal(timers[0].ms, 20000, 'twenty seconds after the tap')
  timers[0].fn()
  assert.equal(ctx.suspended, 1, 'asleep again, so a phone speaker is not kept on for nothing')
  const longest = Math.max(...SOUND_NAMES.map(n => recipeLength(SOUNDS[n]) + ROOM_SECONDS))
  assert.ok(longest * 1000 < 20000, 'every sound and its room end before a tap\'s twenty seconds are up, so a tap in the middle of one cannot cut it off')
})

test('a sound that is the first thing to happen (no tap before it) still gets the silent note iPhones want, once', () => {
  const ctx = new FakeContext({ state: 'suspended' })
  const engine = engineWith(ctx)
  engine.play('correct')
  assert.equal(ctx.of('source').length, 1)
  assert.equal(ctx.of('source')[0].starts[0], 0)
  engine.play('correct')
  engine.unlock()
  assert.equal(ctx.of('source').length, 1, 'only the first time')
})

// ── the choice, kept on the device ───────────────────────────────────────────────────────────────────────────────────
const memory = (start = {}) => {
  const data = { ...start }
  return { data, getItem: k => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v) }, removeItem: k => { delete data[k] } }
}

test('both are on until the student turns them off, and anything unreadable counts as on', () => {
  assert.deepEqual(readFeedback(memory()), { sound: true, haptics: true })
  assert.deepEqual(readFeedback(memory({ [SOUND_KEY]: 'off' })), { sound: false, haptics: true })
  assert.deepEqual(readFeedback(memory({ [HAPTICS_KEY]: 'off' })), { sound: true, haptics: false })
  assert.deepEqual(readFeedback(memory({ [SOUND_KEY]: 'off', [HAPTICS_KEY]: 'off' })), { sound: false, haptics: false })
  assert.deepEqual(readFeedback(memory({ [SOUND_KEY]: 'on', [HAPTICS_KEY]: 'banana' })), { sound: true, haptics: true })
  assert.deepEqual(readFeedback(null), { sound: true, haptics: true })
  assert.deepEqual(readFeedback({ getItem() { throw new Error('blocked') } }), { sound: true, haptics: true })
})

test('turning one off keeps one word on the device, turning it on again keeps nothing, and a device that refuses is not a crash', () => {
  const m = memory()
  assert.equal(writeFeedback(m, 'sound', false), true)
  assert.deepEqual(m.data, { 'ellt-sound': 'off' })
  assert.equal(writeFeedback(m, 'haptics', false), true)
  assert.deepEqual(m.data, { 'ellt-sound': 'off', 'ellt-haptics': 'off' })
  writeFeedback(m, 'sound', true)
  writeFeedback(m, 'haptics', true)
  assert.deepEqual(m.data, {}, 'on is the absence of a key')
  assert.equal(writeFeedback(m, 'volume', false), false)
  assert.equal(writeFeedback(null, 'sound', false), false)
  assert.equal(writeFeedback({ setItem() { throw new Error('full') }, removeItem() { throw new Error('full') } }, 'sound', false), false)
})

// ── the buzz ─────────────────────────────────────────────────────────────────────────────────────────────────────────
test('vibrateFor buzzes the pattern, and does nothing where the phone cannot or the browser has not been tapped', () => {
  const calls = []
  const nav = { vibrate: p => { calls.push(p); return true }, userActivation: { hasBeenActive: true } }
  assert.equal(vibrateFor(nav, 'wrong'), true)
  assert.deepEqual(calls, [VIBES.wrong])
  assert.equal(vibrateFor(nav, 'pop'), false, 'no pattern for the pop')
  assert.equal(vibrateFor(nav, 'nope'), false)
  assert.equal(calls.length, 1)
  assert.equal(vibrateFor({ vibrate: () => { calls.push('x'); return true }, userActivation: { hasBeenActive: false } }, 'correct'), false, 'the browser blocks it before the first tap, and complains in the console')
  assert.equal(calls.length, 1)
  assert.equal(vibrateFor({}, 'correct'), false, 'iPhones and some browsers have no vibrate')
  assert.equal(vibrateFor(null, 'correct'), false)
  assert.equal(vibrateFor({ vibrate: () => { throw new Error('no') } }, 'correct'), false)
  assert.equal(vibrateFor({ vibrate: () => true }, 'correct'), true, 'a browser without userActivation is let through')
})

test('the vibration switch is shown only on a touch screen that can vibrate', () => {
  const touch = { matchMedia: q => ({ matches: q === '(pointer: coarse)' }) }, mouse = { matchMedia: () => ({ matches: false }) }
  assert.equal(canVibrate(touch, { vibrate() {} }), true)
  assert.equal(canVibrate(mouse, { vibrate() {} }), false, 'computers say they can, and cannot')
  assert.equal(canVibrate(touch, {}), false, 'iPhones')
  assert.equal(canVibrate({}, { vibrate() {} }), false)
  assert.equal(canVibrate(touch, null), false)
})

// ── the glue: the choice decides what plays ──────────────────────────────────────────────────────────────────────────
function rig(stored = {}) {
  const store = memory(stored)
  const played = [], buzzed = []
  const fb = createFeedback({
    getStorage: () => store,
    engine: { play: n => { played.push(n); return true }, unlock: () => played.push('unlock') },
    getNavigator: () => ({ vibrate: p => { buzzed.push(p); return true }, userActivation: { hasBeenActive: true } }),
  })
  return { fb, store, played, buzzed }
}

test('with both on, a cue plays the sound and buzzes; each off silences only its own', () => {
  const on = rig()
  assert.equal(on.fb.play('correct'), true)
  assert.deepEqual(on.played, ['correct']); assert.deepEqual(on.buzzed, [VIBES.correct])
  const quiet = rig({ [SOUND_KEY]: 'off' })
  assert.equal(quiet.fb.play('wrong'), false)
  assert.deepEqual(quiet.played, []); assert.deepEqual(quiet.buzzed, [VIBES.wrong], 'sound off, still buzzes')
  const still = rig({ [HAPTICS_KEY]: 'off' })
  still.fb.play('win')
  assert.deepEqual(still.played, ['win']); assert.deepEqual(still.buzzed, [], 'vibration off, still plays')
  const none = rig({ [SOUND_KEY]: 'off', [HAPTICS_KEY]: 'off' })
  none.fb.play('win'); none.fb.buzz('win'); none.fb.unlock()
  assert.deepEqual(none.played, []); assert.deepEqual(none.buzzed, [])
})

test('changing a switch is remembered, tells everyone listening once, and a repeat of the same choice tells no one', () => {
  const { fb, store, played, buzzed } = rig()
  let told = 0
  const stop = fb.subscribe(() => told++)
  const before = fb.get()
  fb.set('sound', false)
  assert.equal(told, 1); assert.deepEqual(fb.get(), { sound: false, haptics: true }); assert.notEqual(fb.get(), before, 'a new object, so screens redraw')
  assert.equal(store.data['ellt-sound'], 'off')
  fb.set('sound', false)
  assert.equal(told, 1)
  fb.set('volume', false)
  assert.equal(told, 1, 'an unknown switch is ignored')
  fb.set('sound', true)
  assert.equal(told, 2); assert.deepEqual(store.data, {})
  stop(); fb.set('haptics', false)
  assert.equal(told, 2, 'no more calls after it stops listening')
  fb.buzz('wrong'); assert.deepEqual(buzzed, [], 'vibration is off now')
  fb.unlock(); assert.deepEqual(played, ['unlock'])
  const cached = fb.get(); assert.equal(fb.get(), cached, 'the same object until something changes (a screen that reads it must not loop)')
})

test('a first tap wakes the sound maker once for the whole page, and leaving takes the listeners away', () => {
  const added = [], removed = []
  const win = { addEventListener: (e, fn, o) => added.push([e, fn, o]), removeEventListener: (e, fn, o) => removed.push([e, fn, o]) }
  const off1 = installUnlock(win), off2 = installUnlock(win)
  assert.deepEqual(added.map(a => a[0]), ['pointerup', 'touchend', 'click', 'keydown'], 'once, however many screens ask')
  assert.ok(added.every(a => a[2].capture === true && a[2].passive === true), 'listens first, so the sound maker is awake before the screen reacts to the same tap')
  off1(); off1()
  assert.equal(removed.length, 0, 'still wanted by the other screen (and asking twice to leave changes nothing)')
  off2()
  assert.deepEqual(removed.map(r => r[0]).sort(), ['click', 'keydown', 'pointerup', 'touchend'])
  assert.ok(removed.every(r => r[2].capture === true))
  assert.doesNotThrow(() => installUnlock(null)())
  assert.doesNotThrow(() => installUnlock({})())
})

test('typing in a text box does not keep the sound maker awake, but Enter, buttons and taps do', () => {
  const key = (tagName, k, extra = {}) => ({ type: 'keydown', key: k, target: { tagName, ...extra } })
  assert.equal(isTyping(key('INPUT', 'a', { type: 'text' })), true)
  assert.equal(isTyping(key('INPUT', 'a', { type: 'email' })), true)
  assert.equal(isTyping(key('INPUT', 'a')), true, 'an input with no type is a text box')
  assert.equal(isTyping(key('TEXTAREA', 'Unidentified')), true, 'phone keyboards report every letter as "Unidentified"')
  assert.equal(isTyping(key('DIV', 'a', { isContentEditable: true })), true)
  assert.equal(isTyping(key('INPUT', 'Enter', { type: 'text' })), false, 'Enter answers, so it counts')
  assert.equal(isTyping(key('BUTTON', ' ')), false)
  assert.equal(isTyping(key('INPUT', ' ', { type: 'checkbox' })), false)
  assert.equal(isTyping(key('BODY', 'Tab')), false)
  assert.equal(isTyping({ type: 'pointerup', target: { tagName: 'INPUT', type: 'text' } }), false, 'tapping into a box is still a tap')
  assert.equal(isTyping(null), false)
  assert.equal(isTyping({ type: 'keydown', key: 'a' }), false)
})

test('the sound for how something ended', () => {
  assert.equal(lessonCue({ mode: 'lesson', score: 9, total: 9 }), 'win')
  assert.equal(lessonCue({ mode: 'lesson', score: 8, total: 9 }), 'complete')
  assert.equal(lessonCue({ mode: 'lesson', score: 0, total: 0 }), 'complete')
  assert.equal(lessonCue({ mode: 'review', score: 5, total: 5 }), 'win')
  assert.equal(lessonCue({ mode: 'challenge', passed: true, score: 16, total: 20 }), 'win')
  assert.equal(lessonCue({ mode: 'challenge', passed: false, score: 5, total: 20 }), 'done', 'a calm note, not a fanfare and not a buzzer')
  assert.equal(lessonCue({ mode: 'challenge', passed: false, score: 20, total: 20 }), 'done', 'passing decides, not the score on its own')
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(dailyCue), ['done', 'complete', 'complete', 'complete', 'win', 'win'])
})

// ── the app asks for sounds that exist, and the home page stays quiet ────────────────────────────────────────────────
function sourceFiles(dir, out = []) {
  for (const name of readdirSync(new URL(`${dir}/`, root))) {
    const rel = `${dir}/${name}`
    if (statSync(new URL(rel, root)).isDirectory()) sourceFiles(rel, out)
    else if (/\.(js|jsx)$/.test(name)) out.push(rel)
  }
  return out
}

test('every sound the app asks for exists, and every sound is asked for somewhere', () => {
  const asked = new Map()
  for (const file of sourceFiles('src')) {
    if (file === 'src/lib/feedback.js') continue
    for (const call of read(file).matchAll(/\bsfx\(([^)]*)\)/g)) {
      for (const m of call[1].matchAll(/'([A-Za-z]+)'/g)) asked.set(m[1], [...(asked.get(m[1]) || []), file])
    }
  }
  for (const name of asked.keys()) assert.ok(name in SOUNDS, `a screen asks for "${name}", which is not a sound (${asked.get(name).join(', ')})`)
  // win, complete and done are chosen by src/lib/sound/cues.js
  const used = new Set([...asked.keys(), ...Object.values({ a: lessonCue({ mode: 'lesson', score: 1, total: 1 }), b: lessonCue({ mode: 'challenge' }), c: dailyCue(3) })])
  for (const name of SOUND_NAMES) assert.ok(used.has(name), `the sound "${name}" is never played`)
})

test('answers sound right or wrong where they are given: lessons, the Daily 5 and the DET banner', () => {
  for (const file of ['src/components/learn/Player.jsx', 'src/components/game/Daily5Quiz.jsx']) {
    const text = read(file)
    assert.match(text, /sfx\([^)]*'correct'[^)]*'wrong'[^)]*\)/, `${file} plays correct or wrong`)
    assert.ok(text.includes('<SoundToggle />'), `${file} shows the speaker button`)
  }
  assert.match(read('src/components/DET/parts.jsx'), /tone === 'ok'\) sfx\('correct'\); else if \(tone === 'bad'\) sfx\('wrong'\)/)
})

test('the home page makes no sound: its confetti is set off by scrolling, not by a tap', () => {
  const landing = read('src/components/Landing.jsx')
  assert.ok(landing.includes('<Confetti active={party} onDone={() => setParty(false)} sound={false} />'))
  assert.ok(!/\bsfx\(/.test(landing) && !landing.includes('SoundToggle'))
  const confetti = read('src/components/Confetti.jsx')
  assert.ok(confetti.includes("sound = true") && confetti.includes("if (sound) sfx('pop')"))
})

test('the two switches are in the account menu, and the choices are listed on the Cookies and storage page', () => {
  assert.ok(read('src/components/Nav.jsx').includes('<FeedbackSwitches />'))
  const data = read('src/lib/trustData.js')
  assert.ok(data.includes("key: 'ellt-sound'") && data.includes("key: 'ellt-haptics'"))
  assert.equal(SOUND_KEY, 'ellt-sound'); assert.equal(HAPTICS_KEY, 'ellt-haptics')
})

test('the sound code is safe to load where there is no browser (the build draws the public pages in Node)', async () => {
  const m = await import('../src/lib/feedback.js')
  assert.equal(m.sfx('win'), false)
  assert.equal(m.buzz('win'), undefined)
  assert.deepEqual(m.getFeedback(), { sound: true, haptics: true })
  assert.deepEqual(m.serverFeedback(), { sound: true, haptics: true })
})
