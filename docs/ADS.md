# Ads: one short ad before each new unit

> This page is about **your own** short ad before each new unit. Ads from Google (AdSense) are a different thing, with their own switch and a consent choice: see `docs/ADSENSE.md`.

When you switch it on, a student who is about to start a **new unit** sees **one short ad first** (about 8 seconds), then the unit opens. Unit 1 has none. The ad for a unit is shown once: after a student has watched it, it never comes back for that unit. Mentors never see it, and neither does anyone who has paid for the full course (if you charge for it).

**It is off.** Nothing changes for students until you add `ADS_ENABLED` with the value `true` in your hosting settings and redeploy. You can save your own ad first and switch it on later.

## What students see

- On the path, the unit they are about to start says "Short ad first", and the big card at the top says "Watch the ad, then start". Finishing the last lesson of a unit says the same on its result screen.
- The ad page is marked **Advertisement** (and the sponsor's name, if you give one). It shows your picture, video or words, a bar that fills while they wait, and a button that opens when the time is up. It says "Why am I seeing this?" and links to the privacy page.
- The time only counts while the ad is on the screen and the tab is in front. A video counts only while it is playing, and starts when the student taps play.
- Then **Start Unit 2** opens the lesson they were going to. Nothing else about the course changes.
- If the ad cannot load (a slow connection, a broken link, a blocker that hides it), the student waits about three seconds and goes on. An ad that is broken never holds up someone who came to learn.

## Turning it on

1. Open your hosting settings. On Cloudflare: your Worker, **Settings**, **Variables and Secrets**. On Vercel: **Settings**, **Environment Variables**.
2. Add `ADS_ENABLED` with the value `true`, then redeploy.
3. Look at it: in the mentor area, open the **Today** tab, **Setup**, and press **Preview the ad**. (Mentors never see ads on the path, so the preview is how you check it.) To see it the way a student does, finish Unit 1 with a student account that is not a mentor.

With only `ADS_ENABLED` set, students see a built-in message from ELLTPulse ("Know someone preparing for an English exam? Tell them about ELLTPulse…"). That is there so the switch works straight away. Add your own ad (below) to replace it.

To turn it off again, set `ADS_ENABLED` to `false` (or remove it) and redeploy.

## Your own ad

All of these are runtime settings in your hosting dashboard (not build settings). Text and web addresses are checked: an address that is not safe is ignored and named on the mentor Setup screen.

| Setting | What it is |
| --- | --- |
| `ADS_ENABLED` | **The switch.** `true` switches the ad on. Without it nothing is shown, even when the rest is saved |
| `AD_IMAGE_URL` | A picture: an `https://` address, or a file of this site such as `/promo/unit.jpg`. With a video it becomes the cover picture |
| `AD_VIDEO_URL` | A short video (MP4 or WebM), written the same way. The student taps play, so it can have sound |
| `AD_TITLE` | A headline, 80 characters at most |
| `AD_TEXT` | A line or two under it, 240 at most |
| `AD_LINK_URL` | Where the ad goes when a student taps "Learn more". `https://` only. It opens in a new tab and the time stops while they are away |
| `AD_SPONSOR` | Who the ad is from, shown next to "Advertisement", 40 at most |
| `AD_ALT` | A few words that say what the picture or video shows, for students who use a screen reader. **Always set it with a picture or video** |
| `AD_SECONDS` | How long to watch, from 3 to 30. Default 8. For a video, set it to about the length of the video |

Any one of picture, video, title or text is enough: a headline and a sentence with a link is a valid ad.

**Where to keep a picture or video.** Any address you control works. Or put the file in the project's `public/promo/` folder and use `/promo/unit.jpg`. Avoid the words "ad", "ads" and "banner" in the file name or folder: many ad blockers hide files with those words, and a student whose blocker hides your ad is simply let through after three seconds.

**Size.** A landscape picture about 1200 by 630 pixels, under 300 KB. A video of about 8 seconds, under 2 MB. Students may be on slow mobile data.

## The rules the app follows

- **Always labelled.** The page says "Advertisement" (or "From ELLTPulse" for the built-in message). It never looks like a lesson.
- **Only between units.** Never in the middle of a lesson, never on a practice test or exam, never before Unit 1.
- **Once per unit.** The student's device remembers which units' ads were watched (`ellt-ads-seen:` in the browser's storage, unit names only, nothing sent anywhere). A unit the student has **already begun** (a lesson finished, or its challenge tried) never asks, on any device. So switching ads on does not interrupt anyone who is part-way through a unit, and a student on a new phone is not made to start over.
- **Reviews and weak-spot practice are never held back,** and neither is anything a student already finished.
- **A soft gate.** The lesson text is part of the app's files, so a determined student could get around the ad by clearing their browser data or editing the page. It is there to show the ad to honest students, not to lock content away. The same is true of the payment.
- **If the server cannot be asked, nobody is held back.**
- **With payments on as well**, the ad is the free way into each unit, and paying once is the way to skip all the ads. The ad page then offers "Or unlock every unit once and skip the ads".

## Google ads

The plan is to use Google ads here. **That is not wired in yet, and the ad page must not simply be given a Google ad slot.** What Google's own rules say (read them again before you build, they change):

- **No Google ads on a page that is only an ad.** Google's policy for [screens without publisher-content](https://support.google.com/publisherpolicies/answer/11112688) says it does not allow Google-served ads on "screens without publisher-content or with low-value content" or screens "used for alerts, navigation or other behavioral purposes". The policy does not name a countdown page, but the ad page here is exactly an ad, a timer and a button, so assume it is not allowed. Google can limit or switch off ad serving on a site that does this.
- **The allowed way to say "watch an ad to get in" is a rewarded ad.** The student chooses to watch it: rewarded ads "must only be served after a user affirmatively and unambiguously opts in", and the site has to say what the student gets before the ad starts. Google shows its own full-screen ad with its own timer, and the page is told when the reward was earned. Saying no must not stop the student using the rest of the site ("must not impede or interfere with the normal usage"), which fits here: no leaves the next unit closed and everything else open. See [Policies for ad units that offer rewards](https://support.google.com/adsense/answer/9121589). Google describes the use as a way to "earn access to your site content" ([Offerwall, "Rewarded ad" choice](https://support.google.com/adsense/answer/12726063)).
- **AdSense rewarded ads are in beta** ([About rewarded ads (beta)](https://support.google.com/adsense/answer/15405364)), so check that your account can use them. The other route is Google Ad Manager ([rewarded ads for web](https://support.google.com/admanager/answer/9116812)): more set-up, and code with the Google Publisher Tag events `rewardedSlotReady`, `rewardedSlotGranted` and `rewardedSlotClosed`. Either way **Google sets how long the ad runs** (AdSense says "any duration between 5 and 30 seconds depending on the ad"), so `AD_SECONDS` would not apply to a Google ad.
- **AdSense needs a site you control.** Free addresses such as `*.vercel.app` and `*.workers.dev` are generally not accepted, so the site needs a domain name of its own. Check the current AdSense help before you pay for one.
- **Consent.** For visitors in the EEA, the UK and Switzerland, Google requires a Google-certified consent message ([consent management requirements](https://support.google.com/adsense/answer/13554116)); AdSense can make one for you under Privacy & messaging. The privacy page also has to change: it says "no advertising network involved", and `tests/privacy.test.mjs` fails if a script from anyone else is added.

**What would be built once the account is approved.** The ad page keeps real content (the unit's title and lessons, so it is not a dead end) and a button that says plainly what happens: "Watch a short ad to open Unit 2", with "Not now" beside it. Tapping it asks Google for a rewarded ad. When Google says the reward was earned, the page records the unit exactly as it does now (`unlock.watch`) and goes on. Google's script loads only on that page, and only after the consent message has been answered where it is required. If no ad can be shown (no ad available, blocked, consent declined), the student is let through, as now. It needs from you: the AdSense publisher ID (`ca-pub-…`, which is public, not a secret) and the details of your rewarded ad unit. It cannot be tested without a real account, so it will go live on your site and be checked there.

A sponsor you deal with directly, who sends you a picture or video and a link, needs none of this and works as it is (the table above).

## Not built (on purpose)

- **Any ad network, Google included, for now** (see above). Networks need a script from their servers, cookies, consent for visitors in some countries, and approval of your site.
- **Counting views or clicks.** The app records nothing about the ad being watched, so it cannot give a sponsor numbers. If you promise views to a sponsor, you need a way to count them first.
- **Different ads for different units, or for different countries.** One ad for everyone.

## Things that need a person's decision

- **What you tell sponsors.** The ad is shown to students who have just finished a unit, at a time they chose. There is no tracking and no targeting.
- **What you accept.** Students are 13 and over, and many are teenagers. Do not accept ads for alcohol, gambling, adult services or anything else you would not put in front of a 13-year-old.
- **The privacy page** already describes this ("Ads before a new unit" at `/privacy#ads`). If you ever change how it works (a network, counting, anything sent to a third party), change the page in the same pull request.

## For developers

| What | File |
| --- | --- |
| The owner's settings, and what counts as a usable ad | `src/lib/learn/ads.js` |
| Which units a student is past, the countdown | `src/lib/learn/adBreak.js` |
| The rule: `unitAccess` returns `'ad'` | `src/lib/learn/access.js` |
| The route guard: reason `'ad'` | `src/lib/learn/plan.js` |
| The page | `src/components/learn/AdBreak.jsx` (route `/learn/ad/:unit`) |
| The server hands the ad to signed-in students | `api/unlock.js`, action `status` (field `ads`) |
| The mentor Setup line and preview | `api/mentor.js`, `src/components/Mentor/Setup.jsx` |
| Tests | `tests/learn-ads.test.mjs`, `tests/unlock-api.test.mjs`, `tests/mentorApi.test.mjs`, `tests/privacy.test.mjs` |
