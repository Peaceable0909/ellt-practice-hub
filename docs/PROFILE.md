# Profile picture: the buddy

Every student has a **buddy**: a small cartoon picture they build themselves at `/profile` (menu, **My Buddy**). It shows in the top bar, on the level card on Today and Progress, and next to the student's name in the mentor area.

Students **cannot upload a photo**. That is on purpose. A buddy is made only from a fixed set of parts that we drew, so there is nothing to moderate, nothing to store but a few short ids, no picture of a child anywhere in the database, and no way to put something unkind or inappropriate in front of another student or a mentor.

## The parts

| Part | Choices |
| --- | --- |
| Buddy | Husky, Cat, Bear, Bunny |
| Fur | Blue, Green, Purple, Coral, Orange, Grey, Pink, Teal, and **Gold (level 5)** |
| Face | Wink, Smile, Big grin, Happy eyes |
| Extra | Nothing, Glasses, Sunglasses, Headphones, Cap, Headband, and **Explorer hat (level 2)**, **Graduation cap (level 3)**, **Super learner cape (level 4)**, **Crown (level 6)**, **Laurel wreath (level 7)**, **Wizard hat (level 9)**, **Golden halo (level 10)** |
| Background | Lime, Sky, Sun, Coral, Violet, Mint, Cloud, Midnight, and **Starry night (level 8)** |

The bold parts unlock at that level (levels come from XP, see `docs/GAME.md`). **Every level from 2 to 10 opens something**, and a test fails if one is ever left empty. The editor shows a lock and says which level opens it, and **Surprise me** only picks from what is open. Nothing here costs money, and a buddy never depends on the full course.

| Level | Opens |
| --- | --- |
| 2 | Explorer hat |
| 3 | Graduation cap |
| 4 | Super learner cape |
| 5 | Gold fur |
| 6 | Crown |
| 7 | Laurel wreath |
| 8 | Starry night background |
| 9 | Wizard hat |
| 10 | Golden halo |

Unlocking is a friendly rule kept by the editor, not a security boundary: anyone can write to their own account data, so a determined student could give themselves the crown. Nothing is harmed by that, so it is not defended. For the same reason **XP must never unlock anything of real value** (a skipped ad, a paid unit, a mentor's decision): only buddy parts.

## When a level opens something

- **The level card** says what comes next ("Next unlock: Crown at level 6", with the buddy wearing it) and how much XP is left. At level 10 it says every part is open.
- **The level-up message** shows the student's own buddy wearing the new part, with **Try it on** (opens `/profile` with the part already on and a note "You are trying on: Crown. Tap Save to keep it."; nothing is saved until the student taps Save, and a part that is still locked is ignored) and **Keep going**. How it decides when to speak is in `docs/GAME.md`.
- **The home page** lists the same nine unlocks (`BUDDY_UNLOCKS` in `src/lib/landing.js`); a test keeps that list equal to the parts, so a new reward cannot be forgotten there.

## How it is kept

- In the student's own account: `user_metadata.avatar = { v: 1, buddy, fur, face, gear, bg }`. There is no new table and no storage bucket.
- Because a student can write anything into their own `user_metadata`, **every reader goes through `readAvatar()`** (`src/lib/avatar.js`), which keeps only ids that exist in the lists above and replaces anything else with the default. A damaged or hostile value can only ever show known parts, and nothing from it is ever put on the page as text or markup.
- Until a student chooses, they have the default husky, which looks like the mascot. The mentor area shows **initials** for a student who never chose one, so a mentor can tell "has not picked" from "picked the default".
- The picture is described for screen readers (for example "blue husky wearing glasses") wherever it carries meaning, and is hidden from them where the student's name sits right beside it.

## Who sees it

The student, and every mentor (roster, board, a student's page, the message window and the email list). The privacy page says so (`src/components/game/Privacy.jsx`), and `tests/privacy.test.mjs` fails if the mentor screens stop or start receiving it without the page changing.

## Adding a part

1. Add it to the right list in `src/lib/avatar.js`. Give it a `level` if it should unlock later, and a `phrase` for gear (what a screen reader says). Keep the free parts first and the unlockable ones in level order.
2. Draw it in `src/components/Avatar.jsx`. The picture is one inline SVG, flat colours only: **no `id`, no gradients, no filters** (a test fails on them, because several buddies can sit on one page and ids would collide). Layers, from the back: background colour, `Backdrop` (a scene behind the buddy, like the starry night), `Back` (what sits behind the head: the cape, the halo's ring), ears, head, face, `Gear` (what is worn on top).
3. If it opens a level, add it to `BUDDY_UNLOCKS` in `src/lib/landing.js` (the home page list). The level card, the XP guide and the level-up message read the list from `src/lib/avatar.js` (`UNLOCKABLE`) by themselves.
4. Run `npm test`. `tests/avatar.test.mjs` checks that every part has a unique id and a label, that unlock levels are real levels, that every level from 2 to 10 opens something, that every part draws something different, that hostile saved values are cleaned, and that the random choice never picks a locked part. Then look at it on all four buddies at the small sizes (28 and 44 px), not only the big editor picture.

## Where things are in the code

| What | File |
| --- | --- |
| The parts, reading a saved choice safely, the unlock rules, the screen-reader description | `src/lib/avatar.js` |
| Drawing the picture (one small inline SVG, no images to load) | `src/components/Avatar.jsx` |
| The editor page (`/profile`), including "Try it on" | `src/components/Profile.jsx` |
| What each level opens, in words (level card, XP guide, level-up message) | `src/lib/avatar.js` (`UNLOCKABLE`, `nextUnlock`), `src/lib/xpGuide.js`, `src/lib/levelUp.js` |
| Where it shows: top bar, level card, mentor screens | `src/components/Nav.jsx`, `src/components/game/LevelCard.jsx`, `src/components/Mentor/ui.jsx` |
| What the mentor API sends | `src/lib/mentorInsights.js` (the `avatar` field is cleaned on the server too) |
| Tests | `tests/avatar.test.mjs`, `tests/levelUp.test.mjs`, `tests/xpGuide.test.mjs`, `tests/mentorInsights.test.mjs`, `tests/mentorApi.test.mjs` |

## Not built

Parts for levels beyond 10, seasonal parts, buddies that react to a streak, a buddy on the Daily 5 share card, and any kind of upload. The first three are small and safe. The last should only come with a plan for moderation and for children's data.
