# The Admin area

`https://elltpulse.com/admin` is the owner's control room: who is joining, who is practising, what is happening right now, and the power to write to people and look after accounts. It sits above the [mentor tools](../README.md#mentor-tools) (`/mentor`): a mentor looks after students, the owner looks after the whole site.

Everything is checked on the server (`api/admin.js`). The browser only decides what to show, so nobody can reach this area, or anything it does, by editing the page.

## Switch it on (about two minutes)

1. **Check the service key.** The mentor tools and "Delete my account" already use `SUPABASE_SERVICE_ROLE_KEY`. If those work, it is set. Without it the Admin area opens, says what is missing and shows nothing.
2. **Say who the owner is.** Cloudflare → Workers & Pages → `ellt-practice-hub` → Settings → Variables and Secrets → Add:
   - Type **Text**, name `ADMIN_EMAILS`, value: the email address you sign in to ELLTPulse with. Several people: separate the addresses with commas.
   - Save and deploy. Type the address into the dashboard yourself; it is deliberately not written anywhere in this repository.
3. **Open it.** Sign in to ELLTPulse with that address. The account menu (your picture, top right) now has an **Admin** row, and `/admin` opens.
4. **Optional, once:** private notes and the "what admins did" history need one small table. Supabase → SQL Editor → New query → paste `docs/sql/admin.sql` (the **System** tab shows the same text with a Copy button) → Run. It is safe to run twice and it never deletes anything. Without it everything else works; notes and the history just say that they need this step.

## Who can do what

| Who | What they get |
| --- | --- |
| **Owner**: confirmed address listed in `ADMIN_EMAILS` | Everything below. |
| **View only**: a mentor, while `ADMIN_EMAILS` is not set | Every screen to look at, a "View only" notice, and no way to email people or change an account. They can send a preview of an email to themselves. |
| **Everyone else** | `/admin` says "This area is for the site owner". The page tells them nothing else. |

Once `ADMIN_EMAILS` is set, only the people on it can open Admin: the mentors who are not on it lose the view-only access. Owners are always treated as mentors as well (their addresses are added to the mentor list), so they can use `/mentor` too, are never counted as students and never receive the student progress emails.

## The six screens

- **Overview.** Eight numbers (people, new this week, practised this week, practice done this week, how many of this month's joiners started, full course paid or gifted, writing and speaking this week, study plans), five "Worth a look" tiles (never practised, gone quiet, not confirmed, blocked, emails off) that each open the matching list, three charts for the last 30 days (new people, people practising, practice done), what people practise, the newest people and the latest practice. Staff are left out of every learner number and the page says how many accounts that is.
- **New people.** Everyone who joined in the last 30 days, with whether they confirmed their address and started practising.
- **People.** Every account. Search by name, email address or account number; filter (joined this week or month, practised this week, not started, quiet, not confirmed, full course, emails off, blocked, staff); sort (newest, last practised, last signed in, most practice, name, email); 25 a page. **Download list (CSV)** saves every account for a spreadsheet: it holds email addresses, so keep it private and delete it when you are done. Cells that start with a formula sign are made harmless. **Email this group** opens the Email screen with that group chosen.
- **A person** (tap anyone). When they joined, last signed in and last practised, how they signed up, whether the address is confirmed, the full course, email choices, welcome email, study plan, streak and exam; their recent practice and latest writing and speaking work; and what you can do (below).
- **Activity.** The newest things that happened: people joining, signing in and practising, day by day, newest first. Staff are left out until you switch them on. **Show older** goes back in time.
- **Email.** Write to a group or to one person (below).
- **System.** What is switched on and what is missing, in words: your access, the database tables, the email sender, the reply address, the site address, the unsubscribe links, the automatic emails, how many emails are left today, the daily job, AI feedback, payments, the ad. It shows yes or no, never a secret. Under it, the last things admins did.

## Writing to people

The **Email** screen sends a short announcement in the same design as the other ELLTPulse emails.

1. **Who is it for?** Everyone, joined this week, joined but not started, practised this week, quiet for 7 days or more, or have the full course. The count shown is people who can actually be reached.
2. **Subject and message.** Write `{name}` where the first name should go (it falls back to "there"). Optional button: pick a page of the app and the words on it.
3. **Preview.** Exactly what will be sent, drawn in a sealed frame.
4. **Send me a test.** Goes only to your own address, with `[Test]` in the subject. Do this first.
5. **Send to N people**, then **Yes, send now**. It goes out in batches of 25 with a progress line and a **Stop** button. When it ends you see how many were sent, skipped or failed, and a button to try the ones that failed again.

What the server does for every email, whatever the screen says:

- Looks each address up by account number itself; the browser never sends an address.
- Skips addresses that are not confirmed, blocked accounts and people who unsubscribed.
- Puts the person's own **Unsubscribe** link in the email (opening it never unsubscribes anyone; the person has to press the button on the page it opens). Unsubscribing stops progress emails and news, not sign-in or password emails.
- Sends at most 25 per request and 500 a day per owner. **Google's own limit is usually lower**: about 100 a day from a free Gmail address, about 1,500 from Google Workspace ([EMAIL.md](EMAIL.md)). When Google stops, the screen says how many went and how many are left.
- Never sends the same email twice. Send the same words to the same group again within three days and everyone who already has it is skipped, so the way to finish a group that Google cut short is simply to send it again the next day. Change a word and it counts as a new email: people who got the first would get this one too.
- Writes one line in the Admin history (subject, group, how many), and no addresses.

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

## When something looks wrong

| You see | It means | Fix |
| --- | --- | --- |
| "This area is for the site owner" | The address you signed in with is not in `ADMIN_EMAILS` (or its spelling differs, or it is not confirmed) | Check the value in Cloudflare, save and deploy, sign in again |
| A "View only" notice | `ADMIN_EMAILS` is not set yet | Step 2 above |
| "The Admin area needs SUPABASE_SERVICE_ROLE_KEY" | The key is not on the host | Add it as a Secret, then reload |
| "Supabase did not accept the service key" | The key was pasted wrongly or replaced | Paste the `service_role` key again |
| "Notes need one small setup step" | The history table does not exist | Step 4 above |
| Email: "not connected" | `APPS_SCRIPT_URL` or `APPS_SCRIPT_SECRET` is missing | [EMAIL.md](EMAIL.md) |
| Email stopped part-way, "Google's daily limit" | Google's sending allowance for the day is used | Send the same email again tomorrow: nobody gets it twice |
| "The server ran out of time" | The site has outgrown the free plan | The $5 plan |

## Not built

Counting visits to pages (the site has no analytics script, and the privacy page promises that; Cloudflare's dashboard shows the Worker's request counts), emails that send themselves on a schedule, a list of every email one person received, changing someone's name or address, actions on many people at once, resending the welcome email, and a second step when signing in.

## Code and tests

- `api/admin.js`: the one server endpoint (also in `worker/router.js`). `src/lib/adminList.js`: who is an owner or a viewer. `src/lib/adminInsights.js`: every number, group and list, shared by the server and the browser. `src/lib/email/announcement.js`: the email. `src/lib/adminSql.js` and `docs/sql/admin.sql`: the optional table (a test keeps them identical).
- `src/components/Admin/`: the screens. `src/lib/adminApi.js` and `src/lib/adminReply.js`: how the browser asks.
- `tests/adminList`, `adminInsights`, `adminEmail`, `adminApi` and `adminScreens`: who gets in, every number against a fixed set of accounts, the email, every action against a stand-in for Supabase and the email script (including "nobody unconfirmed, blocked or unsubscribed is ever written to"), and every screen drawn for an owner and a viewer.
