# The Learning Library

A place on the site, at `https://elltpulse.com/library`, where you publish English study articles from your phone. Each article has its own
address, shows up in the library's search box, is added to `sitemap.xml` the moment you publish it, and can be found by Google. Mentors write
and publish in the app (**Mentor → Library**); everyone else just reads.

Nothing here promises a ranking. The library gives Google real pages to find; whether and when it lists them is up to Google (check **Pages** in
Search Console after a few days). **The library starts empty**: until the first article is published, `/library` shows a short "first articles
are on their way" page that asks search engines not to list it, and the footer has no link to it.

## Set it up (once, about five minutes)

1. **Create the table.** Open your Supabase project → **SQL Editor** → **New query**. Paste everything in [`docs/sql/library.sql`](sql/library.sql) and press **Run**. It is safe to run
   again later (it only adds what is missing). It makes one table, `library_articles`, and lets everyone *read published articles only*. Nobody can write to it
   from a browser; all changes go through the server.
2. **Check three settings in Cloudflare** (Workers → ellt-practice-hub → **Settings → Variables and secrets**, the *runtime* ones, not the build ones):

   | Name | What it is | Probably already there? |
   | --- | --- | --- |
   | `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` | Your Supabase address and public key, the same as the app uses | Yes |
   | `SUPABASE_SERVICE_ROLE_KEY` | Supabase → **Project settings → API → service_role**. Make it a **secret**. Saving an article needs it; reading does not | Yes, if the mentor tools work |
   | `MENTOR_EMAILS` | The emails allowed to write, separated by commas. The same list as the other mentor tools | Yes |

   Never paste the service key into a chat or a file in the code.
3. **Write.** Sign in as a mentor → **Mentor → Library → New article**.

## Writing and publishing

| Field | Rule |
| --- | --- |
| Title | 10 to 70 characters. It is the page's main heading and what people see in a link preview |
| Web address | Small letters, numbers and hyphens, 3 to 80 characters. It follows the title until you change it, and is **locked once the article is published** so that links to it never break (take it down first to change it) |
| Summary | 70 to 160 characters. It is what people read under the title in Google, so write it for them |
| Topic | Grammar, Vocabulary, Reading, Listening, Writing, Speaking, Exam tips or Study habits |
| Article | Up to 30,000 characters. **To publish: at least 200 words and at least one `##` heading.** No pictures and no HTML |

**Formatting** (the screen has a "How to format the article" help, and a **Preview** tab that shows the real page):

```
## A heading for each part of the article
### A smaller heading inside a part

Normal paragraphs are separated by a blank line. **bold**   *italic*
[a link to a page here](/english-grammar-practice)   [a link to another website](https://example.org)

- a bullet point
- another one

1. a numbered step
2. the next step

> a quotation or a tip

| Word | Meaning |
|------|---------|
| walk | go on foot |
```

- **Save draft** keeps it private. Only mentors see drafts.
- **Publish** puts it on the site at once: its own page, the library list, the sitemap. The screen first tells you what is still missing (it lists it before you press anything).
- **Save changes** on a published article changes the live page at once.
- **Unpublish** takes it off the site (the address then answers "not found") and turns it back into a draft. Publishing it again keeps its first publication date.
- **Delete draft** removes a draft for good. A published article cannot be deleted; take it down first.
- Link to your other pages (the study guides, the Daily 5, other articles). It helps readers and search engines.
- **Write your own words.** Do not paste text from exam providers' books or sample papers, from other websites, or from AI without reading and correcting it. The exam disclaimer says the site is an independent study tool and that is only true if the articles are too.

## What visitors and Google get

- **Complete pages, no script needed.** The server draws `/library` and each article with the text already in the HTML, its own title, description, canonical address, share card
  and structured data (an `Article` and a `BreadcrumbList`, naming the site as author and publisher and nobody else, with no ratings). The app then draws the same page
  again, so nothing jumps.
- **The list** has a search box and one button for each topic, newest articles first, up to 200 articles. Searching happens in the browser.
- **Under each article**: three more to read (same topic first), a "Practise on ELLTPulse" box, and the independent-study-tool note.
- **`/library` is only listed by search engines when there is at least one published article.** Before that it says `noindex`.
- **The sitemap** gets `/library` and every published article, with the day each last changed. With no published article it is exactly the file the build wrote.
- **Unpublished or unknown addresses** are a real 404 that search engines drop, not a blank page.

## If something goes wrong

| What you see | What it means | What to do |
| --- | --- | --- |
| "The library table has not been created yet" in Mentor → Library | Step 1 was not done | Run `docs/sql/library.sql` in Supabase |
| "Saving needs one more setting" | `SUPABASE_SERVICE_ROLE_KEY` is missing at runtime | Add it as a secret in Cloudflare, then try again |
| "The site is not connected to the database" | `VITE_SUPABASE_URL` or `VITE_SUPABASE_ANON_KEY` is missing at runtime | Add them under runtime variables |
| "This account cannot change the library" | The signed-in email is not in `MENTOR_EMAILS`, or the address is not confirmed | Add it to the list |
| A visitor sees "The library is busy" (status 503) | Supabase did not answer. The page asks search engines to come back later and is never kept | Check Supabase's status; nothing else on the site is affected |
| `/library` shows "The first articles are on their way" although you published | The table is missing, or the public read rule was not created | Run `docs/sql/library.sql` again |

A broken or missing database never harms any other page: only `/library`, `/library/…`, `/sitemap.xml` (which then falls back to the file) and `/api/library` use it.

## What it costs on the free Cloudflare plan

Library pages and the sitemap are drawn for each visit, so they run in the Worker (static pages do not). Each one counts toward the free plan's **100,000 Worker
requests a day** (`docs/CLOUDFLARE.md`), and each article visit makes two small reads from Supabase. Measured on an ordinary computer with a stand-in database
(so Cloudflare will differ a little), the **processing time per visit** is about:

| Page | Processing time | Free plan limit |
| --- | --- | --- |
| An article of 1,500 words | 1.7 ms | 10 ms |
| The longest article allowed (30,000 characters) | 2.7 ms | 10 ms |
| The library list with 20 articles | 1 ms | 10 ms |
| The library list with 200 articles (the most it shows) | 3 ms | 10 ms |
| `/sitemap.xml` with 200 articles | 1.7 ms | 10 ms |

The pages tell browsers to keep them for 30 seconds. If one article ever gets a lot of visitors, the next step is to cache the drawn page on Cloudflare for a minute (not done: it
is not needed yet and would delay a takedown by that minute).

## Ads

Ads are off (`ADS_ENABLED`, `docs/ADS.md`; AdSense, `docs/ADSENSE.md`). When AdSense is switched on, `/library` and the articles are the **only** pages allowed to carry ads
(`AD_PAGE_PREFIXES` in `src/lib/adsense.js`); the study guides, the practice screens and the legal pages never load ad code.

## Things to decide

- **A link in the footer and in "What's new".** Not added, because it would send visitors to an empty library. Add it with the first article (`src/lib/trustData.js`, the footer's column lists).
- **Who writes.** Everyone in `MENTOR_EMAILS` can publish. If that is more people than you want, shorten the list.
- **A teacher's read.** If articles are written with AI help, have a teacher read them before they are published. The library page says nothing about how an article was written;
  the study guides do (`TopicPage.jsx`).

## For developers

| Piece | Where |
| --- | --- |
| The table, its limits and its read rule (RLS) | `docs/sql/library.sql` |
| Shared small core (path, topics, limits, slug check) | `src/lib/libraryCore.js` (imported by `seo.js`, `boot.js`, `App.jsx`; keep it tiny) |
| Body format, rules, HTML pieces, templates, `publicArticle`, `indexView` | `src/lib/library.js` (only the library's lazy chunks, the API, the Worker and tests import it; a test checks) |
| Database access (PostgREST, the public key for reading, the service key for writing) | `src/lib/libraryStore.js` |
| Public read and mentor write API | `api/library.js` (also routed in `worker/router.js`) |
| The pages for each visit, the library part of the sitemap | `worker/library.js` |
| The templates the build writes | `scripts/prerender.mjs` → `dist/library.html` (empty library, `noindex`), `dist/library.tpl`, `dist/library-article.tpl` (markers like `[[LIB_TITLE]]`; noindex headers in `public/_headers`) |
| The pages in the app | `src/components/library/`, `src/lib/libraryClient.js` |
| The mentor screen | `src/components/Mentor/Library.jsx`, `src/lib/libraryApi.js` |
| Head, structured data, sitemap lines | `buildLibraryHead`, `buildArticleHead`, `libraryPages` in `src/lib/seo.js` |

How a visit works: `wrangler.jsonc` sends `/library`, `/library/*` and `/sitemap.xml` to the Worker first (`run_worker_first`). The Worker reads the published articles with the **public** key,
fills the template in one pass (so text typed by a writer is never read as a marker), replaces the head between the `<!--seo:start-->`/`<!--seo:end-->` markers, and puts
the page's data in `<script type="application/json" id="library-data">` (with `<` written as `\u003c`). The app takes over from that data without asking the server.
An empty library, a missing table or missing settings answer with the plain file the build wrote; an article that does not exist answers the router's real 404; a database that is
set up but not answering gives a 503 with `Retry-After`. Capitals and a closing slash are redirected (301).

Safety: article text is escaped everywhere; the only HTML is what `renderBody` writes (a small fixed set of elements, links only to `/…`, `#…` or `https://…`); the database refuses writes
from the public key; mentors are checked on the server (`MENTOR_EMAILS`, confirmed address) for every change; the table's checks repeat the limits.
`SITE_URL`, if set as a **runtime** variable, is the origin the library pages use (the rest of the site reads it at build time); leave it unset to use `https://elltpulse.com`.

Tests: `tests/library.test.mjs` (body format, rules, HTML pieces, escaping, search), `tests/library-api.test.mjs` (the API against a stand-in database), `tests/library-pages.test.mjs`
(builds the site and asks the real Worker for every kind of address, including hostile text, failures and the sitemap, and checks that the Worker's page and the app's page are identical),
`tests/library-client.test.mjs` (embedded data, links that stay inside the app, mentor advice).
