# The Admin area

`https://elltpulse.com/admin` is the owner's control room: who is joining, who is practising, what is happening right now, and the power to write to people and look after accounts. It sits above the [mentor tools](../README.md#mentor-tools) (`/mentor`): a mentor looks after students, the owner looks after the whole site.

Everything is checked on the server (`api/admin.js`). The browser only decides what to show, so nobody can reach this area, or anything it does, by editing the page.

## Switch it on (about two minutes)

1. **Check the service key.** The mentor tools and "Delete my account" already use `SUPABASE_SERVICE_ROLE_KEY`. If those work, it is set. Without it the Admin area opens, says what is missing and shows nothing.
2. **Say who the owner is.** Cloudflare → Workers & Pages → `ellt-practice-hub` → Settings → Variables and Secrets → Add:
   - Type **Text**, name `ADMIN_EMAILS`, value: the email address you sign in to ELLTPulse with. Several people: separate the addresses with commas.
   - Save and deploy. Type the address into the dashboard yourself; it is deliberately not written anywhere in this repository.
3. **Open it.** Sign in to ELLTPulse with that address. The account menu (your picture, top right) now has an **Admin** row, and `/admin` opens.
4. **Optional, once:** private notes, the "what admins did" history, **Send later** and the **visit counter** need three small tables and one function. Supabase → SQL Editor → New query → paste `docs/sql/admin.sql` (the **System** tab shows the same text with a Copy button) → Run. It is safe to run twice and it never deletes anything. Without it everything else works; each screen that needs it says so and shows the same box.
5. **Optional, for the timed jobs:** **Send later** and the **morning summary** run on a timer. Add `CRON_ENABLED` = `true` (Text) and `CRON_SECRET` (a Secret, any long random text) in Cloudflare, then deploy. The timer is the Cloudflare Worker's, so these two jobs work on the Worker only ([CLOUDFLARE.md](CLOUDFLARE.md)). The **System** tab says whether they are on.

## Who can do what

| Who | What they get |
| --- | --- |
| **Owner**: confirmed address listed in `ADMIN_EMAILS` | Everything below. |
| **View only**: a mentor, while `ADMIN_EMAILS` is not set | Every screen to look at, a "View only" notice, and no way to email people or change an account. They can send a preview of an email to themselves. |
| **Everyone else** | `/admin` says "This area is for the site owner". The page tells them nothing else. |

Once `ADMIN_EMAILS` is set, only the people on it can open Admin: the mentors who are not on it lose the view-only access. Owners are always treated as mentors as well (their addresses are added to the mentor list), so they can use `/mentor` too, are never counted as students and never receive the student progress emails.

## The eight screens

- **Overview.** Eight numbers (people, new this week, practised this week, practice done this week, how many of this month's joiners started, full course paid or gifted, writing and speaking this week, study plans), five "Worth a look" tiles (never practised, gone quiet, not confirmed, blocked, emails off) that each open the matching list, three charts for the last 30 days (new people, people practising, practice done), what people practise, the newest people and the latest practice. Staff are left out of every learner number and the page says how many accounts that is.
- **New people.** Everyone who joined in the last 30 days, with whether they confirmed their address and started practising.
- **People.** Every account. Search by name, email address or account number; filter (joined this week or month, practised this week, not started, quiet, not confirmed, full course, emails off, blocked, staff); sort (newest, last practised, last signed in, most practice, name, email); 25 a page. **Download list (CSV)** saves every account for a spreadsheet: it holds email addresses, so keep it private and delete it when you are done. Cells that start with a formula sign are made harmless. **Email this group** opens the Email screen with that group chosen.
- **A person** (tap anyone). When they joined, last signed in and last practised, how they signed up, whether the address is confirmed, the full course, email choices, welcome email, study plan, streak and exam; their recent practice and latest writing and speaking work; and what you can do (below).
- **Activity.** The newest things that happened: people joining, signing in and practising, day by day, newest first. Staff are left out until you switch them on. **Show older** goes back in time.
- **Email.** Write to a group or to one person, now or at a set time, and switch your own morning summary on or off (below). The emails waiting to go out are listed here.
- **Visits.** How often the site was opened and from where (below).
- **League.** The names students chose for the weekly league, the names other students reported, the chats that were reported, and what you can do about them (below).
- **System.** What is switched on and what is missing, in words: your access, the database tables, the email sender, the reply address, the site address, the unsubscribe links, the automatic emails, how many emails are left today, the daily job, **emails for later**, the **morning summary**, the **visit counter**, the **weekly league** (on, off or waiting for its tables), AI feedback, payments, the ad. It shows yes or no, never a secret. Under it, the last things admins did.

## Writing to people

The **Email** screen sends a short announcement in the same design as the other ELLTPulse emails.

1. **Who is it for?** Twenty groups, in five sets: **People** (everyone, joined this week, joined this month, not started yet), **Practice** (practised this week, quiet for 7 days or more, practising most days, doing Learn lessons, writing or speaking), **Exam date** (exam in 7 or 30 days, exam just passed, no exam date), **Study plan and course** (have a study plan, no study plan, full course) and **Account** (not confirmed, emails off, blocked, staff). The same groups filter the **People** list, and each group's **Email this group** button opens this screen with it chosen. The count shown is people who can actually be reached. The exam groups use the date a student typed into the app.
2. **Subject and message.** Write `{name}` where the first name should go (it falls back to "there"). Optional button: pick a page of the app and the words on it.
3. **Preview.** Exactly what will be sent, drawn in a sealed frame.
4. **Send me a test.** Goes only to your own address, with `[Test]` in the subject. Do this first.
5. **When should it go out?** **Right now** (the default) or **At a set time** (below).
6. **Send to N people**, then **Yes, send now**. It goes out in batches of 25 with a progress line and a **Stop** button. When it ends you see how many were sent, skipped or failed, and a button to try the ones that failed again.

What the server does for every email, whatever the screen says:

- Looks each address up by account number itself; the browser never sends an address.
- Skips addresses that are not confirmed, blocked accounts and people who unsubscribed.
- Puts the person's own **Unsubscribe** link in the email (opening it never unsubscribes anyone; the person has to press the button on the page it opens). Unsubscribing stops progress emails and news, not sign-in or password emails.
- Sends at most 25 per request and 500 a day per owner. **Google's own limit is usually lower**: about 100 a day from a free Gmail address, about 1,500 from Google Workspace ([EMAIL.md](EMAIL.md)). When Google stops, the screen says how many went and how many are left.
- Never sends the same email twice. Send the same words to the same group again within three days and everyone who already has it is skipped, so the way to finish a group that Google cut short is simply to send it again the next day. Change a word and it counts as a new email: people who got the first would get this one too.
- Writes one line in the Admin history (subject, group, how many), and no addresses.

### Send later

Choose **At a set time** and pick a date and a time on your own clock (the box starts at tomorrow, 9 in the morning). The button becomes **Schedule for N people**. What happens:

- **Who gets it is fixed when you press the button**: the people in the group at that moment. Someone who joins before it goes out is not included. Everyone is checked again at the moment of sending: a person who has since been blocked, deleted, or has unsubscribed is skipped.
- **The time is rounded up to the next ten minutes**, because the timed job looks every ten minutes. It must be at least 15 minutes from now and at most 60 days ahead. At most ten emails can be waiting at once, which is a brake against a slip of the finger.
- **A big group takes a while.** The job sends 25 people per run, the same as one press of Send, so about 150 people an hour. The screen says how long a group will take. If Google's daily limit stops it, it carries on at the next run after the limit resets.
- **A late email is not sent.** If the job could not start it within 12 hours of its time (the timed job was off, say), it is marked **Did not go out** instead of arriving three days late. One that started but could not finish for 48 hours is stopped the same way.
- **The Email screen lists what is waiting** (**Emails for later**): each with where it has got to (Waiting, Sending 25 of 33, 30 sent, Did not go out, Cancelled) and a **Cancel** button for the ones that have not finished. Cancelling stops the rest; it cannot take back what was already sent.
- Nothing is sent unless the timed job is on (setup step 5). The Email screen says so when it is not, and the emails wait safely.
- Owners only. A person asking for one person's email always gets it right away: scheduling is for groups.

### The morning summary

A short email to each owner every morning at 05:00 UTC (6 am in Nigeria): how many people joined yesterday and have started, how many practised, the newest people by first name (never an email address), who has gone quiet or looks stuck, exams coming up in the next days, and any emails you have waiting for today. Times in it are UTC and it says so.

- It goes to every confirmed address in `ADMIN_EMAILS`. **Each owner can turn their own off** on the Email screen (**Your morning summary**) or with the link at the bottom of the email; neither affects the others.
- **Send me one now** sends one to yourself straight away, marked `[Test]`, so you can see it before tomorrow.
- It needs the timed job (setup step 5) and the email sender. Without them the card says what is missing.
- It is sent once a day per person: running the job twice does not send it twice.
- It carries no student email addresses and nothing that is not already on your Overview.

## The weekly league

The **League** screen is where reported names land (the league itself is explained in [LEAGUE.md](LEAGUE.md)).

- **Four numbers:** students in the league, names reported (with how many reports are waiting), people you removed, and how many of the seven leagues are open.
- **Reported names**, most reported first: the league name, the buddy, which league they are in, how many reports and why (rude, pretending to be the team, personal details, something else), and when the first and the latest came. Who sent a report is never shown, here or to the student.
- **Everyone in the league**, newest first, with a search box. Past 300 students the number says "300+" and the list shows the newest 300, everyone you removed and every reported name, however long ago they joined.
- **See person** opens the account behind a league name, so you can write to them or look at their account.
- **What an owner can do:**

| Button | What it does |
| --- | --- |
| **Reset name** | Gives the student a plain name such as "Learner 4821", closes the reports about them, and stops them changing it again for a week. Use it for a rude or misleading name. |
| **Remove from league** | Asks first. Takes them off every board and closes the reports about them. They cannot leave and join again, and they see a short note. Use it for someone who keeps breaking the rules. |
| **Restore** | Lets a removed student back in, under the same league name. |
| **Dismiss reports** | Closes the reports and changes nothing. Use it for a name that is fine. |

- A viewer (a mentor while `ADMIN_EMAILS` is not set) sees the names and gets no buttons.
- Everything you do is one line in the history on the System screen (with the league name, never an email address).
- At the bottom of the System screen, always there, is **Check the database locks (read-only, safe any time)**: a Copy button for `docs/sql/security-check.sql`. Paste it in Supabase's SQL Editor and press Run to get one table that says whether each table is locked the way the site expects ([SECURITY.md](SECURITY.md#the-database-check-supabase) says how to read it). It only reads.
- If the league tables do not exist yet, the screen says so and shows the one step to run (`docs/sql/league.sql`, with a Copy button). The same text is on the System screen.
- **Chat between friends** is the last part of this screen ([CHAT.md](CHAT.md), next section). **Friends** ([FRIENDS.md](FRIENDS.md)) are not shown here: the owner does not see who is friends with whom. The System screen has a "Friends tables" row and a "Friends in the league" row, and, once the league step is done and friends are still missing, a box with `docs/sql/friends.sql` and a Copy button. **Remove from league** also deletes the friend requests that student sent (their friendships stay for **Restore**).

### Chat between friends

Below the league names the **League** screen has **Chat between friends** ([CHAT.md](CHAT.md) explains the chat itself). It is only there once the chat step has been run (`docs/sql/chat.sql`; until then the screen says "Chat is not turned on yet" and the System screen shows the step with a Copy button).

- **Two numbers:** chat reports waiting, and students you turned chat off for.
- **Reported chats**, oldest first: the reported student (league name and buddy), the reason (rude or unkind, sexual or not suitable, asks for personal details or contact information, spam or advertising, something else), when it came, and **a copy of the last messages in that chat** with the reported student's own lines marked. It is a copy made at the moment of the report. Messages are drawn as plain text. Each report names the student who sent it, so you can judge it, and the student who was reported is never told who reported them.
- **See person** opens the account behind a league name.
- **What an owner can do:**

| Button | What it does |
| --- | --- |
| **Turn chat off for them** | Asks first. The student cannot send, read or switch on chat any more, and every open report about them is closed. Friendships, league place and everything else stay. They see a short note on the Chat tab. |
| **Close report** | Closes this one report and changes nothing about the student. Use it for a report that was a mistake or for a chat that is fine. |
| **Give chat back** | For students in "Chat turned off by you". Chat stays off until the student switches it on again themselves. |

- A viewer (a mentor while `ADMIN_EMAILS` is not set) sees the reports and gets no buttons. The buttons are owner-only on the server too: `chat_dismiss` and `chat_ban` in `api/admin.js` answer a viewer with the same "view only" message as the other owner actions (the report list itself is `chat`, and a viewer may read it).
- Each action is one line in the history on the System screen (`chat_off`, `chat_on`, `chat_dismiss`, with the league name, never message text).
- **There is no screen that reads chats.** The only messages you ever see are the copies that come with a report. Everything else stays between the two friends.
- The System screen has a "Chat tables" row and a "Chat between friends" row (On, Waiting for its tables, or Off when `CHAT=off`), and once the friends step is done and chat is missing, a box with `docs/sql/chat.sql` and a Copy button.

## Counting visits

The **Visits** screen shows how often the site was opened. The count is the site's own, kept as plain numbers per day, with no cookie, nothing on the visitor's device, no address and no browser details ([VISITS.md](VISITS.md) has every detail, and the [privacy page](../src/components/game/Privacy.jsx) tells visitors in plain words).

- **Four numbers**: visits today so far, yesterday, the last 7 days and the last 30, each with how many pages were opened. Two charts (visits and pages opened each day) and a 7 or 30-day switch.
- **Seven lists**: the most opened pages, where visits came from (Google, Facebook, WhatsApp, a bookmark…), the links you labelled, countries, phone or computer, signed in or not, and installed app or browser.
- **Labelled links**: put `?src=name` at the end of any link to the site (for example `https://elltpulse.com/?src=fb-post-3`) and the visits it brings are counted under that name. Use it on each Facebook post and you will see which posts bring people. Up to 60 different names a day are kept, after that they count as "other".
- **What is not counted**: people whose browser says Do Not Track or Global Privacy Control, robots and search-engine crawlers, the Admin and Mentor pages, and some ad blockers. The real numbers are a little higher than these.
- **What the numbers are**: a visit is one opening of the site or the app; opening it again counts again, so this is not a count of different people. Days start at midnight UTC (1 am in Nigeria). Anyone who knows the address can add to the count by calling it, so treat small differences as noise.
- **Switch it off**: set `VISITS` = `off` (Text) in your hosting settings and deploy. Nothing new is counted and nothing breaks.
- **Free plan**: every page a visitor opens costs one call to the Worker, against 100,000 a day on the free plan ([CLOUDFLARE.md](CLOUDFLARE.md)). The counter only matters when the site gets close to that.

## Looking after one account

On a person's page, owners can:

| Action | What it does |
| --- | --- |
| **Block / Unblock** | Stops them signing in. Their results are kept. Undone by Unblock. |
| **Mark confirmed** | For someone whose confirmation email never arrived. |
| **Give the full course / Take it back** | Opens every Learn unit for them, free (the same as in the mentor tools). A payment is never removed. |
| **Private note** | Up to 600 characters, only owners see it, never the student. Needs the history table. |
| **Delete this account** | Type their address to confirm. Removes the account, every result and the study plan, exactly like "Delete my account" does for a student, and writes one line to the history. It cannot be undone. |
| **Email this person** | Opens the Email screen for that one person. |

Two accounts cannot be blocked or deleted: **your own**, and anyone on the **staff list** (`ADMIN_EMAILS` and `MENTOR_EMAILS`). Take a person off the list in your hosting settings first.

## What it keeps

Nothing new about students: every number is worked out from what the app already stores, when you open a screen. The only new data is the optional `admin_log` table:

- who did what (the admin's address, the kind of action, the account number it was done to, and a small detail), for blocks, confirmations, gifts, notes, deletions and each email you send;
- private notes (and the address of the account, so a line reads clearly);
- nobody can read or write it from a browser, signed in or not. Only the server can, with the service key, and only for an owner.

When an account is deleted, **every line about it is deleted too**, whether the owner did it from Admin or the student did it themselves ("Delete my account" clears the history lines about them). When an owner deletes an account, one line is written afterwards: the account number and the day it was created, never the address. The [privacy page](../src/components/game/Privacy.jsx) and the delete-account page say all of this in plain words; keep them in step if you change it.

## The free plan and bigger sites

The Admin screens read every account and the last 30 days of results, up to 10,000 accounts and 20,000 results (the screens say so when a site is bigger than that). On the free Cloudflare plan a call gets 10 ms of processing time ([CLOUDFLARE.md](CLOUDFLARE.md), "What the free plan allows"). In a test against a simulated database on an ordinary computer the Overview needed about 5 ms for 100 accounts, 8 ms for 250 and 15 ms for 500; the People list about 3 ms for 100 and more than 20 ms for 500. So **about 150 accounts is a safe size for the free plan**. Past that a screen can fail with "The server ran out of time" (Cloudflare error 1102): switch on the $5 plan and it goes away. Nothing else breaks while it happens.

The timed jobs are measured the same way. A run of **Send later** (one batch of 25) needed about 3 to 8 ms whatever the size of the site, with the worst runs around 11 to 17 ms, and an idle ten-minute check about 0.2 ms. The **morning summary** reads the same data as the Overview, so it shares that limit: about 3 ms for 50 accounts, 9 ms for 150, 16 ms for 400 and 32 ms for 1,000. The Cloudflare free plan also allows only five timed triggers across the whole account, and this Worker uses one.

## When something looks wrong

| You see | It means | Fix |
| --- | --- | --- |
| "This area is for the site owner" | The address you signed in with is not in `ADMIN_EMAILS` (or its spelling differs, or it is not confirmed) | Check the value in Cloudflare, save and deploy, sign in again |
| A "View only" notice | `ADMIN_EMAILS` is not set yet | Step 2 above |
| "The Admin area needs SUPABASE_SERVICE_ROLE_KEY" | The key is not on the host | Add it as a Secret, then reload |
| "Supabase did not accept the service key" | The key was pasted wrongly or replaced | Paste the `service_role` key again |
| "Notes need one small setup step" | The history table does not exist | Step 4 above |
| Email: "not connected" | `APPS_SCRIPT_URL` or `APPS_SCRIPT_SECRET` is missing | [EMAIL.md](EMAIL.md) |
| "The timed job is off" or an email stays **Waiting** | `CRON_ENABLED` is not `true`, or `CRON_SECRET` is not set, or the site is on Vercel | Setup step 5; the timed jobs run on the Cloudflare Worker |
| Visits: "not turned on yet" | The visit table does not exist | Step 4 above |
| Visits stay at nothing | `VISITS` is `off`, the table is missing, or the browser asks not to be tracked | The **System** tab says which |
| Email stopped part-way, "Google's daily limit" | Google's sending allowance for the day is used | Send the same email again tomorrow: nobody gets it twice |
| "The server ran out of time" | The site has outgrown the free plan | The $5 plan |

## Not built

Counting different people (the counter counts visits, not individuals, on purpose: telling people apart would need a cookie or a fingerprint, which the privacy page rules out), emails that repeat on their own, a list of every email one person received, changing someone's name or address, actions on many people at once, resending the welcome email, and a second step when signing in.

## Code and tests

- `api/admin.js`: the one server endpoint (also in `worker/router.js`). `src/lib/adminServer.js`: the parts it shares with the timed jobs (reading accounts, sending an announcement, the morning summary's data). `src/lib/adminList.js`: who is an owner or a viewer. `src/lib/adminInsights.js`: every number, group and list, shared by the server and the browser. `src/lib/email/announcement.js` and `src/lib/email/digest.js`: the two emails. `src/lib/adminSql.js` and `docs/sql/admin.sql`: the optional tables and function (a test keeps them identical).
- `api/admin-jobs.js`: the timed jobs (`?job=send` for emails for later, `?job=digest` for the morning summary), called by the Worker's timer with `CRON_SECRET`. `src/lib/adminSchedule.js`: the rules for Send later (time limits, what is late, how a waiting email is described). `worker/router.js`: the ten-minute tick.
- `api/visit.js`: the visit counter's one endpoint. `src/lib/visitRules.js`: what may be counted and how a visit is grouped (pages, sources, devices, countries, robots). `src/lib/useVisitCounter.js`: the browser side. `src/lib/visitStats.js`: the totals and lists on the Visits screen.
- `src/components/Admin/`: the screens (`Schedule.jsx` is the time picker, the waiting list and the summary card; `Visits.jsx` the Visits screen; `League.jsx` the League screen, whose server side is in `api/admin.js` and `src/lib/leagueServer.js`). `src/lib/adminApi.js` and `src/lib/adminReply.js`: how the browser asks.
- `tests/adminList`, `adminInsights`, `adminEmail`, `adminApi`, `adminSchedule`, `visits`, `adminLeague` and `adminScreens`: who gets in, every number against a fixed set of accounts, the emails, every action against a stand-in for Supabase and the email script (including "nobody unconfirmed, blocked or unsubscribed is ever written to"), the timed jobs (25 at a time, late, stale, twice-at-once, quota), the visit counter (what is counted, what is never written down) the league screen (reports, reset, remove, restore, dismiss, and nothing private on the page) and every screen drawn for an owner and a viewer.
