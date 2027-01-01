# The game layer: XP, levels, the Daily 5, sharing and sponsors

Everything students see that feels like a game comes from three plain ideas. Nothing needs a new database table.

| Idea | What it does | Where it lives |
| --- | --- | --- |
| **XP and levels** | Every finished practice earns XP. XP builds levels. Every level from 2 to 10 gives the buddy a new part. | `src/lib/game.js`, `src/lib/avatar.js` |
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

## What XP is for, said to the student

XP is **effort, not English level**: a beginner who practises every day reaches a high level, and a strong student who practises rarely does not. The app says so, and says what XP will never be:

- **It never costs anything and never unlocks real value.** XP opens buddy parts and nothing else. It must never skip an ad, open a paid unit or a lesson, or change anything a mentor decides. The reason is the trust model: the browser writes the result rows (`src/lib/supabase.js`), so a determined student could fake XP, and XP is "a friendly rule, not a security boundary" (`docs/PROFILE.md`, and the Terms forbid faking it). Keep it that way: no public leaderboards, nothing of value behind a level.
- **"What is XP for?"** is a panel inside the level card (Today and Progress): why XP exists, every way to earn it, the ten levels with what each one gives the buddy ("You are here" marks the student's own), and the promise above. The words are in `src/lib/xpGuide.js` and are built from `XP_RULES`, `LEVEL_NAMES`, `xpToReach` and the buddy parts, so they cannot disagree with the app. `tests/xpGuide.test.mjs` fails when a rule is added to `XP_RULES` without being explained, and the Help page's XP answer uses the same three sentences.
- **"Up to N XP" before starting.** The next-lesson card on Today ("up to 38 XP"), the Daily 5 card ("Up to 30 XP"), and the rule screen of a lesson ("Worth up to 38 XP when every answer is right the first time") quote `perfectXp(kind, questions)` in `src/lib/game.js`, which asks `xpForRow` itself, so the number is the real best case. The lesson card cannot open the lesson text, so it uses `MOST_LESSON_QUESTIONS` (`src/lib/learn/engine.js`); a content test fails if the biggest lesson asks more or fewer questions than that. A replay of a finished lesson saves nothing, so it makes no XP promise.
- **Recent XP** on the Progress overview lists the latest results that earned XP (`recentXp`): newest first, one line per test, the same rows and rules as the total, so the lines add up to the XP number.

## Every level gives something

Levels 2 to 10 each open at least one buddy part (`level` on the part in `src/lib/avatar.js`; `UNLOCKABLE`, `unlocksAt`, `unlocksBetween` and `nextUnlock` read them). A test fails if a level from 2 to the last opens nothing.

| Level | Name | XP to reach | New for the buddy |
| --- | --- | --- | --- |
| 1 | Starter | 0 | the first buddy |
| 2 | Explorer | 100 | Explorer hat |
| 3 | Climber | 300 | Graduation cap |
| 4 | Challenger | 600 | Super learner cape |
| 5 | Achiever | 1,000 | Gold fur |
| 6 | Strategist | 1,500 | Crown |
| 7 | Scholar | 2,100 | Laurel wreath |
| 8 | Expert | 2,800 | Starry night background |
| 9 | Master | 3,600 | Wizard hat |
| 10 | Legend | 4,500 | Golden halo |

- **The level-up message** (`src/components/game/Celebrate.jsx` decides, `LevelUpDialog.jsx` draws it, rules in `src/lib/levelUp.js`) comes up once when the level goes up: the student's own buddy wearing what the level gave, "Level 3 · Climber", "New for your buddy: Graduation cap.", with confetti (not when the device asks for less motion), **Try it on** (opens the buddy editor with the part already on; Save keeps it) and **Keep going**. A jump of several levels is one message that names everything gained.
- **It is said once per device.** The highest level a device has celebrated is kept on that device, one number per account (`ellt-level-seen:<account>`, listed on the Cookies and storage page). The first time a device sees an account it only remembers the level and says nothing, so a student who signs in on a new phone at level 6 is not congratulated for levels 2 to 6. XP can fall (a weaker retake replaces a better attempt) but the remembered level never does, so winning a level back is no news. The message waits for the first load of results to finish, so a half-loaded list can never look like level 1 or a level-up.
- **The level card** has a "Next unlock" line (the student's buddy wearing the next part, its name and its level).
- **Adding a level reward** means adding a part with a `level` in `src/lib/avatar.js`, drawing it in `src/components/Avatar.jsx`, and updating `BUDDY_UNLOCKS` in `src/lib/landing.js` (a test keeps the home page's list equal to the parts). See `docs/PROFILE.md`.

## Achievements and the weekly goal

Two more things to work towards. Like XP and levels they are **derived, never stored**: nothing is written to the database, and they can be worked out again from the same result rows on any device. Neither unlocks anything of real value (no lesson, test or answer is ever kept behind them); they are a pat on the back, and the Help page says so.

- **Achievements** (`src/lib/achievements.js`): 19 badges in four groups, shown on Progress under "Achievements" (`src/components/game/Achievements.jsx`) as an "Earned" list and a "Still to earn" list (closest first, six at a time, "Show all" for the rest) with a small meter ("3 of 7") on the ones that count something.
  - *Getting started* (green): First step, First lesson, Daily 5 player, All four skills, Mock test taker, DET explorer.
  - *Habit* (amber): 3, 7, 14 and 30 days in a row (the **longest** run ever, so a broken streak never takes a badge back) and Five-day week (practice on 5 days in one Monday-to-Sunday week, any week).
  - *Mastery* (purple): Flawless lesson, Perfect Daily 5, Unit finished, Unit mastered (a unit challenge passed at 80% or more), Section mastered (the Checkpoint test of Unit 7).
  - *Volume* (blue): 10, 50 and 100 practices.
  - Every badge has `title`, `text` (what to do), `done` (the same thing in the past tense, for the message), and a `need` / `have` pair for the meter. `achievements(rows, { tz })` returns the list with `earned` set; `ALL_ACHIEVEMENTS` is the same list without a student, used by the Help page for the count.
  - **"Ever" rules:** a perfect lesson or a passed challenge counts even if a later retake is weaker, because the rows only keep the latest attempt per test but the badges are about what the student has done. Rows are filtered first: anything that is not an object with a `test_id`, and local-only rows, never count.
  - **Adding a badge** means one entry in `CATALOG` (pick one of `BADGE_ICONS`, and add the icon to the `ICONS` map in `Badge.jsx`; a test checks both), and the tests in `tests/achievements.test.mjs` should get a case for it.
- **The weekly goal** (`weekGoal` in `src/lib/game.js`): practise on **3, 5 or 7 days** a week (labels Light, Steady and Every day; the default is 5). A week runs **Monday to Sunday** on the device's clock, and a day counts when it has any saved result (`activityDays`, the same days the streak uses). Days after today never count. "Today" (in the level card, next to the daily goal) shows the seven days as circles, the chosen size as three buttons, and one plain sentence ("2 days so far. 3 more days to reach your goal."). When too few days are left it says so ("A new week starts on Monday.") and never shames anyone.
  - The chosen size is the only thing kept: on the device, key `ellt-week-goal` (listed on the Cookies and storage page), read and written by `src/lib/weekGoalChoice.js` through the same injected `deviceStorage()` as the daily goal.
- **The cheers** (`src/components/game/Celebrate.jsx`, which replaced `LevelUp.jsx`): one component watches the results and, a moment (900 ms) after whatever earned it, shows **one message at a time**, in this order: the level-up message, then new achievements (`BadgeDialog.jsx`, their round pictures, "Achievement unlocked!", and **See my achievements** which opens Progress), then the weekly goal (`WeekDialog.jsx`, the seven days of the week with the practised ones ticked, with confetti unless the device asks for less motion). The three dialogs share one behaviour hook, `useModal.js` (focus moves in and is kept inside, Escape or a tap outside closes, the page behind does not scroll, focus returns afterwards), and are loaded only when needed.
  - **Level cheers** keep their device memory (`ellt-level-seen:<account>`, above).
  - **Badge and weekly goal cheers use no storage at all.** `cheerSnapshot` (what the student has now) is compared with the snapshot taken a moment ago in this visit (`cheersBetween` in `src/lib/cheers.js`). The **first** snapshot after results finish loading is the baseline and says nothing, so signing in on a new phone never replays old badges, and a half-loaded list is never mistaken for news. Reaching the weekly goal is said once, at the moment the active days cross the goal; days after that in the same week are a bonus and say nothing. Changing the size of the goal, or the week turning over on Sunday night, is not a day of practice, so neither is cheered.
  - One known, accepted edge: if the very first load of results fails (the app then holds an empty list) and a later load succeeds, the badges the student already had look new and are cheered once. Nothing is stored, so it fixes itself on the next visit.

## Sounds and vibration

A right answer gives a clean two-note "ding-ding" and the phone a tiny tap, a wrong one is a soft, hollow pair of notes going down (never a buzzer), and finishing, winning, a new level, a badge, the weekly goal and confetti each have their own little tune. Both are **on by default** and each can be turned off.

- **The sounds are short recordings, with synthesised ones as the backup.** The nine sounds are small mp3 files in `src/lib/sound/files/` (about 100 kB together), cut from public domain (CC0) recordings found on OpenGameArt.org (who made each one is in **The sound files** below). They are fetched on the **first tap with the sound on** (`unlock`, and only then: nobody who keeps the sounds off downloads them) and decoded by the browser. The build gives each one a code in its name under `/assets/`, so the browser keeps it for a year and the offline copy (`public/sw.js`) keeps it too. Until a file has arrived (the very first answer on a slow connection, or offline on a first visit) or where it cannot be had or decoded, the sound plays from its **recipe** instead: the notes written as plain data in `src/lib/sound/recipes.js`, played by the browser's own sound maker (Web Audio) in `src/lib/sound/engine.js`. So there is always a sound and nobody waits for one. A file that failed to arrive is tried again on a later tap (at most once a minute). `VIBES` in the recipes file holds the matching buzzes, in milliseconds.
- **The sounds:** `correct` (about half a second) and `wrong` (under a second), `done`, `complete`, `win`, `levelUp`, `achievement`, `goal` (one to one and a half seconds) and `pop` (confetti). Each belongs to a **lane** (`answer`, `fanfare` or `fx`): a new sound in the same lane fades the old one out in a few hundredths of a second, so a quick run of answers never smears and two fanfares never pile up. The confetti pop is its own lane, so it sits on top of a fanfare.
- **Why the backup recipes sound clean** (the first version did not: it was buzzy, hissed on confetti, had a "wrong" note a phone speaker cannot play, and some sounds were twice as loud as others). What the current ones do instead:
  - **Round notes, no hiss.** Every note is a *chime*: a sine wave plus a few of its own harmonics at whole multiples of the pitch (2x, 3x, 4x) that fade sooner than the note, the way a soft mallet on a marimba or glockenspiel sounds. Four mixes are defined in `TIMBRES` (`soft`, `mallet`, `glass`, `wood`). There are no square, saw or triangle waves (their harmonics are what make a small speaker buzz), no noise (the old confetti hiss), and no bell partials at odd ratios like 2.76x (they clang). A test fails if a recipe uses any of those.
  - **Pitches a phone can play.** Nothing is below 300 Hz (a small speaker cannot play it, it only rattles, which is why the old "wrong" note sounded like a buzz), the main notes sit between 330 Hz and about 2 kHz where a phone is loudest and clearest, and any harmonic above 7 kHz is left out. The "wrong" pair is G4 then E4 in the `wood` mix, whose strong second harmonic carries the pitch on a small speaker. Everything is in C major, so any two sounds that overlap are in tune.
  - **A little room.** Every sound is also sent through a short, dark reverb (a 0.6 s impulse made in code, the same every time, with a hair of silence first so the start of a note stays crisp). It is what makes a plain synthesised note sound finished instead of dry.
  - **No compressor.** The old master compressor pumped on short sounds and added a rough edge. Now everything goes through one master level (`MASTER_GAIN`, 0.9) and a soft limiter that is exactly straight up to 0.6 of full volume and only rounds off peaks above it (the tests check this).
  - **Soft starts and strummed chords.** Each note fades in over 5 to 8 thousandths of a second (no click), and a chord is played as a quick strum, 12 ms between notes, not all at one instant (which makes one loud bang at the start).
  - **Even loudness.** Every recipe has a `level` trim, set after measuring it in a real browser render (see below), so that the sounds sit at about the same loudness (integrated LUFS): `correct` -21, `wrong` -22, `done` -21, `complete` -19, `win` -17, `levelUp` -16.5, `achievement` -17.5, `goal` -17.5 and `pop` -27. Answers are a little under the fanfares on purpose, because they come every few seconds. Peaks stay about 5 to 9 dB below full scale. The recordings are balanced to the same targets by `scripts/make-sounds.mjs`.
- **Kept soft on purpose.** One note is never louder than 0.34 of full volume (before the trim and the master level), and a test works out how much the notes of each sound could add up to. `tests/sound.test.mjs` fails if a recipe breaks any of these, and also checks pitch range, length, the loudness balance, that every sound is used and that every name used exists.
- **The sound files.** Each one is a recording that someone shared as **CC0 1.0** (a public domain dedication: it can be used, changed and shipped in a commercial product with no permission and no credit). They are credited anyway, with thanks, here and on the Exam disclaimer page ("Other people's work"). Everything about where a file comes from is in `src/lib/sound/sources.js` (the page and download address of each pack, the original file, where it starts and how long it is kept, the fades, and the loudness it is balanced to), and a test fails if a file has no entry or a pack is not CC0.

  | Sound | Recording | Made by |
  | --- | --- | --- |
  | `correct` | "Menu Confirm", from *7 Assorted Sound Effects (Menu, Level Up)* | Snabisch |
  | `wrong` | "Chime_Cancel", from *Chimey UI Sounds* | MouseBYTE |
  | `done` | "Chime_Save", from *Chimey UI Sounds* | MouseBYTE |
  | `complete` | "Chime_Load", from *Chimey UI Sounds* | MouseBYTE |
  | `win` | *Achievement* | shoopi |
  | `levelUp` | "Chime_LevelUp", from *Chimey UI Sounds* | MouseBYTE |
  | `achievement` | "Chime_Confirm", from *Chimey UI Sounds* | MouseBYTE |
  | `goal` | "#4", from *UI Sounds* | SIEMPRERETORNA |
  | `pop` | "pop1", from *3 Pop Sounds* | megaboots |

  The pages are `opengameart.org/content/chimey-ui-sounds`, `7-assorted-sound-effects-menu-level-up`, `achievement`, `ui-sounds-0` and `3-pop-sounds`. Nothing from the exam providers or any commercial library is used. The files are mono, 44.1 kHz, variable bit rate mp3, with no tags (nothing in them but sound), and the recipes still play when a file is missing.
- **Changing a sound file.** Only use **CC0 or public domain** recordings (OpenGameArt shows the licence under "License(s)"; a licence that asks for credit or forbids commercial use needs a decision first). Download the pack into a folder named after it, add or edit its entry in `src/lib/sound/sources.js`, then run `node scripts/make-sounds.mjs --from <folder that holds the pack folders> --only yourSound` (it needs `ffmpeg`). The script cuts and fades the recording (and can take out a low thump with `highpass`), works out the gain that gives the sound its loudness target **as heard** and writes the mp3. "As heard" matters: the files are mono and the browser plays them on both speakers at full level, which a loudness meter counts 3 LU louder than the mono file alone, so the script measures the same sound in left and right and allows for the master level. Then it decodes the mp3 it wrote and measures that, and stops if it is more than 0.7 LU off. Re-run the real-player measurement below and listen.
- **Going back to the synthesised sounds.** All of them: remove `samples` and `loadFile` from `createEngine` in `src/lib/feedback.js` (one line), and nothing is fetched. One sound: remove its entries in `SOUND_FILES` and `SAMPLE_URLS`, delete its mp3, and take it out of the list in `tests/sound.test.mjs`.
- **Where each plays** (the call is `sfx('name')` from `src/lib/feedback.js`):
  - A lesson and the Daily 5, including the public `/play`: `correct` / `wrong` on each answer, then at the end `win`, `complete` or `done` (`src/lib/sound/cues.js` picks: a perfect lesson or a passed challenge wins, any other finish is `complete`, a Daily 5 of 4 or 5 wins, 1 to 3 completes, 0 is `done`).
  - Practice tests and DET tasks: `win` at a strong score (70% or more, DET 80% or more), otherwise `complete`; DET checks play `correct` / `wrong`. A full mock test plays `complete` once, when all four sections are saved.
  - `Celebrate` (the cheers above): `levelUp`, `achievement`, `goal`, played as each message opens.
  - `Confetti` plays `pop`, only when it actually draws (not when the device asks for less motion).
  - **Silent on purpose:** the home page (its confetti is triggered by scrolling, so it passes `sound={false}`), and the Writing and Speaking practice (nothing there is marked right or wrong on the spot). Reading and Listening tests, which are, play the finish sound.
- **Waking the sound maker.** Browsers keep sound quiet until the person has touched the page, and iPhones until a tap wakes it. `AudioUnlock` (in `App.jsx` and the public `/play` page) installs one set of listeners on the page (`installUnlock`, shared and removed when the last user leaves) that creates and wakes the sound maker on the first tap or key press (typing into a text box does not count, only Enter does, so a phone is not kept awake for a whole essay). A sound that has to wait more than 0.4 s for it to wake is dropped, never played late, and one that did have to wait starts a few hundredths of a second later, because a speaker that has only just started is not clean for its first moments. **Twenty seconds** after the last sound (and its room) it is put back to sleep: long enough that a student answering every few seconds is never put to sleep mid-lesson (starting the speaker up again is when clicks and clipped first notes happen), short enough that a phone's speaker (and a Bluetooth speaker) is not kept switched on for nothing. The output uses `latencyHint: 'balanced'`, which asks for bigger buffers than "interactive", so a cheap phone does not crackle.
- **Vibration** uses `navigator.vibrate`, only after the person has touched the page (the browser would refuse before), and only where the device has it. Computers and iPhones do not, so the vibration switch is shown only on touch devices that have the feature. On some Android phones the vibration motor itself makes a faint buzz that is heard with the sound: if a student says the sounds are "buzzy", ask whether vibration is on.
- **The switches.** A small speaker button in the header of a lesson and of the Daily 5 (`SoundToggle.jsx`), and **Sounds** and **Vibration** rows in the account menu (`FeedbackSwitches`). Turning sound on plays a sample chime and turning vibration on gives a sample buzz, so the student feels what it is. The choices are kept on the device only (keys `ellt-sound` and `ellt-haptics`, listed on the Cookies and storage page, read and written by `src/lib/feedbackChoice.js`); only "off" is stored, so the default needs no key. Turning sound off stops sound and leaves vibration, and the other way round.
- **Adding or changing a sound:** edit or add one entry in `SOUNDS` (the recipe, which is also the backup; and, if it should buzz, one in `VIBES`), then call `sfx('yourName')` where it should play. A new sound with no recording plays its recipe, so it works at once; give it a recording as described above to match the others. Use `chime` for notes and a `tone` only for pads, sparkles and the pop; keep the main notes inside 330 Hz to 2 kHz. Then **measure it** (next point) and set its `level`. The tests fail if a sound is never used, a name is used that does not exist, or a recipe is too loud, too high, too long or off the loudness balance.
- **Measuring the sounds (no ears needed for the numbers).** Nobody can listen from a server, so the sounds were checked by rendering them. The method: in headless Chromium (Playwright), create a 48 kHz stereo `OfflineAudioContext`, build the same chain with `buildChain`, then for each sound `connectBus` a gain node and `scheduleRecipe` into it, render, and save the result as a WAV. Measure each WAV with `ffmpeg -i x.wav -af ebur128=peak=true -f null -` (integrated loudness and true peak) and look at a spectrogram (a clean sound shows tidy horizontal lines for the note and its harmonics, with no fuzz above them and nothing under 300 Hz). Set each recipe's `level` to hit its loudness target above, then re-measure. The test file keeps a rough Node-only estimate of the same loudness so a recipe edit that unbalances the set is caught without a browser.
- **Measuring the real player (what the recordings go through).** The same render, but through `createEngine` itself, so the fetch, the browser's mp3 decoder, the master level and the limiter are all in it: serve the repository over http, and in headless Chromium make a subclass of `OfflineAudioContext` that reports `state === 'running'` (the engine only plays on an awake sound maker) and hand it to `createEngine({ getContextClass: () => ThatClass, setTimer: () => 0, samples: SAMPLE_URLS, loadFile: url => fetchSample(url) })`. Call `engine.unlock()`, wait for `await engine.settled()`, then `engine.play(name)`, `startRendering()`, save the WAV and measure it as above. `engine.recordings` lists the sounds that came from a file, and passing a `loadFile` that rejects renders the recipes (the backup) the same way.
  Measured this way on 25 December 2026 (Chromium, 48 kHz stereo, integrated LUFS, target in brackets): `correct` -20.5 (-21), `wrong` -21.6 (-22), `done` -20.6 (-21), `complete` -19.4 (-19), `win` -16.8 (-17), `levelUp` -16.3 (-16.5), `achievement` -17.9 (-17.5), `goal` -17.2 (-17.5), `pop` -27.0 (-27). Every one is within 0.5 LU of its target (a few tenths are lost to the browser's own mp3 decoding and its 44.1 to 48 kHz conversion, and to where a short sound falls in the 0.4 s measuring blocks), the highest true peak is -4.5 dBFS (`goal`), nothing clips, and the player's limiter (which starts at -3.5 dBFS) has nothing to do. With the files unreachable the same render gives the recipes, at their old levels.
- **Checking by ear is still needed.** Numbers say a sound is clean and even, not that it is pleasant. The recordings were chosen and balanced from measurements and spectrograms only (clean, tonal, nothing under 300 Hz, no hiss or clipping), and nobody has listened to them yet. If a student says one is too loud, too sharp or too busy, change that one: its `lufs` target or its cut in `sources.js` for a recording (then run the script again), or its `gain`, `timbre` or `level` for a recipe.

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
- Deleting an account: a student can do it themselves from the account menu (`/delete-account`, `docs/ACCOUNT.md`). It needs the `SUPABASE_SERVICE_ROLE_KEY` secret. For a request that comes by email, `docs/ACCOUNT.md` has the manual steps (the rows in `ellt_test_results`, `student_schedules` and `profiles` are only removed automatically if the tables were created with `on delete cascade`).
- Fonts: the site serves its own typefaces (`src/fonts/`, see `docs/SEO.md`), so no visitor's browser contacts a font company. The page says so. If you ever go back to a font host, add its sentence back (`tests/privacy.test.mjs` fails while an outside host is named in the page shell but not on the privacy page).
- If you add analytics, a new email provider or another service that receives student data, update the page in the same change and change the date at the top (`UPDATED` in `src/components/game/Privacy.jsx`).

## Search engines and link previews

- Every public page (`/`, `/play`, `/privacy` and the information pages) is written into the build as ready-made HTML with its own title, description, canonical link and share card, so search engines and link previews read it without running any script. The list of those pages and their wording is `PAGES` in `src/lib/seo.js`; the whole mechanism, the Google Search Console steps and the checklist for adding a page are in [SEO.md](SEO.md).
- The signed-in app (`/today`, `/learn`, `/practice`, `/mock`, `/det`, `/progress`, `/plan`, `/mentor`, `/admin`) is answered with an empty page that carries `noindex`, whatever the address under it. `robots.txt` only keeps crawlers away from `/api/`, because a crawler that is not allowed to open a page can never read its `noindex`. A test reads the routes in `src/App.jsx` and fails if a signed-in page is missing from `PRIVATE_PATHS`.
- `sitemap.xml` lists the public pages with the real address (`https://elltpulse.com` unless the `SITE_URL` build variable says otherwise) and the date each page last changed.
- Shared links get the same preview card as the home page (`og-image.jpg`).

## Where things are

| | |
| --- | --- |
| Rules, levels, goal, "up to N XP", recent XP | `src/lib/game.js` |
| The words that explain XP and the levels | `src/lib/xpGuide.js` |
| The level-up rules (once per device, jumps, first visit) | `src/lib/levelUp.js` |
| Achievements (the catalog, "ever" rules, the words for new badges) | `src/lib/achievements.js` |
| What is new since a moment ago (badge and weekly goal cheers), the weekly goal's words | `src/lib/cheers.js` |
| The weekly goal size kept on the device | `src/lib/weekGoalChoice.js` |
| The sounds and buzzes (data), the player, which sound for which result | `src/lib/sound/recipes.js`, `src/lib/sound/engine.js`, `src/lib/sound/cues.js` |
| The sound files, where each came from, and the script that makes them | `src/lib/sound/files/`, `src/lib/sound/samples.js`, `src/lib/sound/sources.js`, `scripts/make-sounds.mjs` |
| `sfx('name')`, the on/off switches, waking on first tap, choices kept on the device | `src/lib/feedback.js`, `src/lib/feedbackChoice.js`, `src/components/game/SoundToggle.jsx`, `AudioUnlock.jsx`, `useFeedback.js` |
| Daily 5 questions and logic | `src/data/daily5.js`, `src/lib/daily5.js` |
| Dates, streak, share text, copy kept on the device | `src/lib/daily5Days.js` (no questions in it, so the app loads without the bank) |
| Screens | `src/components/game/` |
| Sponsor, contact and SEO helpers | `src/lib/sponsor.js`, `src/lib/contact.js`, `src/lib/seo.js` |
| Tests | `tests/game.test.mjs` (also the weekly goal), `tests/xpGuide.test.mjs`, `tests/levelUp.test.mjs`, `tests/achievements.test.mjs`, `tests/cheers.test.mjs`, `tests/sound.test.mjs`, `tests/daily5.test.mjs`, `tests/sponsor.test.mjs` (also the robots.txt and sitemap tests) |

The question bank (about 11 KB compressed) loads only when someone starts a Daily 5 or opens `/play`, so Today and the rest of the app are no heavier.
