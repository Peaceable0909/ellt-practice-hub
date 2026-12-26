# ELLTPulse on Facebook

Ten posts with pictures, a Page cover, and the steps to run the Page. Nothing here is part of the website: no file in this folder is built into the site.

## What a tool can and cannot do (checked 25 December 2026)

- **Post to a Facebook Page:** yes, through a scheduler. Buffer and Metricool are both in the Claude connector list.
- **Post from a personal profile:** no. Buffer's own help says it connects to Pages only, not to profiles.
- **Join groups, or post into other people's groups:** no. Meta closed its Groups API in April 2024, so no outside tool can do it, and Buffer says so too. Groups are done by hand (section 4).
- **Passwords:** Claude never needs a Facebook password or login code. Never paste them into a chat. You sign in on Facebook's own page when you connect a tool.
- **Nothing goes out until the owner has seen all ten posts and said OK.** A post is public the moment it is out, and it can be copied before it is deleted.

## 1. Make the Page (about ten minutes, on a phone)

1. Facebook app, menu, **Pages**, **Create**. Name: `ELLTPulse`. Category: `Education`.
2. Profile picture: the app icon, `https://elltpulse.com/icon-512.png` (save it from the browser). Cover picture: `out/cover.png` (made by the command in section 5; Claude sends it on request).
3. Intro (the box takes 101 characters): `Free English exam practice: Listening, Reading, Writing and Speaking. elltpulse.com`
4. About: `ELLTPulse is a free place to practise English for IELTS, ELLT and the Duolingo English Test. Short lessons with a reason after every answer, a Daily 5 quiz that needs no account, and AI feedback on your writing and speaking. Independent study tool: not affiliated with Oxford, Cambridge, IELTS, Duolingo or any exam board.`
5. Website: `https://elltpulse.com`. Button: **Learn more**.
6. Post 1 (the promo video) first, then pin it to the top.

## 2. Connect a scheduler

1. Open `https://claude.ai/customize/connectors`, search for **Buffer** (or **Metricool**) and connect it. Sign in with Facebook on their page and give it the `ELLTPulse` Page only.
2. The tool reaches the chat with your next message. If it does not, start a new chat.
3. Claude shows the ten posts again, and schedules them only after you say OK. Check the scheduler's current free-plan limits when you sign up: they change.
4. Some schedulers want a public web address for each picture. If so, Claude puts the pictures on the site first.

## 3. The ten posts

One a day, in the evening in your students' time zone. The words are in `posts.cjs`; `out/posts.md` lists them in order with the picture and link for each.

| Day | Post | Picture | Link |
| --- | --- | --- | --- |
| 1 | Meet ELLTPulse | the promo video (`marketing/video`) | elltpulse.com |
| 2 | The Daily 5 | post-02 | /play |
| 3 | Which part of the exam is hardest? | post-03 | elltpulse.com |
| 4 | Reading tip | post-04 | /english-reading-practice |
| 5 | Listening tip | post-05 | /english-listening-practice |
| 6 | Writing tip | post-06 | /english-writing-practice |
| 7 | Speaking tip | post-07 | /english-speaking-practice |
| 8 | Grammar check (answer goes in the first comment) | post-08 | /english-grammar-practice |
| 9 | Vocabulary and reviews | post-09 | /english-vocabulary-practice |
| 10 | A daily habit | post-10 | /play |

Post 1 can use either promo video in `marketing/video`: the first one (`elltpulse-promo-9x16.mp4`, calm and clear) or the faster moving-text one (`elltpulse-kinetic-9x16.mp4`, see `marketing/video/README.md`). The owner picks which goes out first; the other can go out later as a post of its own.

Rules for the words (also at the top of `posts.cjs`): say only what the site itself says; no scores, "number one", testimonials or student counts; no emojis; do not mention the Google Play app until it is live; do not name exam-book practice sets as a feature.

## 4. Groups, by hand (ten minutes a day)

- Join five to ten groups. Search for: `IELTS preparation`, `IELTS tips`, `Duolingo English Test`, `English speaking practice`, `study abroad` and your country.
- Read each group's rules (About tab) before you do anything.
- First week: only help. Answer questions, explain one grammar point, share one tip. No link.
- A link only where the rules allow it, or after an admin says yes. A message that works: `Hello, I run a free English exam practice site called ELLTPulse. It has short lessons, a daily five-question quiz and AI feedback on writing and speaking. May I share it once in the group, or would you rather I only answer questions? Thank you.`
- The tip pictures and the grammar check work well as plain posts in a group, without a link.
- Never paste the same post into many groups. Facebook treats that as spam, and group admins ban for it. One group a day at most.
- Answer every comment on the Page within a day.

## 5. Make the pictures again

```
node marketing/social/render.cjs
```

Needs Node, Playwright with Chromium, and `npm i` once in `marketing/video` (for the font files). It writes `post-02.png` to `post-10.png` (1080 x 1350), `cover.png` (1640 x 624, the middle 1110 pixels are what phones show), `sheet.png` (all the post pictures on one page) and `posts.md` into `out/`, which is not kept in git. Change the words in `posts.cjs`, the look in `card.html`.
