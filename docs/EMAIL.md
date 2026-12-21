# Email in ELLTPulse

## Who sends what

| Email | Sent by | Notes |
| --- | --- | --- |
| Messages from a mentor (Mentor → Email, or the email button on a student) | Your Google Apps Script, from a Gmail account | Shown as "Coach Ada via ELLTPulse". Replies go to the mentor. |
| Daily study reminders | The same script, started every morning at 06:00 UTC | Shows today's real sessions and times from the student's plan, and their real practice streak. |
| Sign-up confirmation, password reset | Supabase, not the script | See section 5. |

All of these use one design: the mascot header, the green button and a plain-text version for apps that cannot show HTML. The code for it is in `src/lib/email/`.

## 1. Set up the sender (about 10 minutes)

Every email comes from one Google account, the one that owns the script. Pick the Gmail address you want students to see, for example a new one made for ELLTPulse. Never paste the secret in a chat, an issue or the code. You copy it from one screen straight into another.

1. Sign in to that Gmail account and open [script.google.com](https://script.google.com). Click **New project** and name it `ELLTPulse mailer`.
2. Delete the sample code and paste in the whole of `apps-script/Code.gs` from this repository. Save.
3. In the function drop-down choose **`setup`** and click **Run**. The first time, Google asks you to allow the script: **Review permissions → choose the account → Allow**. (It asks only to send email as you. If Google shows a warning that the app is not verified, choose **Advanced → Go to ELLTPulse mailer**. It is your own script.)
4. Open the **Execution log**. It shows your new secret. Keep that tab open.
5. Choose **`sendMeATest`** and **Run**. An email arrives in that same inbox. That proves sending works.
6. **Deploy → New deployment**, click the gear and choose **Web app**. Set **Execute as: Me** and **Who has access: Anyone**, then **Deploy**. Copy the **Web app URL** (it ends in `/exec`).
   - "Anyone" is needed because your website calls the script without a Google login. The secret is what keeps strangers out: without it the script refuses to send.
7. In your hosting settings add (Vercel: Settings → Environment Variables. Cloudflare: Worker → Settings → Variables and Secrets):

   | Name | Value | Type |
   | --- | --- | --- |
   | `APPS_SCRIPT_URL` | the Web app URL | Text |
   | `APPS_SCRIPT_SECRET` | the secret from step 4 | Secret |
   | `SITE_URL` | only if the site moves: its full address, for example `https://practice.yourdomain.com` | Text (optional: emails already use `https://elltpulse.com`) |
   | `EMAIL_REPLY_TO` | an address replies should go to | Text (optional) |

   Then redeploy.
8. In the mentor area open **Email**, type a subject and a message and press **Send myself a test**. Press **Send myself a sample daily reminder** too. Both go only to your own address.
9. **Retire the old script.** Its secret is in this repository's public history, so anyone can read it. In the old script: Deploy → Manage deployments → archive it (or delete the project). The new secret replaces it everywhere.

To change the secret later, run `rotateSecret` in the script and update `APPS_SCRIPT_SECRET`. The old one stops working at once.

## 2. Changing the sender later

- **A different Gmail account:** repeat section 1 from that account and update `APPS_SCRIPT_URL` and `APPS_SCRIPT_SECRET`.
- **The name students see for reminders:** in the script open **Project Settings → Script properties → Add** `SENDER_NAME` (for example `ELLTPulse Team`).
- **Where replies go:** mentor messages reply to the mentor who wrote them. Set `EMAIL_REPLY_TO` to send every reply to one shared address instead. Reminders have no reply address unless you set it.
- **Sending from your own domain** (`hello@yourdomain.com`) is not possible with this script: Google sends as the account that owns it. It needs a Google Workspace account on your domain (paid) or an email service. A cheap middle way is below.

## 3. Limits to know

- Google caps how many recipients a script can email each day: 100 for a regular Gmail account and 1,500 for Google Workspace, at the time of writing ([Google's quota page](https://developers.google.com/apps-script/guides/services/quotas)). Every reminder and every message counts as one. Fifty students with reminders on use half of a Gmail day. After each send the mentor screen tells you how many are left.
- ELLTPulse adds its own brakes: 25 students per request and 150 emails a day per mentor.
- Emails from a brand-new Gmail account sometimes land in spam at first. Ask students to mark the first one "Not spam" and add the sender to their contacts.

## 4. Receive mail at your own domain (free)

Cloudflare can forward mail sent to `hello@yourdomain.com` into your Gmail inbox: Cloudflare → your domain → **Email → Email Routing** → enable → **Custom addresses** → create `hello`, send it to your Gmail and confirm the verification email. Then set `EMAIL_REPLY_TO` to `hello@yourdomain.com` so student replies arrive there. Email Routing only receives and forwards. It cannot send.

## 5. Sign-up and password emails (Supabase)

These are sent by Supabase, not by the script, and they are the first thing a new student sees.

- Supabase says its built-in sender is for trying things out only and is limited to a very small number of emails, and that real projects need their own SMTP provider ([Supabase: custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp)). It also says new free projects that stay on the built-in sender cannot edit the templates. So to use the designs here, set up your own SMTP first: **Project Settings → Authentication → SMTP Settings → Enable custom SMTP**. Any email provider with a free tier works (for example Resend or Brevo; check their current limits). Verify your domain with the provider so the emails pass spam checks, and turn **off** link or click tracking there, because tracking rewrites the confirmation link and breaks it.
- Then **Authentication → Emails → Templates**. For each template paste the file from `docs/emails/` and set the subject:

  | Supabase template | File | Subject |
  | --- | --- | --- |
  | Confirm sign up | `confirm-signup.html` | Confirm your email for ELLTPulse |
  | Reset password | `reset-password.html` | Reset your ELLTPulse password |
  | Magic link | `magic-link.html` | Your ELLTPulse sign-in link |
  | Change email address | `change-email.html` | Confirm your new email address |
  | Invite user | `invite.html` | You have been invited to ELLTPulse |
  | Reauthentication | `reauthentication.html` | Your ELLTPulse confirmation code |

- **Authentication → URL Configuration → Site URL** must be your real site address. The logo in these emails loads from it.
- Keep **Confirm email** switched on. The mentor tools rely on confirmed addresses.
- To change the wording, edit `src/lib/email/authTemplates.js`, run `npm run emails`, and paste the new file. A test fails if the files in `docs/emails/` are out of date.

## 6. When something goes wrong

The mentor screen says why in plain words. Behind each message:

| Message starts with | Meaning | Fix |
| --- | --- | --- |
| "The email script did not accept the secret" | `APPS_SCRIPT_SECRET` is not the script's secret | Run `setup` (or `rotateSecret`) in the script and copy the value again |
| "The email script has no secret yet" | `setup` was never run | Run `setup` in the script |
| "Google's daily email limit" | The sending account used its day's quota | Wait until tomorrow, or use a Workspace account |
| "Could not reach the email script" | Wrong `APPS_SCRIPT_URL`, or the web app is not deployed for "Anyone" | Redeploy as in step 6; use the `/exec` address |
| Test email never arrives | Check spam first. Then Apps Script → **Executions** shows every run and any error | |

If you edit `Code.gs` after deploying, use **Deploy → Manage deployments → Edit → New version**. A deployment keeps running the old code until you do.

**Updating from an earlier version of the script (1 or 2):** paste the new `Code.gs` over the old one and save. Then **Deploy → Manage deployments**, click the pencil, set **Version** to **New version** and **Deploy**. The address and the secret stay the same, so nothing else changes. Opening the address in a browser shows `"version":3` once the update is live. Version 3 adds duplicate protection: a message can carry a short key, and a key that was already used in the last 3 days is not sent again.

## For developers

- `apps-script/Code.gs` is the script. It accepts `{ secret, messages: [{ to, subject, html, text, name, replyTo, key }] }` (up to 20 per request) and still understands the original `{ secret, to: [address], subject, html }`. It uses only `MailApp`, so Google asks for the narrow "send email as you" permission and nothing that reads your inbox (the duplicate check uses Script Properties and a lock, which need no extra permission). A `key` is a short label such as `welcome:<student id>`: the script remembers it for 3 days, answers `{ ok: true, duplicate: true }` for a repeat and sends nothing, and gives the key back if the email did not go out.
- `src/lib/mailer.js` sends in groups of 10 with 3 requests at a time, so 25 emails are 3 outgoing calls. It also copes with the earlier scripts (versions 1 and 2) until you replace them; they simply ignore keys.
- `src/lib/email/` has the layout (`layout.js`), the messages (`templates.js`) and the Supabase emails (`authTemplates.js`). They are pure functions: data in, `{ subject, html, text }` out.
- Links and the logo use `SITE_URL` when it is set. Without it, an email a mentor sends uses the address that mentor is on, and the daily reminder uses the real address, `https://elltpulse.com` (`FALLBACK_SITE` in `src/lib/email/brand.js`, which a test keeps equal to the address the search engine pages use), because a scheduled job has no visitor. Vercel's own "production domain" setting is ignored on purpose: it also lists a domain that was added to the project but is not connected yet, and the logo and buttons would then go nowhere. Set `SITE_URL` only if the site moves to another address.
- Tests: `tests/appsScript.test.mjs` (the script itself, run in a sandbox with stand-ins for Google's services), `tests/mailer.test.mjs`, `tests/reminders.test.mjs`, `tests/authEmails.test.mjs` and the email cases in `tests/mentorApi.test.mjs`.
