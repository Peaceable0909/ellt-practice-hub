# The ELLTPulse promo video

A 29-second vertical video (1080 x 1920, the shape of WhatsApp Status, TikTok, Reels and Shorts) that tells people what ELLTPulse is, with a voice-over, music and sound effects. It is **not part of the website**: nothing in this folder is built, served or deployed with the app. It stays under 30 seconds because WhatsApp Status cuts longer videos.

It is made from the real app. The lesson and Daily 5 screens are pictures of the running app (`screens/`), and the colours, fonts and mascot are the app's own. Every frame is drawn by the browser from `video.html` and joined into an MP4 by ffmpeg, so the video can be made again in about a minute, with new words or a new web address, and always comes out the same. The sound is made the same way, by the scripts in `audio/`, from the moments `video.html` lists (see Sound below).

## What the video says

1. **Hook:** "Preparing for your IELTS / ELLT / DET" (the exam names roll over, one note for each).
2. **Four skills, free:** Listening, Reading, Writing, Speaking, with a **FREE** sticker. The voice says "Practise all four skills, for free."
3. **Short lessons**, with "a reason after every answer" (a real lesson: the rule, a question, the answer and its reason).
4. **The Daily 5**, no account needed, and the share buttons (including WhatsApp) on the result.
5. **AI feedback** on writing and speaking (the same example sentences the landing page uses).
6. **The way in:** the mascot, the name, a green **FREE** "English exam practice" line (the voice says "Free English exam practice."), the web address, "Add it to your home screen", and the small print.

Every claim above is on the site itself (`src/components/Landing.jsx`). Keep it that way: do not add scores, "number one", testimonials or student counts that the app cannot show. "Free" is true because the lessons, the Daily 5 and the AI feedback are free to use today; if that changes (a paywall, a paid plan), change the sticker, the pill and the voice line `skills` / `free` as well.

The last screen carries the line *Independent study tool. Not affiliated with Oxford, Cambridge, IELTS, Duolingo or any exam board.* Keep it, and do not use any exam board's or company's logo.

## The moving-text version (`kinetic.html`)

A second 28-second video, made from the same pieces but in a faster style: huge capital words that slam onto the screen on each word of the voice, colour panels that cut in on the beat, slanted wipes between scenes, motion blur on every fast move, and real laptop and phone screens that swing in and tilt in 3D. It is the style of the quick moving-text clips that run on TikTok, Reels and Shorts. Nothing is taken from anyone's video: the words, the colours, the mascot, the screens and the sound are the app's own and made here.

What it says, in order (all of it is on the site; the same rules as above apply):

1. "Preparing for **IELTS** / **ELLT** / **DET**?" (each name cut in on its own colour, on the voice).
2. Listening, Reading, Writing, Speaking snap in as full-width bars, then **FREE.** lands (the voice says "Practise all four skills, for free.").
3. "Short lessons. A reason after every answer." on a phone that tilts in and zooms to a real question and its reason.
4. "Try today's Daily 5." on a laptop, with the stickers "5 questions", "About 2 minutes" and "No account" (the Daily 5 page says exactly that), then "Share your score": the message people share, set out the way the site writes it (`shareText` in `src/lib/daily5Days.js`).
5. "AI feedback on your writing and speaking." (the same example sentences as the landing page).
6. "On your phone. Or your laptop." (a laptop and a phone side by side; no voice in this scene).
7. The mascot, **ELLTPulse**, "Free English exam practice", ELLTPulse.com, "Add it to your home screen" and the same small print on the last screen as the first video.

```
node marketing/video/render.cjs --page=kinetic.html --cues      # when every sound happens -> out/cues-kinetic.json
python3 marketing/video/audio/build_kinetic.py                   # the sound -> out/audio/mix-voice-kinetic.wav and mix-no-voice-kinetic.wav
node marketing/video/render.cjs --page=kinetic.html              # -> out/elltpulse-kinetic-9x16.mp4 (and -no-voice)
node marketing/video/render.cjs --page=kinetic.html --stills=1.0,5.3,9.0   # only these moments, as pictures in out/stills-kinetic/
```

- **Timing:** `T` at the bottom of `kinetic.html` lists when each scene starts. Every scene starts on the beat of the music (120 a minute), and inside a scene each word's moment is written as a number of seconds after the scene starts, taken from when the voice says that word (`audio/vo/manifest.json` has the word times). Move a scene by changing one number in `T`.
- **Motion blur:** the page lists the moments when things move fast (`moving(a, b)`), and `render.cjs` draws each frame ten times, a little apart in time, inside those moments and blends them, the way a camera blurs a fast move. `--blur=0` turns it off (a quick check renders in about a minute), `--blur=16` is smoother, `--jobs=N` draws N frames at once. Blending needs Python with numpy and Pillow (`blend-frames.py`).
- **Laptop pictures:** `screens/laptop-*.jpg` are pictures of the app at laptop size (the desktop layout), taken with a stand-in backend so no real data is shown. The recipe is at the top of `capture-laptop.cjs`; run it again when the desktop layout changes.
- **Sound:** `audio/kinetic.py` makes the hits (a low thud and a crack on every word, a zip on each bar, a riser into FREE, a whoosh on each wipe) and a beat that keeps out of the hits' way (a kick or bass note that would land on a hit is left out, and the music dips on every hit). `audio/build_kinetic.py` mixes it with the same voice lines as the first video. Like the first video, it is made from sine waves and noise, so there is nothing to license. `--stems` writes the voice, the music, the hits and the small sounds as separate files; `--hits` and `--voice-gap` change the balance.
- The scene "On your phone. Or your laptop." has no voice (only music and hits). To add a line there, add it to `audio/script.json`, make it with `audio/tts.py --only=<id>` and give it a `vo` cue in `kinetic.html`.

## Make the video

Needs Node, ffmpeg and Playwright's Chromium (all there in the cloud session) and, for the sound, Python 3 with numpy and scipy (`pip install numpy scipy`, in a virtual environment if the computer asks for one). Once, in this folder: `npm install` (it only fetches the two fonts).

```
node marketing/video/render.cjs --cues                 # works out when every sound happens -> out/cues.json (instant)
python3 marketing/video/audio/build.py                 # builds the sound -> out/audio/mix-voice.wav and mix-no-voice.wav
node marketing/video/render.cjs                        # draws the video and joins the sound on
```

That gives two files in `marketing/video/out/`: `elltpulse-promo-9x16.mp4` (voice, music and sounds) and `elltpulse-promo-9x16-no-voice.mp4` (music and sounds only, to lay your own voice over). If you skip the first two lines the video comes out silent.

```
node marketing/video/render.cjs --url=another.example.com   # a different web address on the last screen
node marketing/video/render.cjs --stills=2.2,10.4      # only these moments, as pictures in out/stills/ (quick to check)
```

Without `--url` the last screen shows `ELLTPulse.com`, the site's own domain (it opens the site, and `www.` sends people to it: see [docs/CLOUDFLARE.md](../../docs/CLOUDFLARE.md)). The same words are the default in `video.html` (`s6-url-text`), so change that line if the address ever changes. Only ever show an address that opens the site, or people who type it will land on nothing. (Until the domain was set up, this screen showed the Vercel address.)

`out/` is not kept in git: render it again whenever you need it.

## Change the words or the timing

- **Words and layout:** the top half of `video.html` is plain HTML and CSS, one `<section>` per scene.
- **Timing:** the script at the bottom. `T` lists when each scene starts (and `DURATION` how long the video is), `WIPE` lists when each scene change starts, each scene has its own `update(t)`, and `cam` lists where the camera is at which second. Everything is a function of the time `t`, so there is nothing to keep in sync. Scene times are written as a number of seconds after the scene starts, so a whole scene can be moved by changing one number in `T`. The beat is 120 per minute (one every half second); the scene starts and taps sit on the beat so the music lands with the picture.
- **The signature:** every scene change is a heartbeat line sweeping up the screen (`wipeEdge`), the same line that draws itself in the first scene and under the name at the end.
- **Safe area:** keep important words between 220 px and 1560 px from the top. The apps put their own buttons over the top and bottom of a vertical video.

## Take the app screens again

Do this when the app's look changes. It uses a stand-in backend, so no real account or student data is involved. The recipe is at the top of `capture.cjs`: build the app against a stand-in backend, serve it, then run `capture.cjs`. It rewrites `screens/` (and `meta.js`, which says where the buttons are so the video can show a finger tapping them).

`icons.js` comes from `make-icons.mjs` (the site's own icon set); you only need that to change the icons.

## Sound

The sound is made by the scripts in `audio/` and is timed to the picture: `video.html` lists every moment that has a sound (a scene change, a tap, a right answer, each key of the typing, the heartbeat under the name…) and the voice lines, and `node render.cjs --cues` writes that list to `out/cues.json`. `audio/build.py` reads it and makes the music, the sounds and the voice-over mix.

- **Voice-over:** the words are in `audio/script.json`; the finished lines are `audio/vo/*.wav` (kept in git, under 1 MB, so you do not need anything below to make the video). The voice is Kokoro-82M (Apache-2.0 licence, which allows commercial use), run on the computer, so nothing is sent anywhere. It is an American female voice (`af_heart`). To change a word or the voice, edit `script.json` and run `audio/tts.py` (the set-up is at the top of that file, about 400 MB of downloads, one time). Spell things the way they sound: `E L L T` for the letters, `eye-elts` for IELTS. The line for the name (`brand`) is placed so "Pulse" lands on the heartbeat spike of the last scene.
- **Music and sounds:** made from sine waves and noise by `music.py` and `sfx.py` (a pad, a soft beat, bass and a plucked melody at 120 beats a minute, with a clap build into the last screen). Nothing is downloaded or sampled, so there is **nothing to license** and no song to be taken down.
- **Mix:** the music drops 7 dB while the voice speaks, the voice is levelled and gently compressed so it is clear on a phone speaker, and the whole mix is set to -14 LUFS (the level TikTok, Reels and Shorts play at) with a peak no higher than -1.5 dB. `python3 audio/build.py --stems` also writes the voice, the music and the sounds as separate files to check the balance; `--duck` and `--voice-gap` change how far the music steps back.
- **Your own voice:** a real voice builds the most trust. Record the lines in `script.json` on a phone in a quiet room and lay them over `elltpulse-promo-9x16-no-voice.mp4` (CapCut or the phone's own editor), keeping to the timings in `out/cues.json` (the `vo` lines), or change the lines to fit your voice and make the video again.
- **Say the web address in the voice** only once the domain is real: add a line to `script.json`, make it with `tts.py --only=<id>`, and give it a `vo` cue in `video.html`.
- Most people watch with the sound off, so the words are all on screen too.
