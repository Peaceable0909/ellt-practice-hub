"""The sound of the story ad: a clock and a heartbeat of worry, a phone buzz that turns the story, then a bright beat that carries the lessons,
a payoff on test day, and the name on the home chord.

Everything is made from sine waves and noise (the same pieces as sfx.py, music.py and kinetic.py), so there is nothing to license. It is built
from the cues in out/cues-story.json, which story.html writes, so a sound cannot drift away from its picture.

The music is the story: tense and sparse while the chips whirl (A minor, then D minor), silent for a moment at the buzz, hopeful when the
message arrives (F, C), and at 120 beats a minute from the montage on (C, G, Am, F). The end card lands on the home chord (C) and rings out."""
import numpy as np
import sfx
import music
import kinetic
from dsp import SR, TAU, t_axis, db, midi, lowpass, highpass, bandpass, fade, pan, put, env_exp, svf_band, reverb, reverb_ir
from sfx import _noise, _st, bell, pluck, thump, blip, sparkle, whoosh

BEAT = 0.5   # 120 beats a minute

# The kinds of cue story.html makes. `tests/story-ad.test.mjs` checks that every one of them is here.
HITS = {"thump", "bonk", "buzz", "poof", "whoosh", "stamp", "mascot", "logo", "whirl"}
SMALL = {"tick", "tock", "marker", "zip", "qpop", "message", "swish", "chip", "flip", "level", "pop", "tap", "correct", "ping", "draw", "ding", "confetti", "row"}
SILENT = {"vo", "end", "mark"}
KINDS = HITS | SMALL | SILENT
EXTRA_CHORDS = {"Dm": dict(pad=[57, 62, 65], root=38), "Asus": dict(pad=[57, 59, 64], root=45)}


# ── the hits ─────────────────────────────────────────────────────────────────

def s_whirl(dur):
    """The chips spin faster: a thin band of air that climbs, pulsing as each chip comes round the front, faster and faster."""
    n = int(dur * SR)
    p = np.arange(n) / n
    cols = []
    for ch in range(2):
        y = svf_band(_noise(n, 800 + ch), 220 * (2900 / 220) ** (p ** 1.5), 2.4)
        cols.append(y / (np.abs(y).max() + 1e-9))
    y = np.stack(cols, axis=1)
    rate = 0.6 + 2.7 * (p * p * (3 - 2 * p))                 # passes of a chip a second: the same speed-up as the picture
    lfo = 0.55 + 0.45 * np.sin(TAU * np.cumsum(rate) / SR)
    tone = np.sin(TAU * np.cumsum(150 * 4.2 ** p) / SR)
    env = p ** 1.6 * np.minimum(1, (1 - p) / 0.03)
    return (y * 0.6 * lfo[:, None] + tone[:, None] * 0.10) * env[:, None]


def s_bonk(i):
    """A chip lands on the head: a soft wooden bonk. The notes climb with the pile (G, A, B, C, D), so the five of them sound like a worried scale."""
    out = np.zeros((int(0.5 * SR), 2))
    f = [196, 220, 247, 262, 294][i]
    t = t_axis(0.3)
    body = np.sin(TAU * np.cumsum(f * (1 + 1.1 * np.exp(-t / 0.022))) / SR) * env_exp(t, 0.09, 0.001)
    knock = bandpass(_noise(len(t), 90 + i), 600, 2600) * np.exp(-t / 0.004)
    knock /= np.abs(knock).max() + 1e-9
    put(out, _st(body + 0.35 * knock, [-0.3, -0.1, 0.1, 0.3, 0.0][i], 0.85), 0.0)
    put(out, _st(thump(70, 0.3, 0.07), 0, 0.35), 0.0)
    return out


def _vib(dur=0.14):
    t = t_axis(dur)
    am = 0.5 + 0.5 * np.sign(np.sin(TAU * 52 * t))          # an on-off buzz, like the motor of a phone
    x = (np.sin(TAU * 170 * t) + 0.4 * np.sin(TAU * 340 * t)) * am + 0.25 * lowpass(_noise(len(t), 303), 900)
    return x * np.minimum(1, t / 0.004) * np.minimum(1, (dur - t) / 0.012)


def s_buzz(dur):
    """The phone buzzes: three short pulses."""
    out = np.zeros((int((dur + 0.3) * SR), 2))
    for k in range(max(1, int(dur / 0.2))):
        put(out, _st(_vib(), 0.35, 0.7), k * 0.2)
    return out


def s_poof():
    """The chips blow away in a puff of air."""
    out = np.zeros((int(0.8 * SR), 2))
    t = t_axis(0.5)
    puff = lowpass(_noise(len(t), 404), 1800) * np.exp(-t / 0.11) * np.minimum(1, t / 0.004)
    put(out, _st(puff / (np.abs(puff).max() + 1e-9), 0, 0.6), 0.0)
    put(out, _st(blip(700, 180, 0.2, 0.08), 0, 0.35), 0.0)
    return out


def s_whip(n):
    return whoosh(0.5, 300, 6200, 1.3, 0.55, seed=n + 3) * 0.62


def s_stamp():
    """TEST DAY lands: the same thud and bell as the other stamps, one octave of sparkle bigger."""
    return sfx.s_stamp(True)


# ── the small sounds ─────────────────────────────────────────────────────────

def s_clock(low):
    """One tick of the clock (tick, then a lower tock)."""
    t = t_axis(0.06)
    f = 1250 if low else 1800
    wood = np.sin(TAU * f * t) * env_exp(t, 0.012, 0.0006)
    tick = bandpass(_noise(len(t), 70 + int(low)), 1800, 6500) * np.exp(-t / 0.0035)
    tick /= np.abs(tick).max() + 1e-9
    return _st(wood * 0.5 + tick * 0.5, -0.12 if low else 0.12, 0.42)


def s_marker():
    """The yellow marker sweeps across the words."""
    return whoosh(0.3, 1300, 4200, 1.0, 0.5, seed=77) * 0.20


def s_zip(i):
    """A chip leaves its orbit and falls."""
    return _st(blip(1900 - 120 * i, 520, 0.14, 0.07), [-0.5, -0.25, 0.0, 0.25, 0.5][i], 0.26)


def s_qpop(i):
    """A question mark pops up: a little rising bloop."""
    return _st(blip(380 + 70 * i, 760 + 110 * i, 0.16, 0.08), [-0.4, 0.4, 0.55][i], 0.30)


def s_message():
    """The friend's message arrives: two bright notes."""
    out = np.zeros((int(1.2 * SR), 2))
    put(out, _st(bell(midi(88), 0.8, 0.24), -0.1, 0.5), 0.0)
    put(out, _st(bell(midi(93), 1.0, 0.30), 0.1, 0.5), 0.11)
    return out


def s_flip(k):
    """A page of the calendar turns: a papery tick that climbs in pitch, so thirty pages make a rattle that rises."""
    t = t_axis(0.07)
    f = 640 * (3.75 ** (k / 29))
    paper = highpass(_noise(len(t), 600 + k), 2500) * np.exp(-t / 0.008)
    paper /= np.abs(paper).max() + 1e-9
    wood = np.sin(TAU * f * t) * env_exp(t, 0.014, 0.0006)
    return _st(0.5 * paper + 0.6 * wood, ((k % 5) - 2) * 0.07, 0.24)


def s_level(n):
    """The buddy gets a new outfit: three bells climbing, and glitter."""
    out = np.zeros((int(1.7 * SR), 2))
    notes = {1: (sfx.E5, sfx.G5, sfx.C6), 2: (sfx.G5, sfx.C6, sfx.E6), 3: (sfx.C6, sfx.E6, sfx.G6)}[n]
    for j, f in enumerate(notes):
        put(out, _st(bell(f, 1.0, 0.34, 0.8), [-0.25, 0.0, 0.25][j], 0.5), 0.07 * j)
        put(out, _st(pluck(f, 0.4, 0.14), 0, 0.22), 0.07 * j)
    put(out, _st(sparkle(0.7, 30 + n, 14), 0, 0.13), 0.1)
    return out


def s_ping():
    return _st(bell(sfx.G6, 0.8, 0.26), 0.1, 0.34)


def s_draw():
    """The tick is drawn: a pitch that climbs while the line is being drawn."""
    t = t_axis(0.3)
    f = 520 * (1500 / 520) ** (t / 0.3)
    x = np.sin(TAU * np.cumsum(f) / SR) * np.minimum(1, t / 0.01) * np.minimum(1, (0.3 - t) / 0.03)
    return _st(x * (0.7 + 0.3 * np.sin(TAU * 22 * t)), 0, 0.22)


def s_done():
    """The tick is finished: a bright major chord."""
    out = np.zeros((int(1.8 * SR), 2))
    for j, f in enumerate((sfx.C6, sfx.E6, sfx.G6)):
        put(out, _st(bell(f, 1.4, 0.5, 0.7), [-0.2, 0.0, 0.2][j], 0.35), 0.03 * j)
    put(out, _st(sparkle(0.6, 55, 12), 0, 0.10), 0.05)
    return out


def s_confetti():
    """A pop and a rain of glitter."""
    out = np.zeros((int(1.4 * SR), 2))
    put(out, _st(blip(260, 640, 0.06, 0.03), 0, 0.5), 0.0)
    t = t_axis(0.25)
    pfft = highpass(_noise(len(t), 707), 3000) * np.exp(-t / 0.05) * np.minimum(1, t / 0.002)
    put(out, _st(pfft / (np.abs(pfft).max() + 1e-9), 0, 0.35), 0.0)
    put(out, _st(sparkle(1.0, 71, 24, 2800, 9500), 0, 0.16), 0.03)
    return out


LEAD = {"whoosh": 0.10, "flip": 0.0}


def render_sfx(cues, n_samples):
    """(hits, small sounds): the hits are balanced against the voice separately from the little interface sounds."""
    hits = np.zeros((n_samples, 2))
    ui = np.zeros((n_samples, 2))
    for c in cues:
        kind, t = c["kind"], c["t"]
        if kind == "thump":
            put(hits, kinetic.s_slam("med"), t, 0.75)
        elif kind == "bonk":
            put(hits, s_bonk(c["i"]), t, 0.55)
        elif kind == "buzz":
            put(hits, s_buzz(c["dur"]), t, 0.9)
        elif kind == "poof":
            put(hits, s_poof(), t, 0.55)
        elif kind == "whoosh":
            put(hits, s_whip(int(t)), t - LEAD["whoosh"])
        elif kind == "whirl":
            put(hits, s_whirl(c["dur"]), t, 0.45)
        elif kind == "stamp":
            put(hits, s_stamp(), t, 0.8)
        elif kind == "mascot":
            put(hits, sfx.s_mascot(), t, 0.7)
        elif kind == "logo":
            put(hits, sfx.s_logo(), t, 0.62)
        elif kind in ("tick", "tock"):
            put(ui, s_clock(kind == "tock"), t)
        elif kind == "marker":
            put(ui, s_marker(), t)
        elif kind == "zip":
            put(ui, s_zip(c["i"]), t)
        elif kind == "qpop":
            put(ui, s_qpop(c["i"]), t)
        elif kind == "message":
            put(ui, s_message(), t)
        elif kind == "swish":
            put(ui, sfx.s_swish(), t)
        elif kind == "chip":
            put(ui, kinetic.s_chip(c["i"]), t)
        elif kind == "row":
            put(ui, sfx.s_row(c["i"]), t, 0.9)
        elif kind == "flip":
            put(ui, s_flip(c["k"]), t)
        elif kind == "level":
            put(ui, s_level(c["n"]), t)
        elif kind == "pop":
            put(ui, sfx.s_pop(), t)
        elif kind == "tap":
            put(ui, sfx.s_tap(), t)
        elif kind == "correct":
            put(ui, sfx.s_correct(), t)
        elif kind == "ping":
            put(ui, s_ping(), t)
        elif kind == "draw":
            put(ui, s_draw(), t)
        elif kind == "ding":
            put(ui, s_done(), t)
        elif kind == "confetti":
            put(ui, s_confetti(), t)
    return hits, ui


# ── the music ────────────────────────────────────────────────────────────────

def chord_plan(mk, end):
    """[(start, end, chord)]: A minor while it is quiet, D minor for the dread, F and C for the hope, then C G Am F for the montage."""
    marks = [(0.0, "Am"), (mk["dread"], "Dm"), (mk["hope"], "F"), (mk["hope"] + 1.05, "C"),
             (mk["drop"], "C"), (mk["drop"] + 1.0, "G"), (mk["drop"] + 2.0, "Am"), (mk["drop"] + 3.0, "F"),
             (mk["payoff"], "C"), (mk["payoff"] + 1.0, "F"), (mk["brand"], "Cend")]
    return [(t, (marks[i + 1][0] if i + 1 < len(marks) else end), name) for i, (t, name) in enumerate(marks)]


def _crash(dur=1.6):
    t = t_axis(dur)
    x = highpass(_noise(len(t), 77), 3500) * np.exp(-t / 0.45) * np.minimum(1, t / 0.004)
    return x / (np.abs(x).max() + 1e-9)


def render_music(cues, n_samples, duration):
    mk = {c["name"]: c["t"] for c in cues if c["kind"] == "mark"}
    music.CHORDS.update(EXTRA_CHORDS)
    plan = chord_plan(mk, duration)
    chord_at = lambda t: next((music.CHORDS[nm] for s, e, nm in plan if s <= t + 1e-6 < e), music.CHORDS["Cend"])
    pad = music.render_pad(plan, n_samples, 0.0)
    t_all = np.arange(n_samples) / SR
    # the pad is thin and low while it is tense, and opens up when the message arrives
    pad *= (0.55 + 0.45 * np.clip((t_all - mk["turn"]) / 1.2, 0, 1))[:, None]

    beat = np.zeros((n_samples, 2))
    kick = sfx.kick()
    drop, payoff, brand, hope = mk["drop"], mk["payoff"], mk["brand"], mk["hope"]
    stop = brand + 3.0                                       # the drums stop here; the last chord rings on
    k, t = 0, 0.0
    while t < duration:
        pos = (t / BEAT) % 4                                 # 0 to 3: the beat within a bar
        c = chord_at(t)
        if t >= hope + 0.05 and t < drop:                    # a soft pulse and a few hats while hope grows
            if pos in (0, 2) or t >= drop - 1.0:
                put(beat, pan(kick, 0), t, 0.16)
            put(beat, pan(sfx.hat(k), 0.25), t + BEAT / 2, 0.06)
        if t >= drop and t < stop:                           # the beat
            put(beat, pan(kick, 0), t, 0.42 if pos in (0, 2) else 0.30)
            put(beat, pan(sfx.hat(k), 0.25), t + BEAT / 2, 0.11)
            put(beat, pan(sfx.hat(k + 50), -0.2), t, 0.04)
            if t >= drop + 1.0 and pos in (1, 3):
                put(beat, pan(sfx.clap(k), 0.1), t, 0.19)
            if pos == 0:
                put(beat, pan(music.sfx_bass(c["root"], 0.9), 0), t, 0.34)
            elif pos == 2:
                put(beat, pan(music.sfx_bass(c["root"], 0.45), 0), t, 0.26)
            elif pos == 3:
                put(beat, pan(music.sfx_bass(c["root"] + 12, 0.2), 0), t + BEAT / 2, 0.15)
        if t >= hope + 0.05 and t < brand + 5.5:             # a kalimba plays the chord over and over, eight times a bar
            soft = 0.55 if t < drop else 1.0
            for j in range(2):
                tt = t + j * BEAT / 2
                step = int(round(tt / (BEAT / 2))) % 4
                m = c["pad"][[0, 1, 2, 1][step]] + 12
                put(beat, pan(sfx.pluck(midi(m), 0.5, 0.18), [-0.35, 0.35][step % 2]), tt, [0.17, 0.09, 0.12, 0.09][step] * soft)
        k += 1
        t += BEAT
    # the build into the beat: claps getting quicker and louder over the last second before it drops
    for i in range(8):
        put(beat, pan(sfx.clap(i), 0), drop - 1.0 + i * 0.125, 0.05 + 0.025 * i)
    # the payoff and the name each land with a crash and a long low note
    for t0, g in ((payoff, 0.20), (brand, 0.22)):
        put(beat, pan(_crash(), 0), t0, g)
        put(beat, pan(music.sfx_bass(48, 1.6), 0), t0, 0.34)
    for i in range(4):                                       # a short roll into the payoff
        put(beat, pan(sfx.clap(20 + i), 0), payoff - 0.5 + i * 0.125, 0.07 + 0.03 * i)

    bed = pad + beat
    bed = highpass(bed, 40)
    bed = lowpass(bed, 9500)
    bed = reverb(bed, reverb_ir(2.0, 4500, seed=3), 0.12)
    bed *= np.minimum(1, t_all / 0.4)[:, None]
    bed *= np.clip((duration + 0.15 - t_all) / 1.0, 0, 1)[:, None]
    # the music nearly stops at the buzz, so the buzz and the message are heard on their own, and comes back with the hope
    dip = np.clip((t_all - mk["turn"] + 0.02) / 0.08, 0, 1) * np.clip((hope + 0.2 - t_all) / 0.5, 0, 1)
    bed *= (1 - 0.8 * dip)[:, None]
    # and it dips for a moment on every big hit, so the hit stays clean (a sidechain, drawn from the cues)
    d2 = np.zeros(n_samples)
    tt = np.arange(int(0.45 * SR)) / SR
    shape = np.exp(-tt / 0.11)
    for h in [c["t"] for c in cues if c["kind"] in ("thump", "stamp", "mascot", "logo")]:
        a = int(h * SR)
        b = min(a + len(shape), n_samples)
        if b > a:
            d2[a:b] = np.maximum(d2[a:b], 0.38 * shape[: b - a])
    return bed * (1 - d2)[:, None]
