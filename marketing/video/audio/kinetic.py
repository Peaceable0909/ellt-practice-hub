"""The sound of the moving-text video: hits that land with every word, whooshes for the wipes, a riser into FREE, and a driving beat under it.

Everything is made from sine waves and noise (the same pieces as sfx.py and music.py), so there is nothing to license. It is built from the
cues in out/cues-kinetic.json, which kinetic.html writes, so a sound cannot drift away from its picture.

The beat keeps out of the way of the hits: a kick or a bass note that would land on top of a word's hit is left out, and the music dips
for a moment on every hit (like a sidechain compressor does), so the hits stay clean."""
import numpy as np
import sfx
import music
from dsp import SR, TAU, t_axis, db, midi, lowpass, highpass, bandpass, fade, pan, put, env_exp, svf_band, reverb, reverb_ir
from sfx import _noise, _st, bell, pluck, thump, blip, sparkle, whoosh

BEAT = 0.5   # 120 beats a minute
C5, D5, E5, G5, A5, B5, C6, E6, G6 = sfx.C5, sfx.D5, sfx.E5, sfx.G5, sfx.A5, sfx.B5, sfx.C6, sfx.E6, sfx.G6
PENTA = [0, 2, 4, 7, 9]


# ── the hits ─────────────────────────────────────────────────────────────────

def s_slam(size):
    """A word lands: a low thud with a crack on top. The bigger the word, the lower the thud and the longer the tail."""
    k = {"small": 0, "med": 1, "big": 2, "huge": 3}[size]
    out = np.zeros((int([0.5, 0.8, 1.2, 2.2][k] * SR), 2))
    f, tau = [(98, 0.07), (70, 0.11), (58, 0.16), (46, 0.30)][k]
    put(out, _st(thump(f, 0.7, tau, 2.0 + 0.35 * k), 0, [0.62, 0.8, 0.95, 1.0][k]), 0.0)
    t = t_axis(0.3)
    crack = bandpass(_noise(len(t), 30 + k), 800, [3200, 4200, 5600, 7000][k]) * np.exp(-t / [0.016, 0.026, 0.04, 0.07][k])
    put(out, _st(crack / (np.abs(crack).max() + 1e-9), 0, [0.22, 0.32, 0.42, 0.5][k]), 0.0)
    # a short falling zap: this is the "glitch" you can see in the red and blue split
    z = t_axis(0.09)
    zap = np.sin(TAU * np.cumsum(2400 * (180 / 2400) ** (z / 0.09)) / SR) * env_exp(z, 0.03, 0.001)
    put(out, _st(zap, 0, [0.07, 0.09, 0.12, 0.14][k]), 0.0)
    if k >= 2:   # the big ones ring: a low chord note
        tt = t_axis(1.0)
        put(out, _st(np.sin(TAU * midi(36) * tt) * env_exp(tt, 0.35, 0.004), 0, 0.28), 0.0)
        put(out, _st(sparkle(0.5, 3 + k, 8), 0, 0.07), 0.01)
    if k == 3:   # the biggest one gets a crash and a long drop in pitch
        tc = t_axis(1.6)
        crash = highpass(_noise(len(tc), 77), 3500) * np.exp(-tc / 0.45) * np.minimum(1, tc / 0.004)
        put(out, _st(crash / (np.abs(crash).max() + 1e-9), 0, 0.26), 0.0)
        ts = t_axis(0.9)
        sub = np.sin(TAU * np.cumsum(120 * (34 / 120) ** (ts / 0.9)) / SR) * env_exp(ts, 0.4, 0.004)
        put(out, _st(sub, 0, 0.55), 0.0)
    return out


def s_stretch(i):
    """A row snaps in from the side: a quick upward zip and a plucked note that climbs the chord."""
    out = np.zeros((int(0.8 * SR), 2))
    put(out, _st(blip(300, 1700, 0.09, 0.05), [-0.5, 0.5, -0.5, 0.5][i], 0.28), 0.0)
    put(out, _st(pluck([C5, E5, G5, C6][i], 0.7, 0.24), [-0.3, -0.1, 0.1, 0.3][i], 0.5), 0.03)
    return out


def s_riser(dur):
    """Noise and a tone climbing for `dur` seconds, getting louder, and cut off at the end, right before the hit."""
    n = int(dur * SR)
    p = np.arange(n) / n
    cols = []
    for ch in range(2):
        y = svf_band(_noise(n, 500 + ch), 350 * (9500 / 350) ** (p ** 1.4), 1.1)
        cols.append(y / (np.abs(y).max() + 1e-9))
    y = np.stack(cols, axis=1)
    tone = np.sin(TAU * np.cumsum(220 * 7.5 ** p) / SR)
    env = p ** 2.2 * np.minimum(1, (1 - p) / 0.04)
    return (y * 0.55 + tone[:, None] * 0.22) * env[:, None]


def s_scene(n):
    out = np.zeros((int(1.0 * SR), 2))
    put(out, _st(thump(64, 0.45, 0.14), 0, 0.55), 0.0)
    note = {2: E5, 3: G5, 4: A5, 5: B5, 6: C6, 7: E6}[n]
    put(out, _st(bell(note, 0.8, 0.28, 0.7), 0, 0.24), 0.0)
    return out


def s_wipe(n):
    return whoosh(0.62, 260, 6500, 1.3, 0.6, seed=n + 1) * 0.6


def s_chip(i):
    return _st(pluck(midi(84 + PENTA[i % 5]), 0.5, 0.2), [-0.25, -0.1, 0.05, 0.2, 0.3][i % 5], 0.5)


LEAD = {"whoosh": 0.20}
IMPACT = {"slam", "stretch", "riser", "scene", "whoosh"}


def render_sfx(cues, n_samples):
    """(hits, small sounds): the hits are balanced against the voice separately from the little interface sounds."""
    hits = np.zeros((n_samples, 2))
    ui = np.zeros((n_samples, 2))
    keys = 0
    for c in cues:
        kind, t = c["kind"], c["t"]
        if kind == "slam":
            put(hits, s_slam(c.get("size", "med")), t)
        elif kind == "stretch":
            put(hits, s_stretch(c["i"]), t)
        elif kind == "riser":
            put(hits, s_riser(c["dur"]), t)
        elif kind == "scene":
            put(hits, s_scene(c["n"]), t, 0.8)
        elif kind == "whoosh":
            put(hits, s_wipe(c.get("n", 0)), t - LEAD["whoosh"])
        elif kind == "key":
            keys += 1
            put(ui, sfx.s_key(keys), t, 0.35)
        elif kind == "chip":
            put(ui, s_chip(c["i"]), t)
        elif kind in sfx.KINDS:
            snd, g = sfx.KINDS[kind](c)
            put(ui, snd, t - sfx.LEAD.get(kind, 0.0), g)
    return hits, ui


# ── the music ────────────────────────────────────────────────────────────────

def chord_plan(sc, free, end):
    """[(start, end, chord)]: two chords for the question, then two for each scene, and the home chord for the end card."""
    marks = [(0.0, "Am"), (2.0, "F"),
             (sc[2], "Am"), (free, "C"),
             (sc[3], "G"), (sc[3] + 2.0, "Am"),
             (sc[4], "F"), (sc[4] + 2.25, "C"),
             (sc[5], "Am"), (sc[5] + 2.0, "G"),
             (sc[6], "F"), (sc[6] + 1.75, "G"),
             (sc[7], "Cend")]
    return [(t, (marks[i + 1][0] if i + 1 < len(marks) else end), name) for i, (t, name) in enumerate(marks)]


def _clear(t, hits, before=0.05, after=0.13):
    """True when nothing else is hitting at time t (so the beat can play a kick or a bass note there)."""
    return not any(h - before <= t <= h + after for h in hits)


def render_music(cues, n_samples, duration):
    sc = {c["n"]: c["t"] for c in cues if c["kind"] == "scene"}
    rises = [c for c in cues if c["kind"] == "riser"]
    free = rises[0]["t"] + rises[0]["dur"]                   # the moment FREE lands
    hits = [c["t"] for c in cues if c["kind"] == "slam" and c.get("size") in ("med", "big", "huge")]
    plan = chord_plan(sc, free, duration)
    chord_at = lambda t: next((music.CHORDS[nm] for s, e, nm in plan if s <= t + 1e-6 < e), music.CHORDS["Cend"])
    pad = music.render_pad(plan, n_samples, 0.0)

    beat = np.zeros((n_samples, 2))
    kick, rng = sfx.kick(), np.random.default_rng(9)
    stop = sc[7] + 2.0                                       # the drums stop here; the last chord rings on
    k, t = 0, 0.0
    while t < duration:
        pos = (t / BEAT) % 4                                 # 0 to 3: the beat within a bar
        c = chord_at(t)
        if t >= 0.5 and t < stop:
            put(beat, pan(sfx.hat(k), 0.25), t + BEAT / 2, 0.07 if t < sc[2] else 0.10)
            put(beat, pan(sfx.hat(k + 50), -0.2), t, 0.035)
        if t >= sc[2] and t < stop:
            if _clear(t, hits):
                put(beat, pan(kick, 0), t, 0.40 if pos in (0, 2) else 0.30)
            if t >= sc[3] and pos in (1, 3):
                put(beat, pan(sfx.clap(k), 0.1), t, 0.17)
            if pos == 0 and _clear(t, hits, 0.05, 0.25):
                put(beat, pan(music.sfx_bass(c["root"], 0.9), 0), t, 0.32)
            elif pos == 2 and _clear(t, hits, 0.05, 0.2):
                put(beat, pan(music.sfx_bass(c["root"], 0.45), 0), t, 0.24)
            elif pos == 3:
                put(beat, pan(music.sfx_bass(c["root"] + 12, 0.2), 0), t + BEAT / 2, 0.14)
        if t >= sc[3] and t < sc[7] + 5.5:                   # a kalimba plays the chord over and over, eight times a bar
            for j in range(2):
                tt = t + j * BEAT / 2
                step = int(round(tt / (BEAT / 2))) % 4
                m = c["pad"][[0, 1, 2, 1][step]] + 12
                put(beat, pan(sfx.pluck(midi(m), 0.5, 0.18), [-0.35, 0.35][step % 2]), tt, [0.17, 0.09, 0.12, 0.09][step])
        k += 1
        t += BEAT
    # the build into the end card: claps and hats getting quicker and louder over the last second
    for i in range(8):
        put(beat, pan(sfx.clap(i), 0), sc[7] - 1.0 + i * 0.125, 0.05 + 0.025 * i)
    # the end card lands on the home chord with a long low note
    put(beat, pan(music.sfx_bass(48, 1.6), 0), sc[7], 0.34)

    bed = pad + beat
    bed = highpass(bed, 40)
    bed = lowpass(bed, 9500)
    bed = reverb(bed, reverb_ir(2.0, 4500, seed=3), 0.12)
    t = np.arange(n_samples) / SR
    bed *= np.minimum(1, t / 0.4)[:, None]
    bed *= np.clip((duration + 0.15 - t) / 1.0, 0, 1)[:, None]
    # the music dips for a moment on every hit, so the hit stays clean (a sidechain, drawn from the cues)
    dip = np.zeros(n_samples)
    tt = np.arange(int(0.45 * SR)) / SR
    shape = np.exp(-tt / 0.11)
    for h in [c["t"] for c in cues if c["kind"] == "slam"]:
        a = int(h * SR)
        b = min(a + len(shape), n_samples)
        if b > a:
            dip[a:b] = np.maximum(dip[a:b], 0.42 * shape[: b - a])
    return bed * (1 - dip)[:, None]
