# Moving ELLTPulse to Cloudflare

The app can run on Cloudflare as a single Worker: the website, the `/api/*` routes and the daily reminder job in one place. The same code still runs on Vercel, so you can switch back at any time. Nothing changes for students until you point your domain at the new Worker (step 5).

Button names in the Cloudflare dashboard change now and then. If a label below is slightly different, look for the closest one.

## Before you start

- Your domain is added to Cloudflare and shows **Active**.
- You can log in to Vercel (you will copy the settings from there) and to Supabase.
- Never paste a key or secret into a chat, an issue or the code. You copy values from one dashboard straight into another.
- If Vercel will not show you a value (it hides ones marked "Sensitive"), get a fresh one from its source: Supabase (Project Settings, API), Google AI Studio (API keys).

## 1. Create the Worker from GitHub

1. Cloudflare dashboard → **Workers & Pages** → **Create** → connect GitHub (**Import a repository**) and pick `ellt-practice-hub`.
2. **Project name:** `ellt-practice-hub`. It must match `name` in `wrangler.jsonc`.
3. **Production branch:** `main`.
4. **Build command:** `npm run build`
5. **Deploy command:** `npx wrangler deploy` (the default).
6. Under **Build variables and secrets** add the two values the website is built with. They apply to the build only:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SITE_URL` (optional until your domain opens the site; your final address such as `https://practice.yourdomain.com`; it sets the canonical link and makes shared-link previews use your own address)
7. Save and deploy. After a minute or two you get a test address like `https://ellt-practice-hub.<your-name>.workers.dev`.

If the build complains about the Node version, add a build variable `NODE_VERSION` = `20`.

## 2. Give the server its settings

The website only needs the two values above. The server code (the `/api/*` routes) reads its settings at run time, so add them again in a second place:

**Worker → Settings → Variables and Secrets.** Use **Secret** for keys and passwords.

| Name | Type | Notes |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | Text | Same value as in step 1 |
| `VITE_SUPABASE_ANON_KEY` | Text | Same value as in step 1 |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Lets the mentor area see every student |
| `GEMINI_API_KEY` | Secret | AI feedback on writing and speaking |
| `APPS_SCRIPT_URL` | Text | Your email script's web-app address (see [EMAIL.md](EMAIL.md)) |
| `APPS_SCRIPT_SECRET` | Secret | Your email script's shared secret |
| `SITE_URL` | Text | Your site's address. Emails link to it and load the logo from it. Set it before you switch the daily reminders on |
| `EMAIL_REPLY_TO` | Text | Optional: one address for all replies |
| `CRON_SECRET` | Secret | Any long random string |
| `MENTOR_EMAILS` | Text | Optional, comma separated |
| `GEMINI_MODEL`, `FEEDBACK_DAILY_LIMIT` | Text | Optional |

Do **not** add `CRON_ENABLED` yet (see step 6). Deploy again after saving. Settings you add in the dashboard are kept on every later deploy.

## 3. Try it on the test address

Open the `workers.dev` address and check:

- You can sign up or log in. (Google sign-in and password reset need the address added in Supabase first: Authentication → URL Configuration → Redirect URLs.)
- A listening test plays its audio and you can skip around in it.
- Writing feedback works (this uses `GEMINI_API_KEY`).
- The mentor area opens and shows your students.

## 4. Connect your domain

1. Cloudflare → **DNS** → **Records**. Delete any old record for the name you will use (for example the CNAME or A record that points at Vercel). Cloudflare refuses to attach a Worker to a name that already has a CNAME.
2. **Worker → Settings → Domains & Routes → Add → Custom domain.** Enter your domain, then add the `www` version too if you want it. Cloudflare creates the DNS record and the certificate for you.
3. Supabase → **Authentication → URL Configuration:**
   - **Site URL:** `https://yourdomain.com`
   - **Redirect URLs:** add `https://yourdomain.com/**`. Keep the Vercel address in the list until you have retired Vercel.
4. Google sign-in: the redirect address stays the Supabase one, so nothing changes there. If your Google consent screen lists "Authorised domains", add your domain.

## 5. Check the live site

Open your domain and repeat the checks in step 3. Then look at **Worker → Observability → Logs** for errors.

## 6. Hand the daily reminders over (important)

Vercel runs the daily reminder emails at 06:00 UTC. The Worker has the same job, but it stays off until you switch it on, so connecting the Worker cannot send everyone two emails. To move it:

1. Turn the Vercel one off: Vercel → your project → **Settings → Cron Jobs → Disable**.
2. In Cloudflare add the variable `CRON_ENABLED` = `true` and deploy.

Set `SITE_URL` first (see step 2): the morning job has no visitor, so without it the email links fall back to the old Vercel address.

Check the Worker logs the next morning for a line starting `Daily reminders: 200`. A line starting `Daily reminders: 502` means no email could be sent, and the line says why (for example a wrong `APPS_SCRIPT_SECRET`).

## 7. Retire Vercel (when you are happy)

Keep it for a week as a safety net, with its cron off. Then remove the domain from Vercel and pause or delete the project.

## Switching back

Cloudflare → remove the custom domain, add the old DNS records for Vercel back, set `CRON_ENABLED` to `false`, turn the Vercel cron on, and put the old Site URL back in Supabase.

## What the free plan allows

These limits come from Cloudflare's documentation and can change. Check [the Workers limits page](https://developers.cloudflare.com/workers/platform/limits/) if something looks different.

| Limit | Free | Paid ($5 a month) |
| --- | --- | --- |
| Website files and audio | Free and unlimited | Free and unlimited |
| API calls (`/api/*`) | 100,000 a day | 10 million a month included |
| Processing time per call | 10 ms | 30 s (adjustable) |
| Outgoing requests per call | 50 | 10,000 |

Waiting for another service, such as Gemini or Supabase, does not count as processing time.

- **AI feedback and student screens** use almost no processing time and fit easily.
- **The mentor student list** is the heaviest call. Roughly, 10 ms covers about 40 to 100 active students. If the mentor page starts failing with "Worker exceeded resource limits" (error 1102), switch on the $5 plan.
- **A batch of 25 emails** is sent to the email script in 3 groups, so it uses about 6 outgoing requests.
- **The daily reminder job** sends 10 emails per request and looks students up 40 at a time, so well over 100 students fit in the 50 outgoing requests of the free plan. I have only tried it against a simulated database, so treat that as an estimate. If a morning's log shows "Too many subrequests", use the $5 plan.
- **Files:** each file can be up to 25 MiB and a site can have 20,000 files. This one has about 230 files, the largest around 5 MB.

## For developers

- `worker/index.js` is the entry point and `worker/router.js` holds the routing and the daily job. Both are tested in `tests/worker.test.mjs`.
- `wrangler.jsonc` serves `dist/` as static files with a single-page-app fallback and sends only `/api/*` to the Worker.
- Add every new `api/*.js` file to the route table in `worker/router.js`. A test fails if you forget.
- To try it locally: `npm run build`, create a `.dev.vars` file (git-ignored) with the same names as step 2, then run `npx wrangler dev`.
