"""The sound of the 'One dream' video: a bright start, a needle off the record at the shock, a heartbeat and a clock while the two of them
struggle, a bloom when she finds the site, a video-call chime, then a bright beat at 120 beats a minute that carries the solution and the
change, and a big payoff when the name lands on the last screen.

Everything is made from sine waves and noise (the same pieces as sfx.py, music.py, kinetic.py and story.py), so there is nothing to license.
It is built from the cues in out/cues-dream.json, which dream.html writes, so a sound cannot drift away from its picture.

The music is the story. It is bright and open while the two of them dream (C, F), goes minor and thin at the shock (A minor, D minor,
with a heartbeat that speeds up), stops for half a second, and blooms when she finds it (F). From the solution on it is C, G, A minor, F
at 120 beats a minute; the change lifts to F, G, A minor, C, and the last screen lands on the home chord (C) and rings out."""
import numpy as np
import sfx
import music
import kinetic
import story
from dsp import SR, TAU, t_axis, db, midi, lowpass, highpass, bandpass, fade, pan, put, env_exp, svf_band, reverb, reverb_ir
from sfx import _noise, _st, bell, pluck, thump, blip, sparkle

BEAT = 0.5   # 120 beats a minute

# The kinds of cue dream.html makes. `tests/dream-video.test.mjs` checks that every one of them is here.
HITS = {"thump", "title", "alert", "cut", "whoosh", "stamp", "mascot", "logo", "pain", "riser", "call"}
SMALL = {"tick", "tock", "marker", "qpop", "swish", "chip", "row", "level", "pop", "tap", "correct", "ping", "ding", "confetti", "wish", "note", "step"}
SILENT = {"vo", "end", "mark"}
KINDS = HITS | SMALL | SILENT
EXTRA_CHORDS = {"Dm": dict(pad=[57, 62, 65], root=38), "Asus": dict(pad=[57, 59, 64], root=45)}


# ── the hits ─────────────────────────────────────────────────────────────────

def s_title(i):
    """A line of the title lands: a soft low thud and a warm bell. The three lines climb (C, E, G)."""
    out = np.zeros((int(1.6 * SR), 2))
    put(out, _st(thump(62 + 6 * i, 0.6, 0.12, 1.8), 0, 0.8), 0.0)
    put(out, _st(bell(midi([72, 76, 79][i]), 1.3, 0.5, 0.7), 0, 0.22), 0.01)
    put(out, _st(sparkle(0.4, 90 + i, 8), 0, 0.07), 0.02)
    return out


def s_alert():
    """The needle comes off the record: a band of noise and a tone both fall fast, a low thud lands, and two low notes a tritone apart hang
    in the air (the uneasy sting that says: something is in the way)."""
    out = np.zeros((int(1.4 * SR), 2))
    n = int(0.42 * SR)
    p = np.arange(n) / n
    cols = []
    for ch in range(2):
        y = svf_band(_noise(n, 611 + ch), 3600 * (300 / 3600) ** (p ** 0.8), 2.2)
        cols.append(y / (np.abs(y).max() + 1e-9))
    y = np.stack(cols, axis=1) * (np.minimum(1, p / 0.02) * np.exp(-p * 2.2))[:, None]
    put(out, fade(y, 0.002, 0.02), 0.0, 0.5)
    t = t_axis(0.42)
    tone = np.sin(TAU * np.cumsum(880 * (110 / 880) ** (t / 0.42)) / SR) * np.exp(-t / 0.2)
    put(out, _st(tone, 0, 0.28), 0.0)
    put(out, _st(thump(52, 0.9, 0.2, 2.0), 0, 0.95), 0.0)
    tt = t_axis(1.0)
    for f in (midi(45), midi(51)):
        put(out, _st(np.sin(TAU * f * tt) * env_exp(tt, 0.45, 0.01), 0, 0.16), 0.02)
    return out


def s_cut():
    """A flash cut: a short burst of air and a soft low tap."""
    out = np.zeros((int(0.4 * SR), 2))
    t = t_axis(0.12)
    air = bandpass(_noise(len(t), 811), 1500, 7000) * np.exp(-t / 0.03) * np.minimum(1, t / 0.002)
    put(out, _st(air / (np.abs(air).max() + 1e-9), 0, 0.30), 0.0)
    put(out, _st(thump(78, 0.22, 0.07), 0, 0.5), 0.0)
    return out


def s_pain(i):
    """A word of the list lands on the screen: a wooden knock and a dull bell, each a step higher in a minor scale (G, A, B flat, C, D,
    E flat), so the six of them sound like a worry that grows."""
    out = np.zeros((int(0.8 * SR), 2))
    f = [196.0, 220.0, 233.1, 261.6, 293.7, 311.1][i % 6]
    t = t_axis(0.3)
    body = np.sin(TAU * np.cumsum(f * (1 + 1.1 * np.exp(-t / 0.022))) / SR) * env_exp(t, 0.09, 0.001)
    knock = bandpass(_noise(len(t), 140 + i), 600, 2600) * np.exp(-t / 0.004)
    knock /= np.abs(knock).max() + 1e-9
    put(out, _st(body + 0.35 * knock, [-0.3, 0.3, -0.2, 0.2, -0.1, 0.1][i % 6], 0.85), 0.0)
    put(out, _st(thump(66, 0.3, 0.07), 0, 0.4), 0.0)
    put(out, _st(bell(f * 2, 0.6, 0.18, 0.3), 0, 0.07), 0.005)
    return out


def s_call():
    """The video call connects: two soft notes going up, like a doorbell, and a little glitter."""
    out = np.zeros((int(1.5 * SR), 2))
    put(out, _st(bell(midi(79), 0.9, 0.3, 0.7), -0.15, 0.40), 0.0)
    put(out, _st(bell(midi(84), 1.2, 0.4, 0.7), 0.15, 0.46), 0.13)
    put(out, _st(sparkle(0.5, 61, 8), 0, 0.08), 0.14)
    return out


# ── the small sounds ─────────────────────────────────────────────────────────

def s_wish(i):
    """A dream lights up: a high bell and a little glitter."""
    out = np.zeros((int(1.4 * SR), 2))
    put(out, _st(bell(midi([88, 91][i]), 1.2, 0.5, 0.8), [-0.3, 0.3][i], 0.34), 0.0)
    put(out, _st(sparkle(0.6, 40 + i, 10), 0, 0.10), 0.02)
    return out


def s_note(i):
    """A step up a scale (C major pentatonic from C5): a plucked note with a soft bell above it. Ten notes, so chips, ticks and steps all climb."""
    m = 72 + [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i % 10]
    out = np.zeros((int(1.0 * SR), 2))
    put(out, _st(pluck(midi(m), 0.6, 0.22), [-0.3, -0.1, 0.1, 0.3, 0.0][i % 5], 0.5), 0.0)
    put(out, _st(bell(midi(m + 12), 0.7, 0.2, 0.6), 0, 0.10), 0.0)
    return out


def s_step(i):
    """A step of the stairs rises into place: a soft thud and the next note up (C, D, E, G, A)."""
    out = np.zeros((int(1.0 * SR), 2))
    put(out, _st(thump(92 - 6 * i, 0.3, 0.08), 0, 0.5), 0.0)
    put(out, _st(pluck(midi(72 + [0, 2, 4, 7, 9][i % 5]), 0.7, 0.24), [-0.3, -0.1, 0.1, 0.2, 0.3][i % 5], 0.5), 0.02)
    put(out, _st(bell(midi(84 + [0, 2, 4, 7, 9][i % 5]), 0.8, 0.22, 0.6), 0, 0.09), 0.02)
    return out


LEAD = {"whoosh": 0.10}


def render_sfx(cues, n_samples):
    """(hits, small sounds): the hits are balanced against the voice separately from the little interface sounds."""
    hits = np.zeros((n_samples, 2))
    ui = np.zeros((n_samples, 2))
    for c in cues:
        kind, t, g = c["kind"], c["t"], c.get("g", 1.0)
        if kind == "thump":
            put(hits, kinetic.s_slam("med"), t, 0.75 * g)
        elif kind == "title":
            put(hits, s_title(c["i"]), t, 0.8)
        elif kind == "alert":
            put(hits, s_alert(), t, 0.85)
        elif kind == "cut":
            put(hits, s_cut(), t, 0.6)
        elif kind == "whoosh":
            put(hits, story.s_whip(int(t)), t - LEAD["whoosh"])
        elif kind == "stamp":
            put(hits, story.s_stamp(), t, 0.8 * g)
        elif kind == "mascot":
            put(hits, sfx.s_mascot(), t, 0.7)
        elif kind == "logo":
            put(hits, sfx.s_logo(), t, 0.62)
        elif kind == "pain":
            put(hits, s_pain(c["i"]), t, 0.6)
        elif kind == "riser":
            put(hits, kinetic.s_riser(c["dur"]), t, 0.5)
        elif kind == "call":
            put(hits, s_call(), t, 0.7)
        elif kind in ("tick", "tock"):
            put(ui, story.s_clock(kind == "tock"), t)
        elif kind == "marker":
            put(ui, story.s_marker(), t)
        elif kind == "qpop":
            put(ui, story.s_qpop(c["i"]), t)
        elif kind == "swish":
            put(ui, sfx.s_swish(), t)
        elif kind == "chip":
            put(ui, kinetic.s_chip(c["i"]), t)
        elif kind == "row":
            put(ui, sfx.s_row(c["i"]), t, 0.9)
        elif kind == "level":
            put(ui, story.s_level(c["n"]), t)
        elif kind == "pop":
            put(ui, sfx.s_pop(), t)
        elif kind == "tap":
            put(ui, sfx.s_tap(), t)
        elif kind == "correct":
            put(ui, sfx.s_correct(), t)
        elif kind == "ping":
            put(ui, story.s_ping(), t)
        elif kind == "ding":
            put(ui, story.s_done(), t)
        elif kind == "confetti":
            put(ui, story.s_confetti(), t)
        elif kind == "wish":
            put(ui, s_wish(c["i"]), t)
        elif kind == "note":
            put(ui, s_note(c["i"]), t)
        elif kind == "step":
            put(ui, s_step(c["i"]), t)
    return hits, ui


# ── the music ────────────────────────────────────────────────────────────────

def chord_plan(mk, end):
    """[(start, end, chord)]: C and F while they dream; A minor and D minor for the dread; F for the bloom; F, C, G and C while they call;
    C G Am F for the solution; F G Am then C for the change; C, F, G to the payoff; C, then the home chord."""
    marks = [(0.0, "C"), (1.8, "F"),
             (mk["dread"], "Am"), (mk["s2"], "Dm"), (mk["s2"] + 2.0, "Am"), (mk["s2"] + 4.0, "Dm"), (mk["s2"] + 6.0, "Asus"),
             (mk["turn"], "F"), (mk["hope"] + 1.6, "C"), (mk["hope"] + 3.3, "G"), (mk["hope"] + 4.12, "C")]
    k, t = 0, mk["drop"]
    while t < mk["lift"] - 0.2:
        marks.append((t, ["C", "G", "Am", "F"][k % 4]))
        k, t = k + 1, t + 2.0
    marks += [(mk["lift"], "F"), (mk["lift"] + 2.0, "G"), (mk["lift"] + 4.0, "Am"),
              (mk["goal"], "C"), (mk["goal"] + 1.5, "G"),
              (mk["last"], "C"), (mk["last"] + 2.0, "F"), (mk["last"] + 3.8, "G"),
              (mk["payoff"], "C"), (mk["brand"], "Cend")]
    marks = sorted({round(a, 3): b for a, b in marks}.items())
    marks = [m for m in marks if m[0] < end]
    return [(t0, (marks[i + 1][0] if i + 1 < len(marks) else end), name) for i, (t0, name) in enumerate(marks)]


def _crash(dur=1.6):
    t = t_axis(dur)
    x = highpass(_noise(len(t), 77), 3500) * np.exp(-t / 0.45) * np.minimum(1, t / 0.004)
    return x / (np.abs(x).max() + 1e-9)


def _heart():
    """One heartbeat: a low lub and a lower, softer dub."""
    out = np.zeros((int(0.5 * SR), 2))
    put(out, _st(thump(58, 0.22, 0.07, 1.6), 0, 0.8), 0.0)
    put(out, _st(thump(50, 0.22, 0.08, 1.4), 0, 0.55), 0.17)
    return out


MARKS = ("open", "dread", "s2", "split", "turn", "hope", "drop", "lift", "goal", "last", "payoff", "brand")


def render_music(cues, n_samples, duration):
    mk = {c["name"]: c["t"] for c in cues if c["kind"] == "mark"}
    missing = [k for k in MARKS if k not in mk]
    if missing:
        raise SystemExit("dream.html wrote no music mark called: " + ", ".join(missing))
    music.CHORDS.update(EXTRA_CHORDS)
    plan = chord_plan(mk, duration)
    chord_at = lambda t: next((music.CHORDS[nm] for s, e, nm in plan if s <= t + 1e-6 < e), music.CHORDS["Cend"])
    pad = music.render_pad(plan, n_samples, 0.0)
    t_all = np.arange(n_samples) / SR
    dread, s2, split, turn, hope, drop, lift, goal, last, payoff, brand = (mk[k] for k in ("dread", "s2", "split", "turn", "hope", "drop", "lift", "goal", "last", "payoff", "brand"))
    hush = turn - 0.60                                       # the half second of nothing before she finds it
    riser = last - 1.0                                       # the beat drops out for the riser into the last screen
    stop = brand + 1.3                                       # the drums stop here; the last chord rings on
    # the pad is thin and low while it is tense, and opens up as soon as she finds it
    tense = np.clip((t_all - dread) / 0.3, 0, 1) * (1 - np.clip((t_all - turn) / 1.2, 0, 1))
    pad *= (1 - 0.45 * tense)[:, None]

    beat = np.zeros((n_samples, 2))
    kick = sfx.kick()

    def kalimba(t, c, j, soft):
        """A kalimba plays the chord over and over, two notes a beat."""
        for h in range(2):
            tt, step = t + h * BEAT / 2, (2 * j + h) % 4
            put(beat, pan(sfx.pluck(midi(c["pad"][[0, 1, 2, 1][step]] + 12), 0.5, 0.18), [-0.35, 0.35][step % 2]), tt, [0.17, 0.09, 0.12, 0.09][step] * soft)

    # the open: a light kalimba plays the chord, one note a beat, while they dream
    j, t = 0, 0.0
    while t < dread - 0.2:
        c = chord_at(t)
        put(beat, pan(sfx.pluck(midi(c["pad"][[0, 1, 2, 1][j % 4]] + 12), 0.5, 0.18), [-0.35, 0.35][j % 2]), t, [0.10, 0.06, 0.08, 0.06][j % 4])
        j, t = j + 1, t + BEAT
    # the dread: a heartbeat that gets faster and louder as the room gets hotter
    t = dread + 0.3
    while t < hush:
        put(beat, _heart(), t, 0.10 if t < split else (0.17 if t < s2 + 6.0 else 0.22))
        t += 1.0 if t < split else (BEAT * 4 / 3 if t < s2 + 6.0 else BEAT)
    # the bloom when she finds it: a glitter of notes climbing the chord
    for j, m in enumerate([65, 69, 72, 77, 81, 84]):
        put(beat, pan(sfx.pluck(midi(m), 0.8, 0.3), [-0.4, 0.4, -0.2, 0.2, -0.1, 0.1][j]), turn + 0.05 * j, 0.10)
    # the beat, in pieces, each one starting on a picture moment so the kick and the picture land together:
    #   (from, to, kind, clap from)
    for a, b, kind, claps in ((hope + 0.05, drop, "pulse", None), (drop, riser, "full", drop + 1.0), (riser, last, "riser", None),
                              (last, payoff - 0.30, "verse", last + 2.36), (payoff, stop, "full", payoff)):
        j, t = 0, a
        while t < b:
            pos = j % 4
            c = chord_at(t)
            if kind == "pulse":
                if pos in (0, 2):
                    put(beat, pan(kick, 0), t, 0.16)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.06)
            elif kind in ("full", "verse"):
                v = 1.0 if kind == "full" else 0.85
                put(beat, pan(kick, 0), t, (0.42 if pos in (0, 2) else 0.30) * v)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.11 * v)
                put(beat, pan(sfx.hat(j + 50), -0.2), t, 0.04 * v)
                if claps is not None and t >= claps and pos in (1, 3):
                    put(beat, pan(sfx.clap(j), 0.1), t, 0.19)
                if pos == 0:
                    put(beat, pan(music.sfx_bass(c["root"], 0.9), 0), t, 0.34 * v)
                elif pos == 2:
                    put(beat, pan(music.sfx_bass(c["root"], 0.45), 0), t, 0.26 * v)
                elif pos == 3:
                    put(beat, pan(music.sfx_bass(c["root"] + 12, 0.2), 0), t + BEAT / 2, 0.15 * v)
            kalimba(t, c, j, {"pulse": 0.55, "full": 1.0, "riser": 0.5, "verse": 0.7}[kind])
            j, t = j + 1, t + BEAT
    # the last chord keeps its kalimba until the end
    j, t = 0, stop
    while t < duration:
        kalimba(t, chord_at(t), j, 0.8)
        j, t = j + 1, t + BEAT
    # the build into the beat: claps getting quicker and louder over the last half second before it drops
    for i in range(4):
        put(beat, pan(sfx.clap(i), 0), drop - 0.5 + i * 0.125, 0.05 + 0.03 * i)
    # the build into the last screen: a roll of claps under the riser
    for i in range(8):
        put(beat, pan(sfx.clap(30 + i), 0), last - 1.0 + i * 0.125, 0.04 + 0.025 * i)
    # the goal, the payoff and the name each land with a crash (the last two with a long low note)
    put(beat, pan(_crash(), 0), goal, 0.08)
    for t0, g in ((payoff, 0.20), (brand, 0.20)):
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
    # the half second of nothing: the music all but stops just before she finds it, so the bloom lands on a clean floor
    dip = np.clip((t_all - hush) / 0.06, 0, 1) * np.clip((turn - t_all) / 0.04, 0, 1)
    bed *= (1 - 0.92 * dip)[:, None]
    # and it dips for a moment on every big hit, so the hit stays clean (a sidechain, drawn from the cues)
    d2 = np.zeros(n_samples)
    tt = np.arange(int(0.45 * SR)) / SR
    shape = np.exp(-tt / 0.11)
    for h in [c["t"] for c in cues if c["kind"] in ("thump", "stamp", "mascot", "logo", "title", "alert")]:
        a = int(h * SR)
        b = min(a + len(shape), n_samples)
        if b > a:
            d2[a:b] = np.maximum(d2[a:b], 0.38 * shape[: b - a])
    return bed * (1 - d2)[:, None]
