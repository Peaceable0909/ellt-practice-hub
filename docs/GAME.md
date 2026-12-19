# The game layer: XP, levels, the Daily 5, sharing and sponsors

Everything students see that feels like a game comes from three plain ideas. Nothing needs a new database table.

| Idea | What it does | Where it lives |
| --- | --- | --- |
| **XP and levels** | Every finished practice earns XP. XP builds levels. | `src/lib/game.js` |
| **Daily goal** | A small XP target for the day (20, 40 or 80), chosen by the student. | `src/lib/game.js`, `src/components/game/LevelCard.jsx` |
| **Daily 5** | Five questions a day, the same for everyone, with a share card. | `src/lib/daily5.js`, `src/data/daily5.js`, `src/components/game/` |

## How XP works

XP is worked out from the result rows a student already has (`ellt_test_results`), so it can always be recomputed and cannot drift. The rules are in one place, `XP_RULES` in `src/lib/game.js`:

| What | XP |
| --- | --- |
| Finishing any attempt | 10 |
| Each correct answer | 2 |
| A written answer (writing) | +30 |
| A spoken answer (speaking) | +20 |
| A mock-test section | +10 |
| A perfect Daily 5 (5 out of 5) | +10 |
| A perfect lesson on the Learn path (no first-try mistakes, five or more exercises) | +10 |
| Passing a unit challenge on the Learn path (80% or more) | +20 |

Lessons, unit challenges, reviews and weak-spot practice from the Learn path (`docs/LEARN.md`) are saved as `game:learn:` rows, so they follow every rule on this page. A perfect nine-exercise lesson is 10 + 9 × 2 + 10 = 38 XP.

One row can give at most 300 XP, so a damaged row can never hand out a level.

- **Each test counts once.** A retake replaces the earlier attempt on screen but the database keeps both rows, so XP counts the latest attempt per test. Retaking a test does not earn more XP; the XP moves to the new date. (On the Learn path a finished lesson that is opened again is practice only and saves nothing, so a replay cannot lower the XP of the first time.)
- **Practice that only lives in the browser earns nothing.** The old daily quiz and the vocabulary drills never reach the database, so counting them would make XP drop after a reload.
- **Levels:** reaching level *n* takes 50 × *n* × (*n* − 1) XP: 100, 300, 600, 1,000, 1,500 and so on. Names: Starter, Explorer, Climber, Challenger, Achiever, Strategist, Scholar, Expert, Master, Legend (the last name stays after level 10).
- **Known limit:** the app loads a student's newest 500 results, and XP is counted over those. A student with more than 500 saved results would see their oldest XP drop off. At normal use that is years of practice. (Learn rows are fetched by their own query and merged in, so lessons never fall out of that window.)

To change a number, change `XP_RULES` (or `xpToReach`) and the tests in `tests/game.test.mjs`. The level card, the nav, the Progress page and the daily reminder email all follow.

## The Daily 5

Five multiple-choice questions, one from each of five categories (Vocabulary, Word choice, Grammar, Fix the sentence, Reading). The questions come from an **original** bank written for this site (130 questions, 26 per category), so the public page never shows anyone else's exam material.

- **Same for everyone.** The questions for a date depend only on the date, so friends compare the same five. Each category works through its 26 questions in a shuffled order, then reshuffles, and the same question never comes two days running. `questionsFor('2026-03-10')` always gives the same five.
- **Saved as a normal result row:** `skill: 'reading'`, `test_id: 'game:daily5:<date>'`, `score`, `total: 5`, no `band_score`, and `answers: { game, type, ids, ok }`. The `game:` prefix keeps it out of exam statistics (band averages, skill scores, the mentor's skill trends and plan sessions) while it still counts as a day of practice for streaks.
- **Public page `/play`** needs no account. What a visitor did is kept in their own browser (`ellt-daily5:<date>`), which gives "done for today" and a streak. Signed-in people are sent to Today, where the Daily 5 earns XP.
- **Sharing:** a row of squares and the score, for example `🟩🟩🟩🟥🟩 4/5`, with the streak and the link. It uses the phone's share sheet where there is one, otherwise copies the text, and there is a WhatsApp button.

### Adding or changing questions

Open `src/data/daily5.js`. Each question is one line, **correct answer first**:

```js
['She gave a ______ answer, and everyone understood.', 'clear', 'empty', 'noisy', 'steep', 'A clear answer is easy to understand.'],
```

- Fill-in-the-blank questions (vocabulary, word choice, grammar) must contain exactly one `______`.
- Reading questions start with the passage: `[passage, question, correct, wrong, wrong, wrong, why]`.
- Write the reason (`why`) as a sentence a learner can use next time. It is shown right after each answer.
- The page puts the correct answer in a different position each time and shuffles the wrong ones, so write them in any order.
- Keep the right answer from being the longest option too often (the test fails above 45% in a category) and keep wrong answers clearly wrong, never a matter of opinion.
- Adding questions changes which question lands on which date. Streaks and past results are unaffected.

`npm test` checks every question (four different options, one blank, length limits, a spread of answer positions, no duplicates, a proper reason).

## Sponsor slot (off until you switch it on)

A single, clearly labelled link to a sponsor you deal with directly. It is not an ad network: no script is loaded from anyone else and nothing tracks anyone. It appears only on the public Daily 5 page and after the Daily 5 in the app, **never on practice or exam screens**, and not while someone is answering questions.

Set these as **build variables** (Vercel: Settings → Environment Variables; Cloudflare: Settings → Build → Variables), then redeploy:

| Name | Meaning |
| --- | --- |
| `VITE_SPONSOR_URL` | Where the link goes. `https` only. Required. |
| `VITE_SPONSOR_TITLE` | The headline (60 characters at most). Required. |
| `VITE_SPONSOR_TEXT` | One line under it (140 at most). |
| `VITE_SPONSOR_NAME` | The sponsor's name (40 at most). |
| `VITE_SPONSOR_IMAGE` | A small logo: an `https` address, or a file in `public/` such as `/sponsor/logo.png`. |

Without the first two, nothing is shown and the privacy page says there are no sponsored links. The link is marked `rel="sponsored"`, opens in a new tab and carries no referrer. The privacy page explains the sponsor slot in plain words, so it stays honest automatically.

Keep the slot off pages that are built from other people's exam material. The Daily 5 is original, so it is the safe place for it.

## The privacy page

`/privacy` says in plain language what the app stores, who can see it (including mentors), which companies process it, what is kept in the browser, and how to ask for deletion. **It is a draft written from what the code does, not legal advice.** Before you rely on it, have someone who knows the rules in your country read it, and check these:

- The contact address: set `VITE_CONTACT_EMAIL` (a build variable). Until you do, the page says the contact address is being set up and asks people to go through their mentor.
- The age line says 13 and over. That is an assumption; change it to what applies to you.
- Deleting an account: the page promises that a deletion request removes the account, results and plan. In Supabase that means deleting the user (Authentication → Users) and checking that their rows in `ellt_test_results`, `student_schedules` and `profiles` are gone too (they are only removed automatically if the tables were created with `on delete cascade`).
- Fonts: the site loads its typefaces from Google Fonts (`index.html` and `src/index.css`), so every visitor's browser contacts Google. The page says so. If you later host the font files yourself, remove that sentence.
- If you add analytics, a new email provider or another service that receives student data, update the page in the same change and change the date at the top (`UPDATED` in `src/components/game/Privacy.jsx`).

## Search engines and link previews

- Every public page (`/`, `/play`, `/privacy` and the information pages) is written into the build as ready-made HTML with its own title, description, canonical link and share card, so search engines and link previews read it without running any script. The list of those pages and their wording is `PAGES` in `src/lib/seo.js`; the whole mechanism, the Google Search Console steps and the checklist for adding a page are in [SEO.md](SEO.md).
- The signed-in app (`/today`, `/learn`, `/practice`, `/mock`, `/det`, `/progress`, `/plan`, `/mentor`, `/admin`) is answered with an empty page that carries `noindex`, whatever the address under it. `robots.txt` only keeps crawlers away from `/api/`, because a crawler that is not allowed to open a page can never read its `noindex`. A test reads the routes in `src/App.jsx` and fails if a signed-in page is missing from `PRIVATE_PATHS`.
- `sitemap.xml` lists the public pages with the real address (`https://elltpulse.com` unless the `SITE_URL` build variable says otherwise) and the date each page last changed.
- Shared links get the same preview card as the home page (`og-image.jpg`).

## Where things are

| | |
| --- | --- |
| Rules, levels, goal | `src/lib/game.js` |
| Daily 5 questions and logic | `src/data/daily5.js`, `src/lib/daily5.js` |
| Dates, streak, share text, copy kept on the device | `src/lib/daily5Days.js` (no questions in it, so the app loads without the bank) |
| Screens | `src/components/game/` |
| Sponsor, contact and SEO helpers | `src/lib/sponsor.js`, `src/lib/contact.js`, `src/lib/seo.js` |
| Tests | `tests/game.test.mjs`, `tests/daily5.test.mjs`, `tests/sponsor.test.mjs` (also the robots.txt and sitemap tests) |

The question bank (about 11 KB compressed) loads only when someone starts a Daily 5 or opens `/play`, so Today and the rest of the app are no heavier.
