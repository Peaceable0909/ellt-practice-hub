# Chat between friends

Stage 3 of the social layer (stage 1 is the [weekly league](LEAGUE.md), stage 2 is [friends](FRIENDS.md)). Two students who are friends in the league can send each other short text messages. It is optional, it is **off for every student until they turn it on**, it only works when **both** students have turned it on, and it needs one more SQL step (below). Until that step is done the league and friends look and work exactly as before: no Chat tab, no error, nothing about chat.

Students may be minors, so everything is built to be private by default: friends only, no strangers, no pictures, no links, no phone numbers, a Report button and a Block button in every chat, and an owner who can switch chat off for one student.

## What a student sees

- A **League | Friends | Chat** switch at the top of the league page. The Chat tab is `/league?tab=chat`, and an open chat is `/league?tab=chat&chat=<friend code>` (so the browser's Back button goes from a chat to the list). A small number on **Chat** is how many friends wrote to the student and have not been read yet. The same number is on the Today card ("2 friends have written to you"), and the card then opens the Chat tab. A waiting friend request comes first: the card opens the Friends tab while one is waiting.
- **Before chat is on:** the tab says what chat is, gives four short points (only friends can write to you, text only, what is kept and for how long, who can read it and that chats are not end-to-end encrypted) and has one button, **Turn on chat**. The rules are in the side panel (below the tab on a phone). Nothing else is shown.
- **Your chats:** the friends who have chat on, the ones who wrote to the student first, each marked "New message" with a dot. **Friends who have not turned on chat** are named below, with no way to open them. With no friends the tab says so and offers **Add a friend**. On the right (below on a phone) are the chat rules and a **Chat is on** switch that turns chat off again.
- **A conversation:** a back arrow, the friend's name (it opens the same small window as everywhere else: Message, Remove friend, Block, Report name), and a flag. Messages are listed oldest first with a line for each day ("Today", "Yesterday", "Monday 28 December") and the time on each message, the student's own on the right. The newest message is in view when the chat opens and after the student sends one, and a student who scrolled up to read is not pulled down by a new message. The box takes up to 300 characters, says "Text only. No links, phone numbers or email addresses." and tells the student the reason on the spot when a message is refused.
- **The flag** at the top of a chat reports the friend's messages. It is only there once the friend has written something (the server also refuses a report when none of the last 12 messages is from the friend), and only while the two can chat. It opens a short window: five reasons, what the team receives (a copy of the last 12 messages) and that the friend is not told who reported them.
- **When the two cannot chat right now** (the friend turned chat off, or the team turned it off for one of them) the box for writing is replaced by the reason. A chat that is already open keeps showing what is on the screen until the student leaves it. Opening it again shows only the reason: the messages are hidden, not deleted, until both students have chat on. If the friendship ended while a chat was open, the screen says "You are not friends any more" and the chat is gone.
- **Message** is the first button in the window for a friend (tap any name, on the league board, the Friends tab or at the top of a chat). A friend's row on the Friends tab says "new message" when they wrote.
- **Keeping it fresh:** an open chat looks for new messages soon after something happens and less and less often while nothing does (after 6, then 10, then 20 seconds, then every 40). It does not look at all while the page is hidden, and it stops after 15 minutes without a tap or key press. Touching the page again looks straight away. Nothing is stored on the device: the messages live in memory while the chat is open.

## The rules

- **Both students must have turned chat on**, and both must be friends. When a chat is opened, a student who is not a friend, does not exist or has left the league all get the same answer, "You are not friends with that student.", and no name, so the call cannot be used to look people up.
- **Text only, 300 characters at most.** A message is tidied (line breaks and runs of spaces become one space, hidden characters go) and refused, with a plain sentence, if it is empty, too long, repeats one character ten times or more, or:
  - shares a way to reach someone outside the chat: an email address, a link or web address, an @username, a phone number (also written with spaces, dashes or words), or "add me on WhatsApp" and the like;
  - contains a word from the word list. The list works on whole words so ordinary words are not caught by accident (Scunthorpe, class, cocktail, assess), and it sees through letters swapped for numbers or signs (sh1t), repeated letters (fuuuck) and spaced-out letters (f u c k).
- This is a **first line, not a promise**. A word list cannot catch everything, so every chat has a **Report** button and a **Block** button, and the owner can switch chat off for a student.
- **Limits on the server** (`CHAT` in `src/lib/chat.js`): 12 messages a minute to one friend; the same text twice in a row inside 20 seconds is refused; a student can have 20 reports waiting for the team, and only one open report about one person; calls closer together than half a second are the page asking twice, and are answered with a short wait.
- **The newest 100 messages for each pair of friends are kept.** A database function deletes older ones as new ones arrive, so a chat never grows. A student cannot delete a single message. Ending the friendship deletes the whole chat.
- **Chat off** hides every chat from both students until both have it on again. It does not delete anything.
- **Block** (the Friends tab, or the window at the top of a chat) ends the friendship, and with it the chat, and stops the other student from asking again.
- **A report** keeps a copy of the last 12 messages in that chat, with the two league names, at that moment. The student who was reported is never told who reported them. A second report about the same person while the first is open is answered with "you already have a report waiting".
- **The owner can turn chat off for one student** (a ban). They cannot send, read or switch chat back on, until the owner gives chat back, and even then it stays off until they switch it on. Friendships and league place are not touched. Turning chat off also closes every open report about that student.
- **What goes when:** a chat goes with the friendship (remove a friend, block, either student leaves the league); a student's chat setting goes when they leave the league; everything goes when an account is deleted ([ACCOUNT.md](ACCOUNT.md)). A report goes with the account of either student.

## Switch it on (about a minute, once, after the friends step)

1. The league and friends must be set up first ([LEAGUE.md](LEAGUE.md): `docs/sql/league.sql`, then [FRIENDS.md](FRIENDS.md): `docs/sql/friends.sql`).
2. Supabase → SQL Editor → New query → paste `docs/sql/chat.sql` → Run. It says "Success. No rows returned". The Admin **System** screen shows the same text with a **Copy** button, but only once the friends step is done and chat is still missing. It is safe to run twice and it never removes a table or a column.
3. That is all. The Chat tab appears on the league page within a minute (the server remembers "not set up yet" for up to a minute so a missing table is not asked about on every call). Until step 2 nobody sees an error, and nobody sees a word about chat.

**Switch it off:** add `CHAT` = `off` (Text) in Cloudflare → Settings → Variables and Secrets and deploy. The Chat tab, the Today line and every chat call disappear (the calls answer "not open"), the data stays, and nothing else changes. Remove the variable to switch it back on. `LEAGUE` = `off` closes the whole league, friends and chat included. The Admin **System** screen has a "Chat tables" row and a "Chat between friends" row.

## Moderation (Admin → League)

Below the league part of the **League** screen is **Chat between friends** ([ADMIN.md](ADMIN.md) has the details):

- **Two numbers:** chat reports waiting and students chat is turned off for.
- **Reported messages**, oldest first: the reported student (name, buddy), the reason, who reported them (never shown to the student), when, and the **copy of the last messages** with the reported student's lines marked. Messages are drawn as plain text, so a message with markup in it cannot do anything.
- **Turn chat off for them** (asks first) and **Close report** (changes nothing, for a report that was a mistake). **Give chat back** for the students in the list "Chat turned off by you".
- Only an owner (`ADMIN_EMAILS`) can act. A viewer sees the reports and gets no buttons. Each action is one line in the history on the System screen (the league name, never the message text).
- The owner does not read chats. The Admin area has no screen for them: the only messages the owner ever sees are the copy that comes with a report.

## What is kept

Four tables, none readable from a browser (only the server, with the service key, can read or write them):

- `chat_prefs`: a row for each student who has switched chat on, or whom the team turned chat off for: on or off, turned off by the team or not, and when it changed.
- `chat_messages`: one row for each message: the two account numbers of the friendship (the smaller first, as in `friend_links`), who sent it, the text (1 to 300 characters) and the time.
- `chat_threads`: one row for each friendship that has messages: when the last one was written, who wrote it, and when each student last opened the chat. This is what makes "new message" work.
- `chat_reports`: who reported whom, the reason, when, whether the owner has dealt with it, and the copy of the last 12 messages with the two league names.

The rows point at the friendship and the league membership, so ending a friendship or leaving the league removes them. `src/lib/account.js` lists them too, so deleting an account does not depend on that ([ACCOUNT.md](ACCOUNT.md)). The [privacy page](../src/components/game/Privacy.jsx), the [terms](../src/components/trust/Terms.jsx) and the [help centre](../src/components/trust/Help.jsx) say the same in plain words; if chat changes what is shown or kept, change them in the same pull request. For Google Play see the user-generated content note in [PLAY.md](PLAY.md).

## The free plan

Chat has its own endpoint, `/api/chat` (opening a chat, sending, reporting; added to `worker/router.js`), and borrows the league's: the chat switch is the `chat_set` action of `/api/league`, and the chat facts (which friends have chat on, who wrote) come with the board call. Measured with the stand-in database, on an ordinary computer (the stand-in does its own work in the same process, so the real figures are lower): opening a chat with 100 messages about **0.5 ms**, a look for news **0.25 ms**, sending **0.3 ms**, the league board with Friends and Chat **0.3 ms** and the short answer for the Today card **0.15 ms**, against the **10 ms** the free plan allows. Outgoing requests are held by tests to at most 9 for opening, sending or reporting, 17 for the league page's board call and 10 for the Today card, against the 50 allowed.

What can add up is the **number of calls**, because every look for news is one of the **100,000 a day** the free plan counts for the whole Worker ([CLOUDFLARE.md](CLOUDFLARE.md)). A chat that is open and quiet makes about 18 calls in 10 minutes, and one where friends are writing to each other up to 100 (one every 6 seconds). Estimating generously, 100 students each chatting for 10 minutes a day make **about 2,000 to 10,000 calls a day**, between 2 and 10 percent of the allowance. If the site comes close, set `CHAT` to `off` or move to the $5 plan (10 million a month).

## Honest limits

- **Not end-to-end encrypted.** Messages are text in the Supabase database, like everything else on the site. Only the person who runs the site can open the database, and the site has no screen for reading chats, but a chat is not a safe place for anything private. Every page that mentions chat says so.
- **The word list is a first line.** It cannot catch misspellings that people invent, other languages, hints or things said over several messages. Reports and blocks are the real protection, and a report is read by a person.
- **A report is a snapshot.** It holds the last 12 messages at the moment of the report, not what was said before or after, and not a message that was already deleted by the limit of 100.
- **No push, no emails.** A student finds out about a message when they open the site: the number on the Chat tab and on the Today card is as fresh as the page. An open chat looks every 6 to 40 seconds, so a reply can take up to 40 seconds to appear.
- **No age check.** The terms say 13 or older, and chat is only for friends the student added themselves, but the site cannot check anyone's age.
- **One message cannot be deleted,** and a block ends the friendship. There is no "mute".
- **The team can turn chat off for a student,** but cannot see a student's chats to decide. A report is how the team learns about a problem.

## Not built

- Pictures, voice, files, links, reactions, typing marks, read marks, group chats, search in a chat, deleting one message, and muting a friend without blocking them.
- Push notifications or emails about a new message.
- An Admin screen that reads a chat on request, and automatic action on reports.

## Code and tests

- `src/lib/chat.js`: the rules (the limits, the word list and contact checks, who may chat, the unread marks, the poll timing, the report copy, the Admin view, the day lines). No network and no browser, shared by the server and the screens. `src/lib/chatServer.js`: what the server does with them. `api/chat.js`: the endpoint, with three actions: `thread` (open a chat, or look for messages newer than the last one the page has), `send` and `report` (also in `worker/router.js`). `api/league.js`: the `chat_set` action and the chat part of `board`. The owner's actions are `chat`, `chat_dismiss` and `chat_ban` in `api/admin.js`.
- `docs/sql/chat.sql` (also in `src/lib/chatSql.js`, so the Admin screen can show it; a test keeps the two identical): the four tables, their locked-down permissions and the function that keeps the newest 100 messages. It was run for real on PostgreSQL to check the keys, checks, cascades, the order of the steps and the trimming.
- `src/lib/chatApi.js`: how the browser asks and keeps a chat fresh. `src/components/League/Chat.jsx` (the tab, the list and the conversation), `Person.jsx` (the Message button), `Card.jsx` (the Today line) and the tabs in `index.jsx`. `src/components/Admin/ChatReports.jsx` and `System.jsx` are the owner's side.
- `tests/chat.test.mjs` (the rules), `tests/chatApi.test.mjs` (the server against a stand-in for Supabase: who may read whose messages, every refusal, what an outsider could find out, the number of calls, nothing private in any answer), `tests/chatScreens.test.mjs` (every screen drawn, the helpers of the browser side), `tests/chatWording.test.mjs` (the privacy page, the terms, the help centre and these guides against the limits in the code), `tests/adminChat.test.mjs`, `tests/adminApi.test.mjs` and `tests/adminScreens.test.mjs` (the owner's side), `tests/account.test.mjs` (deletion) and `tests/worker.test.mjs` (the route).
