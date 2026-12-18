"""The small sounds: whooshes, taps, chimes, the heartbeat. Every one is made from scratch (sine waves and noise), so there is nothing to license.

The idea of the sound is the idea of the picture: a heartbeat. The tall spike of each heartbeat line is a soft pip, and a spike is a lub-dub
underneath. The pips climb a scale from scene to scene (E, G, A, B) and arrive at C for the name at the end."""
import numpy as np
from dsp import (SR, TAU, t_axis, db, midi, lowpass, highpass, bandpass, fade, pan, put, env_exp, svf_band)

# The key is C major. These are the notes the pips and chimes use.
C5, D5, E5, G5, A5, B5, C6, E6, G6 = (midi(m) for m in (72, 74, 76, 79, 81, 83, 84, 88, 91))


def _noise(n, seed):
    return np.random.default_rng(seed).standard_normal(n)


def bell(f, dur=1.0, decay=0.4, bright=1.0):
    """A soft glass bell: a sine with a little of its higher notes that die away quicker."""
    t = t_axis(dur)
    mod = bright * 1.1 * np.exp(-t / (decay * 0.3)) * np.sin(TAU * f * 2.0 * t)
    x = np.sin(TAU * f * t + mod) + 0.22 * np.sin(TAU * f * 3.0 * t) * np.exp(-t / (decay * 0.4))
    return x * env_exp(t, decay, 0.003)


def pluck(f, dur=0.6, tau=0.22):
    """A kalimba: a short plucked note."""
    t = t_axis(dur)
    x = np.sin(TAU * f * t) + 0.42 * np.sin(TAU * 2 * f * t) * np.exp(-t / 0.10) + 0.18 * np.sin(TAU * 4.02 * f * t) * np.exp(-t / 0.04)
    return x * env_exp(t, tau, 0.002)


def thump(f=55, dur=0.5, tau=0.16, drop=1.5):
    """A soft low thud, like a heartbeat or a kick drum."""
    t = t_axis(dur)
    freq = f + f * (drop - 1) * np.exp(-t / 0.035)
    x = np.sin(TAU * np.cumsum(freq) / SR) * env_exp(t, tau, 0.002)
    # a short knock higher up, so it can be heard on a phone speaker, which cannot play the deepest notes
    knock = np.sin(TAU * np.cumsum(f * 3.2 * (1 + 0.6 * np.exp(-t / 0.02))) / SR) * env_exp(t, 0.04, 0.001) * 0.6
    return lowpass(x + knock, 900)


def kick(dur=0.4):
    t = t_axis(dur)
    freq = 46 + 100 * np.exp(-t / 0.032)
    x = np.sin(TAU * np.cumsum(freq) / SR) * env_exp(t, 0.13, 0.001)
    knock = np.sin(TAU * np.cumsum(190 * (1 + 0.8 * np.exp(-t / 0.015))) / SR) * env_exp(t, 0.03, 0.0005) * 0.6
    click = bandpass(_noise(len(t), 11), 1500, 5000) * np.exp(-t / 0.0015) * 0.5
    return lowpass(x + knock + click, 7000)


def hat(seed=0, dur=0.09, tau=0.016):
    t = t_axis(dur)
    return highpass(_noise(len(t), 100 + seed), 7000) * env_exp(t, tau, 0.0005)


def clap(seed=0, dur=0.3):
    t = t_axis(dur)
    x = bandpass(_noise(len(t), 200 + seed), 1100, 3800)
    env = sum(np.exp(-(t - d) / 0.006) * (t >= d) for d in (0.0, 0.009, 0.018)) + 0.5 * np.exp(-(t - 0.027) / 0.07) * (t >= 0.027)
    return x * env


def whoosh(dur=0.8, f0=260, f1=5200, q=1.4, peak=0.55, seed=0):
    """Air rushing past, rising in pitch: the heartbeat line moving up the screen."""
    n = int(dur * SR)
    p = np.arange(n) / n
    fc = f0 * (f1 / f0) ** (p ** 1.3)
    cols = []
    for ch in range(2):
        y = svf_band(_noise(n, seed * 2 + ch), fc, q)
        cols.append(y / (np.max(np.abs(y)) + 1e-9))
    y = np.stack(cols, axis=1)
    env = np.where(p < peak, np.sin(np.pi / 2 * p / peak) ** 2, np.cos(np.pi / 2 * (p - peak) / (1 - peak)) ** 2)
    y *= env[:, None] * np.stack([1.0 - 0.45 * p, 0.55 + 0.45 * p], axis=1)
    body = lowpass(_noise(n, seed + 99), 420) * env
    body /= np.max(np.abs(body)) + 1e-9
    return fade(y + 0.35 * body[:, None], 0.01, 0.02)


def blip(f0, f1, dur=0.12, tau=0.05):
    """A short glide from one pitch to another: a bubble, a mic, a pop."""
    t = t_axis(dur)
    f = f0 * (f1 / f0) ** (t / dur)
    return np.sin(TAU * np.cumsum(f) / SR) * env_exp(t, tau, 0.002)


def sparkle(dur=0.4, seed=0, n=12, lo=3200, hi=9000):
    """A few tiny high pings, like glitter."""
    rng = np.random.default_rng(seed)
    out = np.zeros(int(dur * SR))
    for k in range(n):
        t0 = rng.uniform(0, dur * 0.65)
        ping = np.sin(TAU * rng.uniform(lo, hi) * t_axis(0.09)) * env_exp(t_axis(0.09), 0.018, 0.001) * (1.0 - k / (n * 1.4))
        i = int(t0 * SR)
        m = min(len(ping), len(out) - i)
        out[i:i + m] += ping[:m]
    return out


def key(seed):
    """One key of a keyboard, very quiet."""
    rng = np.random.default_rng(seed)
    t = t_axis(0.03)
    f = rng.uniform(1800, 3800)
    x = bandpass(rng.standard_normal(len(t)), f * 0.7, f * 1.4) * np.exp(-t / 0.004)
    x = x / (np.max(np.abs(x)) + 1e-9) + 0.5 * np.sin(TAU * rng.uniform(150, 230) * t) * np.exp(-t / 0.008)
    return x * rng.uniform(0.6, 1.0)


def _st(x, p=0.0, gain=1.0):
    return pan(fade(x), p) * gain


# ── the named sounds, one per kind of cue ────────────────────────────────────

def s_beat(k):
    """A heartbeat: lub-dub, and the pip on the tall spike."""
    out = np.zeros((int(0.9 * SR), 2))
    put(out, _st(thump(58, 0.4, 0.13), 0, 0.9), 0.0)
    put(out, _st(thump(64, 0.3, 0.09), 0, 0.5), 0.24)
    notes = [E5, A5, C6, C6]
    t = t_axis(0.5)
    pip = (np.sin(TAU * notes[k] * t) + 0.12 * np.sin(TAU * 2 * notes[k] * t)) * env_exp(t, 0.085, 0.003)
    put(out, _st(pip, 0.0, 0.42), 0.04)
    if k == 3:   # the last one is the name: a little bell on top
        put(out, _st(bell(C6, 1.4, 0.5), 0, 0.3), 0.04)
    return out


def s_arrive(scene):
    out = np.zeros((int(1.0 * SR), 2))
    put(out, _st(thump(60, 0.45, 0.15), 0, 0.85), 0.0)
    note = {2: E5, 3: G5, 4: A5, 5: B5, 6: C6}[scene]
    put(out, _st(bell(note, 0.8, 0.28, 0.7), 0, 0.30), 0.0)
    return out


def s_wipe(n):
    return whoosh(0.78, 240, 5000, 1.3, 0.58, seed=n + 1) * 0.55


def s_swish():
    return whoosh(0.34, 900, 3600, 1.0, 0.45, seed=40) * 0.30


def s_row(i):
    return _st(pluck([C5, E5, G5, C6][i], 0.7, 0.26), [-0.3, -0.1, 0.1, 0.3][i], 0.5)


def s_stamp(big):
    out = np.zeros((int(1.4 * SR), 2))
    put(out, _st(thump(70, 0.5, 0.14, 1.8), 0, 0.9), 0.0)
    put(out, _st(bell(G6 if big else E6, 1.1, 0.35, 0.8), 0, 0.22), 0.012)
    put(out, _st(sparkle(0.45, 3, 10), 0, 0.12), 0.02)
    return out


def s_tap():
    t = t_axis(0.16)
    f = 150 + 110 * np.exp(-t / 0.03)
    x = np.sin(TAU * np.cumsum(f) / SR) * env_exp(t, 0.04, 0.001)
    x = x + 0.25 * lowpass(_noise(len(t), 5), 3000) * np.exp(-t / 0.002)
    return _st(x, 0.0, 0.7)


def s_correct():
    out = np.zeros((int(1.5 * SR), 2))
    put(out, _st(bell(G5, 0.9, 0.3), -0.1, 0.5), 0.0)
    put(out, _st(bell(C6, 1.3, 0.5), 0.1, 0.55), 0.1)
    put(out, _st(sparkle(0.35, 8, 8, 4000, 9500), 0, 0.10), 0.1)
    return out


def s_result():
    out = np.zeros((int(1.8 * SR), 2))
    put(out, _st(thump(64, 0.5, 0.14), 0, 0.7), 0.0)
    for i, f in enumerate((C5, E5, G5, C6, E6)):
        put(out, _st(bell(f, 0.9, 0.3), [-0.3, -0.15, 0, 0.15, 0.3][i], 0.35), 0.06 * i)
        put(out, _st(pluck(f, 0.4, 0.15), 0, 0.2), 0.06 * i)
    put(out, _st(sparkle(0.8, 21, 18), 0, 0.14), 0.18)
    return out


def s_pop():
    return _st(blip(520, 900, 0.07, 0.03), 0, 0.5)


def s_key(seed):
    return _st(key(seed), 0, 0.5)


def s_flag():
    return _st(blip(392, 294, 0.22, 0.09), 0, 0.5)


def s_feedback():
    out = np.zeros((int(1.0 * SR), 2))
    put(out, _st(bell(E5, 0.7, 0.22), 0, 0.4), 0.0)
    put(out, _st(bell(A5, 0.9, 0.3), 0, 0.4), 0.08)
    return out


def s_mic():
    out = np.zeros((int(0.5 * SR), 2))
    put(out, _st(blip(700, 1050, 0.08, 0.035), 0, 0.5), 0.0)
    put(out, _st(blip(900, 1400, 0.08, 0.035), 0, 0.5), 0.09)
    return out


def s_chip(i):
    f = [C6, E6, A5][i]
    return _st(pluck(f, 0.5, 0.2), [-0.2, 0.0, 0.2][i], 0.5)


def s_mascot():
    out = np.zeros((int(0.7 * SR), 2))
    put(out, _st(blip(380, 1250, 0.16, 0.07), 0, 0.7), 0.0)
    put(out, _st(thump(80, 0.3, 0.09), 0, 0.6), 0.0)
    put(out, _st(sparkle(0.3, 5, 6), 0, 0.12), 0.1)
    return out


def s_logo():
    """The name arrives: a warm chord, spread out like a strum, with a deep note under it."""
    out = np.zeros((int(3.2 * SR), 2))
    for i, f in enumerate((C5, E5, G5, C6)):
        put(out, _st(bell(f, 2.4, 0.9, 0.6), [-0.3, -0.1, 0.1, 0.3][i], 0.3), 0.045 * i)
    t = t_axis(2.4)
    sub = np.sin(TAU * midi(36) * t) * np.minimum(1, t / 0.08) * np.exp(-t / 0.9)
    put(out, _st(sub, 0, 0.5), 0.0)
    put(out, _st(sparkle(0.9, 17, 16), 0, 0.12), 0.1)
    return out


def s_ding():
    return _st(bell(A5, 0.9, 0.3), 0, 0.3)



# (loudness of each kind of sound, relative to the others)
KINDS = {
    "wipe": lambda c: (s_wipe(c.get("n", 0)), 1.0),
    "arrive": lambda c: (s_arrive(c["scene"]), 1.0),
    "beat": lambda c: (s_beat(c["k"]), 1.0),
    "row": lambda c: (s_row(c["i"]), 1.0),
    "stamp": lambda c: (s_stamp(c.get("scene") == 6), 1.0),
    "swish": lambda c: (s_swish(), 1.0),
    "tap": lambda c: (s_tap(), 1.0),
    "correct": lambda c: (s_correct(), 1.0),
    "result": lambda c: (s_result(), 1.0),
    "pop": lambda c: (s_pop(), 1.0),
    "flag": lambda c: (s_flag(), 1.0),
    "feedback": lambda c: (s_feedback(), 1.0),
    "mic": lambda c: (s_mic(), 1.0),
    "chip": lambda c: (s_chip(c["i"]), 1.0),
    "mascot": lambda c: (s_mascot(), 1.0),
    "logo": lambda c: (s_logo(), 1.0),
    "ding": lambda c: (s_ding(), 1.0),
}

# How far ahead of the cue a sound begins: a whoosh starts before the line starts moving, the rest start on the cue.
LEAD = {"wipe": 0.10}


def render_sfx(cues, n_samples):
    """All the small sounds, mixed into one stereo track."""
    buf = np.zeros((n_samples, 2))
    keys = 0
    for c in cues:
        kind = c["kind"]
        if kind == "key":
            keys += 1
            put(buf, s_key(keys), c["t"], 0.35)
        elif kind in KINDS:
            snd, g = KINDS[kind](c)
            put(buf, snd, c["t"] - LEAD.get(kind, 0.0), g)
    return buf
