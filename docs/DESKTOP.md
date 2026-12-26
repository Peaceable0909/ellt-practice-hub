# The desktop layout

On a phone the app is one column. On a computer screen it used to be the same narrow column in the middle of a wide window, which looked like a phone app stretched onto a monitor. From **1000px** up, which is the width where the top nav takes over from the bottom bar, the screens now use the width of the window. Below 1000px (phones, tablets held upright, the Android app) nothing changed: each screen is the single column it always was, with its parts in the same order.

## What changes from 1000px up

| Screen | On a computer |
| --- | --- |
| Today | The plan in a main column; the level, today's goal, the next lesson and the Daily 5 in a side column. |
| Learn | The path in a main column; "Up next" and the revision list in a side column that stays in view while the path scrolls (when the window is at least 760px tall). |
| Progress (Overview) | Level, recent XP and achievements in a main column; the skill numbers and the 7-day chart beside them (they stay in view when the window is at least 900px tall). |
| A listening test | The audio player in a column of its own that stays in view while the questions scroll. (A reading test already had its passage beside the questions.) |
| The Daily 5 page | A wide welcome: the words on the left, the mascot on the right. The quiz and the result stay in one column. |
| A study guide | The text in a reading column, with "In this guide" and a short "Practise on ELLTPulse" box beside it, which stay in view. |
| Every public page | The header and the footer use the width of the site (1100px, like the app); the footer links sit in four columns. The text of an information page keeps its reading width. |

Lessons, the sign-in screen, Profile, Plan and the writing and speaking tests are focused, one-task screens, so they stay one column on purpose.

## How it is built

- `src/index.css`, the "DESKTOP LAYOUT" part: `app-narrow` (a phone-width screen), `dt-wide` (lets it use the width of the app from 1000px up), `dt-split` with `dt-top`, `dt-main`, `dt-rail`, `dt-foot` (a main column beside a side column), `dt-sticky` (the side column stays in view), `pg-cols` (Progress) and `lt-cols` (a listening test).
- `src/components/game/public-shell.css`, `src/components/game/play.css` and `src/components/topics/topics.css` hold the same kind of rules for the public pages.
- **The parts of a screen are written in the order a phone shows them** (header, plan, side parts, footer). The columns are made by CSS, so the order of the page, for a screen reader or the Tab key, is the same on every device.
- Every rule that makes columns sits inside `@media (min-width: 1000px)`, the same breakpoint as the top nav (`Nav.jsx`), `.det-bar`, `.profile-bar` and `.learn-toast`. If that number ever changes, change it everywhere. `tests/desktop-layout.test.mjs` fails if a column rule can reach a phone, if a block uses another width, or if the order of the parts is changed.
- A side column that stays in view (`position: sticky`) must be shorter than the window, or its bottom could not be reached. That is why Learn's is limited to three rows (`MAX_REVIEWS_SHOWN`) and why the sticky rules only apply to tall enough windows.

## Adding a two-column screen

1. Give the page `className="app-container app-narrow dt-wide"` (or leave `app-container` if it is already wide).
2. Write the parts in phone order inside `<div className="dt-split">`: `dt-top`, then `dt-main` and `dt-rail` (in the order a phone should show them), then `dt-foot`.
3. Check the page at 390, 768, 999 and 1000 pixels wide and at 1440 or more. The first three must look exactly as before.

## How it was checked

The old and the new build were opened in a real browser at 390, 768 and 999 pixels wide, on every screen (signed out and signed in, with and without a study plan), and the pictures were compared pixel by pixel: nothing differed apart from a chart that animates by itself. At 1000, 1280, 1440 and 1920 pixels (and in dark mode) the screens were looked at one by one.
