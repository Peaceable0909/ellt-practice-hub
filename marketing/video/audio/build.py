#!/usr/bin/env python3
"""Builds the sound of the promo video from out/cues.json (made by `node render.cjs --cues`) and the voice-over in audio/vo.

    python3 audio/build.py          ->  out/audio/mix-voice.wav      the voice, the music and the small sounds
                                        out/audio/mix-no-voice.wav   the music and small sounds only (to put your own voice on)

Needs Python 3 with numpy and scipy, and ffmpeg (to set the loudness). No network, nothing to download.
The music and every sound are made here from sine waves and noise, so there is nothing to license. The voice is audio/vo/*.wav (see tts.py).
"""
import argparse, json, os, subprocess, sys
import numpy as np
from scipy.io import wavfile
from scipy.signal import resample_poly

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from dsp import SR, db, to_db, highpass, lowpass, fade, put, reverb, reverb_ir, rms_db, follow  # noqa: E402
import sfx, music  # noqa: E402

TARGET_LUFS = -14.0   # what TikTok, Reels and Shorts play at; a little louder than a podcast, so it is clear on a phone speaker
TARGET_PEAK = -1.5    # the loudest point, in dB below full scale (leaves room for the phone's own processing)


def load_voice(vo_dir, line):
    """One line of the voice-over as a 48 kHz mono track, levelled so every line is as loud as the others."""
    rate, x = wavfile.read(os.path.join(vo_dir, line + ".wav"))
    x = x.astype(np.float64) / (32768.0 if x.dtype == np.int16 else 1.0)
    x = resample_poly(x, SR // rate, 1) if SR % rate == 0 else resample_poly(x, SR, rate)
    x = highpass(x, 80)
    # level: speech at the same loudness in every line (measured on the parts that are speech, not the gaps)
    gate = follow(x, 0.01, 0.05) > 0.02
    x *= db(-21.0 - rms_db(x[gate]))
    # a light squeeze so the quiet words are not lost on a phone speaker (a soft knee, 2.5 to 1 above -26 dB)
    env = follow(x, 0.004, 0.08)
    over = np.maximum(to_db(env) + 26.0, 0.0)
    x *= db(-over * (1 - 1 / 2.5))
    return fade(x, 0.004, 0.012)


def place_voice(cues, manifest, vo_dir, n):
    bus = np.zeros(n)
    spans = []
    for c in cues:
        if c["kind"] != "vo":
            continue
        x = load_voice(vo_dir, c["line"])
        t = c["t"]
        if c.get("sync"):   # put this word of the line exactly on the cue
            words = [w for w in manifest[c["line"]]["words"] if w["w"].startswith(c["sync"])]
            t -= words[0]["start"] if words else 0.0
        a = int(round(t * SR))
        b = min(a + len(x), n)
        bus[a:b] += x[: b - a]
        spans.append((c["line"], round(t, 3), round(t + len(x) / SR, 3)))
    return bus, spans


def loudnorm(src, dst):
    """Set the loudness with ffmpeg's EBU R128 filter (two passes, so it is a plain volume change and nothing is squashed)."""
    base = f"loudnorm=I={TARGET_LUFS}:TP={TARGET_PEAK}:LRA=11"
    first = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", src, "-af", base + ":print_format=json", "-f", "null", "-"],
                           capture_output=True, text=True)
    j = json.loads(first.stderr[first.stderr.rindex("{"): first.stderr.rindex("}") + 1])
    af = (base + f":measured_I={j['input_i']}:measured_TP={j['input_tp']}:measured_LRA={j['input_lra']}"
          f":measured_thresh={j['input_thresh']}:offset={j['target_offset']}:linear=true")
    subprocess.run(["ffmpeg", "-y", "-hide_banner", "-loglevel", "error", "-i", src, "-af", af, "-ar", str(SR), "-c:a", "pcm_s16le", dst], check=True)
    return j


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cues", default=os.path.join(HERE, "..", "out", "cues.json"))
    ap.add_argument("--out", default=os.path.join(HERE, "..", "out", "audio"))
    ap.add_argument("--voice-gap", type=float, default=13.0, help="how many dB quieter the music is than the voice while it speaks")
    ap.add_argument("--duck", type=float, default=7.0, help="how many dB the music drops while the voice speaks (it comes back up in the gaps)")
    ap.add_argument("--stems", action="store_true", help="also write the voice, music and small sounds as separate files (to check the balance)")
    args = ap.parse_args()

    info = json.load(open(args.cues))
    cues, duration = info["cues"], info["duration"]
    n = int(round((duration + 1.0) * SR))     # one second of spare room at the end, cut off again below
    keep = int(round(duration * SR))
    os.makedirs(args.out, exist_ok=True)

    manifest = json.load(open(os.path.join(HERE, "vo", "manifest.json")))
    voice, spans = place_voice(cues, manifest, os.path.join(HERE, "vo"), n)
    small = sfx.render_sfx(cues, n)
    bed = music.render_music(cues, n, duration)

    # The voice-over: a touch of room so it sits with the music, and it ducks the music while it speaks
    voice2 = reverb(np.stack([voice, voice], axis=1), reverb_ir(0.9, 6000, seed=11), 0.05)
    talking = follow(voice, 0.02, 0.35)
    talking = np.clip(talking / (np.percentile(talking[talking > 0.01], 90) + 1e-9), 0, 1)
    bed_ducked = bed * db(-args.duck * talking)[:, None]
    small = reverb(small, reverb_ir(1.4, 5500, seed=5), 0.16)

    # Balance: the music sits `voice-gap` dB under the voice while it speaks; the small sounds peak 11 dB under the voice's peaks
    mask = talking > 0.5
    music_gain = db(rms_db(voice[mask]) - args.voice_gap - rms_db(bed_ducked[mask]))
    small_gain = db(to_db(np.abs(voice).max()) - 11.0) / max(np.abs(small).max(), 1e-9)
    # With no voice the music is what is being heard, so it comes up 7 dB and is not ducked
    mix_voice = voice2 + bed_ducked * music_gain + small * small_gain
    mix_plain = bed * music_gain * db(7.0) + small * small_gain

    if args.stems:
        os.makedirs(os.path.join(args.out, "stems"), exist_ok=True)
        for name, track in (("voice", voice2), ("music", bed_ducked * music_gain), ("sounds", small * small_gain)):
            wavfile.write(os.path.join(args.out, "stems", name + ".wav"), SR, track[:keep].astype(np.float32))
    report = []
    for name, mix in (("mix-voice", mix_voice), ("mix-no-voice", mix_plain)):
        mix = fade(mix[:keep], 0.0, 0.05)
        raw = os.path.join(args.out, name + ".raw.wav")
        wavfile.write(raw, SR, mix.astype(np.float32))
        j = loudnorm(raw, os.path.join(args.out, name + ".wav"))
        os.remove(raw)
        report.append(f"{name}: loudness in {j['input_i']} LUFS, peak {j['input_tp']} dB  ->  set to {TARGET_LUFS} LUFS, peak {TARGET_PEAK} dB")
    print("voice lines placed:")
    for line, a, b in spans:
        print(f"  {line:8s} {a:6.2f} to {b:6.2f} s")
    print("\n".join(report))
    print("written to", os.path.abspath(args.out))


if __name__ == "__main__":
    main()
