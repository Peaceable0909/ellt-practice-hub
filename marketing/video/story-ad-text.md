# Ad text for the story ad

For Meta Ads Manager (Facebook and Instagram Stories and Reels). The video is `out/elltpulse-story-9x16.mp4` (with the voice); `out/elltpulse-story-9x16-no-voice.mp4` is the same video with music and sounds only. A good cover picture is the frame at 0.8 seconds: `node marketing/video/render.cjs --page=story.html --stills=0.8`.

Plain words, no emojis, nothing the site does not say: no scores, no "number one", no promise of a result. `tests/story-ad.test.mjs` checks this file as well as the video.

**Primary text** (the words above the video; people see the first line before "See more"):

Your English test is in 30 days. Where do you start?

Start with five questions a day. Every answer comes with a reason, so you learn something each time. Free practice for IELTS, PTE, TOEFL, DET, ELLT or any other English test. No account needed to try the Daily 5.

Independent study tool.

**Headline:** Free practice for any English test

**Shorter headline (if the first one is cut off):** Free English test practice

**Description:** Daily 5, short lessons, a reason after every answer

**Button:** Learn more

**Website address:** https://elltpulse.com/play

**Where it shows:** Facebook Stories, Instagram Stories, Facebook Reels and Instagram Reels (9:16 only). Turn off the feed and other placements, because the picture is tall.

**Run it from:** the ELLTPulse Facebook Page.

**Start small:** one ad, a small daily budget, one audience of adults who are preparing for an English test, and a few days before judging it. Keep the Ads Manager preview open and look at the "safe zone" outline: the words that matter in the video sit between about 270 and 1250 pixels from the top, away from the buttons the apps draw over a Story.
