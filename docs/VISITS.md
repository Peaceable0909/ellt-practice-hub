# The visit counter

How often is the site opened, and from where? The owner sees the answer on **Admin → Visits** ([ADMIN.md](ADMIN.md#counting-visits)). The counter is the site's own, kept as plain numbers per day. It was built to answer "is it growing, and which post or page brings people" without any company's analytics and without following anyone.

## What it does, in one picture

1. A page opens in the browser. After a short wait (0.4 s, so a page that sends the visitor straight on is counted once, as the page they land on), the page sends one small message to `POST /api/visit` ([api/visit.js](../api/visit.js)).
2. The message holds a few plain words: which **kind** of page it was (`/learn`, never the lesson), whether it is the **first page of a visit**, phone, tablet or computer (from the screen width), signed in or not, installed app or browser tab, and, for the first page only, the **name of the website** the visitor came from (never the page) and a `?src=` label if the link had one.
3. The server drops anything that should not count, finds the country from the connection, and adds one to a handful of counters for today in the `site_visits` table, through the database function `count_visit`.
4. It answers `204`, nothing. The visitor never sees a problem, whatever happens.

## What is never kept

- **No cookie** and **nothing on the visitor's device** (no local storage, session storage or anything else). The Cookies page and `tests/trust.test.mjs` hold the code to that.
- **No IP address, no browser name, no account number, no name or email.** The address and the browser's name are looked at while the request arrives (to find the country and to drop robots) and are not written down.
- **No exact page.** `/learn/u1/l2/q4` is counted as `/learn`; an article is counted as `/library/article`; anything unknown is `other`. So the table cannot be filled with people's own lesson or a made-up address.
- **No sequence.** The table has one row per day, kind of count and value, such as "2026-12-28, country, NG, 37 pages, 12 visits". Nothing says which visitor made which row, so a number cannot be turned back into a person.

The [privacy page](../src/components/game/Privacy.jsx) ("Counting visits") and the [Cookies page](../src/components/trust/Cookies.jsx) say this in plain words. They are held to the code by `tests/visits.test.mjs`; if you change what is counted, change them in the same pull request.

## What is counted, and what is not

| Counted | Not counted |
| --- | --- |
| Each opening of the site or the installed app (a **visit**) and each page opened (a **page view**) | People whose browser sends **Do Not Track** (`DNT: 1`) or **Global Privacy Control** (`Sec-GPC: 1`): the page does not even send, and the server checks again |
| The kind of page, the country, phone / tablet / computer, signed in or not, app or browser | **Robots**: search-engine crawlers, link checkers, headless browsers, command-line tools, and anything with no browser name |
| Where the visit came from, for the first page only: Google, Bing, Facebook, WhatsApp, X, YouTube, TikTok, Telegram, the Play Store app, another site, or direct | `/admin`, `/mentor` and `/api` pages: the owner's own tools never count |
| A `?src=name` label on the link, for the first page only | Browsers driven by a program (`navigator.webdriver`), and ad blockers that block the request |

A visit is not a person. Reloading counts again, and one person on a phone and a laptop counts twice. The counter cannot tell people apart because telling them apart would need a cookie or a fingerprint. That is on purpose.

**Days start at midnight UTC** (1 am in Nigeria), so "today so far" is the time since 1 am.

## The one number to be careful with

The endpoint is public, so anyone who knows its address can send it counts. The server checks every field against a fixed set of values, caps the number of different `?src=` labels at 60 a day (the rest count as `other`) and limits the size of a message, so nobody can fill the table or break it, but they could add to the totals. Treat small differences as noise; a big, steady trend is real.

## Setting it up

1. Run `docs/sql/admin.sql` once in Supabase (SQL Editor → New query → paste → Run). It creates the table `site_visits` and the function `count_visit`, and allows only the server (the service key) to use them. The **Visits** screen and the **System** screen show the same text with a Copy button. It is safe to run twice.
2. That is all. `SUPABASE_SERVICE_ROLE_KEY` is already set if the mentor tools work. The counter starts on the next visit.

**Switch it off:** set `VISITS` = `off` (Text) in your hosting settings and deploy. The browser still asks, the server answers "off" and counts nothing. Leaving the SQL step undone, or removing `SUPABASE_SERVICE_ROLE_KEY`, has the same effect.

**Test it yourself:** open the site in a normal tab, then **Admin → Visits → Refresh**. To see why a visit was not counted, call the endpoint and read the `x-visits` header:

```
curl -si -X POST https://elltpulse.com/api/visit -H "Content-Type: application/json" \
  -A "Mozilla/5.0 (Linux; Android 13) Chrome/120 Mobile" -d '{"p":"/today","e":true,"d":"phone"}' | grep -i x-visits
```

The answer is one of `counted`, `off`, `not-set-up`, `private`, `bot`, `skip`, `bad` or `error`.

## Labelling links (to see which post brings people)

Add `?src=name` to the end of any link to the site: `https://elltpulse.com/?src=fb-post-3`. Names are 1 to 24 letters, digits, dots, dashes or underscores, in lower case. The **Visits** screen lists them under **Links you labelled**. It works with any link: a Facebook post, a WhatsApp message, an email, a poster's QR code. `?utm_source=name` is read the same way.

## Cost and limits

- Every page a visitor opens is one call to the Worker. The free plan allows **100,000 Worker calls a day** ([CLOUDFLARE.md](CLOUDFLARE.md)); the counter, the sign-in checks, the AI feedback and the Library share that. A call to the counter uses well under 1 ms of the 10 ms the free plan gives each call, and one outgoing request (of 50). If the site ever comes close to the daily limit, set `VISITS` to `off` first.
- The table holds about 40 to 80 rows a day (one per page kind, country, source, label, …), so a year is a few tens of thousands of rows: small. The screen reads the last 31 days.
- The screen reads the last 31 days in up to five pages of 1,000 rows and says when a list is cut short.

## For developers

- [api/visit.js](../api/visit.js): the endpoint. It never stores an address or browser name; the account-deletion test (`tests/account.test.mjs`) skips function calls (`rpc`) and treats `site_visits` as a shared table that holds no one's data.
- [src/lib/visitRules.js](../src/lib/visitRules.js): every rule as a pure function (`pageGroup`, `fromGroup`, `cleanTag`, `deviceClass`, `countryOf`, `isBot`, `readVisit`, `visitBody`, `visitAllowed`, `postVisit`). Edit the list of sources (`SOURCES`) or the page groups here.
- [src/lib/useVisitCounter.js](../src/lib/useVisitCounter.js): the hook that `App.jsx` calls. [src/lib/visitStats.js](../src/lib/visitStats.js): sums the rows for the screen.
- `docs/sql/admin.sql` and `src/lib/adminSql.js` (identical, checked by a test): the table and the function.
- Tests: `tests/visits.test.mjs`.
