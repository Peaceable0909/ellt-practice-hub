# Moving ELLTPulse to Cloudflare

The app can run on Cloudflare as a single Worker: the website, the `/api/*` routes and the daily reminder job in one place. The same code still runs on Vercel, so you can switch back at any time. Nothing changes for students until you point your domain at the new Worker (step 4).

Button names in the Cloudflare dashboard change now and then. If a label below is slightly different, look for the closest one.

## Before you start

- Your domain is added to Cloudflare and shows **Active**.
- You can log in to Vercel (you will copy the settings from there) and to Supabase.
- Never paste a key or secret into a chat, an issue or the code. You copy values from one dashboard straight into another.
- If Vercel will not show you a value (it hides ones marked "Sensitive"), get a fresh one from its source: Supabase (Project Settings, API), Google AI Studio (API keys).

**Bought the domain somewhere else?** Cloudflare dashboard → **Add a domain** → type it in → pick the **Free** plan. Cloudflare shows two nameserver addresses. At the company where you bought the domain, replace its nameservers with those two, then press **Check nameservers** in Cloudflare. It can take a few minutes up to a day to show **Active**. A domain bought through Cloudflare is already Active.

## 1. Create the Worker from GitHub

1. Cloudflare dashboard → **Workers & Pages** → **Create** → connect GitHub (**Import a repository**) and pick `ellt-practice-hub`.
2. **Project name:** `ellt-practice-hub`. It must match `name` in `wrangler.jsonc`.
3. **Production branch:** `main`.
4. **Build command:** `npm run build`
5. **Deploy command:** `npx wrangler deploy` (the default).
6. Under **Build variables and secrets** add the values the website is built with. They apply to the build only:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
   - `SITE_URL` (optional: the build already assumes `https://elltpulse.com`; set it only to build for a different address, such as `https://practice.yourdomain.com`, with no slash and no path at the end). It sets the canonical links, `sitemap.xml`, `robots.txt` and the share-card addresses for every public page. A host's temporary address (`workers.dev`, `pages.dev`, `vercel.app`, `netlify.app`) is ignored and `https://elltpulse.com` is used.
   - `GOOGLE_SITE_VERIFICATION` (optional): the token for verifying the site in Google Search Console with the HTML tag method. See [SEO.md](SEO.md).
   - `VITE_CONTACT_EMAIL` (optional): the address the Privacy page shows. Until it is set the page says the address is being set up.
   - `VITE_SPONSOR_URL` and `VITE_SPONSOR_TITLE` (optional, both needed): switch on the sponsored link. See [GAME.md](GAME.md).
   - `CSP_MODE` (optional, an emergency switch): `report-only` or `off`. Leave it out. It is only for the day the site's content security policy blocks something it should not. See [SECURITY.md](SECURITY.md).

   These are baked into the website when it is built, so after you change one, run a new build (Deployments → Retry build, or push any small commit) or nothing changes.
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
| `SITE_URL` | Text | Your site's address (this one is a runtime variable; the build one above is separate). Emails link to it and load the logo from it, and so do the library's pages and sitemap. Optional: without it everything already uses `https://elltpulse.com`, so set it only if the site is at another address. A host's temporary address (`workers.dev`, `pages.dev`, `vercel.app`, `netlify.app`) is ignored, so if this variable still holds your old `workers.dev` address, delete it |
| `EMAIL_REPLY_TO` | Text | Optional: one address for all replies |
| `CRON_SECRET` | Secret | Any long random string |
| `VISITS` | Text | Optional: `off` stops the visit counter ([VISITS.md](VISITS.md)). Leave it out to count |
| `MENTOR_EMAILS` | Text | Optional, comma separated |
| `ADMIN_EMAILS` | Text | The email address you sign in with, so that you can open the owner's Admin area at `/admin` (comma separated for more than one person). Until it is set, mentors can only look. Type it in the dashboard yourself: it is not kept in this repository. See [ADMIN.md](ADMIN.md) |
| `GEMINI_MODEL`, `FEEDBACK_DAILY_LIMIT` | Text | Optional |
| `STRIPE_SECRET_KEY`, `PAYSTACK_SECRET_KEY` or `FLUTTERWAVE_SECRET_KEY` | Secret | Optional: charge for the full course. Leave it out until you have read [PAYMENTS.md](PAYMENTS.md) and tried a test key. A saved key does nothing until `UNLOCK_ENABLED` is `true` |
| `STRIPE_WEBHOOK_SECRET` | Secret | Optional, only with Stripe |
| `FLUTTERWAVE_SECRET_HASH` | Secret | Optional, only with Flutterwave: the secret hash you typed in its Webhooks settings |
| `UNLOCK_ENABLED` | Text | The switch for payments: `true` switches them on, anything else (or nothing) keeps them off. See [PAYMENTS.md](PAYMENTS.md) |
| `PAYMENT_PROVIDER`, `UNLOCK_PRICE`, `UNLOCK_CURRENCY` | Text | Optional, see [PAYMENTS.md](PAYMENTS.md) |
| `ADS_ENABLED` | Text | The switch for the short ad before each new unit: `true` switches it on, anything else (or nothing) keeps it off. See [ADS.md](ADS.md) |
| `AD_IMAGE_URL`, `AD_VIDEO_URL`, `AD_TITLE`, `AD_TEXT`, `AD_LINK_URL`, `AD_SPONSOR`, `AD_ALT`, `AD_SECONDS` | Text | Optional: your own ad. Without them students see a built-in ELLTPulse message. See [ADS.md](ADS.md) |

Do **not** add `CRON_ENABLED` yet (see step 6). It also switches on the Admin area's timed jobs (emails for later and the morning summary, [ADMIN.md](ADMIN.md)). Deploy again after saving. Settings you add in the dashboard are kept on every later deploy.

## 3. Try it on the test address

Open the `workers.dev` address and check:

- You can sign up or log in. (Google sign-in and password reset need the address added in Supabase first: Authentication → URL Configuration → Redirect URLs.)
- A listening test plays its audio and you can skip around in it.
- Writing feedback works (this uses `GEMINI_API_KEY`).
- The mentor area opens and shows your students.
- `/play` opens without logging in and you can finish a Daily 5. `/privacy` opens.
- Paste your `/play` link into a WhatsApp chat with yourself. A card with the picture should appear. (A link from your real domain rather than `workers.dev` is the true test, so repeat this in step 5.)

## 4. Connect your domain

1. Cloudflare → **DNS** → **Records**. Delete any old record for the name you will use (for example the CNAME or A record that points at Vercel). Cloudflare refuses to attach a Worker to a name that already has a CNAME.
2. **Worker → Settings → Domains & Routes → Add → Custom domain.** Enter your domain, then add the `www` version too if you want it (each one is added separately, and both open the app). Cloudflare creates the DNS record and the certificate for you.
3. Supabase → **Authentication → URL Configuration:**
   - **Site URL:** `https://yourdomain.com`
   - **Redirect URLs:** add `https://yourdomain.com/**`. Keep the Vercel address in the list until you have retired Vercel.

   The Site URL also decides where the links in sign-up and password-reset emails point, so set it before you invite students.
4. Google sign-in: the redirect address stays the Supabase one, so nothing changes there. If your Google consent screen lists "Authorised domains", add your domain.

## 4b. Send `www` to the main address, and force https

Both `elltpulse.com` and `www.elltpulse.com` open the site, which has two small costs: a visitor who types `www` gets a separate sign-in (a browser keeps one sign-in per address), and Google lists the `www` copies as "Alternate page with proper canonical tag". A redirect fixes both. It cannot be done in the site's code: the `_redirects` file cannot match a host name, and making the Worker answer every request just to redirect would use up the free plan's Worker requests (pages are plain files now, which are free and unlimited). A Cloudflare **Redirect Rule** runs before the Worker, costs nothing and the free plan allows ten of them.

Nothing to change in DNS: `www` already goes through Cloudflare (orange cloud), which is what lets the rule act on it. (Checked on 25 December 2026: both names answer with Cloudflare's own addresses.)

> **Read this before you save.** The setting that matters most is **If incoming requests match**. The rule must match only `www`: use the **Wildcard pattern** `https://www.*` (what the **Redirect from WWW to root** template gives you), or a **Custom filter expression** with **Hostname equals `www.elltpulse.com`**. If it says **All incoming requests**, the rule also catches `elltpulse.com` itself and sends it to `elltpulse.com`, again and again, so the whole site shows "too many redirects". That happened on 25 December 2026: the rule was first saved with "All incoming requests" and the main address answered `301` to itself until the rule was switched off. The two options take different kinds of text, so do not paste a filter expression into the Wildcard **Request URL** box (Cloudflare shows a red "Please include the protocol" message).

1. Cloudflare dashboard → the **elltpulse.com** website → **Rules** → **Redirect Rules** → **Create rule**. You can start from the template **Redirect from WWW to root**; either way, check each setting below before you save.
2. This is the rule that is live (working since 25 December 2026):
   - **Rule name:** `Redirect from WWW to root elltpulse.com`
   - **If incoming requests match:** *Wildcard pattern*, **Request URL** `https://www.*`
   - **Then:** **Target URL** `https://${1}`, status code **301**, and tick **Preserve query string**
   - **Place at:** First

   Type the star, the dollar sign and the curly brackets exactly. `${1}` stands for everything after `www.`: the rest of the host name, the path and the query string. The pattern only matches `https://www.` addresses, so the main address cannot loop. (Another way that also works: *Custom filter expression*, **Hostname** **equals** `www.elltpulse.com`, then type **Dynamic**, expression `concat("https://elltpulse.com", http.request.uri.path)`, **301**, **Preserve query string**.)
3. **Deploy** (or **Save**), then look at the list: the switch next to the rule must be on.
4. Same website → **SSL/TLS** → **Edge Certificates** → switch **Always Use HTTPS** on. (It sends `http://` visitors to `https://`. An `http://www…` address then takes two steps: first to `https://www…`, then to the main address.)
5. Check from any computer (a 301 is remembered by browsers, so test with `curl`, not by tapping the address bar). The first line matters most: the main address must still answer 200. A new rule can take a few seconds to reach every Cloudflare server, so if one answer still looks old, check again after half a minute.

   ```
   curl -sI https://elltpulse.com/              # 200. A 301 here means the rule matches too much: fix it or switch it off now
   curl -sI https://www.elltpulse.com/play      # 301, location: https://elltpulse.com/play
   curl -sI "https://www.elltpulse.com/today?signup=1"   # 301, location keeps ?signup=1
   curl -sIL -o /dev/null -w "%{url_effective} (%{num_redirects} steps)\n" http://www.elltpulse.com/play   # ends at https://elltpulse.com/play (2 steps)
   curl -sI http://elltpulse.com/               # 301, location: https://elltpulse.com/
   curl -sI https://elltpulse.com/.well-known/assetlinks.json   # still 200 (the Android app needs it)
   ```

The rule only matches the `www` host name, so the main address, the Android app's link file and everything else are untouched. To undo it, delete the rule (and switch Always Use HTTPS off).

**If the main address ever shows "too many redirects":** Cloudflare → **Rules** → **Redirect Rules** → switch the rule off (the site is back at once). Then open the rule again, set **If incoming requests match** to *Wildcard pattern* with **Request URL** `https://www.*` and **Target URL** `https://${1}` (or to *Custom filter expression*, **Hostname**, **equals**, `www.elltpulse.com`), and save. A browser that met the loop may remember it for that address (a 301 is cached): refresh the page, or in Chrome use ⋮ → Settings → Privacy and security → Delete browsing data → Cached images and files.

## 5. Check the live site

Open your domain and repeat the checks in step 3. Then look at **Worker → Observability → Logs** for errors.

## 6. Hand the daily reminders over (important)

Vercel runs the daily emails: the plan reminders at 06:00 UTC and the come-back notes and weekly summaries (see docs/EMAIL.md) in the 07:00 hour. The Worker has the same jobs, run one after the other when its timer reaches 06:00 UTC, but they stay off until you switch them on, so connecting the Worker cannot send everyone two emails. (The timer is `*/10 * * * *` in `wrangler.jsonc`: it wakes the Worker every ten minutes. At 06:00 UTC it runs the daily reminders and the come-back and weekly emails, at 05:00 UTC the owners' morning summary, and on the other ticks it only looks for **emails for later** that are due, which costs a fraction of a millisecond when there are none.) To move them:

1. Turn the Vercel one off: Vercel → your project → **Settings → Cron Jobs → Disable**.
2. In Cloudflare add the variable `CRON_ENABLED` = `true` and deploy.

Vercel cannot run the Admin area's **emails for later** or **morning summary**: its free plan allows two daily timers, and both are used by the emails above. Those two jobs run on the Cloudflare Worker's timer only, and they share the switch `CRON_ENABLED` with the daily emails. So if you decide to keep the daily emails on Vercel (see "What the free plan allows" below) and leave `CRON_ENABLED` off here, emails for later and the morning summary do not run at all. The Admin **System** screen says which timed jobs are on.

The morning job has no visitor, so its email links use `SITE_URL` when it is set and otherwise the real address, `https://elltpulse.com` (never the old Vercel address).

If more than about 40 students will have reminders on, read "What the free plan allows" at the bottom before you do this. On the free plan the morning job may be better left on Vercel.

Check the Worker logs the next morning for a line starting `Daily reminders: 200`. A line starting `Daily reminders: 502` means no email could be sent, and the line says why (for example a wrong `APPS_SCRIPT_SECRET`).

## 7. Retire Vercel (when you are happy)

Keep it for a week as a safety net, with its cron off. Then remove the domain from Vercel and pause or delete the project. Before you do, open a page on your own domain and check that its share card address and canonical link start with your own domain (they do unless a `SITE_URL` build variable says otherwise), so link previews stop fetching their picture from Vercel. If you decided to keep Vercel for the morning emails (see the free plan notes below), leave the project and its cron on and only remove the domain.

## 8. Slow down floods of requests to the API (recommended, five minutes)

The API (`/api/*`) already refuses a body that is too big, a request made by another website, and anyone who is not signed in (see [SECURITY.md](SECURITY.md#api-requests)). What it cannot do from the inside is slow down a *flood* of requests, because each running copy of the Worker counts only its own. Cloudflare can do it before a request reaches the Worker, and the free plan includes one rate-limiting rule.

1. Cloudflare dashboard → the **elltpulse.com** website → **Security** → look for **Rate limiting rules** (the menu names move around; it may be under **WAF** or **Security rules**) → **Create rule**.
2. **Rule name:** `Limit API requests per address`.
3. **If incoming requests match:** choose *Edit expression* and paste `(starts_with(http.request.uri.path, "/api/"))`. That matches the API only. Pages, files, `robots.txt` and the sitemap are not touched, and Googlebot does not call the API, so search is not affected.
4. **Rate:** count requests from the same **IP address**, **200 requests** in **10 seconds** (10 seconds is the shortest period the free plan offers; the numbers Cloudflare offers can change).
5. **Then:** **Block**, for **10 seconds**. A student who hits it waits a few seconds and is fine. If a school shares one address and someone is blocked by mistake, raise the number of requests (400, for example).
6. **Deploy**, and use the website's **Security → Events** page to see whether the rule ever fires. Someone opening the site normally never reaches 200 requests in 10 seconds.

Two cautions. Once payments are switched on, leave `/api/unlock-webhook` out of anything that *challenges* requests (Bot Fight Mode, a managed challenge): the payment provider's server cannot solve a challenge. And do not add a **Cache Rule** for `/api/*`: the API sends `Cache-Control: no-store` so that nothing private is ever kept, and it should stay that way.

## Switching back

Cloudflare → remove the custom domain, add the old DNS records for Vercel back, set `CRON_ENABLED` to `false`, turn the Vercel cron on, and put the old Site URL back in Supabase.

## What the free plan allows

These limits come from Cloudflare's documentation and can change. Check [the Workers limits page](https://developers.cloudflare.com/workers/platform/limits/) if something looks different.

| Limit | Free | Paid ($5 a month) |
| --- | --- | --- |
| Website files and audio | Free and unlimited | Free and unlimited |
| Worker calls (`/api/*`, `/library…`, `/sitemap.xml`) | 100,000 a day | 10 million a month included |
| Processing time per call | 10 ms | 30 s (adjustable) |
| Outgoing requests per call | 50 | 10,000 |

Waiting for another service, such as Gemini or Supabase, does not count as processing time.

- **AI feedback and student screens** use almost no processing time and fit easily.
- **The mentor student list** is the heaviest call. Roughly, 10 ms covers about 40 to 100 active students. If the mentor page starts failing with "Worker exceeded resource limits" (error 1102), switch on the $5 plan.
- **The Admin screens** (`/admin`, see [ADMIN.md](ADMIN.md)) read every account too. In the same kind of test the Overview needed about 5 ms for 100 accounts, 8 ms for 250 and 15 ms for 500, and the People list a little more. **About 150 accounts is a safe size.** Past it a screen can say "The server ran out of time" (error 1102): switch on the $5 plan.
- **The timer** (`*/10 * * * *`) is one of the **five timed triggers the free plan allows across the whole Cloudflare account**, shared with every other Worker you have. A timed run gets the same 10 ms of processing time as a call and up to 15 minutes of waiting. An idle tick (nothing due) measured about 0.2 ms. **Emails for later** send 25 people per tick (the same as one press of Send): measured 3 to 8 ms typically and up to about 17 ms in the worst run, whatever the size of the site, so about 150 people an hour. The **morning summary** reads the Overview's data once a day for each owner and shares the Overview's limit: about 3 ms for 50 accounts, 9 ms for 150, 16 ms for 400 and 32 ms for 1,000. On the $5 plan none of this is a limit.
- **The visit counter** (`/api/visit`, see [VISITS.md](VISITS.md)) is one Worker call for every page a visitor opens. It uses well under 1 ms, but the calls add up against the **100,000 a day** the free plan allows for everything the Worker does. If the site comes close, set `VISITS` to `off` or move to the $5 plan (10 million a month).
- **The weekly league** (`/api/league`, see [LEAGUE.md](LEAGUE.md)) has no timer. An ordinary call (open the board, sync after practice) uses at most 8 outgoing requests (a test holds it to that) and a fraction of a millisecond. The one heavy moment is the first call after each Monday 00:00 UTC (1 am in Nigeria), which closes the old week: it reads every member, works out who moves up and down, and writes it back in one step. Measured with a stand-in database: about 3 ms for 100 to 600 students, 7 ms for 3,000 and 29 ms for 10,000. **Up to about 3,000 students is safe on the free plan** (10 ms); past that the first call on a Monday can fail with error 1102, so switch on the $5 plan. A failed close is retried by the next call and loses nothing. The close reads 1,000 students per request and up to 10 requests, so **10,000 students is the most this version handles**; past that it stops with a clear message in the logs and the code needs a second pass. Set `LEAGUE` to `off` to switch the league off. **Friends** ([FRIENDS.md](FRIENDS.md)) use the same endpoint and add no timer: adding a friend makes about 17 outgoing requests (a test holds it to 25), a board call with the Friends tab at most 14 and the short answer for the Today card at most 7, all far below the 50 allowed per request on the free plan. **Chat** ([CHAT.md](CHAT.md)) has its own endpoint, `/api/chat`, and no timer: opening, sending or reporting makes at most 9 outgoing requests (a test holds it), about 0.5 ms of processing in the same kind of test. What adds up is the number of calls against the 100,000 a day: an open chat that is quiet looks for news about 18 times in 10 minutes (it waits 6, 10, 20, then 40 seconds, does not look at all while the page is hidden and stops after 15 minutes without a touch), and a lively one up to 100 times. A hundred students chatting ten minutes a day make between 2,000 and 10,000 calls a day. Set `CHAT` to `off` if the site gets close to the limit.
- **The Learning Library's pages** (`/library`, each article, and `/sitemap.xml`) are drawn by the Worker for each visit, so each one counts as a call and uses about 1 to 3 ms of processing time (measured, with a stand-in database; see [docs/LIBRARY.md](LIBRARY.md)). Ordinary pages and files do not touch the Worker.
- **A batch of 25 emails** is sent to the email script in 3 groups, so it uses about 6 outgoing requests.
- **The daily reminder job** is one run a day, and the free plan gives that whole run 10 ms of processing time, however many students it emails. Each student costs about a quarter of a millisecond (building their email and working out their streak and XP). In a test against a simulated database on an ordinary computer, 40 students took about 9 ms and 80 took about 18 ms. So **about 30 to 40 students is the most the free plan can email each morning**. Cloudflare's machines will differ a little, so treat that as an estimate. The 50 outgoing requests allow far more (about 150 students), so processing time is the limit to watch.
  - Past that point the morning log shows an error about exceeding the CPU time limit, and some or all of the emails are not sent.
  - Two ways out: switch on the $5 plan, or keep the Vercel project only for the morning job. For the second one, leave Vercel's cron switched on, set `CRON_ENABLED` to `false` here, and keep `APPS_SCRIPT_URL`, `APPS_SCRIPT_SECRET`, `CRON_SECRET`, `SITE_URL` and the Supabase variables on Vercel. Vercel's free plan does not have this limit.
- **The come-back and weekly emails** (`/api/send-lifecycle`, see [docs/EMAIL.md](EMAIL.md)) run in the same morning run, straight after the reminders, so they share its 10 ms of processing time and its 50 outgoing requests. The reminders always go first, so a run that is too long for the free plan loses the come-back emails, not the reminders. The job reads the last two weeks of results and each student's account, costs a fraction of a millisecond per student, and uses about 3 outgoing requests plus one for every 10 emails. It suits a small site on the free plan, and a bigger one on the $5 plan or on Vercel. The morning log shows a line for each job (`Daily reminders: 200 ...` and `Come-back and weekly emails: 200 ...`); to check it without sending anything, call `/api/send-lifecycle?dry=1` with your `CRON_SECRET`. Switch it off with `LIFECYCLE_EMAILS` = `off`.
- **Files:** each file can be up to 25 MiB and a site can have 20,000 files. This one has about 320 files, the largest under 5 MB. The Worker's own code is about 55 KiB zipped (the free limit is 3 MB).

## For developers

- `worker/index.js` is the entry point and `worker/router.js` holds the routing and the timer's work (the ten-minute tick: the daily emails, the morning summary and the due emails for later). Both are tested in `tests/worker.test.mjs`.
- `wrangler.jsonc` serves `dist/` as static files and sends `/api/*`, `/library`, `/library/*` and `/sitemap.xml` to the Worker first (`run_worker_first`). Any other address that is not a file also reaches the Worker, which answers the signed-in app's addresses with the app shell (`noindex`) and everything else with a real 404 (`worker/router.js`, `docs/SEO.md`).
- Add every new `api/*.js` file to the route table in `worker/router.js`. A test fails if you forget.
- The security headers and the content security policy are written into `dist/_headers` by the build and added by the Worker to the answers it writes itself (`src/lib/securityHeaders.js`, [SECURITY.md](SECURITY.md)). Cloudflare applies `_headers` to the files it serves, not to answers the Worker writes, which is why the Worker adds them too.
- To try it locally: `npm run build`, create a `.dev.vars` file (git-ignored) with the same names as step 2, then run `npx wrangler dev`.
