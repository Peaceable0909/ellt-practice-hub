# Friends in the weekly league

Stage 2 of the social layer (stage 1 is the [weekly league](LEAGUE.md)). A student who is in the league can add other students as **friends**. Friends see each other on a private **friends board**, ranked by this week's XP, and nobody else can see who a student's friends are.

It is optional, it only works between students who joined the league, and it needs one more SQL step (below). Until that step is done the league looks and works exactly as before: no tabs, no error, nothing about friends.

## What a student sees

- A **League | Friends** switch at the top of the league page (address `/league`, the Friends tab is `/league?tab=friends`). A small red number on **Friends** is how many requests are waiting for an answer. The same number shows on the Today card ("2 friend requests are waiting"), and the card then opens the Friends tab.
- **Friends this week:** the student and their friends, ranked by this week's XP, with the league each one is in and a line such as "You are 3rd of 3 this week. Earn 31 more XP to pass Brave Husky 42." With no friends yet it says how to add one.
- **Friend requests:** the students who asked, with a tick (accept) and a cross (decline). **Waiting for an answer:** the requests the student sent, each with a take-back button.
- **Add a friend:** one box that takes a **friend code** (the student's public id shown in two halves, for example `abcd 2345`) or an exact **league name**. Capitals, spaces, - and _ do not matter. The box tells the student what is wrong while they type, and the button stays off until the text could be a code or a name.
- **Your friend code:** big and easy to read, with **Copy code** and, on phones that have it, **Share**. The share link is `/league?friend=<code>`: opening it puts the code in the box and says "A friend shared this code with you. Check it, then send the request." It never sends the request by itself.
- **Who can add you:** a switch, "Let other students send me friend requests". When it is off nobody can find the student to add them. Friends stay, and the student can still add others.
- **Blocked students:** only shown when there are any, each with an Unblock button.
- **Tap any name** on the league board (or in the lists above) to open a small window about that student: their league name, league and XP, how they relate to you, and the buttons that make sense (Add friend, Take back request, Accept and Decline, Remove friend, Unblock), plus Block and **Report name**. Removing and blocking ask first.

## The rules

- A friendship needs a request and a yes. If two students ask each other at the same time, the second request makes them friends.
- **Decline is silent.** The student who asked is not told. They can ask again; **Block** and the switch above are the shields.
- **Block** removes any friendship and any request between the two, stops the other student from sending new ones, and does not tell them. The block stays if the blocked student leaves the league and joins again. It goes if the blocker leaves.
- Finding someone who is not there looks the same as finding someone who blocked you, switched requests off or was removed from the league: one plain answer ("We could not find a student with that code or name. Check it, or ask them to add you instead."). Nobody can use the box to find out who blocked them.
- **Limits** (`FRIENDS` in `src/lib/friends.js`): 50 friends, 20 requests waiting for an answer, 50 requests shown at once, 100 blocks. A student whose friends list is full is told, and so is a student who tries to add someone whose list is full.
- Friends see exactly what every league member sees: the league name, the buddy picture, the league and this week's XP. A friend never sees a real name, an email address, a score or an answer. Requests carry no text.
- A student the owner **removed** from the league disappears from every friends list and board, and the requests they sent are deleted. Their friendships, and the requests others sent them, are kept, so **Restore** brings everything back.
- Leaving the league deletes the student's friends, requests, blocks and setting. Deleting the account does too ([ACCOUNT.md](ACCOUNT.md)).

## Switch it on (about a minute, once, after the league step)

1. The league must be set up first ([LEAGUE.md](LEAGUE.md): `docs/sql/league.sql`).
2. Supabase → SQL Editor → New query → paste `docs/sql/friends.sql` → Run. It says "Success. No rows returned". The Admin **System** screen shows the same text with a **Copy** button, but only once the league step is done and friends are still missing. It is safe to run twice and never deletes anything.
3. That is all. The Friends tab appears on the league page within a minute (the server remembers "not set up yet" for up to a minute so a missing table is not asked about on every call). Until step 2 nobody sees an error.

The Admin **System** screen has a "Friends tables" row and a "Friends in the league" row. **Switch it off** by setting `LEAGUE` to `off`, which closes the whole league, friends included. There is no separate switch for friends alone.

## What is kept

Four tables, none readable from a browser (only the server, with the service key, can read or write them). They hold account numbers and times, no names and no messages:

- `friend_links`: one row for each friendship (the two account numbers, the smaller first, and when it began).
- `friend_requests`: who asked whom, and when. A row is deleted when it is accepted, declined, taken back, or when either student leaves the league.
- `friend_blocks`: who blocked whom, and when.
- `friend_prefs`: a row exists only for a student who switched requests off.

The rows point at the league membership, so leaving the league removes them. `src/lib/account.js` lists them too, so deleting an account does not depend on that ([ACCOUNT.md](ACCOUNT.md)). The Admin area does not show friendships: the owner sees only the two System rows and can **remove** a student from the league, which also deletes the requests that student sent. The [privacy page](../src/components/game/Privacy.jsx), the [terms](../src/components/trust/Terms.jsx) and the [help centre](../src/components/trust/Help.jsx) say the same in plain words.

## The free plan

Friends ride on the league's endpoint (`/api/league`, no new route). The friends tab's data comes with the board call, so a student opening the page makes one call. Every action (add, accept, decline, take back, remove, block, unblock, settings) answers with the fresh Friends view so the page needs no second call. Tests hold the outgoing requests of one call: **adding a friend about 17 (at most 25), a board with friends at most 14, the short answer for the Today card at most 7**, against the free plan's 50 per request. A friends list of 50 still needs only a few requests (the members are read in chunks of 60). Friend actions share the league's brake: a student cannot send two calls less than 1.2 seconds apart (answer 429), so the page never fires two at once.

## Not built

- **Chat** is built as stage 3: friends only, opt-in, with report and block. See [CHAT.md](CHAT.md). A Message button in a friend's window and a chat tab appear once the chat step has been run.
- Telling a student when a request was declined, a friends-only league, seeing a friend's streak or lessons, push notifications about requests, and seeing friendships in Admin.

## Code and tests

- `src/lib/friends.js`: the rules (friend code, what is typed in the box, the limits, the Friends view, the standing line, the sentences). No network and no browser, shared by the server and the screens. `src/lib/friendsServer.js`: what the server does with them. `api/league.js`: the `friend` action, and the friends part of `board`, `join` and `rename`.
- `docs/sql/friends.sql` (also in `src/lib/friendsSql.js`; a test keeps the two identical): the tables, their locked-down permissions and indexes. It was run for real on PostgreSQL to check the keys, checks, cascades and the "league first" order.
- `src/lib/leagueApi.js`: how the browser asks (the `friends` option on the board call, and the `friend` action). `src/components/League/`: `Friends.jsx` (the tab), `Person.jsx` (the window), `useFriendAction.js`, and the tabs in `index.jsx`. `src/components/Admin/System.jsx` shows the two rows and the setup box.
- `tests/friends` (the rules), `friendsApi` (the server against a stand-in for Supabase: who may do what, every rule above, the answers an outsider could use to find out about someone, the number of calls, nothing private in any answer), `friendsScreens` (every screen and window drawn), `adminLeague` and `adminScreens` (the owner's side), `account` (deletion).
