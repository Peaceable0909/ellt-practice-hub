# The weekly league

An optional board where students compete for the week, a little like the leagues in Duolingo. A student picks a **league name** (never their real name) and joins a board of up to 30 students. The XP they earn from lessons, practice and the Daily 5 between Monday and Sunday decides their place. When the week ends the top of each board moves up a league, the bottom moves down, and everyone starts again from nothing.

This is **stage 1** of the social layer. Following friends (stage 2) and a small friends-only chat (stage 3) are planned and **not built** (see the end of this page).

## What a student sees

- **Today** has a Weekly League card: an invitation until they join, then their league, rank, XP and time left. The account menu has a **Weekly League** row too. The address is `/league`.
- **Joining** asks for a league name (3 to 16 characters: letters, at most 4 numbers, spaces, - and _). A name such as "Brave Husky 42" is suggested and the student can type their own. A "How it works" box next to it says in five lines how XP, boards, moving up and down, new leagues and resting work. These names are refused, each with a plain message: rude words (also when typed like sh1t, fuuuck or f u c k), names that look like staff or the site (admin, mentor, teacher, ELLTPulse and similar), web and chat words (http, www, WhatsApp, Instagram and similar), more than 4 numbers (so no phone number), and a name someone already has (capitals, spaces and dashes do not make it different). Email addresses and web addresses cannot be typed at all, because @ and . are not allowed. The word lists are a first line only: the report flag and the owner are the second.
- **The board** lists the students on the same board with their buddy, league name and XP for the week, highest first. The student's own row is marked. The top of the board has a green "moving up" zone and the bottom a red "moving down" zone, with a short sentence saying what each means.
- **Rules at the end of the week:** the top third of a board (at most 10) moves up a league, but only with at least 50 XP, so a quiet week never wins. The bottom sixth (at most 5, on boards of 6 or more) moves down. Nobody moves down from Bronze, or up past the highest league that is open. The next week's boards are new: the students in each league are shuffled and split into boards that are as even as possible (31 students make boards of 16 and 15, not 30 and 1).
- **Leagues open as students join:** Bronze first, then one more for every 15 students, up to seven (Bronze, Silver, Gold, Sapphire, Ruby, Emerald, Diamond). With 29 students there is one league; with 30 there are two. This keeps a small site from having empty boards.
- **Last week's result** stays on the league page for the whole week, for example "Last week you finished 3rd of 20 and moved up to Silver."
- **Resting:** someone who earns no XP for two weeks in a row is left off the boards until they practise again, so the boards are not full of people who stopped. They keep their league name.
- **Renaming** is allowed once a week.
- **Reporting:** every name but the student's own has a flag. It opens a short form (rude or offensive, pretending to be the team, shows personal details, something else) and says thank you. The student who is reported is never told who reported them.
- **Leaving** is a button on the league page. It asks first, then deletes the league name and every report about that name. Lessons, results and XP stay.

## What other students can see

Only: the league name, the buddy picture (a few ids from a fixed list), the league and this week's XP. Never a real name, an email address, a score, an answer or an account number. To report someone the page uses a random public id (8 letters and digits) that cannot be turned into an account by anyone but the owner.

## How the XP is worked out

On the server, from the practice results already saved in `ellt_test_results`, with exactly the rules of the level card (`src/lib/game.js`), for the UTC week. A student cannot type XP in: the page can only ask the server to look again (at most every 20 seconds per student), and a single day is capped at 1,000 XP, far above a real day, so a made-up row cannot win. The browser asks for a refresh when the board opens and about 4 seconds after a student finishes practice (only if they are in the league).

## The week

Weeks run **Monday 00:00 to Sunday 23:59 UTC**. In Nigeria (UTC+1) that is 1 am Monday to 12:59 am the next Monday. The screens show the time left from the server's clock, so a phone with a wrong clock still shows the right countdown.

There is **no timer**. The first league request after Monday 00:00 UTC closes the old week: it reads every member, works out who moves where (`settleWeek` in `src/lib/league.js`) and writes everything back in one database step (`league_apply_week`). If two students ask at the same moment, the database lets only one of them close the week. A close that fails is simply tried again by the next request.

## Switch it on (about two minutes, once)

1. **The service key.** The league uses `SUPABASE_SERVICE_ROLE_KEY`, like the mentor tools and Admin. If those work, it is set.
2. **The tables.** Supabase → SQL Editor → New query → paste `docs/sql/league.sql` → Run. The Admin **League** and **System** screens show the same text with a **Copy** button while the tables are missing. It is safe to run twice and it never deletes anything.
3. That is all. The league card appears on Today for signed-in students. Until step 2 is done the league is simply not shown, and nobody sees an error.

**Switch it off:** add `LEAGUE` = `off` (Text) in Cloudflare → Settings → Variables and Secrets and deploy. The cards and the page disappear, the data stays, and nothing else changes. Remove the variable (or set it to anything else) to switch it back on.

## Moderation (Admin → League)

The owner sees the reported names, most reported first, with the reasons and when the reports came (never who sent them), and everyone in the league. For each name the owner can **Reset name** (a plain name such as "Learner 4821", the reports closed, and a week before the student can change it), **Remove from league** (off every board, cannot leave and join again, the reports closed), **Restore**, or **Dismiss reports**. Each action is one line in the history on the System screen. [ADMIN.md](ADMIN.md) has the details. A viewer (a mentor while `ADMIN_EMAILS` is not set) can look but not act.

Things a student can do to the owner's workload are limited: a student can have at most 20 open reports, reporting the same name twice does nothing new, and a student cannot report themselves.

## What is kept

Three tables, none readable from a browser (only the server, with the service key, can read or write them):

- `league_members`: one row per student who joined: the account id, the public id, the league name, the buddy, the league and board, the XP for the week and when it was last looked up, how many weeks in a row had no XP, last week's result, whether the owner removed them, when they joined and last renamed.
- `league_reports`: who reported which name, the name as it was, the reason, when, and whether the owner has dealt with it. Reports about a student are deleted when they leave; reports they sent and reports about them are deleted with their account.
- `league_state`: one row: the current week and how many leagues are open.

Deleting an account removes all of it ([ACCOUNT.md](ACCOUNT.md)). The [privacy page](../src/components/game/Privacy.jsx), the [terms](../src/components/trust/Terms.jsx) and the [help centre](../src/components/trust/Help.jsx) say the same in plain words; if the league changes what is shown or kept, change them in the same pull request. For Google Play see the user-generated content note in [PLAY.md](PLAY.md).

## The free plan and bigger sites

Normal calls are small: at most 8 outgoing requests and a fraction of a millisecond of processing. The one heavy moment is the week close, measured with a stand-in database on an ordinary computer: about 3 ms for 100 to 600 students, 7 ms for 3,000 and 29 ms for 10,000. The free Cloudflare plan allows 10 ms, so **about 3,000 students is the safe size** ([CLOUDFLARE.md](CLOUDFLARE.md)). Past that, switch on the $5 plan. The close reads 1,000 students per request and at most 10 requests, so 10,000 students is the most this version can close; a bigger league needs a second pass in `ensureWeek`.

## Not built

- **Following and friends** (stage 2): friend requests, a friends list and a friends-only board, using the public id.
- **A small chat** (stage 3) between friends only, with report and block, an Admin screen for it, and updated terms and privacy text. Students may be minors, so it will be opt-in and private by default.
- Streak and achievement leagues, a "league of my school or class", prizes, and push notifications about the week's end.
- A fresh start for someone the owner removed: **Restore** puts the student back on the league and board they had, and the next close mixes them in with everyone else.

## Code and tests

- `src/lib/league.js`: every rule (the week, leagues, weekly XP, the end-of-week moves, board layout, names and the filter, report reasons, the Admin view). Plain code with no network and no browser, shared by the server and the screens. `src/lib/leagueServer.js`: what the server does with them. `api/league.js`: the student endpoint (also in `worker/router.js`). The owner's actions are `league`, `league_act` and `league_dismiss` in `api/admin.js`.
- `docs/sql/league.sql` (also in `src/lib/leagueSql.js`, so the Admin screens can show it; a test keeps the two identical): the three tables, their locked-down permissions and the week-close function.
- `src/lib/leagueApi.js`: how the browser asks (one shared answer, the server's clock). `src/components/League/` (the page, the Today card and their parts), `src/components/Admin/League.jsx` (the owner's screen).
- `tests/league` (the rules), `leagueApi` (the server, against a stand-in for Supabase: who may ask, what is written, what others can see, the week close, races, the number of calls), `leagueScreens` (every screen drawn), `adminLeague` and `adminScreens` (the owner's side), `account` (deletion) and `worker` (the route).
