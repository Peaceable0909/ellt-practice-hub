# Profile picture: the buddy

Every student has a **buddy**: a small cartoon picture they build themselves at `/profile` (menu, **My Buddy**). It shows in the top bar, on the level card on Today and Progress, and next to the student's name in the mentor area.

Students **cannot upload a photo**. That is on purpose. A buddy is made only from a fixed set of parts that we drew, so there is nothing to moderate, nothing to store but a few short ids, no picture of a child anywhere in the database, and no way to put something unkind or inappropriate in front of another student or a mentor.

## The parts

| Part | Choices |
| --- | --- |
| Buddy | Husky, Cat, Bear, Bunny |
| Fur | Blue, Green, Purple, Coral, Orange, Grey, Pink, Teal, and **Gold (level 5)** |
| Face | Wink, Smile, Big grin, Happy eyes |
| Extra | Nothing, Glasses, Sunglasses, Headphones, Cap, Headband, **Graduation cap (level 3)**, **Crown (level 6)** |
| Background | Lime, Sky, Sun, Coral, Violet, Mint, Cloud, Midnight |

The three bold parts unlock at that level (levels come from XP, see `docs/GAME.md`). The editor shows a lock and says which level opens it, and **Surprise me** only picks from what is open. Nothing here costs money, and a buddy never depends on the full course.

Unlocking is a friendly rule kept by the editor, not a security boundary: anyone can write to their own account data, so a determined student could give themselves the crown. Nothing is harmed by that, so it is not defended.

## How it is kept

- In the student's own account: `user_metadata.avatar = { v: 1, buddy, fur, face, gear, bg }`. There is no new table and no storage bucket.
- Because a student can write anything into their own `user_metadata`, **every reader goes through `readAvatar()`** (`src/lib/avatar.js`), which keeps only ids that exist in the lists above and replaces anything else with the default. A damaged or hostile value can only ever show known parts, and nothing from it is ever put on the page as text or markup.
- Until a student chooses, they have the default husky, which looks like the mascot. The mentor area shows **initials** for a student who never chose one, so a mentor can tell "has not picked" from "picked the default".
- The picture is described for screen readers (for example "blue husky wearing glasses") wherever it carries meaning, and is hidden from them where the student's name sits right beside it.

## Who sees it

The student, and every mentor (roster, board, a student's page, the message window and the email list). The privacy page says so (`src/components/game/Privacy.jsx`), and `tests/privacy.test.mjs` fails if the mentor screens stop or start receiving it without the page changing.

## Adding a part

1. Add it to the right list in `src/lib/avatar.js`. Give it a `level` if it should unlock later, and a `phrase` for gear (what a screen reader says).
2. Draw it in `src/components/Avatar.jsx`.
3. Run `npm test`. `tests/avatar.test.mjs` checks that every part has a unique id and a label, that unlock levels are real levels, that hostile saved values are cleaned, and that the random choice never picks a locked part.

## Where things are in the code

| What | File |
| --- | --- |
| The parts, reading a saved choice safely, the unlock rules, the screen-reader description | `src/lib/avatar.js` |
| Drawing the picture (one small inline SVG, no images to load) | `src/components/Avatar.jsx` |
| The editor page (`/profile`) | `src/components/Profile.jsx` |
| Where it shows: top bar, level card, mentor screens | `src/components/Nav.jsx`, `src/components/game/LevelCard.jsx`, `src/components/Mentor/ui.jsx` |
| What the mentor API sends | `src/lib/mentorInsights.js` (the `avatar` field is cleaned on the server too) |
| Tests | `tests/avatar.test.mjs`, `tests/mentorInsights.test.mjs`, `tests/mentorApi.test.mjs` |

## Not built

More parts and seasonal ones, buddies that react to a streak, a buddy on the Daily 5 share card, and any kind of upload. The first three are small and safe. The last should only come with a plan for moderation and for children's data.
