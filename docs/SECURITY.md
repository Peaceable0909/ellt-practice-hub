# Security: headers, the content security policy, API requests and the database check

Two parts. **Headers and the content security policy** (what a browser agrees to do with the site's pages) come first. **API requests** (what the server does before it looks at a request's words: size limits, other websites, error text, the brake on AI feedback) start at [API requests](#api-requests).

Every page and file of the site is sent with a set of safety headers, and every page is protected by a **content security policy** (CSP): a list, written for the browser, of where a page may load scripts, pictures, fonts and data from. If someone ever managed to put a script into a page, the browser would refuse to run it, because the script is not on the list.

Nothing here changes how the site looks or works. It changes what a browser agrees to do.

**The short version:** the list lives in one file, `src/lib/securityHeaders.js`. The build writes it into `dist/_headers`, the Worker adds the same kind of headers to the answers it writes itself, and the tests hold both to it. If the policy ever blocks something it should not, there is a switch (see "If the policy blocks something" below) and nothing else has to change.

## The headers

| Header | What it does |
| --- | --- |
| `Content-Security-Policy` | The list described below. |
| `Strict-Transport-Security` | "Always use https for this site", for a year. Without `includeSubDomains` and without `preload`: those two reach every address under the domain and cannot be taken back quickly, so they are a decision for the owner, not a default. |
| `X-Content-Type-Options: nosniff` | A browser must believe the file type the server names, never guess that a text file is a script. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Another site is told only that the visit came from elltpulse.com, never which page. (The API answers use `no-referrer`.) |
| `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'` | Another site cannot show ELLTPulse inside its own page (clickjacking). Two headers say the same because older browsers only know the first. |
| `Permissions-Policy` | Camera, location, payment and USB are off (only names Chrome recognises are listed: it writes a console warning for every visitor for a name it does not know). The **microphone stays on for this site** (the speaking practice), and the browser still asks the student first. Device motion is deliberately not listed: the home page's picture card tilts with it. |
| `Cross-Origin-Opener-Policy: same-origin-allow-popups` | A window of another site that opened this one cannot reach back into it. Pop-ups this site opens keep working. |
| `X-Permitted-Cross-Domain-Policies: none` | Old Flash and PDF plug-ins may not read the site's files. |

Left out on purpose: `Cross-Origin-Resource-Policy` on files (the emails show pictures from `/brand/*`, and other sites must be able to show the social-media card), `Cross-Origin-Embedder-Policy` (it breaks pictures from other sites for no gain here), and a `report-uri` (nothing is set up to receive reports).

The API (`/api/*`) is data, never a page. Every answer of it carries `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer`, `nosniff` and `Cache-Control: no-store`, wherever the code that wrote the answer did not set its own (the small email pages, such as the unsubscribe page, have a policy of their own, and it wins).

## The content security policy, directive by directive

```
default-src 'self';
script-src 'self' 'sha256-…' 'sha256-…' 'sha256-…' https://static.cloudflareinsights.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
media-src 'self' blob: data:;
font-src 'self';
connect-src 'self' https://<your project>.supabase.co;
worker-src 'self'; manifest-src 'self';
frame-src 'none'; object-src 'none';
base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

- **`default-src 'self'`**: anything not named below comes from this site only.
- **`script-src`**: scripts come from this site's own files, from **three inline scripts named by their hash**, and from Cloudflare's analytics file. The inline ones are the start-up script of every page (it marks a signed-in student before the page is drawn, so nothing flashes) and the two small scripts of the offline page. A hash is the fingerprint of one exact script: a script someone injects has a different fingerprint and is refused. There is **no `'unsafe-inline'` and no `'unsafe-eval'` for scripts**.
- **`style-src 'unsafe-inline'`**: the app draws many screens with `style="…"` attributes, so inline styles stay allowed. Styles cannot run code.
- **`img-src … https:`**: pictures may come from any https address (a student's own picture link, for example) and from `data:` and `blob:` (the writing-photo preview and the small inline pictures of the home page).
- **`connect-src`**: the browser may talk to this site and to the database address the site was built with (`VITE_SUPABASE_URL`). When the build has no such address (a local build), any `*.supabase.co` project is allowed.
- **`frame-src 'none'`**: the site shows no other site in a frame. The two email previews (Admin and Mentor) use sandboxed `srcdoc` frames, which this does not affect (checked in a real browser).
- **`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`**: no plug-ins, no `<base>` tag that could re-point every link, forms only to this site.

### How a new inline script gets allowed

It does not need doing by hand. `scripts/headers.mjs` reads every built page (`*.html`, the library templates and the offline page), hashes every classic inline `<script>`, and writes the list into `dist/_headers`. A test (`tests/seo-build.test.mjs`) fails if a page has an inline script that the file does not name, or the other way round. Still, every inline script is one more thing the policy trusts, so keep them few and small: the test allows at most six.

Scripts that only hold data (`application/ld+json`, `application/json`, `text/plain`: the structured data for search engines, the library's data block and Google's inactive ad tag) are never run by the browser and need nothing.

### What the Worker does

Cloudflare applies `_headers` to the files it serves, but **not** to answers the Worker writes itself. So `worker/router.js` adds the headers to: every API answer (including errors), the redirects, the 405 and 404 answers, and the Learning Library pages. A library page is made by the Worker from the template `library.tpl`/`library-article.tpl`, so it takes its policy from that template's own headers (`pageHeadersFrom`): it runs exactly the scripts its template has, and nothing else from the template (its `noindex`, its caching) comes along. The Worker never makes up a policy: it only passes on the one the build worked out.

## Changing the policy

1. Edit `src/lib/securityHeaders.js` (`BASE_HEADERS`, `API_HEADERS`, `buildCsp`).
2. `node --test tests/headers.test.mjs tests/seo-build.test.mjs` and `npm run build`.
3. `vercel.json` carries the same basic headers for the Vercel copy of the site (a test keeps the values equal). Vercel adds its own `Strict-Transport-Security`. The Vercel copy has no policy, because a policy needs the hash of each script and only the Cloudflare build writes it; that copy is a preview and is marked noindex.
4. Open the built site (`npx vite preview`, or any static server that applies `dist/_headers`) in a browser with the console open and look for lines that start with "Refused to" or "Content Security Policy". The build tests cannot see those. What was checked this way when the policy was added is at the bottom of this page.

## If the policy blocks something

A visitor would see a feature not working while the console says "Refused to … because it violates the following Content Security Policy directive". Two build variables in Cloudflare (**Workers & Pages** → your Worker → **Settings** → **Build** → **Variables and secrets**, the same place as `VITE_SUPABASE_URL`, so they apply to the build) act as a switch:

| `CSP_MODE` | Result |
| --- | --- |
| *(not set)* or `enforce` | The policy is in force. |
| `report-only` | The browser does not block anything; it only writes what it would have blocked to the console. Use it to find out what is wrong. |
| `off` | No policy is sent. The other headers stay. |

After changing it, run a new build (**Deployments** → **Retry build**, or push any small commit), because the value is baked into the file at build time. Then tell whoever looks after the code which line the console showed, so the policy can be fixed for good and the switch put back.

## Google ads (AdSense)

While `VITE_ADSENSE_LIVE` is `true`, the build sends **only** `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'` and leaves out the rules about scripts, pictures and connections. The reason is Google's own guidance: it supports only a policy whose scripts carry a fresh random `nonce` on every page and says it does not support allow-lists (<https://support.google.com/adsense/answer/16283098>). A host that serves ready-made files cannot add a fresh nonce to every page, and Google warns that any other policy "may result in a disruption of ad serving". Ads matter more than this one rule, so they win; the four rules that remain cannot disturb ads. With `VITE_ADSENSE_LIVE` off (today), the full policy is in force. `tests/seo-build.test.mjs` builds the site both ways.

## The Adsterra banner (home page only)

While the build variable `VITE_ADSTERRA_BANNER` holds a good banner address and Google ads are off ([ADSTERRA.md](ADSTERRA.md)), the banner's script host is added to the policy of **the home page and nothing else**. The build then writes four rules instead of one:

| Address | What it sends |
| --- | --- |
| `/*` (every address) | the basic headers only (nosniff, referrer, framing, HSTS, permissions, opener policy) |
| `/` (the home page) | the full policy, plus `https://<ad host>` in `script-src` and `connect-src`, and `frame-src https:` (the banner comes in a frame) |
| `/:section` (one part: `/play`, `/app`, `/sw.js`) | the full policy |
| `/:section/*` (anything longer: `/assets/x.js`, `/library/an-article`) | the full policy |

Why four rules and not a policy in `/*` that the home page then overrides: Cloudflare runs the rules that match an address in the order of their patterns (`/` before `/*`), it cannot take a header away from a rule that runs later, and it joins a header that two rules both send. Two policies sent together are both enforced, so the extra host would still be blocked by the stricter one. The three policy rules never overlap, so every address gets exactly one policy. `tests/adsterra.test.mjs` proves that with a copy of Cloudflare's matching on a list of real addresses. With no banner address, with Google ads on, or with `CSP_MODE=off`, the file is the same single `/*` rule as before.

What stays: no inline script the build did not write, no plug-ins, forms only to this site, no framing by other sites, pictures over https. What the home page gives up: scripts and connections may also go to that one host, and frames from any https address (Adsterra does not publish the addresses its banner frames come from). Leaving the home page after the ad ran reloads the page, so the code and the looser policy never follow a visitor into the rest of the site.

## Things that are not a fault

- **Cloudflare's Bot Fight Mode** (if it is ever switched on with "JavaScript Detections") adds a small inline script of its own to pages. The policy refuses it, the console shows one "Refused to execute inline script" line, and the site is unaffected: the check only loses one signal. If Cloudflare ever needs that script to run, set `CSP_MODE` to `report-only`.
- **Browser extensions** add their own scripts and styles and sometimes show up as violations in the console. They are not the site's.
- **The Cloudflare analytics beacon** is allowed on purpose (`https://static.cloudflareinsights.com` for the script, and this site's own `/cdn-cgi/rum` for what it reports, which `connect-src 'self'` covers).

## What was checked, and with what result

Automated (`node --test tests/*.test.mjs`): the policy's directives, that no script rule contains an inline or eval permission, that a hash that is not a real SHA-256 cannot enter the policy, that the database address is the one the build was given, the three modes, the ads exception, that the built `_headers` file has one rule for every address and names exactly the inline scripts found in every built page and template, that the Worker's API answers (including errors) and its own answers carry the headers, that a library page takes its policy from its template without taking its `noindex`, that `vercel.json` matches, and that the app's source uses nothing the policy would block (`eval`, `new Function`, `javascript:` addresses, workers, sockets, requests to other sites, frames other than the two email previews).

In a real browser (Chromium, phone size, the built site served with its real `dist/_headers`): 12 public addresses (home, About, Play, Privacy, Cookies, Terms, Help, Contact, a study guide, the Library, the 404 page, the offline page) loaded with **no `securitypolicyviolation` event and no console error**, and each started its app. A pretend signed-in student (the backend answered by a stand-in) opened ten screens (Today, Progress, Practice, Mock tests, a lesson, Learn, Profile, League, Admin, Mentor) with none. Probes that must work did: a picture from a `blob:` address, a picture from a `data:` address, a sandboxed `srcdoc` frame, a request to this site, a sound file, an inline `style` attribute, registering the service worker. Probes that must be refused were refused: a script from a `blob:` address, an injected inline script, a frame to another site, a request to another site. A control page with the script hashes removed had its start-up script blocked, which shows the check can fail.

Not done: the live site has not been run through an outside scanner such as <https://securityheaders.com/> or <https://observatory.mozilla.org/>, and the result of those is not claimed here. Run them after deployment and look at the headers, not only at the grade.

## API requests

Every handler in `api/` is called with a `Request` and answers with a `Response` (they run unchanged on Cloudflare and on Vercel). Before a handler looks at what a caller wrote, it makes two checks. Both come from one small file, `src/lib/requestGuard.js`, so they are the same everywhere, and `tests/apiHardening.test.mjs` goes through the real handlers one by one.

### A body is read only up to a limit

`readJson` and `readText` read a body **up to a limit in bytes** and stop there. A request that says in its `Content-Length` that it is too big is refused without reading a byte. One that does not say (or lies) is cut off as soon as it crosses the limit, and the sender is told to stop. Nothing beyond the limit is kept in memory. Before, each handler read the whole body first and looked at its size afterwards, so a body that never ended could fill a Worker's memory.

| Handler | Reads at most | If it is too big |
| --- | --- | --- |
| `account` (delete my account) | 2 KiB | 413 `too_big` |
| `admin`, `mentor` | 64 KiB | 413 `too_big` |
| `unlock` (payment) | 8 KiB | 413 `too_big` |
| `library` (a mentor changing an article) | 256 KiB | 413 `too_big` |
| `email` (the welcome call) | 2 KiB | 413 `too_big` |
| `email` (the unsubscribe page's own form) | 2,000 bytes | 413, the same friendly page as before |
| `chat`, `league` | 4 KiB | 400 `bad_request` (as before) |
| `visit` (the visit counter) | 2 KiB | 204 with `x-visits: bad` (as before) |
| `feedback` (AI feedback) | about 15 MB: three pictures of 5,000,000 letters, a 12,000-character prompt and some room (worked out from the handler's own limits) | 413 `too_big` |
| `unlock-webhook` (the payment provider's server) | 1 MiB, read exactly as sent, because the provider's signature is over those bytes | 413 `too_big` |

Where a sign-in is needed it comes first, so someone who is not signed in gets "please sign in" and none of their body is read (`chat`, `league` and `visit` look at their small body first and cut it at 4 KiB, 4 KiB and 2 KiB). The numbers are written out in the tests on purpose: raising one should be a decision.

### Another website cannot call the site's own API

Browsers say where a request came from: `Sec-Fetch-Site` on every request from current Chrome, Edge, Firefox and Safari, and `Origin` on every POST from older ones. `crossSite()` says "this came from a page of another website" when `Sec-Fetch-Site` is anything but `same-origin` (or `none`, something the person did directly), or, when that header is missing, when `Origin` is not the site's own address (the address the request was sent to, or the host of `SITE_URL`). A request with neither header did not come from a web page (a server, a script, the daily job), so it is not what this guards against; it still needs its own password (a sign-in token, `CRON_SECRET`, a signature).

It was not an open door before: the API uses no cookies, answers no cross-site preflight, and every change needs a sign-in token that a page of another website cannot read. This is a second lock on the same door. It is applied, before anything else happens, to `account`, `admin`, `mentor`, `unlock`, `library` (changing it; reading stays open), `email` (the JSON call), `chat`, `league`, `feedback` and `visit`. The answer is `403 cross_site` ("This request did not come from the site itself."), and for the visit counter the same quiet `204` with `x-visits: cross-site`.

It is **not** applied to the unsubscribe page's form (its signed link is the password, and mail programs send one-click unsubscribes from their own servers), to the payment webhook (the signature is the password) or to the daily jobs (`CRON_SECRET`). A test keeps this list (`NOT_FOR_BROWSER_PAGES` in `tests/apiHardening.test.mjs`): a new handler must either call `crossSite()` or be listed there with its reason.

Nothing that works today is refused: the site's own pages only ever call their own address, and `www.elltpulse.com` redirects to `elltpulse.com` before any call. A page of a sister address (`same-site`) counts as another site here.

### What a failing daily job says

`api/send-reminder.js` and `api/send-lifecycle.js` used to answer an unexpected failure with the error's own text, which could name a database address or part of an answer from another service. They now answer `{ "error": "server_error" }` and write the first 120 characters of the reason to the log (Cloudflare: the Worker's Logs; Vercel: Logs). Only a caller holding `CRON_SECRET` ever saw the old text, so this was tidiness, not a hole.

### Links in library articles

`safeHref` (`src/lib/library.js`) decides which links an article may hold: a page of the site, a place on the page, or an `https://` address. A link such as `/\evil.example` used to pass as "a page of the site", but browsers read a backslash as a slash, so it led to `evil.example`. Only a mentor can write an article, but the link is now refused (its words are shown without a link), as `//evil.example` always was.

### The brake on AI feedback

`api/feedback.js` costs money on every call. It already counted calls per student per day (40, `FEEDBACK_DAILY_LIMIT`). It now also has a short brake (8 in a minute, with a `Retry-After` time), and both are kept for at most 5,000 students at a time (`src/lib/rateLimit.js`: the least recently seen are forgotten first), so a flood of different accounts cannot fill the memory.

These limits belong to **one running copy** of the Worker and start again after a restart. They slow down a loop that asks again and again; they are not a quota. What holds everywhere is Google's own limit on the Gemini key (set it in Google AI Studio) and a Cloudflare rate-limiting rule on `/api/` (docs/CLOUDFLARE.md). The visit counter has no brake of its own on purpose: it keeps no address, so it cannot count per person, and counting one beacon per page view is the whole point.

### What was checked, and with what result

Automated (`node --test tests/*.test.mjs`, 1,647 tests, all passing when this was written): every limit in the table above, on the handler it belongs to, three ways (a body that is too big, a request that *says* it is too big in its `Content-Length`, and a body that never ends and must be cancelled); that nobody who is not signed in has a body read; that each browser-facing handler refuses `Sec-Fetch-Site: cross-site` and `same-site` and a foreign `Origin` without contacting the sign-in service, and lets through the site's own pages and callers without those headers; that the unsubscribe form, the webhook, the daily jobs and reading the library are not held back; that a failing daily job hides its error text and logs it; the AI feedback brake (8 a minute, then the daily limit); the backslash link; and three tests that hold the rules for the next handler (no `req.json()` or `req.text()` in `api/`, every handler is guarded or listed with its reason, one place for the reader).

As a negative control the same test file was run against the unchanged handlers: 22 of the 39 tests that do not send an endless body failed, as they should. The first try, with the endless-body tests included, was stopped by the machine running out of memory, which is the problem in a nutshell.

Over a real network connection (a small Node web server around the real Worker code and a stand-in sign-in service, requests sent with `curl`, one run each): a signed-in student posting a **200 MB body** to `/api/account` got `413` after 13 ms, with 65,524 bytes taken from the connection and the server at 58 MB of memory. The unchanged code took all 200,000,000 bytes, grew to 647 MB and answered `400` after 492 ms. A body that never ends, sent to `/api/admin`, got `413` after 2 ms and 131,049 bytes. A request marked `Sec-Fetch-Site: cross-site`, or with `Origin: https://evil.example`, got `403 cross_site` (the unchanged code answered `200` to the same request); the same request marked `same-origin` got `200`.

In a real browser (Chromium, phone size, the built site behind the real Worker router and handlers, a pretend signed-in student): the app's own calls to `/api/mentor`, `/api/admin`, `/api/library`, `/api/unlock`, `/api/league`, `/api/chat`, `/api/account` and `/api/email`, made from the page, all reached their handler (Chromium sent `Sec-Fetch-Site: same-origin` and the site's own `Origin`; the answers were `200`, or `400` for the two calls that were sent empty on purpose), with no console message and no page error. A page on another site (`http://localhost:4199`, a different site from `127.0.0.1`) that posted to `/api/account` from that browser got `403 cross_site`, and its post to `/api/visit` got the quiet `204` with `x-visits: cross-site`.

The page does not send its visit beacon from a browser that is being driven by a program (`navigator.webdriver`), so the run above did not show it. A second run with that flag off showed the page's own beacon to `/api/visit` arriving as `same-origin` and passing the check (it was counted as `x-visits: not-set-up`, because the local stand-in has no service key).

Not done: none of this ran in Cloudflare's own runtime (`workerd`) before release, only in Node, with the same standard `Request` and `ReadableStream` calls; the deployed site is checked after each release instead.

## The database check (Supabase)

The three tables the app opens straight from the browser (`profiles`, `student_schedules`, `ellt_test_results`) and every table the server alone uses (league, friends, chat, library, admin) are protected by **row level security** in Supabase, not by the website's code. Only the database can say whether that lock is really on, so there is a script that asks it: [`docs/sql/security-check.sql`](sql/security-check.sql).

**How to run it (about a minute).** Supabase dashboard → your project → **SQL Editor** → **New query** → paste the whole file → **Run**. The same text is on the site: **Admin → System → "Check the database locks"**, with a Copy button. It can be run as often as you like.

**What you get:** one table. The first row is a **Summary** (`OK`, `WARNING` or `PROBLEM`, with counts). Below it every finding, with `PROBLEM` first, then `WARNING`, then `OK` and `INFO`. Each `PROBLEM` and `WARNING` says what is wrong in plain words and, where there is one, the line that fixes it. The areas it looks at:

| Area | Question |
| --- | --- |
| Tables | Is the lock (row level security) on for every table, and which rights do signed-out and signed-in browsers hold? |
| Policies | Does any rule let a browser see or change more than its own rows (for example `true`, or no condition)? |
| Functions | Can a browser call a function that runs with the owner's full power? Is its search path fixed? |
| Views | Does a view skip the lock of the table under it? |
| Storage | Which file buckets exist, and who may upload or read? |
| Realtime | Which tables send live changes? |
| Roles | Can `anon` or `authenticated` skip row level security? (They must not.) |
| Test | Really act as two different students and as a signed-out visitor: read, change and add rows that belong to someone else. |

**It only reads.** The one thing it creates is a helper function that lives for your visit and disappears when it ends (`pg_temp`). The "try to change someone else's row" tests each run inside their own step and are undone at once (a test holds the script to this: two such tries, each followed by its undo, nothing else that writes). The one thing a database never takes back is a used-up counter number, so a table that numbers its own rows may skip one number. That does no harm.

### What was checked, and with what result

Run on a scratch **PostgreSQL 16** on the build machine, with stand-ins for Supabase's three roles (`anon`, `authenticated`, `service_role`) and its `auth.uid()`, and the SQL files of this repository loaded:

- **A correctly locked database** (the three browser tables with row level security and own-rows-only rules; every other table closed to browsers): `WARNING`, **0 problems, 3 warnings, 40 ok, 0 notes**. The three warnings say a signed-out visitor holds table rights that the lock refuses; they are warnings because the lock is on, and the fix (`revoke all ... from anon`) is a single line the row spells out.
- **A database broken on purpose** with seven kinds of mistake: the Supabase starter policy that lets anyone read every profile; a table with the lock off; an "everything, always true" rule on the results; a function that runs with full power and is open to everyone; two views that skip the lock; a browser role allowed to skip the lock; a public file bucket anyone may upload to, and a table streamed live. Result: `PROBLEM`, **18 problems, 4 warnings, 21 ok, 2 notes**. Every planted mistake was named, and the "Test" rows showed a signed-out visitor reading every row and a signed-in student reading and changing other students' rows (and adding one in another student's name on the results table), each change undone at once.
- A first run on the correct database showed 7 problems. That was my own experiment's leftover, not the script: roles belong to the whole database server, and the broken database's setup had given `authenticated` the skip-the-lock right, which the "act as a student" tests then correctly reported. With the role put back, the correct database gives the result above.
- The row counts of the three tables were the same before and after the runs.

**Not done:** it has **not been run against the real Supabase project** (nobody can run it there but the owner). Supabase's SQL Editor should allow `set local role authenticated` (the editor's user can become `anon` and `authenticated`); if it does not, each "Test" row says `INFO: Could not test` instead of failing, and the other areas still work. **Please run it and keep the result**, then fix any `PROBLEM` row first.

## Reporting a problem, updates and the contact file

- **[`SECURITY.md`](../SECURITY.md)** (repository root) tells a researcher how to report a problem privately and what is covered. It points to GitHub's **Report a vulnerability**. That button only exists when the owner switches it on (see below). Until a public contact address is set on the site's contact page (the `VITE_CONTACT_EMAIL` build variable), there is no email address to offer, and none is written anywhere in the repository.
- **[`/.well-known/security.txt`](../public/.well-known/security.txt)** is the standard file that tells tools and researchers where to report (RFC 9116). It must carry an `Expires` date, and it is set to **1 December 2027**. **Renew it once a year**: change the date, keep it less than a year ahead. A test keeps the file's shape; it does not watch the date.
- **[`.github/dependabot.yml`](../.github/dependabot.yml)** asks GitHub for one pull request a month with the small version updates of the site's packages. Big version jumps are ignored on purpose. There is no automatic test run on GitHub, so **run `npm test` and `npm run build` before merging** such a pull request.
- **GitHub settings only the owner can switch on** (Settings of the repository, **Code security**): **Private vulnerability reporting**, **Dependabot alerts**, **Dependabot security updates**, **Secret scanning** and **Push protection**. Also a branch rule on `main` that blocks force-pushes and deleting the branch, and two-step sign-in on the owner's GitHub account. The code cannot do these for you.

## Known limits

- Inline styles are allowed (`style-src 'unsafe-inline'`). A style injection can change how a page looks, not run code.
- Pictures may come from any https address. That is needed for students' own picture links; a picture cannot run code either.
- No report address is set, so a blocked load is visible only in the visitor's own console.
- Only Cloudflare writes the policy. The Vercel copy of the site has the basic headers but no policy.
- The "another website" check trusts the headers a browser sends. A program that is not a browser can send anything, so it is a second lock only: the sign-in token (or the signature, or `CRON_SECRET`) is the first.
- Limits kept in memory (the AI feedback brake) are per running copy and are forgotten on a restart.
