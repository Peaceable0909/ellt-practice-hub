# The ELLTPulse promo video

A 28-second vertical video (1080 x 1920, the shape of WhatsApp Status, TikTok, Reels and Shorts) that tells people what ELLTPulse is. It is **not part of the website**: nothing in this folder is built, served or deployed with the app.

It is made from the real app. The lesson and Daily 5 screens are pictures of the running app (`screens/`), and the colours, fonts and mascot are the app's own. Every frame is drawn by the browser from `video.html` and joined into an MP4 by ffmpeg, so the video can be made again in about a minute, with new words or a new web address, and always comes out the same.

## What the video says

1. **Hook:** "Preparing for your IELTS / ELLT / DET" (the exam names roll over).
2. **Four skills:** Listening, Reading, Writing, Speaking.
3. **Short lessons**, with "a reason after every answer" (a real lesson: the rule, a question, the answer and its reason).
4. **The Daily 5**, no account needed, and the share buttons (including WhatsApp) on the result.
5. **AI feedback** on writing and speaking (the same example sentences the landing page uses).
6. **The way in:** the mascot, the name, the web address, "Add it to your home screen", and the small print.

Every claim above is on the site itself (`src/components/Landing.jsx`). Keep it that way: do not add scores, "number one", testimonials or student counts that the app cannot show.

The last screen carries the line *Independent study tool. Not affiliated with Oxford, Cambridge, IELTS, Duolingo or any exam board.* Keep it, and do not use any exam board's or company's logo.

## Make the video

Needs Node, ffmpeg and Playwright's Chromium (all there in the cloud session). Once, in this folder: `npm install` (it only fetches the two fonts).

```
node marketing/video/render.cjs                        # the whole video, to marketing/video/out/elltpulse-promo-9x16.mp4
node marketing/video/render.cjs --url=ELLTPulse.com    # a different web address on the last screen
node marketing/video/render.cjs --stills=2.2,10.4      # only these moments, as pictures in out/stills/ (quick to check)
```

Without `--url` the last screen shows the working Vercel address (`ellt-practice-hub.vercel.app`). Give it your own domain only once that domain opens the site (see [docs/CLOUDFLARE.md](../../docs/CLOUDFLARE.md), step 4), or people who type it will land on nothing.

`out/` is not kept in git: render it again whenever you need it.

## Change the words or the timing

- **Words and layout:** the top half of `video.html` is plain HTML and CSS, one `<section>` per scene.
- **Timing:** the script at the bottom. `WIPE` lists when each scene change starts, each scene has its own `update(t)`, and `cam` lists where the camera is at which second. Everything is a function of the time `t`, so there is nothing to keep in sync.
- **The signature:** every scene change is a heartbeat line sweeping up the screen (`wipeEdge`), the same line that draws itself in the first scene and under the name at the end.
- **Safe area:** keep important words between 220 px and 1560 px from the top. The apps put their own buttons over the top and bottom of a vertical video.

## Take the app screens again

Do this when the app's look changes. It uses a stand-in backend, so no real account or student data is involved. The recipe is at the top of `capture.cjs`: build the app against a stand-in backend, serve it, then run `capture.cjs`. It rewrites `screens/` (and `meta.js`, which says where the buttons are so the video can show a finger tapping them).

`icons.js` comes from `make-icons.mjs` (the site's own icon set); you only need that to change the icons.

## Sound

The video has no music or voice, only a silent audio track so every app accepts it. Most people watch with the sound off, and the words are all on screen.

- **Voice:** a real voice (yours) builds the most trust. Record it on a phone in a quiet room; the timing here can be matched to it.
- **Music:** add it inside TikTok, Instagram or WhatsApp from their own libraries, which are licensed for those apps. Do not download a song from somewhere else: it can get the video muted or removed.
