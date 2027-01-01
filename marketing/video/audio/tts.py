#!/usr/bin/env python3
"""Makes the voice-over: one WAV file per line of script.json, in audio/vo/, plus vo/manifest.json
(how long each line is and when each word starts, so the video can be timed to the voice).

The voice is Kokoro-82M (Apache-2.0), run on this computer: nothing is sent anywhere.

One-time set-up (about 400 MB of downloads, only needed to change the words or the voice):
    python3 -m venv .venv && .venv/bin/pip install numpy scipy soundfile onnxruntime kokoro-onnx faster-whisper
    download these from https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/tree/main
        onnx/model.onnx           ->  <models>/model.onnx
        voices/<voice>.bin        ->  <models>/voices/<voice>.bin        (the voice named in script.json)
    download these from https://huggingface.co/Systran/faster-whisper-small.en/tree/main  (to find word times)
        config.json, model.bin, tokenizer.json, vocabulary.txt   ->  <models>/whisper-small.en/
Run:
    .venv/bin/python audio/tts.py --models=<models>
    .venv/bin/python audio/tts.py --models=<models> --script=audio/script-story.json --vo-dir=audio/vo-story     (the story ad's own lines)
    .venv/bin/python audio/tts.py --models=<models> --script=audio/script-dream.json --vo-dir=audio/vo-dream     (the 'One dream' video: three voices)

The finished files are kept in git (audio/vo), so rendering the video does not need any of this.
"""
import argparse, glob, json, os, sys
import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--models", required=True, help="folder with model.onnx, voices/ and (optionally) whisper-small.en/")
    ap.add_argument("--only", help="comma-separated line ids to make again")
    ap.add_argument("--no-align", action="store_true", help="skip finding word times")
    ap.add_argument("--script", default=os.path.join(HERE, "script.json"), help="the file with the words (default: script.json, the promo videos)")
    ap.add_argument("--vo-dir", default=os.path.join(HERE, "vo"), help="where the voice files go (default: vo)")
    args = ap.parse_args()

    script = json.load(open(args.script, encoding="utf-8"))
    from kokoro_onnx import Kokoro

    voices = {}
    for p in sorted(glob.glob(os.path.join(args.models, "voices", "*.bin"))):
        voices[os.path.basename(p)[:-4]] = np.fromfile(p, dtype=np.float32).reshape(-1, 1, 256)
    wanted = {script["voice"]} | {line["voice"] for line in script["lines"] if line.get("voice")}
    for name in sorted(wanted):
        if name not in voices:
            sys.exit(f"voice {name} not found in {args.models}/voices")
    npz = os.path.join(args.models, "voices.npz")
    np.savez(npz, **voices)
    kokoro = Kokoro(os.path.join(args.models, "model.onnx"), npz)

    only = set(args.only.split(",")) if args.only else None
    out_dir = args.vo_dir
    os.makedirs(out_dir, exist_ok=True)
    manifest_path = os.path.join(out_dir, "manifest.json")
    manifest = json.load(open(manifest_path)) if os.path.exists(manifest_path) else {}

    whisper = None
    whisper_dir = os.path.join(args.models, "whisper-small.en")
    if not args.no_align and os.path.isdir(whisper_dir):
        from faster_whisper import WhisperModel
        whisper = WhisperModel(whisper_dir, device="cpu", compute_type="int8", cpu_threads=4)

    for line in script["lines"]:
        if only and line["id"] not in only:
            continue
        speed = line.get("speed", script["speed"])
        voice = line.get("voice", script["voice"])            # a line can name its own voice (the 'One dream' video has three)
        audio, sr = kokoro.create(line["text"], voice=voice, speed=speed, lang=script["lang"])
        path = os.path.join(out_dir, line["id"] + ".wav")
        sf.write(path, audio, sr, subtype="PCM_16")
        entry = {"say": line["say"], "text": line["text"], "voice": voice, "speed": speed,
                 "seconds": round(len(audio) / sr, 3), "words": []}
        if whisper is not None:
            from math import gcd
            from scipy.signal import resample_poly
            g = gcd(sr, 16000)
            a16 = resample_poly(audio, 16000 // g, sr // g).astype(np.float32)
            segments, _ = whisper.transcribe(a16, language="en", word_timestamps=True, beam_size=5, condition_on_previous_text=False)
            for seg in segments:
                for w in seg.words or []:
                    entry["words"].append({"w": w.word.strip().strip(".,?!").lower(), "start": round(w.start, 3), "end": round(w.end, 3)})
        manifest[line["id"]] = entry
        words = " ".join(f"{w['w']}@{w['start']:.2f}" for w in entry["words"])
        print(f"{line['id']:8s} {entry['seconds']:5.2f}s  {words}")

    json.dump(manifest, open(manifest_path, "w", encoding="utf-8"), indent=2)
    print("written to", out_dir)


if __name__ == "__main__":
    main()
