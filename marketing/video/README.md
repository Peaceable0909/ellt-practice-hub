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

The last screen carries the small line *Independent study tool.* Keep it, and do not use any exam board's or company's logo.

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

## The story ad (`story.html`)

A 16-second vertical **story ad** for Facebook and Instagram Stories and Reels (1080 x 1920, 9:16). It tells a tiny story instead of listing features, on a **white** background with the brand's colours as stickers. The very first frame is already the hook, "Your English test is in 30 days." with a worried student and exam names circling their head, so it works with the sound off and in the first second of an autoplaying Story. The voice repeats every word that is on screen.

The story, in order (all of it is true of the app; the same rules as above apply):

1. **The problem (0 to 4 s):** "Your English test is in 30 days." The exam names (IELTS, PTE, TOEFL, DET, ELLT, plain text) circle the student's head, then drop onto it and turn into question marks. "Where do you even start?"
2. **The turn (4 to 6 s):** the phone buzzes, the exam names blow away and a friend's message arrives: "Try today's Daily 5. About 2 minutes." (the app sends no notifications, so the turn is a message from a friend, not from the app). "Start with five questions."
3. **Thirty days in a few seconds (6 to 9.5 s):** a calendar tears off from 30 to 1 while the buddy reaches levels 1 to 4 and gets its explorer hat, graduation cap and cape (the real level rewards, `GEARS` in `src/lib/avatar.js`). A real lesson question is tapped and its reason appears (the app's own pictures in `screens/`). "Short lessons. A reason after every answer."
4. **Test day (9.5 to 11.5 s):** the TEST DAY calendar gets its tick and the student celebrates. "Test day. You showed up." No result is shown or promised.
5. **The way in (11.5 to 16 s):** the mascot, **ELLTPulse**, "Free practice for any English test", the exam names as text chips, **Try today's Daily 5**, `elltpulse.com/play`, and the small print *Independent study tool.*

Same rules as the other videos: only what the site says (no scores, "number one", testimonials or counts of users), no emojis (the pictures are drawn shapes), no exam board's or company's logo, the small print inside the last scene. The ad text for Meta Ads Manager is in [story-ad-text.md](story-ad-text.md). `tests/story-ad.test.mjs` checks all of this, that the buddy's outfits match the app's level rewards, that every voice line and word time matches the recordings, and that the sound builder knows every cue the page writes.

```
node marketing/video/render.cjs --page=story.html --cues      # when every sound happens -> out/cues-story.json
python3 marketing/video/audio/build_story.py                  # the sound -> out/audio/mix-voice-story.wav and mix-no-voice-story.wav
node marketing/video/render.cjs --page=story.html --jobs=4    # -> out/elltpulse-story-9x16.mp4 (and -no-voice), about two minutes
node marketing/video/render.cjs --page=story.html --stills=0.8,14.5   # only these moments, as pictures in out/stills-story/ (0.8 s makes a good cover)
```

- **Words and layout:** the HTML at the top of `story.html` has one `<section>` per scene. The pictures are drawn in the page: the student (`makeStudent`, a face and body that change with the story), the tear-off calendar (`makeCal`), the buddy (`buddies.js`, made from the app's own buddy drawing by `make-buddies.mjs`; run `node marketing/video/make-buddies.mjs` from the project root if the buddy art changes), and the real lesson screens.
- **Timing:** `T` lists when each scene starts (`s2` 4.0, `s3` 6.0, `s4` 9.5, `s5` 11.5, all on the half-second beat of the music), `VO` lists when each voice line starts and `WORD` the moment a named word is said (from `audio/vo-story/manifest.json`), so the highlighter, the headline pops and the sounds land on the spoken words. Everything is a function of the time, so a render is always identical.
- **Voice:** the words are in `audio/script-story.json` and the finished lines in `audio/vo-story/` (kept in git). To change a line, edit the script and run `audio/tts.py --script=audio/script-story.json --vo-dir=audio/vo-story --only=<id>` (the same Kokoro voice and set-up as above), then change the numbers in `VO` and `WORD`.
- **Sound:** `audio/story.py` builds it from the cues in `out/cues-story.json`: a ticking clock and a low pad while the student worries, a buzz when the phone rings (the music almost stops for a moment), a hopeful chord and a soft pulse when the message arrives, the full 120-a-minute beat from the montage on (a page-flip tick for each page of the calendar, climbing in pitch), a stamp on TEST DAY and the home chord under the name. `audio/build_story.py` mixes it with the voice (music 14 dB under the voice before the beat and 11 dB under it after) and sets the loudness to -14 LUFS with a peak of -1.5 dB. `--stems` writes the parts separately. Made from sine waves and noise, so there is nothing to license.
- **Safe area:** Stories and Reels put their own buttons over the top and bottom of the screen (guides say about the top 14% and the bottom 20 to 35%), so every word and face sits between about 270 px and 1250 px from the top; only colour and the floor run beyond that. Meta's own media page says 9:16, at least 600 px wide and 3 to 60 seconds, and nothing about safe areas: check the "safe zone" outline in Ads Manager's preview before spending money.
- **Motion blur:** the page lists the fast moments with a number of pictures to blend for each (`moving(a, b, n)`): the sideways whips between scenes and the curtain that lifts the test day away use 28 to 40, so the streaks come out smooth.

## The "One dream" video (`dream.html`)

A 50-second vertical video (1080 x 1920, 9:16) for Facebook, Instagram, TikTok and YouTube Shorts: **ONE DREAM. ONE CHALLENGE. A WORLD OF POSSIBILITIES.** Two students in two rooms both find out they need an English test, struggle with it, and one of them finds ELLTPulse and calls the other. It is made in our own style, not from stock footage or an AI video tool: two toy-style 3D students drawn with **Blender**, 3D words, the mascot logo and the app's own screenshots, moved by the same page-and-clock method as the other videos. Three voices (the narrator, the man and the woman, all Kokoro), a bright beat and every sound made from scratch.

The scenes (times are when they start; all of it is true of the site, and the same rules as above apply):

1. **The hook (0 s):** two students, two rooms, two dreams (a graduation cap, a plane). The title lines land, then a requirement card shows the last item: *English language test*. "But they had one thing standing in their way."
2. **The struggle (5 s):** he stares at a hard question with a timer running; she tries to speak and keeps stopping; then both together while six words land (QUESTIONS, TIME PRESSURE, SPEAKING, LISTENING, READING, WRITING) and the room gets hotter.
3. **The find (13 s):** she finds **ELLTPulse**, her face lights up and she video-calls him ("Wait! Have you seen this?" "What is it?" "E L L T Pulse!"). The logo lands on the word "pulse".
4. **The solution (19 s):** the site on a laptop (real screens), the test names as chips (IELTS, TOEFL, PTE, Duolingo English Test, Cambridge English, "Any other English test"), then "a place to practise, learn and build your confidence" on three phone screens.
5. **The change (32.5 s):** a right answer, a clear voice in a headset, a week of days ticked off, and five steps up to the goal: "every step brings you closer".
6. **The reveal (41.5 s):** both of them together on brand green. "Don't just prepare for a test. Prepare for your future." The logo lands on "pulse", then *Prepare. Practise. Progress.* in 3D, `Visit: ELLTPulse.com` and the small print *Independent study tool.*

The exam names on the chips are plain text, as the script names them, with no logos and no claim that any exam board is involved; the small print is on the last screen. Same rules as the other videos: only what the site says (no scores, "number one", testimonials or counts of users), no emojis, no exam board's or company's logo. The post text is in [dream-post-text.md](dream-post-text.md). `tests/dream-video.test.mjs` checks all of this, that the voice lines and word times match the recordings, that every picture exists and that the sound builder knows every cue the page writes.

```
node marketing/video/render.cjs --page=dream.html --cues      # when every sound happens -> out/cues-dream.json
python3 marketing/video/audio/build_dream.py                  # the sound -> out/audio/mix-voice-dream.wav and mix-no-voice-dream.wav
node marketing/video/render.cjs --page=dream.html --jobs=4    # -> out/elltpulse-dream-9x16.mp4 (and -no-voice), about six minutes
node marketing/video/render.cjs --page=dream.html --stills=18.2,46.8   # only these moments, as pictures in out/stills-dream/
```

- **The Blender part:** the students are `blender/chars.py` (24 poses: each face is a few flat shapes laid on a round head, so an expression is a few numbers; run `python3 chars.py <out-dir> --list` to see them) and the three 3D words are `blender/words.py <out-dir> <Fredoka-Bold.ttf>` (Fredoka is the site's own font, SIL Open Font Licence; add `--only=progress` to draw one word again: white, sun yellow and brand blue). Both need Blender as a Python module (`pip install bpy==5.3.1`, a big download, and it wants Python 3.13) and draw on the processor only: about 35 seconds a pose at 1500 x 1260 with 40 samples. The renders have a transparent background and are converted to WebP (1200 x 1008, quality 90) into `assets/dream/`, which is what the page uses (about 1.5 MB in all), so you only need Blender to change a pose. `assets/dream/logo.webp` is the site's own mascot logo (`public/brand/logo-email.png`) with a white sticker edge.
- **Timing:** `T` lists when each scene starts, `VO` when each voice line starts and `WORD` the moment a named word is said (from `audio/vo-dream/manifest.json`), so captions, pops and sounds land on the spoken words. Everything is a function of the time `t`; the page never animates by itself. The scene changes are a push up, a whip from the right, a circle that opens on her find, a whip from the left and a circle of green, each drawn with motion blur (`moving(a, b, n)`).
- **Voice:** the words are in `audio/script-dream.json` (each line can have its own voice; `tts.py` reads `"voice"` per line) and the finished lines in `audio/vo-dream/` (kept in git). To change a line, edit the script and run `audio/tts.py --script=audio/script-dream.json --vo-dir=audio/vo-dream --only=<id>` (the same Kokoro set-up as above), then change the numbers in `VO` and `WORD`.
- **Sound:** `audio/dream.py` builds it from the cues in `out/cues-dream.json`: bright open chords while they dream, a needle-off-the-record sting and a minor pad with a heartbeat that speeds up while they struggle, half a second of near silence before she finds it, a bloom and a call chime, then the 120-a-minute beat from the solution on (each climbing note is the same pentatonic scale: chips, ticks, steps), an uplifting change, and a crash when the name lands. `audio/build_dream.py` mixes it with the voices at -14 LUFS, peak -1.5 dB.
- **Safe area:** the captions sit between about 270 px and 1650 px from the top; only colour and the floor run beyond that.

## The "One platform" video (`platform.html`)

A 35-second vertical video (1080 x 1920, 9:16) for Facebook, Instagram, TikTok and YouTube Shorts: **ELLTPULSE: ONE PLATFORM. MANY TESTS.** It follows the five-scene script word for word (the scene starts are at 5, 10, 19 and 27 seconds, and the video is exactly 35). One narrator (Kokoro, `af_heart`), a bright beat and every sound made from scratch. The look is white and clean with brand-colour "stickers" (thick ink outlines and hard offset shadows, like the app's own buttons) for the first four scenes, and the brand navy and lime for the reveal. The pictures are the app's own screens in a laptop frame and a phone frame; nothing is stock footage or an AI video tool, and there are no emojis (the skill cards use the site's own icons).

The scenes (times are when they start; all of it is true of the site, and the same rules as above apply):

1. **The hook (0 s):** the test names fly onto the screen one after another, each one a sticker (IELTS. TOEFL. PTE. DUOLINGO ENGLISH TEST. CAMBRIDGE ENGLISH.), then more of them pile up until the screen is full. "Different tests. Different goals. One important skill."
2. **The challenge (5 s):** the names scatter, a big question mark pops up, "Where do you start?" appears word by word, and the question mark bursts into the logo. "But preparing for your English language test doesn't have to feel overwhelming."
3. **Introducing ELLTPULSE (10 s):** the logo slides up, the site rises on a laptop, and four skill cards (Speaking, Listening, Reading, Writing) fly in around it. "Meet ELLTPULSE. Your online destination for English language test preparation, practice and learning."
4. **What it offers (19 s):** fast cuts through the real screens (Learn, Practice, a lesson question answered on a phone with a finger tap, the Daily 5 result, Progress), each with a small chip naming it, and under it **IELTS. TOEFL. PTE. DET. CAMBRIDGE. AND MORE.** "Explore different test preparation options, sharpen your English skills and build the confidence to take your next step."
5. **The brand reveal (27 s):** everything is pulled into the middle and bursts into the logo on the brand navy, the headline **YOUR ENGLISH. YOUR NEXT LEVEL.** slams in line by line, then *Prepare. Practise. Progress.*, `Visit ELLTPULSE.com` and the small print *Independent study tool.* "Whatever your English language test, start your journey with ELLTPULSE." "ELLTPULSE. Prepare. Practise. Progress."

The test names are plain text, as the script writes them, with no logos and no claim that any exam board is involved; "Cambridge English" is kept as the script writes it. The small print is on the last screen. Same rules as the other videos: only what the site says (no scores, "number one", testimonials or counts of users), no emojis, no exam board's or company's logo. The post text is in [platform-post-text.md](platform-post-text.md). `tests/platform-video.test.mjs` checks all of this, that the voice lines and word times match the recordings, that every picture exists and that the sound builder knows every cue the page writes.

```
node marketing/video/render.cjs --page=platform.html --cues     # when every sound happens -> out/cues-platform.json
python3 marketing/video/audio/build_platform.py                 # the sound -> out/audio/mix-voice-platform.wav and mix-no-voice-platform.wav
node marketing/video/render.cjs --page=platform.html --jobs=4   # -> out/elltpulse-platform-9x16.mp4 (and -no-voice), about five minutes
node marketing/video/render.cjs --page=platform.html --stills=6.5,29.5   # only these moments, as pictures in out/stills-platform/
```

- **The pictures:** the laptop screens are `screens/laptop-today|learn|practice|progress.jpg`, taken by `capture-laptop.cjs` (the real app against the stand-in backend, so the names, results and streaks on them are demo data and no real student appears). That script now also takes Practice and Progress, and it fixes the clock at one day so the Today screen always shows the same date; the older videos use the same laptop pictures. The phone screens are `screens/lesson-q.jpg`, `lesson-right.jpg` and `daily-result.jpg`. `assets/platform/logo-sticker.webp` is the site's own mascot logo (`public/brand/logo-email.png`) with a white sticker edge, made by `make-logo-sticker.py`.
- **Timing:** `T` lists when each scene starts, `VO` when each voice line starts and `WORD` the moment a named word is said (from `audio/vo-platform/manifest.json`), so the pops, the slams and the sounds land on the spoken words (the morph of the question mark into the logo is on "overwhelming", the last three words of the end card are said as they appear, and "Whatever your English language test, start your journey with ELLTPULSE." starts at 26.3 s, a little before scene 5, so the big boom at 28 s lands in the pause after "test" and the name is said as the third headline line slams in). Everything is a function of the time `t`; the page never animates by itself. The scene changes are a scatter, a slide, a push and a pull into the middle, drawn with motion blur (`moving(a, b, n)`).
- **Voice:** the words are in `audio/script-platform.json` and the finished lines in `audio/vo-platform/` (kept in git). To change a line, edit the script and run `audio/tts.py --script=audio/script-platform.json --vo-dir=audio/vo-platform --only=<id>` (the same Kokoro set-up as above), then change the numbers in `VO` and `WORD`. The name is written `E L L T Pulse` for the voice, so it is read right.
- **Sound:** `audio/platform_sound.py` (it is not called `platform.py` because Python already has a module of that name) builds it from the cues in `out/cues-platform.json`: a bouncy beat that gets busier as the names pile up, a held breath and a heartbeat for the question, a clean floor for the bloom when the logo appears, the 120-a-minute beat for the tour of the site, a riser and an inhale into the middle, and a crash with the logo chord when the name lands. `audio/build_platform.py` mixes it with the voice at -14 LUFS, peak -1.5 dB.
- **Safe area:** the words sit between about 270 px and 1650 px from the top; the address is above 1500 px.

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
