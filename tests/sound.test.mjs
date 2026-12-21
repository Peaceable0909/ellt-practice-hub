// Sounds and vibration: the recipes (short, soft, in range), the player (with a pretend sound maker), the on/off choice kept on the device,
// the buzz for the phone, and that every place in the app asks for a sound that exists. Real playing is checked in a browser; this is the
// part that can be held to rules without one.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { SOUNDS, VIBES, SOUND_NAMES, recipeLength } from '../src/lib/sound/recipes.js'
import { createEngine, scheduleRecipe, buildChain, makeNoise, MASTER_GAIN } from '../src/lib/sound/engine.js'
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
  createBiquadFilter() { const n = new Node('filter', this); n.type = 'lowpass'; n.frequency = new Param(350); n.Q = new Param(1); return n }
  createBufferSource() {
    const n = new Node('source', this)
    n.starts = []; n.stops = []; n.start = t => n.starts.push(t); n.stop = t => n.stops.push(t)
    return n
  }
  createBuffer(channels, length, rate) { const data = new Float32Array(length); return { length, sampleRate: rate, getChannelData: () => data } }
  createDynamicsCompressor() { const n = new Node('compressor', this); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = new Param(0); return n }
  resume() { this.resumed++; return this.onResume ? this.onResume(this) : Promise.resolve().then(() => { this.state = 'running' }) }
  suspend() { this.suspended++; this.state = 'suspended'; return Promise.resolve() }
}
const engineWith = (ctx, extra = {}) => createEngine({ getContextClass: () => function () { return ctx }, ...extra })

// ── the recipes ──────────────────────────────────────────────────────────────────────────────────────────────────────
test('every sound has a lane and voices, and every number is a real, sensible one', () => {
  assert.deepEqual([...SOUND_NAMES].sort(), ['achievement', 'complete', 'correct', 'done', 'goal', 'levelUp', 'pop', 'win', 'wrong'])
  for (const [name, r] of Object.entries(SOUNDS)) {
    assert.ok(['answer', 'fanfare', 'fx'].includes(r.lane), `${name}: lane`)
    assert.ok(r.voices.length > 0, `${name}: no voices`)
    for (const v of r.voices) {
      assert.ok(['tone', 'bell', 'noise'].includes(v.kind), `${name}: kind ${v.kind}`)
      for (const k of ['at', 'dur', 'gain']) assert.ok(Number.isFinite(v[k]), `${name}: ${k}`)
      assert.ok(v.at >= 0 && v.dur > 0.05 && v.dur <= 1.4, `${name}: timing ${v.at}+${v.dur}`)
      assert.ok(v.gain > 0 && v.gain <= 0.34, `${name}: a single voice is at ${v.gain}, which is too loud (the limit is 0.34 before the master level)`)
      if (v.kind !== 'noise') {
        assert.ok(v.f >= 150 && v.f <= 4100, `${name}: ${v.f} Hz is outside what is pleasant`)
        if (v.to) assert.ok(v.to >= 100 && v.to <= 4100, `${name}: glide to ${v.to}`)
        if (v.kind === 'tone') assert.ok(['sine', 'triangle'].includes(v.wave), `${name}: wave ${v.wave} (square and sawtooth are harsh)`)
        if (v.hold) assert.ok(v.hold + (v.attack || 0.008) < v.dur, `${name}: it would hold past its own end`)
      } else {
        assert.ok(v.from >= 200 && v.from <= 8000 && v.to >= 200 && v.to <= 8000 && v.dur <= 0.4, `${name}: noise`)
      }
    }
  }
})

test('answer sounds are short (a third of a second or so), every sound is under two and a quarter seconds', () => {
  for (const [name, r] of Object.entries(SOUNDS)) {
    const len = recipeLength(r)
    assert.ok(len <= 2.25, `${name} is ${len.toFixed(2)} s long`)
    if (r.lane === 'answer') assert.ok(len <= 0.5, `${name} is ${len.toFixed(2)} s: answers must be quick, a learner may answer every few seconds`)
  }
  assert.ok(recipeLength(SOUNDS.correct) > 0.2 && recipeLength(SOUNDS.wrong) > 0.2, 'too short to hear as a sound')
  assert.equal(recipeLength({ voices: [] }), 0)
  assert.equal(recipeLength(null), 0)
})

test('the notes that sound together never add up to too much', () => {
  for (const [name, r] of Object.entries(SOUNDS)) {
    const ctx = new FakeContext()
    const bus = ctx.createGain()
    scheduleRecipe(ctx, bus, r, 0, makeNoise(ctx))
    const voices = [...ctx.of('osc'), ...ctx.of('source')].map(n => {
      let env = n.outputs[0]
      while (env.kind !== 'gain') env = env.outputs[0]          // the hiss goes through its filter first
      const peak = Math.max(...env.gain.events.filter(e => e[0] === 'lin').map(e => e[1]))
      return { start: n.starts[0], stop: n.stops[0], peak }
    })
    let worst = 0
    for (const v of voices) worst = Math.max(worst, voices.filter(w => w.start <= v.start && w.stop > v.start).reduce((s, w) => s + w.peak, 0))
    assert.ok(worst <= 1.3, `${name}: ${worst.toFixed(2)} of full volume at once before the master level`)
  }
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
  scheduleRecipe(ctx, out, SOUNDS.correct, 1, null)
  const osc = ctx.of('osc')
  assert.equal(osc.length, 3)
  assert.deepEqual(osc.map(o => o.starts[0]), [1, 1.09, 1.09])
  for (const o of osc) {
    assert.ok(o.stops[0] > o.starts[0], 'stops after it starts')
    const env = o.outputs[0]
    assert.equal(env.kind, 'gain')
    assert.deepEqual(env.outputs, [out], 'goes to where it was told')
    const ev = env.gain.events
    assert.equal(ev[0][0], 'set'); assert.ok(ev[0][1] > 0 && ev[0][1] < 0.001, 'starts from nearly nothing, so it cannot click')
    assert.equal(ev[ev.length - 1][0], 'exp'); assert.ok(ev[ev.length - 1][1] < 0.001, 'fades back to nearly nothing')
    assert.ok(o.stops[0] >= ev[ev.length - 1][2], 'is not cut off before the fade ends')
  }
  assert.equal(osc[0].type, 'triangle'); assert.equal(osc[2].type, 'sine')
})

test('a slide in pitch and a held chord are scheduled as asked', () => {
  const ctx = new FakeContext()
  scheduleRecipe(ctx, ctx.createGain(), SOUNDS.wrong, 0, null)
  const slid = ctx.of('osc')[1].frequency.events
  assert.deepEqual(slid.map(e => e[0]), ['set', 'exp'], 'the second wrong-answer note slides down')
  assert.ok(slid[1][1] < slid[0][1])
  const ctx2 = new FakeContext()
  scheduleRecipe(ctx2, ctx2.createGain(), { lane: 'fanfare', voices: [{ kind: 'tone', wave: 'sine', f: 500, at: 0, dur: 1, gain: 0.1, attack: 0.03, hold: 0.35 }] }, 0, null)
  assert.deepEqual(ctx2.of('osc')[0].outputs[0].gain.events.map(e => e[0]), ['set', 'lin', 'set', 'exp'], 'rises, holds, fades')
})

test('a bell is the note plus higher, out-of-tune partials that fade sooner, and nothing squeals above 9 kHz', () => {
  const ctx = new FakeContext()
  scheduleRecipe(ctx, ctx.createGain(), { lane: 'fanfare', voices: [{ kind: 'bell', f: 1318.51, at: 0, dur: 1, gain: 0.3 }] }, 0, null)
  const f = ctx.of('osc').map(o => o.frequency.events[0][1])
  assert.equal(f.length, 3)
  assert.ok(Math.abs(f[0] - 1318.51) < 0.01 && f[1] > 3500 && f[1] < 3800 && f.every(x => x <= 9000))
  const stops = ctx.of('osc').map(o => o.stops[0])
  assert.ok(stops[0] > stops[1] && stops[1] > stops[2], 'higher partials die away first')
  const high = new FakeContext()
  scheduleRecipe(high, high.createGain(), { lane: 'fanfare', voices: [{ kind: 'bell', f: 3951, at: 0, dur: 1, gain: 0.1 }] }, 0, null)
  assert.equal(high.of('osc').length, 1, 'only the note itself fits under 9 kHz')
})

test('the pop is hiss through a sweeping filter, and is left out when there is no hiss to play', () => {
  const ctx = new FakeContext()
  const noise = makeNoise(ctx)
  scheduleRecipe(ctx, ctx.createGain(), SOUNDS.pop, 0, noise)
  const [src] = ctx.of('source'), [filter] = ctx.of('filter')
  assert.equal(src.buffer, noise)
  assert.equal(filter.type, 'bandpass')
  assert.deepEqual(filter.frequency.events.map(e => e[0]), ['set', 'exp'])
  assert.ok(filter.frequency.events[1][1] < filter.frequency.events[0][1], 'the filter sweeps down')
  const none = new FakeContext()
  scheduleRecipe(none, none.createGain(), SOUNDS.pop, 0, null)
  assert.equal(none.of('source').length, 0)
  assert.ok(none.of('osc').length > 0, 'the blip and the sparkles still play')
})

test('the hiss is the same every time and stays inside -1 to 1', () => {
  const a = makeNoise(new FakeContext()).getChannelData(0), b = makeNoise(new FakeContext()).getChannelData(0)
  assert.deepEqual(Array.from(a.slice(0, 50)), Array.from(b.slice(0, 50)))
  assert.ok(a.every(x => x >= -1 && x <= 1))
  assert.ok(new Set(Array.from(a.slice(0, 200))).size > 150, 'it is not a constant')
  assert.equal(a.length, 4000)
})

test('everything goes through one master level and a compressor on the way out', () => {
  const ctx = new FakeContext()
  const master = buildChain(ctx)
  assert.equal(master.gain.value, MASTER_GAIN)
  assert.ok(MASTER_GAIN > 0.3 && MASTER_GAIN <= 0.6)
  const [comp] = ctx.of('compressor')
  assert.deepEqual(master.outputs, [comp])
  assert.deepEqual(comp.outputs, [ctx.destination])
  assert.ok(comp.threshold.value < 0 && comp.ratio.value > 1)
})

test('play starts a sound when the sound maker is awake, and says so', () => {
  const ctx = new FakeContext()
  const engine = engineWith(ctx)
  assert.equal(engine.play('correct'), true)
  assert.equal(ctx.of('osc').length, 3)
  assert.ok(ctx.of('osc')[0].starts[0] > ctx.currentTime, 'starts a moment from now, never in the past')
  assert.equal(engine.play('no-such-sound'), false)
  assert.equal(engine.running, true)
})

test('with no sound maker (the server, an old browser) or one that breaks, play quietly does nothing', () => {
  assert.equal(createEngine({ getContextClass: () => null }).play('win'), false)
  assert.equal(createEngine({}).play('win'), false)
  assert.equal(createEngine({ getContextClass: () => { throw new Error('no') } }).play('win'), false)
  assert.equal(createEngine({ getContextClass: () => function () { throw new Error('blocked') } }).play('win'), false)
  const broken = new FakeContext(); broken.createDynamicsCompressor = () => { throw new Error('nope') }
  assert.equal(engineWith(broken).play('win'), false)
  const half = new FakeContext(); half.createOscillator = () => { throw new Error('nope') }
  assert.equal(engineWith(half).play('win'), false, 'an error while writing the sound is swallowed')
  assert.equal(createEngine({ getContextClass: () => null }).unlock(), false)
})

test('a sound maker that is asleep is woken, and the sound plays only if it was up in time', async () => {
  let clock = 1000
  const ctx = new FakeContext({ state: 'suspended' })
  const engine = engineWith(ctx, { now: () => clock })
  assert.equal(engine.play('correct'), false, 'not played right away: it was asleep')
  assert.equal(ctx.resumed, 1)
  await Promise.resolve(); await Promise.resolve()
  assert.equal(ctx.state, 'running')
  assert.equal(ctx.of('osc').length, 3, 'played as soon as it woke')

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
})

test('the sound maker is put back to sleep a few seconds after the last sound, and a new sound keeps it up', () => {
  const timers = []
  let cleared = 0
  const ctx = new FakeContext()
  const engine = engineWith(ctx, { setTimer: (fn, ms) => { timers.push({ fn, ms }); return timers.length }, clearTimer: () => { cleared++ } })
  engine.play('win')
  assert.equal(timers.length, 1)
  assert.ok(Math.abs(timers[0].ms - (recipeLength(SOUNDS.win) + 5) * 1000) < 1, 'the length of the sound plus five seconds')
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
  assert.equal(timers[0].ms, 5000, 'five seconds after the tap')
  timers[0].fn()
  assert.equal(ctx.suspended, 1, 'asleep again, so a phone speaker is not kept on for nothing')
  const longest = Math.max(...SOUND_NAMES.map(n => recipeLength(SOUNDS[n])))
  assert.ok(longest * 1000 < 5000, 'every sound ends before a tap\'s five seconds are up, so a tap in the middle of one cannot cut it off')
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
