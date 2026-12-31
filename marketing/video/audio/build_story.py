#!/usr/bin/env python3
"""Builds the sound of the story ad from out/cues-story.json (made by `node render.cjs --page=story.html --cues`)
and the voice-over in audio/vo-story (made by tts.py from audio/script-story.json).

    python3 audio/build_story.py  ->  out/audio/mix-voice-story.wav      the voice, the music and the sounds
                                      out/audio/mix-no-voice-story.wav   the music and sounds only (to put your own voice on)

Needs Python 3 with numpy and scipy, and ffmpeg (to set the loudness). No network, nothing to download.
"""
import argparse, json, os, sys
import numpy as np
from scipy.io import wavfile
from scipy.ndimage import minimum_filter1d, uniform_filter1d

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dsp import SR, db, to_db, fade, reverb, reverb_ir, rms_db, follow  # noqa: E402
import build, story  # noqa: E402


def limit(x, ceiling_db, lookahead=0.003, release=0.09):
    """A small look-ahead peak limiter: only the rare peaks above the ceiling are turned down, a little, and the gain comes back slowly."""
    ceil = db(ceiling_db)
    a = np.abs(x).max(axis=1) if x.ndim == 2 else np.abs(x)
    need = np.minimum(1.0, ceil / np.maximum(a, 1e-9))
    w = int(lookahead * SR) * 2 + 1
    g = uniform_filter1d(minimum_filter1d(need, size=w), size=w)
    r, cur, out = np.exp(-1.0 / (release * SR)), 1.0, np.empty_like(g)
    for i in range(len(g)):
        cur = g[i] if g[i] < cur else g[i] + (cur - g[i]) * r
        out[i] = cur
    return x * (out[:, None] if x.ndim == 2 else out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cues", default=os.path.join(HERE, "..", "out", "cues-story.json"))
    ap.add_argument("--out", default=os.path.join(HERE, "..", "out", "audio"))
    ap.add_argument("--voice-gap", type=float, default=11.0, help="how many dB quieter the music is than the voice while it speaks (from the beat on)")
    ap.add_argument("--pre-gap", type=float, default=14.0, help="the same, before the beat drops (the tense first part)")
    ap.add_argument("--duck", type=float, default=6.0, help="how many dB the music drops while the voice speaks")
    ap.add_argument("--hits", type=float, default=8.0, help="how many dB under the voice's loudest point the hits peak")
    ap.add_argument("--ui", type=float, default=14.0, help="how many dB under the voice's loudest point the small interface sounds peak")
    ap.add_argument("--stems", action="store_true", help="also write the voice, music, hits and small sounds as separate files (to check the balance)")
    args = ap.parse_args()

    info = json.load(open(args.cues))
    cues, duration = info["cues"], info["duration"]
    n = int(round((duration + 1.0) * SR))     # one second of spare room at the end, cut off again below
    keep = int(round(duration * SR))
    os.makedirs(args.out, exist_ok=True)

    vo = os.path.join(HERE, "vo-story")
    manifest = json.load(open(os.path.join(vo, "manifest.json")))
    voice, spans = build.place_voice(cues, manifest, vo, n)
    voice = limit(voice, -8.0)               # one hard consonant should not decide how loud the whole video can be
    hits, ui = story.render_sfx(cues, n)
    bed = story.render_music(cues, n, duration)

    voice2 = reverb(np.stack([voice, voice], axis=1), reverb_ir(0.9, 6000, seed=11), 0.05)
    talking = follow(voice, 0.02, 0.35)
    talking = np.clip(talking / (np.percentile(talking[talking > 0.01], 90) + 1e-9), 0, 1)
    bed_ducked = bed * db(-args.duck * talking)[:, None]
    hits = reverb(hits, reverb_ir(1.2, 5000, seed=4), 0.10)
    ui = reverb(ui, reverb_ir(1.4, 5500, seed=5), 0.16)

    vpeak = to_db(np.abs(voice).max())
    mask = talking > 0.5
    t_all = np.arange(n) / SR
    drop = next(c["t"] for c in cues if c["kind"] == "mark" and c["name"] == "drop")
    pre, post = mask & (t_all < drop), mask & (t_all >= drop)
    g_pre = db(rms_db(voice[pre]) - args.pre_gap - rms_db(bed_ducked[pre]))
    g_post = db(rms_db(voice[post]) - args.voice_gap - rms_db(bed_ducked[post]))
    w = np.clip((t_all - (drop - 0.15)) / 0.3, 0, 1)        # the music lifts to its full level as the beat drops
    music_gain = ((1 - w) * g_pre + w * g_post)[:, None]
    hits_gain = db(vpeak - args.hits) / max(np.abs(hits).max(), 1e-9)
    ui_gain = db(vpeak - args.ui) / max(np.abs(ui).max(), 1e-9)
    mix_voice = voice2 + bed_ducked * music_gain + hits * hits_gain + ui * ui_gain
    mix_plain = bed * music_gain * db(6.0) + hits * hits_gain + ui * ui_gain
    mix_voice, mix_plain = limit(mix_voice, -9.0), limit(mix_plain, -9.0)

    if args.stems:
        os.makedirs(os.path.join(args.out, "stems-story"), exist_ok=True)
        for name, track in (("voice", voice2), ("music", bed_ducked * music_gain), ("hits", hits * hits_gain), ("ui", ui * ui_gain)):
            wavfile.write(os.path.join(args.out, "stems-story", name + ".wav"), SR, track[:keep].astype(np.float32))
    report = []
    for name, mix in (("mix-voice-story", mix_voice), ("mix-no-voice-story", mix_plain)):
        mix = fade(mix[:keep], 0.0, 0.05)
        raw = os.path.join(args.out, name + ".raw.wav")
        wavfile.write(raw, SR, mix.astype(np.float32))
        j = build.loudnorm(raw, os.path.join(args.out, name + ".wav"))
        os.remove(raw)
        report.append(f"{name}: loudness in {j['input_i']} LUFS, peak {j['input_tp']} dB  ->  set to {build.TARGET_LUFS} LUFS, peak {build.TARGET_PEAK} dB")
    print("voice lines placed:")
    for line, a, b in spans:
        print(f"  {line:8s} {a:6.2f} to {b:6.2f} s")
    print("\n".join(report))
    print("written to", os.path.abspath(args.out))


if __name__ == "__main__":
    main()
