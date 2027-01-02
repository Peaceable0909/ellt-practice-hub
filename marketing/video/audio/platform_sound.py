"""The sound of the 'One platform. Many tests.' video: a playful pile of names that fills the screen, a held breath at the question, a bloom when
the question mark turns into the logo, a bright beat at 120 beats a minute for the tour of the site, then an inhale into the middle and a big
payoff when the name lands, with the words of the last screen slamming on the beat.

Everything is made from sine waves and noise (the same pieces as sfx.py, music.py, kinetic.py and story.py), so there is nothing to license.
It is built from the cues in out/cues-platform.json, which platform.html writes, so a sound cannot drift away from its picture.

The music follows the story. The hook is bright and bouncy (C, G, F) and gets busier as the names pile up; the question goes minor and thin
(A minor, D minor) with a heartbeat that speeds up; a half second before the logo appears the music all but stops, so the bloom lands on a
clean floor. From the drop the beat carries the tour (C G Am F, then F G Am F); a riser and an inhale lead into the big C chord of the
reveal; the last screen rings out on the home chord."""
import numpy as np
import sfx
import music
import kinetic
import story
from dsp import SR, TAU, t_axis, db, midi, lowpass, highpass, bandpass, fade, pan, put, env_exp, svf_band, reverb, reverb_ir
from sfx import _noise, _st, bell, pluck, thump, blip, sparkle, whoosh

BEAT = 0.5   # 120 beats a minute
PENTA = [0, 2, 4, 7, 9]

# The kinds of cue platform.html makes. `tests/platform-video.test.mjs` checks that every one of them is here.
HITS = {"name", "scatter", "qpop", "squash", "morph", "logo", "whoosh", "thud", "card", "riser", "suck", "boom", "type", "tag"}
SMALL = {"pop", "word", "confetti", "swish", "chip", "tick", "tap", "correct", "ding"}
SILENT = {"vo", "end", "mark"}
KINDS = HITS | SMALL | SILENT
EXTRA_CHORDS = {"Dm": dict(pad=[57, 62, 65], root=38), "Asus": dict(pad=[57, 59, 64], root=45)}


# ── the hits ─────────────────────────────────────────────────────────────────

def s_name(i):
    """A test name lands like a sticker slapped on glass: a soft thud, a quick rising blip and a plucked note that climbs (E, G, A, C, D)."""
    out = np.zeros((int(1.3 * SR), 2))
    m = 72 + [4, 7, 9, 12, 14][i % 5]
    put(out, _st(thump(98 - 5 * i, 0.3, 0.07, 1.8), 0, 0.62), 0.0)
    put(out, _st(blip(420, 1700, 0.08, 0.035), [-0.4, 0.4, -0.3, 0.3, 0.0][i % 5], 0.20), 0.0)
    put(out, _st(pluck(midi(m), 0.8, 0.26), [-0.3, -0.1, 0.1, 0.2, 0.3][i % 5], 0.52), 0.02)
    put(out, _st(bell(midi(m + 12), 0.9, 0.24, 0.6), 0, 0.10), 0.02)
    return out


def s_scatter():
    """The pile of names blows away from the middle: a hard thud, a puff of air and a whoosh that falls away."""
    out = np.zeros((int(1.8 * SR), 2))
    put(out, kinetic.s_slam("big"), 0.0, 0.85)
    put(out, story.s_poof(), 0.0, 0.8)
    put(out, whoosh(0.7, 5200, 380, 1.2, 0.4, seed=21), 0.0, 0.5)
    return out


def s_question():
    """The question mark pops up: a rubbery rise, a soft thud, and two bells (E, then B) that leave the question hanging."""
    out = np.zeros((int(1.4 * SR), 2))
    put(out, _st(blip(240, 900, 0.22, 0.11), 0, 0.55), 0.0)
    put(out, _st(thump(70, 0.5, 0.12, 1.8), 0, 0.85), 0.04)
    put(out, _st(bell(midi(76), 1.1, 0.4, 0.7), -0.15, 0.22), 0.08)
    put(out, _st(bell(midi(83), 1.1, 0.4, 0.7), 0.15, 0.18), 0.17)
    return out


def s_squash():
    """The question mark is squeezed: a thin tone that sags and wobbles, and a little strained air. Quiet, because the music has stopped."""
    out = np.zeros((int(0.8 * SR), 2))
    t = t_axis(0.42)
    f = 520 * (150 / 520) ** (t / 0.42) * (1 + 0.05 * np.sin(TAU * 16 * t))
    tone = np.sin(TAU * np.cumsum(f) / SR) * np.minimum(1, t / 0.03) * np.minimum(1, (0.42 - t) / 0.05)
    air = bandpass(_noise(len(t), 91), 500, 2400) * (0.25 + 0.75 * t / 0.42) * np.minimum(1, t / 0.02) * np.minimum(1, (0.42 - t) / 0.04)
    put(out, _st(tone, 0, 0.30), 0.0)
    put(out, _st(air / (np.abs(air).max() + 1e-9), 0, 0.14), 0.0)
    return out


def s_morph():
    """The question mark bursts into the logo: a big thud, a fast rise and a shower of glitter."""
    out = np.zeros((int(1.6 * SR), 2))
    put(out, kinetic.s_slam("big"), 0.0, 0.8)
    put(out, _st(blip(500, 2600, 0.25, 0.12), 0, 0.22), 0.0)
    put(out, _st(sparkle(0.9, 31, 22, 2800, 9500), 0, 0.16), 0.02)
    return out


def s_card(i):
    """A skill card lands: a zip, a soft thud and a plucked note (E, G, A, C) with a bell above it."""
    out = np.zeros((int(1.2 * SR), 2))
    m = 72 + [4, 7, 9, 12][i % 4]
    put(out, _st(blip(300, 1700, 0.09, 0.05), [-0.5, 0.5, -0.5, 0.5][i % 4], 0.26), 0.0)
    put(out, _st(thump(92 - 4 * i, 0.3, 0.08), 0, 0.5), 0.0)
    put(out, _st(pluck(midi(m), 0.7, 0.24), [-0.3, -0.1, 0.1, 0.3][i % 4], 0.5), 0.02)
    put(out, _st(bell(midi(m + 12), 0.8, 0.22, 0.6), 0, 0.10), 0.02)
    return out


def s_suck():
    """Everything is pulled into the middle: air that falls in pitch and gets louder, then (after the cue) a hole of silence for the boom."""
    dur = 0.9
    n = int(dur * SR)
    p = np.arange(n) / n
    cols = []
    for ch in range(2):
        y = svf_band(_noise(n, 700 + ch), 6500 * (220 / 6500) ** (p ** 0.8), 1.3)
        cols.append(y / (np.abs(y).max() + 1e-9))
    env = (p ** 1.5) * np.minimum(1, (1 - p) / 0.05)
    tone = np.sin(TAU * np.cumsum(900 * (90 / 900) ** p) / SR) * (p ** 2) * np.minimum(1, (1 - p) / 0.05)
    return (np.stack(cols, axis=1) * env[:, None] * 0.6 + tone[:, None] * 0.25)


def s_boom():
    """The name arrives: the biggest thud there is, with the warm logo chord over it."""
    out = np.zeros((int(3.2 * SR), 2))
    put(out, kinetic.s_slam("huge"), 0.0, 0.95)
    put(out, sfx.s_logo(), 0.0, 0.55)
    return out


def s_type(i):
    """A line of YOUR ENGLISH. YOUR NEXT LEVEL. slams in: a thud as big as the line (LEVEL. is the biggest) and a bell (C, E, A, C)."""
    out = np.zeros((int(2.4 * SR), 2))
    put(out, kinetic.s_slam(["med", "big", "med", "huge"][i % 4]), 0.0, [0.8, 0.85, 0.8, 0.95][i % 4])
    put(out, _st(bell(midi([72, 76, 81, 84][i % 4]), 1.2, 0.45, 0.7), [-0.2, 0.2, -0.2, 0.2][i % 4], 0.28), 0.0)
    return out


def s_tag(i):
    """A word of the last screen (Prepare. Practise. Progress.) lands on the beat of the voice: a small slam and a bell that climbs (A, C, D)."""
    out = np.zeros((int(1.6 * SR), 2))
    put(out, kinetic.s_slam("small"), 0.0, 0.8)
    put(out, _st(bell(midi([81, 84, 86][i % 3]), 1.0, 0.4, 0.7), [-0.2, 0.0, 0.2][i % 3], 0.30), 0.0)
    put(out, _st(pluck(midi([69, 72, 74][i % 3]), 0.6, 0.2), 0, 0.24), 0.0)
    return out


# ── the small sounds ─────────────────────────────────────────────────────────

def s_pop(i):
    """A name pops up in the pile: a tiny bubble and a soft plucked note on a pentatonic scale, so the pile makes a glitter that climbs."""
    m = 72 + PENTA[i % 5] + 12 * ((i // 5) % 2)
    out = np.zeros((int(0.7 * SR), 2))
    put(out, _st(blip(520, 900, 0.06, 0.03), [-0.4, 0.4][i % 2], 0.18), 0.0)
    put(out, _st(pluck(midi(m + 12), 0.4, 0.14), [-0.4, 0.4, -0.2, 0.2, 0.0][i % 5], 0.26), 0.0)
    return out


def s_word(i):
    """A word of "Where do you start?" pops up: a little bloop, a step higher each time (the last one is a minor sixth up)."""
    out = np.zeros((int(0.8 * SR), 2))
    put(out, _st(blip(380 + 90 * i, 760 + 130 * i, 0.14, 0.07), [-0.4, 0.4, -0.3, 0.3][i % 4], 0.30), 0.0)
    put(out, _st(pluck(midi(76 + [0, 3, 5, 8][i % 4]), 0.5, 0.18), [-0.3, 0.3, -0.2, 0.2][i % 4], 0.28), 0.01)
    return out


def s_tick(i):
    """A test name pops in under the screen: a plucked note climbing a scale (C, D, E, G, A, C) and a bell above it."""
    m = 72 + [0, 2, 4, 7, 9, 12][i % 6]
    out = np.zeros((int(0.9 * SR), 2))
    put(out, _st(pluck(midi(m), 0.6, 0.2), [-0.35, -0.2, -0.05, 0.05, 0.2, 0.35][i % 6], 0.42), 0.0)
    put(out, _st(bell(midi(m + 12), 0.6, 0.18, 0.6), 0, 0.09), 0.0)
    return out


LEAD = {"whoosh": 0.10}


def render_sfx(cues, n_samples):
    """(hits, small sounds): the hits are balanced against the voice separately from the little interface sounds."""
    hits = np.zeros((n_samples, 2))
    ui = np.zeros((n_samples, 2))
    for c in cues:
        kind, t = c["kind"], c["t"]
        if kind == "name":
            put(hits, s_name(c["i"]), t, 0.8)
        elif kind == "scatter":
            put(hits, s_scatter(), t, 0.85)
        elif kind == "qpop":
            put(hits, s_question(), t, 0.8)
        elif kind == "squash":
            put(hits, s_squash(), t, 0.7)
        elif kind == "morph":
            put(hits, s_morph(), t, 0.85)
        elif kind == "logo":
            put(hits, sfx.s_logo(), t, 0.62)
        elif kind == "whoosh":
            put(hits, story.s_whip(int(t)), t - LEAD["whoosh"])
        elif kind == "thud":
            put(hits, kinetic.s_slam("med"), t, 0.75)
        elif kind == "card":
            put(hits, s_card(c["i"]), t, 0.8)
        elif kind == "riser":
            put(hits, kinetic.s_riser(c["dur"]), t, 0.5)
        elif kind == "suck":
            put(hits, s_suck(), t, 0.7)
        elif kind == "boom":
            put(hits, s_boom(), t, 0.9)
        elif kind == "type":
            put(hits, s_type(c["i"]), t, 0.85)
        elif kind == "tag":
            put(hits, s_tag(c["i"]), t, 0.8)
        elif kind == "pop":
            put(ui, s_pop(c["i"]), t)
        elif kind == "word":
            put(ui, s_word(c["i"]), t)
        elif kind == "confetti":
            put(ui, story.s_confetti(), t)
        elif kind == "swish":
            put(ui, sfx.s_swish(), t)
        elif kind == "chip":
            put(ui, kinetic.s_chip(c["i"]), t)
        elif kind == "tick":
            put(ui, s_tick(c["i"]), t)
        elif kind == "tap":
            put(ui, sfx.s_tap(), t)
        elif kind == "correct":
            put(ui, sfx.s_correct(), t)
        elif kind == "ding":
            put(ui, story.s_done(), t, 0.7)
    return hits, ui


# ── the music ────────────────────────────────────────────────────────────────

def chord_plan(mk, end):
    """[(start, end, chord)]: C, G, F for the hook; A minor and D minor for the question; F for the bloom; C G Am F for the tour of the site;
    then F G Am F and a G that leans into the boom; C and A minor for the words; F for the name; G, and home (C) for the address."""
    marks = [(0.0, "C"), (2.0, "G"), (4.0, "F"),
             (mk["question"], "Am"), (mk["question"] + 2.0, "Dm"), (mk["build"], "Asus"),
             (mk["turn"], "F")]
    k, t = 0, mk["drop"]
    while t < mk["tour"] - 0.2:
        marks.append((t, ["C", "G", "Am", "F"][k % 4]))
        k, t = k + 1, t + 2.0
    marks += [(mk["tour"], "F"), (mk["tour"] + 2.0, "G"), (mk["tour"] + 4.0, "Am"), (mk["tour"] + 6.0, "F"), (mk["rise"] - 0.2, "G"),
              (mk["boom"], "C"), (mk["boom"] + 2.0, "Am"),
              (mk["finish"], "F"), (mk["ring"] - 0.5, "G"), (mk["ring"], "Cend")]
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


MARKS = ("open", "fill", "rush", "question", "build", "turn", "drop", "tour", "rise", "boom", "words", "finish", "ring")


def render_music(cues, n_samples, duration):
    mk = {c["name"]: c["t"] for c in cues if c["kind"] == "mark"}
    missing = [k for k in MARKS if k not in mk]
    if missing:
        raise SystemExit("platform.html wrote no music mark called: " + ", ".join(missing))
    music.CHORDS.update(EXTRA_CHORDS)
    plan = chord_plan(mk, duration)
    chord_at = lambda t: next((music.CHORDS[nm] for s, e, nm in plan if s <= t + 1e-6 < e), music.CHORDS["Cend"])
    pad = music.render_pad(plan, n_samples, 0.0)
    t_all = np.arange(n_samples) / SR
    fill, rush, question, build, turn, drop, tour, rise, boom, words, finish, ring = (mk[k] for k in ("fill", "rush", "question", "build", "turn", "drop", "tour", "rise", "boom", "words", "finish", "ring"))
    hush = turn - 0.35                                       # the third of a second of nothing before the logo appears
    inhale = boom - 1.0                                      # everything is pulled in: the music all but stops until the boom
    stop = ring + 0.6                                        # the drums stop here; the last chord rings on
    # the pad is thin and low while the question is open, and opens up as soon as the logo appears
    tense = np.clip((t_all - question) / 0.3, 0, 1) * (1 - np.clip((t_all - turn) / 1.0, 0, 1))
    pad *= (1 - 0.5 * tense)[:, None]

    beat = np.zeros((n_samples, 2))
    kick = sfx.kick()

    def kalimba(t, c, j, soft):
        """A kalimba plays the chord over and over, two notes a beat."""
        for h in range(2):
            tt, step = t + h * BEAT / 2, (2 * j + h) % 4
            put(beat, pan(sfx.pluck(midi(c["pad"][[0, 1, 2, 1][step]] + 12), 0.5, 0.18), [-0.35, 0.35][step % 2]), tt, [0.17, 0.09, 0.12, 0.09][step] * soft)

    def piece(a, b, kind, claps=None):
        """The beat, from a to b, in one of several strengths. Every beat sits on the clock (a multiple of half a second), so pieces join up
        even when a picture moment (the logo coming back at 31.3 s, say) is not on a beat: the beat starts on the next one."""
        t = float(np.ceil(a / BEAT - 1e-6)) * BEAT
        while t < b - 1e-6:
            j = int(round(t / BEAT))
            pos = j % 4
            c = chord_at(t)
            if kind == "open":
                if pos in (0, 2):
                    put(beat, pan(kick, 0), t, 0.12)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.05)
            elif kind == "pulse":
                if pos in (0, 2):
                    put(beat, pan(kick, 0), t, 0.17)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.07)
                if pos == 0:
                    put(beat, pan(music.sfx_bass(c["root"], 0.9), 0), t, 0.18)
            elif kind == "rush":
                put(beat, pan(kick, 0), t, 0.30)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.09)
                put(beat, pan(sfx.hat(j + 50), -0.2), t, 0.04)
            elif kind in ("full", "tour", "verse"):
                v = {"full": 1.0, "tour": 1.0, "verse": 0.85}[kind]
                put(beat, pan(kick, 0), t, (0.42 if pos in (0, 2) else 0.30) * v)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.11 * v)
                put(beat, pan(sfx.hat(j + 50), -0.2), t, 0.04 * v)
                if kind == "tour":                           # a shaker on the sixteenths keeps the tour moving
                    put(beat, pan(sfx.hat(j + 80, 0.05, 0.010), 0.35), t + BEAT / 4, 0.035)
                    put(beat, pan(sfx.hat(j + 90, 0.05, 0.010), -0.35), t + 3 * BEAT / 4, 0.035)
                    if pos in (0, 2):                        # and a bright bell on the top of the chord
                        put(beat, pan(sfx.bell(midi(c["pad"][2] + 24), 0.7, 0.25, 0.5), 0.15), t, 0.045)
                if claps is not None and t >= claps and pos in (1, 3):
                    put(beat, pan(sfx.clap(j), 0.1), t, 0.19)
                if pos == 0:
                    put(beat, pan(music.sfx_bass(c["root"], 0.9), 0), t, 0.34 * v)
                elif pos == 2:
                    put(beat, pan(music.sfx_bass(c["root"], 0.45), 0), t, 0.26 * v)
                elif pos == 3:
                    put(beat, pan(music.sfx_bass(c["root"] + 12, 0.2), 0), t + BEAT / 2, 0.15 * v)
            elif kind == "riser":
                put(beat, pan(kick, 0), t, 0.22)
                put(beat, pan(sfx.hat(j), 0.25), t + BEAT / 2, 0.08)
            kalimba(t, c, j, {"open": 0.4, "pulse": 0.55, "rush": 0.5, "full": 1.0, "tour": 0.9, "riser": 0.5, "verse": 0.7}[kind])
            t += BEAT

    # the hook: the beat is light to start with, gets a pulse as the names begin to pile up, and is four to the floor for the last second
    piece(0.0, fill, "open")
    piece(fill, rush, "pulse")
    piece(rush, question, "rush")
    for i in range(8):                                       # a roll of claps, quicker and louder, into the scatter
        put(beat, pan(sfx.clap(60 + i), 0), question - 0.5 + i * 0.0625, 0.04 + 0.02 * i)
    put(beat, pan(_crash(), 0), question, 0.07)
    put(beat, pan(music.sfx_bass(45, 1.6), 0), question, 0.22)
    # the question: only a heartbeat, slow at first and then as fast as a beat of the music, so the worry grows
    t = question + 0.5
    while t < hush:
        put(beat, _heart(), t, 0.10 if t < build - 0.5 else 0.17)
        t += 1.0 if t < build - 0.5 else BEAT
    # the bloom when the logo appears: a glitter of notes climbing the chord, then a light pulse into the drop
    for j, m in enumerate([65, 69, 72, 77, 81, 84]):
        put(beat, pan(sfx.pluck(midi(m), 0.8, 0.3), [-0.4, 0.4, -0.2, 0.2, -0.1, 0.1][j]), turn + 0.05 * j, 0.10)
    piece(turn + 0.15, drop, "pulse")
    for i in range(4):                                       # the build into the beat: claps getting quicker and louder over the last half second
        put(beat, pan(sfx.clap(i), 0), drop - 0.5 + i * 0.125, 0.05 + 0.03 * i)
    # the drop, the tour, the last rush, the words and the name: each piece starts on a picture moment so the kick and the picture land together
    put(beat, pan(_crash(), 0), drop, 0.12)
    piece(drop, tour, "full", drop + 1.0)
    put(beat, pan(_crash(), 0), tour, 0.10)
    piece(tour, rise, "tour", tour)
    piece(rise, inhale, "riser")
    for i in range(8):                                       # a roll of claps under the riser
        put(beat, pan(sfx.clap(30 + i), 0), inhale - 0.5 + i * 0.0625, 0.04 + 0.025 * i)
    for t0, g, b in ((boom, 0.22, 0.34), (ring, 0.08, 0.16)):   # the boom and the address each land with a crash and a long low note (the address is
        put(beat, pan(_crash(), 0), t0, g)                      # softer: the last word of the voice, "Progress", is still being said)
        put(beat, pan(music.sfx_bass(48, 1.6), 0), t0, b)
    piece(boom, finish, "full", boom + 1.0)
    put(beat, pan(_crash(), 0), finish, 0.07)
    piece(finish, ring, "verse", finish + 1.7)
    piece(ring, stop, "full", ring)                          # two more beats, then the last chord rings out on its own

    bed = pad + beat
    bed = highpass(bed, 40)
    bed = lowpass(bed, 9500)
    bed = reverb(bed, reverb_ir(2.0, 4500, seed=3), 0.12)
    bed *= np.minimum(1, t_all / 0.4)[:, None]
    bed *= np.clip((duration + 0.15 - t_all) / 1.0, 0, 1)[:, None]
    # the third of a second of nothing: the music all but stops just before the logo appears, so the bloom lands on a clean floor
    dip = np.clip((t_all - hush) / 0.06, 0, 1) * np.clip((turn - t_all) / 0.04, 0, 1)
    bed *= (1 - 0.92 * dip)[:, None]
    # and again for the inhale: from the moment everything is pulled in until the boom there is almost nothing under the whoosh
    hole = np.clip((t_all - inhale) / 0.05, 0, 1) * np.clip((boom - t_all) / 0.04, 0, 1)
    bed *= (1 - 0.90 * hole)[:, None]
    # and it dips for a moment on every big hit, so the hit stays clean (a sidechain, drawn from the cues)
    d2 = np.zeros(n_samples)
    tt = np.arange(int(0.45 * SR)) / SR
    shape = np.exp(-tt / 0.11)
    for h in [c["t"] for c in cues if c["kind"] in ("name", "scatter", "qpop", "morph", "logo", "thud", "boom", "type")]:
        a = int(h * SR)
        b = min(a + len(shape), n_samples)
        if b > a:
            d2[a:b] = np.maximum(d2[a:b], 0.38 * shape[: b - a])
    return bed * (1 - d2)[:, None]
