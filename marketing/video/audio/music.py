"""The music under the voice: a warm pad, a soft beat and a kalimba, at 120 beats a minute (one beat = half a second).

It is built from the same cues as the pictures. The chords change when a scene arrives, the beat comes in with the second scene, and
the end card lands on the home chord (C) and rings out. Everything is made from sine waves and noise, so there is nothing to license."""
import numpy as np
from scipy import signal
from dsp import SR, TAU, t_axis, db, midi, lowpass, highpass, put, pan, fade, env_exp, reverb, reverb_ir
import sfx

BEAT = 0.5

# Each chord: the notes of the pad (kept close together so the chords flow) and the deep note under them.
CHORDS = {
    "Am": dict(pad=[57, 60, 64], root=45),
    "C": dict(pad=[55, 60, 64], root=48),
    "G": dict(pad=[55, 59, 62], root=43),
    "F": dict(pad=[53, 57, 60], root=41),
    "Cend": dict(pad=[55, 60, 64, 67], root=48),
}


def chord_plan(arrive, end):
    """[(start, end, chord)]: one chord for the question, then two or three chords for each scene."""
    a2, a3, a4, a5, a6 = arrive
    marks = [(0.0, "Am"), (a2, "C"), (a3, "G"), (a3 + 2.0, "Am"), (a3 + 4.0, "F"), (a4, "C"), (a4 + 2.0, "G"), (a4 + 4.0, "F"),
             (a5, "Am"), (a5 + 2.0, "F"), (a5 + 4.0, "G"), (a6, "Cend")]
    return [(t, (marks[i + 1][0] if i + 1 < len(marks) else end), name) for i, (t, name) in enumerate(marks)]


def pad_voice(f, dur, cutoff=1500):
    """One note of the pad: three slightly detuned saw waves, softened."""
    t = t_axis(dur)
    x = sum(signal.sawtooth(TAU * f * 2 ** (c / 1200) * t + ph) for c, ph in ((-7, 0.0), (0, 1.7), (7, 3.1))) / 3.0
    return lowpass(x, cutoff, 2)


def render_pad(plan, n_samples, a2):
    buf = np.zeros((n_samples, 2))
    for t0, t1, name in plan:
        c = CHORDS[name]
        dur = (t1 - t0) + 0.5
        t = t_axis(dur)
        atk, rel = 0.35 if t0 == 0 else 0.12, 0.45
        env = np.minimum(1, t / atk) * np.minimum(1, np.maximum(0, (dur - t) / rel))
        x = np.zeros(len(t))
        for m in c["pad"]:
            x += pad_voice(midi(m), dur)
        x *= env * 0.075
        x += 0.5 * lowpass(np.sin(TAU * midi(c["pad"][0] - 12) * t), 300) * env * 0.05
        put(buf, pan(x, 0.0) + 0.0, t0 - 0.05)
    return buf


def render_beat(plan, cues, n_samples, a2, a3, a4, a5, a6, end):
    """Kick, hats, claps, a bass and a kalimba. They come in one at a time."""
    buf = np.zeros((n_samples, 2))
    kick, rng = sfx.kick(), np.random.default_rng(5)
    chord_at = lambda t: next((CHORDS[n] for s, e, n in plan if s <= t + 1e-6 < e), CHORDS["Cend"])
    stop = a6 + 3.0   # the drums stop here; the last chord rings on
    k = 0
    t = a2
    while t < end:
        bar_pos = (t / BEAT) % 4          # 0..3 within a bar of four beats
        c = chord_at(t)
        if t < stop:
            put(buf, pan(kick, 0), t, 0.42 if bar_pos in (0, 2) else 0.30)
            if t >= a3 and bar_pos in (1, 3):
                put(buf, pan(sfx.clap(k), 0.1), t, 0.20)
            put(buf, pan(sfx.hat(k), 0.25), t + BEAT / 2, 0.11)
            if bar_pos == 0:   # the deep note
                put(buf, pan(sfx_bass(c["root"], 0.9), 0), t, 0.34)
            elif bar_pos == 2:
                put(buf, pan(sfx_bass(c["root"], 0.45), 0), t, 0.26)
            elif bar_pos == 3:
                put(buf, pan(sfx_bass(c["root"] + 12, 0.2), 0), t + BEAT / 2, 0.16)
        if t >= a3 and t < a6 + 5.5:   # the kalimba plays the chord over and over, eight times a bar
            for j in range(2):
                tt = t + j * BEAT / 2
                step = (int(round(tt / (BEAT / 2)))) % 4
                m = c["pad"][[0, 1, 2, 1][step]] + 12
                put(buf, pan(sfx.pluck(midi(m), 0.5, 0.18), [-0.35, 0.35][step % 2]), tt, [0.20, 0.10, 0.14, 0.10][step])
        k += 1
        t += BEAT
    # a build into the end card: hats and claps getting quicker and louder over the last two beats
    for i in range(8):
        put(buf, pan(sfx.clap(i), 0), a6 - 1.0 + i * 0.125, 0.05 + 0.025 * i)
    return buf


def sfx_bass(root_midi, dur):
    t = t_axis(dur)
    f = midi(root_midi)
    x = np.sin(TAU * f * t) + 0.5 * np.sin(TAU * 2 * f * t) + 0.3 * np.sin(TAU * 3 * f * t)   # the upper notes are what a phone speaker plays
    x = np.tanh(1.6 * x) / 1.6 * env_exp(t, dur * 0.55, 0.006)
    return lowpass(x, 1100)


def render_music(cues, n_samples, duration):
    arrive = [c["t"] for c in cues if c["kind"] == "arrive"]
    a2, a3, a4, a5, a6 = arrive
    plan = chord_plan(arrive, duration)
    pad = render_pad(plan, n_samples, a2)
    beat = render_beat(plan, cues, n_samples, a2, a3, a4, a5, a6, duration)
    music = pad + beat
    music = highpass(music, 40)
    music = lowpass(music, 9500)
    music = reverb(music, reverb_ir(2.0, 4500, seed=3), 0.14)
    # the pad grows in at the start; everything fades away over the last second
    t = np.arange(n_samples) / SR
    music *= np.minimum(1, t / 0.4)[:, None]
    music *= np.clip((duration + 0.15 - t) / 1.0, 0, 1)[:, None]
    return music
