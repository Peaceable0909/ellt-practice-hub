#!/usr/bin/env python3
"""Builds the sound of the moving-text video from out/cues-kinetic.json (made by `node render.cjs --page=kinetic.html --cues`)
and the voice-over in audio/vo (the same lines as the first promo video).

    python3 audio/build_kinetic.py   ->  out/audio/mix-voice-kinetic.wav      the voice, the music and the hits
                                         out/audio/mix-no-voice-kinetic.wav   the music and hits only (to put your own voice on)

Needs Python 3 with numpy and scipy, and ffmpeg (to set the loudness). No network, nothing to download.
"""
import argparse, json, os, sys
import numpy as np
from scipy.io import wavfile

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dsp import SR, db, to_db, fade, reverb, reverb_ir, rms_db, follow  # noqa: E402
import build, kinetic  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cues", default=os.path.join(HERE, "..", "out", "cues-kinetic.json"))
    ap.add_argument("--out", default=os.path.join(HERE, "..", "out", "audio"))
    ap.add_argument("--voice-gap", type=float, default=12.0, help="how many dB quieter the music is than the voice while it speaks")
    ap.add_argument("--duck", type=float, default=6.0, help="how many dB the music drops while the voice speaks")
    ap.add_argument("--hits", type=float, default=7.0, help="how many dB under the voice's loudest point the hits peak")
    ap.add_argument("--ui", type=float, default=12.0, help="how many dB under the voice's loudest point the small interface sounds peak")
    ap.add_argument("--stems", action="store_true", help="also write the voice, music, hits and small sounds as separate files (to check the balance)")
    args = ap.parse_args()

    info = json.load(open(args.cues))
    cues, duration = info["cues"], info["duration"]
    n = int(round((duration + 1.0) * SR))     # one second of spare room at the end, cut off again below
    keep = int(round(duration * SR))
    os.makedirs(args.out, exist_ok=True)

    manifest = json.load(open(os.path.join(HERE, "vo", "manifest.json")))
    voice, spans = build.place_voice(cues, manifest, os.path.join(HERE, "vo"), n)
    hits, ui = kinetic.render_sfx(cues, n)
    bed = kinetic.render_music(cues, n, duration)

    voice2 = reverb(np.stack([voice, voice], axis=1), reverb_ir(0.9, 6000, seed=11), 0.05)
    talking = follow(voice, 0.02, 0.35)
    talking = np.clip(talking / (np.percentile(talking[talking > 0.01], 90) + 1e-9), 0, 1)
    bed_ducked = bed * db(-args.duck * talking)[:, None]
    hits = reverb(hits, reverb_ir(1.2, 5000, seed=4), 0.10)
    ui = reverb(ui, reverb_ir(1.4, 5500, seed=5), 0.16)

    vpeak = to_db(np.abs(voice).max())
    mask = talking > 0.5
    music_gain = db(rms_db(voice[mask]) - args.voice_gap - rms_db(bed_ducked[mask]))
    hits_gain = db(vpeak - args.hits) / max(np.abs(hits).max(), 1e-9)
    ui_gain = db(vpeak - args.ui) / max(np.abs(ui).max(), 1e-9)
    mix_voice = voice2 + bed_ducked * music_gain + hits * hits_gain + ui * ui_gain
    mix_plain = bed * music_gain * db(6.0) + hits * hits_gain + ui * ui_gain

    if args.stems:
        os.makedirs(os.path.join(args.out, "stems-kinetic"), exist_ok=True)
        for name, track in (("voice", voice2), ("music", bed_ducked * music_gain), ("hits", hits * hits_gain), ("ui", ui * ui_gain)):
            wavfile.write(os.path.join(args.out, "stems-kinetic", name + ".wav"), SR, track[:keep].astype(np.float32))
    report = []
    for name, mix in (("mix-voice-kinetic", mix_voice), ("mix-no-voice-kinetic", mix_plain)):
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
