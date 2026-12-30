# Deleting an account

Anyone with an account can delete it themselves, straight away, without asking the owner. Google Play requires this for an app that lets people make an account: a way to delete it **inside the app**, and a **public web page** that says how.

## What a student sees

- In the app: account menu (the picture, top right) → **Delete my account**. It opens the page below.
- On the web: **https://elltpulse.com/delete-account**, also linked in the footer of every public page. Signed out, it says how to delete, what is deleted and what is kept. Signed in, it also shows the form: type the email address of the account, press the red button.
- When it works, the account is gone at once, the student is logged out, and the screen says so. The device is tidied too: lessons waiting to be sent, unfinished test answers and the other things that belong to the account are removed from the browser. Settings of the device (theme, sounds, goals) stay.
- If the connection drops at the very moment the page signs out, the old sign-in would stay behind, so the page removes it by hand and loads itself again at `/delete-account?deleted=1`, which says the account is deleted (it never says that to someone who is signed in).
- Someone who cannot log in can use "Forgot password?" and then delete, or write to the contact address from the address on the account (see "A request that comes by email").

## What it does

`api/account.js` (the page asks with `src/lib/accountApi.js`), in this order:

1. Checks who is asking: the Supabase sign-in token of the person on the page. Nobody can name another account; the id always comes from the token.
2. Checks that the address typed is the address on the account (capitals and spaces do not matter). This only stops accidental taps.
3. Deletes the person's rows from `admin_log` (the site owner's private notes and history about them, see [ADMIN.md](ADMIN.md); the table is optional, so a project without it is skipped), `ellt_test_results`, `student_schedules`, `profiles` and, if the weekly league was set up, the person's league entry and every report they sent or that was about them (`league_members`, `league_reports`; see [LEAGUE.md](LEAGUE.md)), and if friends were set up, every friendship, request, block and setting that involves them, whichever side they are on (`friend_links`, `friend_requests`, `friend_blocks`, `friend_prefs`; see [FRIENDS.md](FRIENDS.md)), and if chat was set up, their chat messages and chats, their chat setting and every chat report they sent or that was about them (`chat_messages`, `chat_threads`, `chat_prefs`, `chat_reports`; see [CHAT.md](CHAT.md)). The database would remove most of these with the league entry anyway; the list makes sure it does not depend on that with the service key (the list is `ACCOUNT_TABLES` in `src/lib/account.js`).
4. Deletes the sign-in account. Everything kept on it goes with it: the name, the buddy, the mentor's note and history, the email choices (welcome sent, unsubscribed) and the record of a payment or gift.

The rows go before the account so that a failure half-way leaves an account the student can still sign in to and try again. Every step can be repeated safely. If a step fails the page says so and nothing is hidden: the student can press the button again.

It runs unchanged on Cloudflare (the Worker) and on Vercel.

## What you must do once

- **Add the service key to the Worker** if it is not there already. Cloudflare → the Worker → Settings → Variables and Secrets → add `SUPABASE_SERVICE_ROLE_KEY` as a **Secret** (the key is in Supabase → Project Settings → API, the one called `service_role`). The mentor tools use the same key, so it may be set. Without it the endpoint answers "not set up" and the page tells students to write to you.
- **Try it once** with a test account before you apply for production on Google Play: make a student account, finish a lesson, delete it from the page, and check in Supabase (Authentication → Users, and the three tables) that nothing of it is left.
- If deleting fails with "We could not finish deleting the account", open the Worker's logs: each failure is one line, `[account] could not clear <table>: <status>` or `could not delete the sign-in account: <status>`. The usual cause is a table with a link to the account that does not allow deleting (try deleting the user in Supabase by hand: it names the table that is in the way), or a table the code does not know about. Add the table to `ACCOUNT_TABLES` and the page and server both pick it up. A test fails if the code starts to use a table that is on neither list.

## A request that comes by email

For someone who cannot log in, from the address on the account:

1. In Supabase → Table Editor, delete that person's rows in `ellt_test_results` and `student_schedules` (filter on `user_id`), `profiles` (filter on `id`), if you ran the Admin history setup, `admin_log` (filter on `target`), and if you ran the weekly league setup, `league_members` (filter on `user_id`) and `league_reports` (filter on `reporter`, then on `target`), and if you ran the friends setup, `friend_links` (filter on `a`, then on `b`), `friend_requests` (`from_user`, then `to_user`), `friend_blocks` (`blocker`, then `blocked`) and `friend_prefs` (`user_id`), and if you ran the chat setup, `chat_messages` and `chat_threads` (filter on `a`, then on `b`), `chat_prefs` (`user_id`) and `chat_reports` (`reporter`, then `target`). Their id is in Authentication → Users.
2. In Authentication → Users, delete the user.
3. Write back to say it is done.

## What is kept, and for how long

- Nothing about the person in our own database. The one exception: when **you** delete an account from the Admin area (see [ADMIN.md](ADMIN.md)), the Admin history keeps one line that it happened, with the private account number and the day it was created, never the address. A student deleting their own account writes no such line.
- **Backups:** the database provider's routine backups can hold a copy for a short while. We cannot edit them. Check how long your Supabase plan keeps them and, if you want, put the number on the page (`src/components/trust/DeleteAccount.jsx`).
- **Payment records:** the payment company (Stripe, Paystack or Flutterwave) keeps its own, as the law requires of it. We never held card details. If the law requires you to keep your own record of a sale, keep only that, outside this database.
- **Server logs** at Cloudflare and Vercel (IP address, time, address visited) are not linked to the account and are not ours to edit.
- **Emails already sent** stay in the person's inbox, and a copy may stay in the Gmail account the mailer sends from.

The page, the privacy page, the help centre and the terms all say the same. If you change what is kept, change them together; the Play "Data safety" answers in `docs/PLAY.md` come from the same facts.

## Limits worth knowing

- A device that is still signed in to the deleted account can use its old sign-in token for up to an hour (Supabase's default). Rows it writes in that hour, for example lessons finished offline on another phone, would be orphans if the tables have no link to the account. They hold only a user id. Clear them with SQL if you see any: `delete from ellt_test_results where user_id not in (select id from auth.users);`.
- Accounts made with Google sign-in are deleted in the same way. Deleting here does not remove the person's Google account or the permission they gave ELLTPulse in their Google settings; they can remove that at https://myaccount.google.com/permissions.
- There is no "undo" and no grace period. If you want one later, the change is in `api/account.js`: mark the account instead of deleting, and delete after a delay.
- "Download my data" is not built (`docs/TRUST.md`).
