# Learn: the guided English path

The app already had a lot of ways to **practise** and **test**. What it did not have was a place that **teaches**: someone who is weak at, say, subject-verb agreement could only keep doing tests and hope. Learn fills that gap with a path of short lessons that explain one idea, check it straight away, and come back to it later.

The three ideas, in the words used on screen:

| Area | What it is for | Where it lives |
| --- | --- | --- |
| **Learn** | Develop your English. Short lessons: a rule, then practice, then an explanation of every mistake. | `/learn` |
| **Practice** | Strengthen it. Listening, reading, writing and speaking tests by skill. | `/practice` |
| **Exams** | Test your readiness. Full ELLT mocks and the Duolingo English Test (DET) practice. | `/mock`, `/det` (merged into one *Exams* tab in stage 4) |

The app now has **six tabs: Today, Learn, Practice, Mock, DET, Progress**. Mock and DET are the *Exams* side and will become one tab in stage 4. Six tabs need about 960 px, so the bar sits at the bottom of the screen below 1000 px and moves to the top at 1000 px and wider (it used to switch at 880 px, which cut the labels off between 880 and 919 px). On very small phones (380 px and under) the bottom labels tighten so none is clipped.

This page is the design. The first slice of it is built; the later stages are listed at the end so nobody mistakes a plan for a feature.

## What is built, and what is not

| Stage | What | Status |
| --- | --- | --- |
| **1. The path** | A winding path of lessons with done, next and locked states, unit challenges, the Today card. | Built |
| **2. The lesson engine** | Teach card, four kinds of exercise, instant explanations, mistakes asked again, result screen, XP. | Built |
| **3. Adaptive layer** | Concept scores from recent answers, weak-spot practice, spaced reviews 1, 3 and 7 days after a lesson. | Built |
| **Content** | Section 1, units 1 to 7 (27 lessons, 6 unit challenges and the Checkpoint test), all written for this app. | Built |
| Content, rest | Sections 2 to 4. | Outline only, shown as "Coming soon" |
| **Paying for the units after the first** | Unit 1 free, one payment of $1 (a setting) opens the rest. Off until the owner adds `UNLOCK_ENABLED=true` (a saved key alone does nothing). | Built, see [PAYMENTS.md](PAYMENTS.md) |
| **An ad before each new unit** | One short ad, once per unit, after Unit 1. Off until the owner adds `ADS_ENABLED=true`. | Built, see [ADS.md](ADS.md) |
| **Placement** | A short test that puts a new student at the right unit. | Not built. Meanwhile every unit has a *test-out* (below). |
| **"Use your English"** | A short writing or speaking task at the end of a unit, marked by the existing AI feedback. | Not built |
| **4. Exams hub** | One *Exams* tab for ELLT and DET, with structured preparation tracks. | Not built |

## The student's journey

1. **Today** shows one card: *Continue learning*, with the next lesson. Under it sits the Daily 5, which stays.
2. **Learn** shows the whole path. Finished lessons are green, the next one pulses, the rest are locked.
3. A **lesson** takes about six minutes:
   1. *Teach*: a rule in three or four lines, with examples. The rule can be reopened at any point ("Show the rule").
   2. *Practise*: eight or nine exercises, one at a time. Every answer is followed by a reason, right or wrong.
   3. *Ask again*: anything missed on the first try comes back at the end until it is right (at most three tries, then the answer is shown and the lesson moves on). A lesson cannot be failed, only finished.
   4. *Apply*: the last exercise is always one where the student **produces** English (builds a sentence or types a word), not just picks one.
   5. *Result*: first-try accuracy, XP, which ideas need another look, and the next lesson.
4. A **unit challenge** (ten questions) closes each unit. Eight right or more passes it. Unit 7 is the exception: its **Checkpoint test** has twenty questions about the whole section and needs sixteen.
5. After a lesson, **reviews** come back on their own (1, 3 and 7 days later), and a **weak-spot** card appears when one idea keeps going wrong.

## Section 1: Foundations (A2 to B1)

Levels are **indicative**. They are a working guess about difficulty, not a certified CEFR placement, and a teacher should check them before they are shown to students as a promise.

The first section is pitched at what exam candidates still get wrong, so it is not "the alphabet". A learner who already knows a unit skips it with the unit challenge.

| Unit | Lessons | Idea taught (concept) |
| --- | --- | --- |
| **1. Build a sentence** | 1.1 Subject, verb, rest · 1.2 Am, is, are · 1.3 Asking questions · 1.4 Saying no | `word-order`, `be-forms`, `question-order`, `negatives` |
| **2. Present, past and future** | 2.1 He works, they work · 2.2 Every day or right now? · 2.3 Yesterday · 2.4 Plans and predictions | `sv-agreement`, `tense-present`, `past-simple`, `future-forms` |
| **3. Nouns, articles and quantities** | 3.1 One or many? · 3.2 A, an or the? · 3.3 Countable or not? · 3.4 Whose is it? | `plurals`, `articles`, `countable-uncountable`, `possessives` |
| **4. Small words that matter** | 4.1 When does it happen? · 4.2 Where is it? · 4.3 Which way? · 4.4 Words that go together | `prep-time`, `prep-place`, `prep-movement`, `verb-prep` |
| **5. Reading for meaning** | 5.1 What is it about? · 5.2 Find the detail · 5.3 Read between the lines · 5.4 A word you do not know | `main-idea`, `detail`, `inference`, `vocab-context` |
| **6. Can, must and should** | 6.1 What can you do? · 6.2 Must or mustn't? · 6.3 Good advice · 6.4 Maybe, maybe not | `modal-can`, `modal-must`, `modal-should`, `modal-might` |
| **7. Checkpoint** | 7.1 Sentences and verbs (units 1 and 2) · 7.2 Nouns and small words (units 3 and 4) · 7.3 Reading and modals (units 5 and 6) · then the **Checkpoint test** | Nothing new: the eight ideas of the two units each lesson revisits |

Later sections, outline only: **2. Confident English (B1)**: opinions, experiences, plans, linking ideas. **3. Academic English (B2)**: formal writing, argument, summarising. **4. Advanced English (C1 and above)**: precision, nuance, exam-level tasks.

### The Checkpoint (unit 7)

The last unit of the section teaches nothing new. It is for the student who has been through units 1 to 6 and wants to see the ideas side by side, and for the one who tested out of most of them.

- **Three mixed lessons.** Each revisits two units, so eight ideas: 7.1 units 1 and 2, 7.2 units 3 and 4, 7.3 units 5 and 6. Every exercise is tagged with the *real* idea it tests (`word-order`, `plurals`, `modal-must`...), not with a Checkpoint idea, so a miss feeds the same concept score and the same *Worth another look* link to the lesson that teaches it. Each lesson has nine core exercises (seven to choose, one typed, and the last one built, as everywhere), which between them ask about all eight ideas, and eight reserve ones, one for each idea, and nothing about any other idea. The teach card says which units it revisits and gives three reminders; a lesson here may therefore cover many ideas, which the one-idea rule of the other lessons does not allow (the tests exempt units flagged `checkpoint: true` in the outline).
- **Not a repeat.** No question is the same as one in the units it revisits (`tests/learn-content.test.mjs` checks this), because weak-spot practice mixes the questions of every lesson the student has finished.
- **The Checkpoint test** is the unit's challenge with three settings in the outline (`size: 20`, `name: 'Checkpoint test'`, `pool: 'section'`). It asks twenty questions, **one from each of twenty different lessons of the section** (27 lessons, so seven are left out each time, and the seed decides which), taken from the reserve questions, and 16 right (80%) passes it. Passing it is the same "mastery check" as any unit challenge: it counts the Checkpoint's own three lessons as done (a test-out) and adds the +20 XP, but it does **not** mark units 1 to 6 as passed, because those have their own challenges.
- **Open from the day unit 7 is reached**, like every unit challenge, so a student can go straight to it. The Learn page says *Already know it all? Take the checkpoint test*, the result says *Section mastered*, and the failed-attempt text names the ideas that were missed.

### Lesson content rules

All lesson text is original. Nothing is copied or adapted from any course, textbook, exam booklet or app.

- Each lesson has one **teach card** (an intro, one to three rules with examples, one tip), **8 or 9 core exercises** and **5 to 8 reserve exercises**. Reserve exercises are never shown in the lesson itself. They feed the unit challenge, reviews and weak-spot practice, so those always bring *new* questions.
- Every exercise is tagged with a **concept** (one idea, for example `sv-agreement`). A few exercises carry a neighbouring concept on purpose, for example a past-tense question that also tests question order.
- Every exercise has a **reason** shown after the answer, in plain words, saying *why*.
- The correct answer is written first in the content files and the options are **shuffled at run time**, so nobody learns "the answer is always A".
- The last core exercise is a production exercise (arrange or type).
- **One defensible answer.** The tests cannot judge this, so the writer must. A question is only used when standard British English has a single answer and the sentence gives enough context for it to be the only sensible one. That rules out pairs that both sound fine (*in the street* / *on the street*, *at the weekend* / *on the weekend*, *at school* / *in school*, *got out of the bus* / *got off the bus*). For a typed answer, the stem lists the choices, for example "(at / on / in)", so a correct word that is not in the list is never marked wrong. For a built sentence, every natural order of the same words is accepted ("The bus leaves at six." and "At six the bus leaves."), and the extra words are ones that make the sentence plainly wrong.
- **Reading questions (unit 5).** The passage is shown above the question, so the answer has to be in the passage and nowhere else. A title or main-idea question has one option that covers every sentence; the wrong options are one detail, an idea that is too narrow or too wide, or something the text never says. A *true, false or not stated* statement is the text's own words, the opposite of them, or something the text never says, and "not stated" is never used for something the text could be read as saying. An inference question has clues in the passage that point to one answer and other options with no support. A word-in-context question gives the meaning in the next words, in a contrast or in an example. A typed answer is a word taken from the passage, and the stem says so ("Use one word from the text"). The passages are original, short (about 25 to 70 words), in British English at roughly A2 to B1, and the same passage may carry two or three questions.

### Exercise types

| Type | What the student does | How it is marked |
| --- | --- | --- |
| `choose` | Picks one option. A stem with `______` shows the choice dropping into the blank. | Exact option |
| `read` | Reads a short passage, then picks one option (`choose` with a passage). | Exact option |
| `type` | Types a word or short phrase. | Compared after lower-casing, trimming, straightening quotes and ignoring punctuation. Several spellings can be accepted (`I'm`, `I am`). |
| `arrange` | Taps words from a bank to build the sentence in order, with optional extra words that do not belong. | The built sentence is compared like a typed answer. More than one correct order can be accepted. |

## Unlocking rules

Exactly these rules, and nothing hidden.

1. Lessons are taken **in order**. The first lesson that is not done is *next*. Everything before it is *done*, everything after it is *locked*.
2. A unit's lessons are done one by one. When all of them are done, the unit is complete and the next unit's first lesson is *next*.
3. **Test-out.** The unit challenge of the unit that is *next* (or complete) is open at any time. Passing it (80% or more, no retries inside the challenge) counts every lesson of that unit as done. A passed challenge cannot be retaken, so a pass can never be lost. The Checkpoint's test follows the same rule (16 of 20).
4. Failing a challenge costs nothing. It saves the attempt, names the ideas that were missed, and the student can try again with a different set of questions.
5. The challenge is **not** required to move on after finishing the lessons. It is a mastery check that earns a star and bonus XP, not a gate. (A lesson cannot be failed, and weak ideas are caught by the adaptive layer, so a hard gate would only frustrate.)
6. A finished lesson never un-finishes. It can be opened again to **practise**, and a replay saves **nothing**: it cannot lower the XP of the first time and it cannot farm more. The screen says so ("You finished this one before, so this is practice. Nothing here is saved."). Two exceptions follow from the rules above. A lesson that was only *tested out of* has never been taken, so its first play is a real, saved attempt. A challenge that was failed can be taken again, and every attempt is saved (the result shows only the XP gained over the previous attempt). Weak-spot practice has one saved attempt per idea per day; a second round the same day is practice.
7. **Addresses are checked too.** Anyone can type `/learn/lesson/f3-l4` into the address bar, so the lesson, challenge, review and weak-spot screens ask `src/lib/learn/plan.js` first. A locked or unknown lesson, a challenge that was already passed, a review or weak-spot practice for a lesson that has not been taken, and a review stage that is not the next one for that lesson each show a short card that points to the next lesson. A review does not have to be *due* to be opened (a student who asks early may have it), but its stages are taken in order and once each.

8. **Payments (only when switched on, [PAYMENTS.md](PAYMENTS.md)).** Unit 1 is free. A student who has not paid can open only what they have already finished in the other units; the lessons and unit challenges they have not finished lead to the unlock page, in the path and in the address bar. This sits **in front of** rules 1 to 7, so it never changes them: after paying, the path is exactly what it would have been. Reviews and weak-spot practice are built on lessons that are finished, so the payment never gets in their way. If the server cannot be asked, nobody is locked out.

9. **Ads (only when switched on, [ADS.md](ADS.md)).** Unit 1 has none. Before a student starts any other unit they watch one short ad, once per unit; the lessons and challenge of that unit lead to the ad page, in the path and in the address bar, and after it the student goes on to what they were opening. Like rule 8 it sits **in front of** rules 1 to 7, so it never changes them. A unit the student has already begun (a lesson finished, or its challenge tried) never asks, nor does anything they finished, and reviews and weak-spot practice are never held back. Students who paid, and mentors, never see it. If the ad cannot be shown, or the server cannot be asked, nobody is held back. When payments are on as well, the ad is the way in without paying and paying is the way past the ads.

## Scoring and XP

- **Score** of a lesson = exercises right on the **first try** out of the number of exercises. Asking again does not change it. It is what the concept scores are built from.
- **XP** uses the game rules in `src/lib/game.js`: 10 for finishing, 2 for each first-try answer, **+10 for a perfect lesson** (no first-try mistakes, five or more exercises), **+20 for passing a unit challenge**. A perfect nine-exercise lesson is 38 XP.
- Each lesson, challenge and review counts **once**, like every other test (the latest attempt). Replaying a finished lesson saves nothing (rule 6), so it cannot farm XP, and it cannot lower it either.
- XP is worked out from the saved rows each time, so it can never get out of step. A lesson that is still waiting to upload shows as done on the path but earns its XP when it is uploaded.
- Lessons and reviews count towards the **streak** and the **daily goal**, like the Daily 5.

## The adaptive layer

Everything is worked out from saved rows each time, so it can never get out of step.

- **Concept score:** for each concept, the share of its **most recent first-try answers** that were right (counting back from the newest until there are at least ten), across lessons, challenges, reviews and weak-spot practice. Recent answers dominate, so a concept recovers once the student gets it right a few times.
- **Weak spot:** a concept with at least **five** recent answers and a score under **60%**, and only for an idea whose lesson the student has finished (or tested out of). The Learn page offers *Practise: &lt;concept&gt;*, six questions chosen from that concept's pool (questions from finished lessons only), preferring ones this student missed before. After practice the same score is recomputed, so the card disappears when the concept is no longer weak.
- **Spaced review:** a finished lesson is due for review **1, 3 and 7 days** after it was finished. A review is five questions (the ones missed first time, then reserve questions). Reviews of one lesson are at least a day apart, and at most two are shown at a time. The Learn page lists them under *Revision* with the top weak spot, and the Today card says how many are waiting.
- The constants are at the top of `src/lib/learn/engine.js` (`WEAK_MIN`, `WEAK_BELOW`, `CONCEPT_WINDOW`, `REVIEW_DAYS`, `MAX_REVIEWS_SHOWN`), so tuning them is a one-line change plus the test that pins it.

## How the data is kept (no database change)

Learn does not need a new table. Every finished lesson, challenge and review is one row in the existing `ellt_test_results` table, the same way the Daily 5 is saved:

| Field | Value |
| --- | --- |
| `skill` | `reading` (a value every screen already accepts; the `game:` prefix keeps these rows out of exam statistics) |
| `test_id` | `game:learn:<lesson>` (for example `game:learn:f1-l2`), `game:learn:<unit>-c` for a unit challenge, `game:learn:rev:<lesson>:<stage>` for a spaced review, `game:learn:fix:<concept>:<date>` for weak-spot practice |
| `score`, `total` | First-try right answers, number of exercises |
| `answers` | `{ game: true, type, concepts: { concept: [right, asked] }, wrong: [exercise ids] }` |

- **Done** means "a row exists", so progress cannot go backwards.
- **Loaded separately.** The app loads a student's newest 500 rows. A student who keeps learning would push old lessons out of that window and the path would forget them, so Learn rows are fetched by their own query (`test_id` starts with `game:learn:`) and merged in.
- **If saving fails** (no signal, a sleeping phone), the finished lesson is kept on the device (`ellt-learn-pending:<user>`) and shown as done straight away. It is uploaded again when the app opens, when the connection returns, or when the student taps *Try again*. Until it is uploaded it earns no XP, and it carries the time it was uploaded, so a lesson finished offline on Monday and synced on Wednesday counts as Wednesday's practice.
- **Mentors** see lessons in a student's history with a *Lesson* tag (the row is saved as `reading`, so the screen leaves the "Reading" label off lessons and games), and lesson days count as practice days. Lessons never touch band scores or skill averages. The tag comes from `historyKind` in `api/mentor.js`.
- **Privacy.** The privacy page says that lessons are kept (which ones, how they scored, which ideas were missed) and that lessons that could not be sent yet wait on the device. `tests/privacy.test.mjs` fails if the waiting-lessons storage key in `pending.js` is renamed or those sentences are removed, so the two cannot drift apart.

## How the existing app is reused

| Existing piece | How Learn uses it |
| --- | --- |
| Result rows, `saveResult`, `addResult`, `loadResults` | The only storage. One extra query for Learn rows. |
| `src/lib/game.js` (XP, levels, daily goal) | Lessons earn XP and fill the daily goal. Two new rules (perfect lesson, challenge pass). |
| Daily 5 quiz screen pattern (`Daily5Quiz`, `BlankStem`, `q-option` buttons, `Confetti`) | Same look and keyboard behaviour for choosing an answer, so it feels like one app. |
| Today screen | New *Continue learning* card above the Daily 5. |
| Mentor history and activity days | Lesson rows show up there with no change to the maths, tagged *Lesson*. |
| Skill hubs (Listening, Reading, Writing, Speaking), DET, mock tests | **Not changed.** Learn is the "develop" side, they are the "strengthen" and "test" sides. A later step can end a unit with a link to the matching hub, and *Use your English* can reuse the existing AI feedback (`/api/feedback`). |
| Study plan (`student_schedules`) | **Not changed.** The plan schedules existing tests by day. Learn teaches. A later step can put "Learn: next lesson" into plan days. |

## Where things are in the code

| What | File |
| --- | --- |
| The outline: sections, units, lessons, concepts | `src/lib/learn/outline.js` |
| Rules: progress, unlocking, scoring, concept scores, reviews, run state, marking | `src/lib/learn/engine.js` |
| Small helpers used by the content files | `src/lib/learn/build.js` |
| What an address may open (route guards, replay rule, the payment gate, the ad) | `src/lib/learn/plan.js`, `src/lib/learn/access.js` |
| The ad before a new unit | `src/lib/learn/ads.js` (the owner's settings), `src/lib/learn/adBreak.js` (units passed, the countdown), `src/components/learn/AdBreak.jsx`, `api/unlock.js` (`status` carries it) |
| Lessons that failed to save | `src/lib/learn/pending.js`, and `src/components/learn/useLearnSync.js` (uploads them again) |
| Lesson text and exercises (one file per unit, loaded when needed) | `src/data/learn/f1.js`, `f2.js`, `f3.js`, `f4.js`, `f5.js`, `f6.js`, `f7.js` (the Checkpoint), `index.js` |
| How long and how big a unit's challenge is (`size`, `name`, `pool`) | the `challenge(...)` entry of the unit in `outline.js`, read by `challengeSize`, `challengeNeed`, `challengeName` and `challengeUnits` in `engine.js` |
| Screens: path page, path drawing, lesson player, exercises, result, routes | `src/components/learn/` (`Learn.jsx`, `Path.jsx`, `Runner.jsx`, `Player.jsx`, `Exercise.jsx`, `Teach.jsx`, `Result.jsx`, `index.jsx`) |
| Today card | `src/components/learn/LearnCard.jsx` |
| The unlock page (payment) | `src/components/learn/Unlock.jsx`, `src/lib/unlockApi.js`, `api/unlock.js` |
| Tests | `tests/learn-engine.test.mjs`, `tests/learn-content.test.mjs`, `tests/learn-plan.test.mjs`, `tests/learn-ads.test.mjs`, `tests/game.test.mjs`, `tests/privacy.test.mjs`, `tests/mentorApi.test.mjs` |

### Adding a lesson or a unit

1. Add it to `src/lib/learn/outline.js` (id like `f4-l1`, a title, minutes, concept ids; new concepts go in `CONCEPTS`).
2. Write it in `src/data/learn/<unit>.js` with the helpers in `build.js` (correct answer first, a reason for every exercise).
3. Register the file in `src/data/learn/index.js`.
4. Run `npm test`. `tests/learn-content.test.mjs` fails on a missing reason, a duplicate option, an answer that is not among the options, an unknown concept, a lesson with too few exercises, or a lesson that does not end with a production exercise.
5. A unit whose challenge should be longer, named differently or drawn from the whole section only needs the `size`, `name` and `pool: 'section'` settings on its `challenge(...)` entry; the path, the plan, the result screen and the ad page read them from there.

## Things that need a person's decision

- **Check the levels and the grammar with a teacher** before promising CEFR levels. The lessons are written to be correct, but nobody who teaches English has read them yet.
- **Audience.** If most students are already around B1 or above, units 1 and 2 will mostly be skipped by test-out. That is intended, but it may be worth building placement (stage 4) sooner.
- **The "Exams" tab** is a navigation change and is left for stage 4 so it can arrive together with the structured ELLT and DET tracks.
