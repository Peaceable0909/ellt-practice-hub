// Sounds and vibration: the recipes (clean, soft, in range, evenly loud), the player (with a pretend sound maker), the on/off choice kept on
// the device, the buzz for the phone, and that every place in the app asks for a sound that exists. Real playing is checked in a browser
// (the sounds are rendered in Chromium and measured: see docs/GAME.md); this is the part that can be held to rules without one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { SOUNDS, VIBES, SOUND_NAMES, TIMBRES, recipeLength } from '../src/lib/sound/recipes.js'
import { createEngine, scheduleRecipe, buildChain, makeRoom, limiterCurve, connectBus, MASTER_GAIN, ROOM_SECONDS } from '../src/lib/sound/engine.js'
import { lessonCue, dailyCue } from '../src/lib/sound/cues.js'
import { SOUND_FILES, SOUND_PACKS, SOUND_LICENCE, soundCredits } from '../src/lib/sound/sources.js'
import { SAMPLE_URLS, fetchSample } from '../src/lib/sound/samples.js'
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
  constructor({ state = 'running', onResume = null, decodeMode = 'promise' } = {}) {
    this.state = state
    this.onResume = onResume
    this.decodeMode = decodeMode        // 'promise', 'callback' (older Safari), 'fail', or 'empty' (decodes to nothing)
    this.decodes = []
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
  decodeAudioData(data, ok) {
    this.decodes.push(data)
    if (!(data instanceof ArrayBuffer)) return Promise.reject(new TypeError('not bytes'))      // a real decoder refuses anything but bytes
    const buffer = { duration: this.decodeMode === 'empty' ? 0 : 0.5, length: 4000, sampleRate: 8000, numberOfChannels: 1, bytes: data }
    if (this.decodeMode === 'callback') { Promise.resolve().then(() => ok(buffer)); return undefined }
    return this.decodeMode === 'fail' ? Promise.reject(new Error('cannot decode')) : Promise.resolve(buffer)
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

/** The loudness every sound is balanced to (integrated, as heard, in LUFS): the recipes by their `level`, the recordings by scripts/make-sounds.mjs. */
const LOUDNESS_TARGET = { correct: -21, wrong: -22, done: -21, complete: -19, win: -17, levelUp: -16.5, achievement: -17.5, goal: -17.5, pop: -27 }
const MASTER_DB = 20 * Math.log10(MASTER_GAIN)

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
  const target = LOUDNESS_TARGET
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

// ── the recordings: fetched at the first tap, played once they are ready, the recipe until then ──────────────────────────
const FILES = { correct: '/s/correct.mp3', wrong: '/s/wrong.mp3', win: '/s/win.mp3', pop: '/s/pop.mp3' }
const bytesOf = url => new TextEncoder().encode(url).buffer
const heard = buffer => new TextDecoder().decode(buffer.bytes)
function withFiles(ctx, extra = {}) {
  const asked = []
  const engine = engineWith(ctx, { samples: FILES, loadFile: url => { asked.push(url); return Promise.resolve(bytesOf(url)) }, ...extra })
  return { engine, asked }
}
/** The sources that are playing a recording (the silent note iPhones want is a source too, without a recording). */
const recordingSources = ctx => ctx.of('source').filter(n => n.buffer && n.buffer.bytes)

test('the recordings are fetched at the first tap, once each, and never before', async () => {
  const ctx = new FakeContext()
  const { engine, asked } = withFiles(ctx)
  assert.deepEqual(asked, [], 'nothing is fetched when the page loads')
  engine.unlock()
  assert.deepEqual(asked, Object.values(FILES), 'every file, in order, at the first tap')
  await engine.settled()
  assert.deepEqual([...engine.recordings].sort(), ['correct', 'pop', 'win', 'wrong'])
  assert.equal(ctx.decodes.length, 4)
  engine.unlock(); engine.play('correct'); engine.play('wrong')
  await engine.settled()
  assert.equal(asked.length, 4, 'and not again once they are here')

  // a first sound with no tap before it fetches them too
  const early = new FakeContext()
  const { engine: e2, asked: a2 } = withFiles(early)
  e2.play('correct')
  assert.equal(a2.length, 4)

  // nothing to fetch with, nothing to fetch, a sound maker that cannot decode, or a name that is not a sound: no request at all
  const requests = []
  const loader = url => { requests.push(url); return Promise.resolve(bytesOf(url)) }
  engineWith(new FakeContext(), { samples: null, loadFile: loader }).unlock()
  engineWith(new FakeContext(), { samples: FILES }).unlock()
  const deaf = new FakeContext(); deaf.decodeAudioData = undefined
  engineWith(deaf, { samples: FILES, loadFile: loader }).unlock()
  engineWith(new FakeContext(), { samples: { nope: '/s/nope.mp3' }, loadFile: loader }).unlock()
  assert.deepEqual(requests, [], 'no files, no loader, no decoder or no such sound: nothing is requested')
})

test('a sound plays from its recording once it has arrived: straight to the master level, at the level it was made, with no extra room', async () => {
  const ctx = new FakeContext()
  const { engine } = withFiles(ctx)
  engine.unlock()
  await engine.settled()
  assert.equal(engine.play('correct'), true)
  const master = ctx.of('gain')[0]
  const [rec] = recordingSources(ctx)
  assert.ok(rec, 'a recording was started')
  assert.equal(heard(rec.buffer), FILES.correct, 'the right file')
  assert.equal(ctx.of('osc').length, 0, 'no synthesised notes')
  const bus = rec.outputs[0]
  assert.equal(bus.kind, 'gain')
  assert.equal(bus.gain.value, 1, 'the files are already balanced: no extra trim')
  assert.deepEqual(bus.outputs, [master], 'dry: a recording has its own space, so no room is added on top')
  const gap = rec.starts[0] - ctx.currentTime
  assert.ok(gap > 0 && gap < 0.05, `starts ${gap.toFixed(3)} s from now, never in the past`)
})

test('until a recording has arrived the synthesised sound plays, and a sound with no recording always does', async () => {
  const ctx = new FakeContext()
  const { engine } = withFiles(ctx)
  engine.unlock()
  assert.equal(engine.play('correct'), true)
  assert.equal(ctx.of('osc').length, 8, 'not here yet: the recipe, so a student never waits')
  assert.equal(recordingSources(ctx).length, 0)
  await engine.settled()
  engine.play('correct')
  assert.equal(ctx.of('osc').length, 8, 'now from the recording: no new notes')
  assert.equal(recordingSources(ctx).length, 1)
  engine.play('done')                                   // there is no file for this one
  assert.ok(ctx.of('osc').length > 8, 'a sound with no recording plays its recipe')
})

test('a recording that cannot be fetched or decoded is harmless: the recipe plays, and it is tried again on a later tap, but not on every tap', async () => {
  let clock = 1000
  let fail = true
  const asked = []
  const ctx = new FakeContext()
  const engine = engineWith(ctx, { now: () => clock, samples: { correct: FILES.correct }, loadFile: url => { asked.push(url); return fail ? Promise.reject(new Error('offline')) : Promise.resolve(bytesOf(url)) } })
  engine.unlock()
  await engine.settled()
  assert.deepEqual(engine.recordings, [])
  assert.equal(engine.play('correct'), true)
  assert.equal(ctx.of('osc').length, 8, 'the recipe plays')
  clock += 30000
  engine.unlock(); engine.play('correct')
  assert.equal(asked.length, 1, 'not tried again inside a minute')
  clock += 31000
  fail = false
  engine.unlock()
  assert.equal(asked.length, 2, 'tried again on a tap after a minute')
  await engine.settled()
  assert.deepEqual(engine.recordings, ['correct'])
  engine.play('correct')
  assert.equal(recordingSources(ctx).length, 1, 'and from then on it plays from the file')

  for (const [label, options, loadFile] of [
    ['a loader that throws', {}, () => { throw new Error('no fetch') }],
    ['a file that will not decode', { decodeMode: 'fail' }, url => Promise.resolve(bytesOf(url))],
    ['a file that decodes to nothing', { decodeMode: 'empty' }, url => Promise.resolve(bytesOf(url))],
    ['no answer at all', {}, () => undefined],
  ]) {
    const c = new FakeContext(options)
    const e = engineWith(c, { samples: { correct: FILES.correct }, loadFile })
    e.unlock()
    await e.settled()
    assert.deepEqual(e.recordings, [], label)
    assert.equal(e.play('correct'), true, label)
    assert.equal(c.of('osc').length, 8, `${label}: the recipe plays`)
  }
})

test('both ways a browser decodes work (older Safari only has the callback form)', async () => {
  for (const decodeMode of ['promise', 'callback']) {
    const ctx = new FakeContext({ decodeMode })
    const { engine } = withFiles(ctx)
    engine.unlock()
    await engine.settled()
    assert.equal(engine.recordings.length, 4, decodeMode)
  }
})

test('with recordings a new sound still takes over its lane: the old one fades and its file is stopped, and other lanes keep playing', async () => {
  const ctx = new FakeContext()
  const { engine } = withFiles(ctx)
  engine.unlock()
  await engine.settled()
  engine.play('correct'); engine.play('pop'); engine.play('win')
  const [answer, pop, win] = recordingSources(ctx)
  const faded = src => src.outputs[0].gain.events.some(e => e[0] === 'target' && e[1] === 0)
  assert.ok(!faded(answer) && !faded(pop) && !faded(win))
  engine.play('wrong')
  assert.ok(faded(answer), 'the next answer fades the last one, so quick answers never smear')
  assert.deepEqual(answer.stops, [ctx.currentTime + 0.3], 'and its file is stopped once it is silent')
  assert.ok(!faded(pop) && !faded(win), 'the confetti pop and the fanfare are other lanes')
  assert.equal(pop.stops.length, 0)

  // a recipe and a recording share the lanes too
  const mixed = new FakeContext()
  const { engine: m } = withFiles(mixed)
  m.unlock()
  await m.settled()
  m.play('done')                                        // fanfare lane, from its recipe (it has no file)
  const master = mixed.of('gain')[0]
  const recipeBus = mixed.of('gain').filter(g => g.outputs.includes(master))[0]
  m.play('win')                                         // fanfare lane, from its recording
  assert.ok(recipeBus.gain.events.some(e => e[0] === 'target' && e[1] === 0), 'a recording takes over from a recipe')
  const [rec] = recordingSources(mixed)
  m.play('done')
  assert.ok(rec.outputs[0].gain.events.some(e => e[0] === 'target' && e[1] === 0), 'and a recipe takes over from a recording')
  assert.equal(rec.stops.length, 1)
})

test('a recording that will not start is replaced by the recipe, and the page never notices', async () => {
  const ctx = new FakeContext()
  const { engine } = withFiles(ctx)
  engine.unlock()
  await engine.settled()
  ctx.createBufferSource = () => { throw new Error('no') }
  assert.equal(engine.play('correct'), true)
  assert.equal(ctx.of('osc').length, 8, 'the recipe took over')
})

test('the sound maker stays awake for a recording\'s length and twenty seconds more, and a recording that wakes a sleeping one starts a moment later, as a recipe does', async () => {
  const timers = []
  const ctx = new FakeContext()
  const { engine } = withFiles(ctx, { setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimer: () => {} })
  engine.unlock()
  await engine.settled()
  engine.play('win')
  assert.equal(timers.at(-1).ms, (0.5 + 20) * 1000, 'the pretend file is half a second long')

  ctx.state = 'suspended'
  assert.equal(engine.play('correct'), false, 'asleep: not right away')
  await Promise.resolve(); await Promise.resolve()
  const rec = recordingSources(ctx).at(-1)
  assert.equal(heard(rec.buffer), FILES.correct, 'it plays from the recording once awake')
  const gap = rec.starts[0] - ctx.currentTime
  assert.ok(gap > 0.05 && gap < 0.15, `a speaker that has just started gets ${gap.toFixed(3)} s before the first note`)
})

test('fetchSample gives the bytes of a file, and refuses anything else', async () => {
  const bytes = new ArrayBuffer(8)
  assert.equal(await fetchSample('/x.mp3', async url => ({ ok: true, status: 200, arrayBuffer: async () => bytes })), bytes)
  await assert.rejects(fetchSample('/x.mp3', async () => ({ ok: false, status: 404 })), /not available \(404\)/)
  await assert.rejects(fetchSample('/x.mp3', async () => { throw new Error('offline') }), /offline/)
  await assert.rejects(fetchSample('/x.mp3', null), /no fetch/)
})

// ── the files, and where they came from ──────────────────────────────────────────────────────────────────────────────
const NINE = ['achievement', 'complete', 'correct', 'done', 'goal', 'levelUp', 'pop', 'win', 'wrong']
const filesDir = new URL('src/lib/sound/files/', root)

/** Reads the frames of an mp3 (MPEG audio layer III): how many, what rate, mono or not, how long. Enough to tell a real, whole mp3 from a renamed file. */
function mp3Info(bytes) {
  const bitrates = { 1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] }
  const rates = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] }
  let i = 0, frames = 0, samples = 0, rate = 0, mono = null, gaps = 0
  if (bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) i = 10 + (((bytes[6] & 0x7f) << 21) | ((bytes[7] & 0x7f) << 14) | ((bytes[8] & 0x7f) << 7) | (bytes[9] & 0x7f))
  while (i + 4 <= bytes.length) {
    const version = (bytes[i + 1] >> 3) & 3, layer = (bytes[i + 1] >> 1) & 3
    const bitrate = bytes[i + 2] >> 4, srIndex = (bytes[i + 2] >> 2) & 3, pad = (bytes[i + 2] >> 1) & 1
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0 || version === 1 || layer !== 1 || bitrate === 0 || bitrate === 15 || srIndex === 3) { i++; gaps++; continue }
    const mpeg1 = version === 3
    const sampleRate = rates[version][srIndex]
    if (!frames) { rate = sampleRate; mono = ((bytes[i + 3] >> 6) & 3) === 3 }
    frames++; samples += mpeg1 ? 1152 : 576
    i += Math.floor((mpeg1 ? 144 : 72) * bitrates[mpeg1 ? 1 : 2][bitrate] * 1000 / sampleRate) + pad
  }
  return { frames, rate, mono, seconds: samples / rate, gaps }
}

test('the sounds, the recordings and the files in the folder are the same nine', () => {
  assert.deepEqual([...SOUND_NAMES].sort(), NINE)
  assert.deepEqual(Object.keys(SOUND_FILES).sort(), NINE, 'src/lib/sound/sources.js has an entry for each sound')
  assert.deepEqual(Object.keys(SAMPLE_URLS).sort(), NINE, 'src/lib/sound/samples.js has an address for each sound')
  const onDisk = readdirSync(filesDir).sort()
  assert.deepEqual(onDisk, NINE.map(n => SOUND_FILES[n].file).sort(), 'the folder holds exactly the files that sources.js lists: no stray file ships, none is missing')
  for (const n of NINE) {
    assert.equal(SOUND_FILES[n].file, `${n}.mp3`)
    assert.ok(SAMPLE_URLS[n].endsWith(`/files/${n}.mp3`), `${n}: ${SAMPLE_URLS[n]}`)
    assert.ok(existsSync(fileURLToPath(SAMPLE_URLS[n])), `${n}: the address points at a file that exists`)
  }
  // The build only finds a file written this way, so a clever rewrite (a loop, a template) would silently ship none of them.
  const text = read('src/lib/sound/samples.js')
  for (const n of NINE) assert.ok(text.includes(`new URL('./files/${n}.mp3', import.meta.url).href`), `${n}: written as new URL('./files/${n}.mp3', import.meta.url)`)
  // Small files would otherwise be written into the script as text, and the page would carry them whether or not the sound is ever on.
  assert.match(read('vite.config.js'), /assetsInlineLimit:[^\n]*\b(mp3\||\.mp3)/, 'the build keeps the mp3 files as files')
  assert.ok(read('src/lib/feedback.js').includes('samples: SAMPLE_URLS'), 'the player is given the files')
})

test('every file is a whole, small, mono mp3 of about the length sources.js says, with no tags', () => {
  let total = 0
  for (const n of NINE) {
    const bytes = readFileSync(new URL(SOUND_FILES[n].file, filesDir))
    total += bytes.length
    const info = mp3Info(bytes)
    assert.ok(info.frames > 8, `${n}: ${info.frames} frames`)
    assert.equal(info.gaps, 0, `${n}: bytes that are not part of any frame, so it is not a clean mp3`)
    assert.equal(info.mono, true, `${n}: mono (a phone has one small speaker; a second channel is only weight)`)
    assert.equal(info.rate, 44100, `${n}`)
    assert.ok(bytes.length <= 20000, `${n}: ${bytes.length} bytes is more than a sound needs`)
    const kept = SOUND_FILES[n].length
    assert.ok(info.seconds >= kept - 0.05 && info.seconds <= kept + 0.12, `${n}: ${info.seconds.toFixed(2)} s, but sources.js says it keeps ${kept} s: run scripts/make-sounds.mjs again`)
    assert.ok(kept <= 2.3, `${n} is ${kept} s long`)
    if (SOUNDS[n].lane === 'answer') assert.ok(kept <= 0.85, `${n} is ${kept} s: answers must be quick, a learner may answer every few seconds`)
    assert.ok(!(bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33), `${n}: carries an ID3 tag (names and other details: take them out)`)
    assert.notEqual(String.fromCharCode(...bytes.subarray(bytes.length - 128, bytes.length - 125)), 'TAG', `${n}: carries an ID3v1 tag`)
  }
  assert.ok(total <= 120000, `all nine are ${total} bytes: they download at the first tap, on a phone's data`)
})

test('every recording is public domain, its source is written down, and the loudness targets are the recipes\' targets', () => {
  assert.equal(SOUND_LICENCE, 'CC0 1.0')
  const folders = new Set()
  for (const [id, pack] of Object.entries(SOUND_PACKS)) {
    assert.ok(pack.name && pack.author, `${id}: who made it`)
    assert.match(pack.page, /^https:\/\/opengameart\.org\/content\/[a-z0-9-]+$/, `${id}: the page where the licence is shown`)
    assert.match(pack.download, /^https:\/\/opengameart\.org\/sites\/default\/files\/[^\s]+\.(zip|7z|wav|ogg|mp3)$/, `${id}: where it was downloaded`)
    assert.match(pack.folder, /^[a-z0-9-]+$/, `${id}: folder`)
    assert.ok(!folders.has(pack.folder), `${id}: two packs in one folder`)
    folders.add(pack.folder)
    assert.ok(Object.values(SOUND_FILES).some(f => f.pack === id), `${id} is credited but no sound uses it`)
  }
  for (const n of NINE) {
    const f = SOUND_FILES[n]
    assert.ok(f.pack in SOUND_PACKS, `${n}: pack`)
    assert.ok(f.original && !f.original.startsWith('/') && !f.original.includes('..'), `${n}: the original file inside its pack`)
    assert.ok(f.start >= 0 && f.length >= 0.2 && f.length <= 2.3, `${n}: cut`)
    assert.ok(f.fadeIn > 0 && f.fadeIn <= 0.01, `${n}: a short fade in, so the cut does not click`)
    assert.ok(f.fadeOut >= 0.05 && f.fadeOut < f.length, `${n}: a fade out, so the cut does not click`)
    if (f.highpass) assert.ok(f.highpass >= 100 && f.highpass <= 1000, `${n}: highpass`)
    assert.equal(f.lufs, LOUDNESS_TARGET[n], `${n}: the recording and the recipe are balanced to the same loudness`)
  }
  assert.deepEqual(soundCredits().map(c => c.author).sort(), ['MouseBYTE', 'SIEMPRERETORNA', 'Snabisch', 'megaboots', 'shoopi'])
})

test('the people who made the recordings are thanked in the guide and on the exam disclaimer page', () => {
  const guide = read('docs/GAME.md')
  const disclaimer = read('src/components/trust/Disclaimer.jsx')
  for (const c of soundCredits()) {
    assert.ok(guide.includes(c.author), `docs/GAME.md names ${c.author}`)
    assert.ok(disclaimer.includes(c.author) && disclaimer.includes(c.page), `the exam disclaimer names ${c.author} and links to ${c.page}`)
  }
  assert.ok(disclaimer.includes('public domain (CC0)'))
})

const hasFfmpeg = spawnSync('ffmpeg', ['-version'], { encoding: 'utf8' }).status === 0
test('each file is as loud as its target when heard, and no peak reaches the limiter (needs ffmpeg)', { skip: hasFfmpeg ? false : 'ffmpeg is not installed' }, () => {
  // The same measurement scripts/make-sounds.mjs makes: the file's sound in the left and right speaker (the browser plays a mono sound on both),
  // integrated loudness with silence left out, then the master level taken off.
  const kneeDb = 20 * Math.log10(0.6 / MASTER_GAIN)
  for (const n of NINE) {
    const file = fileURLToPath(new URL(SOUND_FILES[n].file, filesDir))
    const run = spawnSync('ffmpeg', ['-hide_banner', '-nostdin', '-i', file, '-af', 'pan=stereo|c0=c0|c1=c0,apad=whole_dur=1.5,ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8' })
    const last = re => { const all = [...run.stderr.matchAll(re)]; return all.length ? parseFloat(all[all.length - 1][1]) : NaN }
    const lufs = last(/^\s+I:\s+(-?[\d.]+) LUFS/gm) + MASTER_DB
    const peak = last(/^\s+Peak:\s+(-?[\d.]+) dBFS/gm)
    assert.ok(Math.abs(lufs - SOUND_FILES[n].lufs) <= 0.8, `${n} is ${lufs.toFixed(1)} LUFS, its target is ${SOUND_FILES[n].lufs}: run scripts/make-sounds.mjs again`)
    assert.ok(peak <= kneeDb, `${n} peaks at ${peak} dBFS, above where the player's limiter starts (${kneeDb.toFixed(2)})`)
  }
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
