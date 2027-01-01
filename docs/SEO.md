# Search engines and link previews (SEO)

How ELLTPulse shows up on Google and in shared links, what the code does for it, and the few things only the owner can do.
Nothing here promises a ranking or a date: Google decides what to list and when. What the site can do is make every public page easy
to find, read and trust, and keep everything private out of the way.

## The short version

- Every public page is **written into the page itself at build time**: its content, title, description, canonical address, share card
  and structured data are in the HTML that Google (or WhatsApp, or a phone on a slow network) gets, before any script runs.
- `sitemap.xml` and `robots.txt` are made by every build. They use the real address of the site, `https://elltpulse.com`.
- The signed-in app (Today, Learn, Practice and the rest) and the "page not found" page say **noindex**. An address that does not exist now
  answers with a real **404**, not the app with a "200 OK".
- The **Learning Library** (`/library`, and one address for each article) is the one part that is drawn for each visit, because mentors publish articles without a new build:
  the pages are complete HTML like every other page, and every published article is added to `sitemap.xml` at once (see [docs/LIBRARY.md](LIBRARY.md)).
- Tests build the site and check all of this (`npm test`).
- **You** only need to do the Search Console steps below (about ten minutes, once) and, if you like, the two Cloudflare settings.

## The public pages (ready to be listed)

| Address | Title | What it is |
| --- | --- | --- |
| `/` | ELLTPulse: free practice for any English test | The home page |
| `/play` | Daily 5: five free English questions a day | The Daily 5, no account needed |
| `/privacy` | Privacy policy | What is kept, who sees it |
| `/about` | About ELLTPulse: free English exam practice | What the site is, what it is not |
| `/whats-new` | What's new: latest changes | Changes people can see |
| `/help` | Help centre and FAQ | Common questions |
| `/contact` | Contact ELLTPulse: ask a question or report a problem | How to reach us, report a problem |
| `/terms` | Terms of use: the rules for using ELLTPulse | The rules, in plain language |
| `/cookies` | Cookies and storage | Everything kept in the browser |
| `/ai` | How ELLTPulse uses AI, and how far to trust it | Where AI is used and how far to trust it |
| `/disclaimer` | Exam disclaimer | Independent study tool, not an exam board |
| `/accessibility` | Accessibility: how ELLTPulse works for different users | What helps, what is still missing |
| `/english-learning` | Learn English online: a simple study plan | Study guide: how to learn English on your own |
| `/english-grammar-practice` | English grammar practice: rules and exercises | Study guide: the grammar mistakes that cost marks |
| `/english-vocabulary-practice` | English vocabulary: learn words that stick | Study guide: remembering and using words |
| `/english-reading-practice` | English reading practice: skim, scan, answer | Study guide: reading faster, True/False/Not Given |
| `/english-listening-practice` | English listening practice: tips and exercises | Study guide: predicting, notes, answers that change |
| `/english-writing-practice` | English writing practice: plan, write, improve | Study guide: a method for exam writing |
| `/english-speaking-practice` | English speaking practice: speak clearly, alone | Study guide: practising speaking with no partner |
| `/duolingo-english-test-practice` | Duolingo English Test practice guide | Exam guide: what the DET asks and how to prepare |
| `/oxford-ellt-practice` | Oxford ELLT practice: format and how to prepare | Exam guide: the four parts of the ELLT |
| `/library` | Learning Library: English study articles | The articles mentors publish, with search. **Listed by search engines only when at least one article is published** (until then it says `noindex`). Not in the file sitemap: the Worker adds it, and each `/library/<address>` article, when there is something to list |

The full list, with the description of each, is `PAGES` in `src/lib/seo.js`. The sitemap, the title and description, the structured data
and the breadcrumb all come from that one list. `/library` is in it marked `dynamic` (its content and its listing change without a build); the articles are not,
because they live in the database: `buildArticleHead` and `libraryPages` in the same file write their head and their sitemap lines.

## The study guides

Nine long, original pages, one for each skill and one for each exam the site helps with. They are what a person searching for
"English grammar practice" or "Oxford ELLT practice" should find: real teaching on the page, a short exercise they can try straight away, and
two buttons into the site (create an account, try the Daily 5).

- **What each guide has.** A lead paragraph, a "The short version" card, an "In this guide" contents list, four to nine sections (tables, worked examples, mistakes with the fix),
  an exercise whose answers stay hidden until the reader presses **Show the answer** (each answer has a reason), a **Practise on ELLTPulse** box that says
  only what the site really offers, three or four related guides ("Keep going"), "By ELLTPulse · Last updated" and a closing note that the site is independent,
  not connected to any exam board, and that the guide was written with the help of AI and has not been checked by a teacher yet. None of this is invented: no ratings,
  no reviews, no named author.
- **Where they live.** The list (addresses, titles, descriptions, headings) is `TOPIC_PAGES` in `src/lib/topics.js`. Each guide's text is its own file in
  `src/components/topics/` (`Grammar.jsx`, `Reading.jsx` …); `TopicPage.jsx` draws them all, so they look and behave the same.
  The guides load only when somebody opens one, like the other public pages. They are **articles** in the structured data
  (headline, `datePublished`, `dateModified`, the share picture, ELLTPulse as publisher) with a breadcrumb.
- **Facts about exams.** The IELTS numbers and the Duolingo English Test facts are pinned by `tests/topics.test.mjs`. The Oxford ELLT facts come from the
  test provider's own pages, which were read on **19 December 2026**, and the guide says so and tells the reader to check before booking. Exams change.
  If you update them, read the provider's page again, change the date in the guide and in the test, and do not add a price.
- **No ads.** Nothing from the ad programmes loads on a guide. `AD_PAGE_PREFIXES` in `src/lib/adsense.js` holds only `/library`, and a test keeps the guides off it.
  If you ever want ads on guides, change that list, and the tests that pin it, on purpose.
- **No copying.** The guides are written for this site. They do not use text from any exam book or website, and a test fails if two guides share long runs of words.
  They name the providers' own sites only where a reader needs them (a few allowed hosts, checked by a test).

## The private pages (kept out)

`/today`, `/learn`, `/profile`, `/practice`, `/mock`, `/det`, `/progress`, `/plan`, `/mentor` and `/admin`, and everything under them
(`APP_PATHS` in `src/lib/seo.js`).

1. They need an account for anything real: the data is protected by sign-in and by the database rules, not by being hard to find.
2. The page itself says `<meta name="robots" content="noindex, nofollow">`, and the server sends `X-Robots-Tag: noindex, nofollow`
   (`worker/router.js`, `public/_headers`, `vercel.json`).
3. They are **not** listed in `robots.txt` on purpose. A page that robots.txt blocks can never be told "noindex" (Google cannot read it),
   and writing `/mentor` or `/admin` in a public file only advertises them. `robots.txt` closes only `/api/`.
4. `/api/…` is the server. It answers JSON and is blocked in `robots.txt`.

`robots.txt` is a request to polite crawlers, not a lock. It is never what protects anything.

## How it works

| Piece | Where | What it does |
| --- | --- | --- |
| The list of pages | `src/lib/seo.js` | Title, description, label, "last changed" date and schema type of each public page; `buildHead`, `headHtml`, `applyHead`, `buildJsonLd`, `buildSitemap`, `buildRobots`; the app's addresses (`APP_PATHS`) |
| The build step | `scripts/prerender.mjs`, used by `vite.config.js` | After Vite builds the app, builds `src/entry-server.jsx` for Node, draws each public page to HTML, writes it into the built `index.html` (head between the `<!--seo:start-->` and `<!--seo:end-->` markers, content into `#root`), adds the page's own stylesheet and script preloads, and writes `robots.txt` and `sitemap.xml`. If any step fails the build fails, so a half-written site is never deployed |
| The files | `dist/index.html`, `dist/play.html`, `dist/about.html` … | One file per public page. The host serves `about.html` at `/about` (no ending), so addresses stay clean. `dist/404.html` is the "not found" page, `dist/app.html` is the empty shell of the signed-in app |
| The guides | `src/lib/topics.js`, `src/components/topics/`, `src/lib/inline.js` | The list of guides, each guide's text, and the template that draws them. The footer's **Guides** column, the routes, the build's list of sources and the sitemap all read the list, so a guide cannot be half added (a test checks) |
| The Worker | `worker/router.js`, `wrangler.jsonc` (`not_found_handling: "none"`) | A real file is served straight from the static files. Anything else reaches the Worker: the app's addresses get `app.html` (200, noindex); a public address typed in capitals is redirected; every other address gets `404.html` with the status 404 `/library`, `/library/*` and `/sitemap.xml` always reach the Worker first (`run_worker_first`), which draws the library pages from the database, or hands back the plain file or a 404 (`worker/library.js`) |
| The library | `worker/library.js`, `api/library.js`, `src/lib/library*.js`, `src/components/library/`, `scripts/prerender.mjs` | The build writes two templates (`dist/library.tpl`, `dist/library-article.tpl`) and the empty-library page (`dist/library.html`, `noindex`). For each visit the Worker reads what is published, fills the template, writes the page's own head and data, and the app takes over from that data. Details, limits and the owner's steps: [docs/LIBRARY.md](LIBRARY.md) |
| Taking over | `src/main.jsx`, `src/lib/pages.js`, `src/lib/lazyPage.js`, `src/lib/boot.js` | The app loads the page's script, then replaces the ready-made copy with the same page in one step. A reader who had scrolled keeps their place (the home page too). Signed-in browsers (and sign-in links) skip the ready-made copy and go through the loading screen as before |
| The head follows the address | `src/App.jsx` (`applyHead`) | When the app moves from one page to another without loading a new document, the title, description, canonical link, share tags, robots tag and structured data follow |
| Early script | `index.html` (inline, first thing in `<body>`) | Sets the dark or light theme before anything is drawn (no white flash), marks the page when a sign-in is stored (`ellt-session`) and when the address is a sign-in link (`ellt-callback`). Only those two hide the ready-made copy (`src/index.css`). `tests/first-screen.test.mjs` runs this script against `src/lib/landing.js` so the two never disagree |

Every public page, the home page included, **shows its ready-made copy at once**, so the text and the first picture appear before the app has
loaded (this is what Google's Largest Contentful Paint measures). The only visitors who wait for the app are a browser that looks signed in (it is
about to see the student's own page) and a sign-in link (it must not flash the home page).

The **home page** is the one page with a start-up animation. The ready-made copy is shown finished (nothing waits to be revealed). When the app takes
over, `src/main.jsx` adds the class `ellt-resumed` to `<html>` and sets `--ellt-resumed` to how long the ready-made copy has been on screen
(`shownForMs` in `src/lib/boot.js`), and `src/components/landing/landing.css` starts the app's copy of every animation already finished, or part-way
through for the headline block that was still moving. The visitor sees no flash and no second start-up. `Landing.jsx` clears the class when the page is
left, so a later visit in the same session is introduced as designed. `tests/first-screen.test.mjs` holds all of this.

### What the public pages download

A public page downloads React, the database client, the page itself and a small shared part: about 220 kB compressed for the home page (it was about 440 kB). The four
big screens (a lesson from the plan, Practice, the mock tests, Progress) carry the charts library and every test question (over 200 kB more), so
`src/App.jsx` loads them on first visit with `lazyPage`, and starts loading them in the background (idle time, not on a phone set to save data)
once a student is signed in, so opening one is still instant. `vite.config.js` (`manualChunks`) gives React and the database client a file each and
the test questions a file of their own, and deliberately does not name the charts library: naming it as a chunk put React inside it and every page
then downloaded the charts library. `tests/seo-build.test.mjs` builds the site and fails if a public page's first load reaches the charts library,
the test questions or a big screen, or grows past 300 kB compressed.

### Typefaces

Nunito (all text) and Fredoka (the home page's headlines) are files of the site itself, in `src/fonts/` (see the note there), not Google Fonts: a
visitor's browser makes no request to a font company, and the text does not wait for a second connection. They are variable fonts, one file per
alphabet holding every weight. `src/index.css` and `src/components/landing/landing.css` say which letters each file holds, so an ordinary English
page downloads the Latin file (42 kB and 29 kB) and nothing else; `scripts/prerender.mjs` preloads those Latin files in each built page (the Fredoka one
on the home page only). `font-display: swap` keeps the text readable in a system font if a file is late. The licence (SIL Open Font License) is published at
`/fonts/LICENSE.txt`. `tests/fonts.test.mjs` and `tests/seo-build.test.mjs` hold this: no font company's address anywhere, the right letters in the
right files, a preload on every page, real WOFF2 files that are never written into a style sheet.

The home page's main picture (the mascot) carries `fetchpriority="high"` (Chromium still asks for an `<img>` at low priority, so the page's head also has a high-priority preload for the same file; see Stage 4 below), and its block fades in where it stands
instead of rising: a picture that starts below the edge of a phone screen is measured smaller the first time it is drawn than after the app takes
over, and Google's Largest Contentful Paint would then be reported at the takeover.

### Settings (both optional)

| Variable | Where | What it does |
| --- | --- | --- |
| `SITE_URL` | Cloudflare **build** variable (and Vercel) | The site's address, for canonical links, share cards, the sitemap and the structured data. **Not needed**: without it the real domain `https://elltpulse.com` is used. Set it only to try the site on another domain. It must be a plain `https://…` address |
| `GOOGLE_SITE_VERIFICATION` | Cloudflare **build** variable | The token Google Search Console gives for the "HTML tag" way of proving the site is yours (see below). Written on the home page only. **Not needed** if you verify with DNS |

Note: `SITE_URL` as a *runtime* variable still sets where links in emails point, and where the library's pages and the library's part of `sitemap.xml` point. As a build variable it only affects the pages above. A host's temporary address (`workers.dev`, `pages.dev`, `vercel.app`, `netlify.app`) is **never** used, in either place: `siteOrigin()` (and the email code) fall back to `https://elltpulse.com` (`src/lib/siteHosts.js`).

## Search Console: what to do (once)

Google Search Console is free and shows whether Google has found your pages and what people searched to reach them.
It needs proof that the site is yours. Nothing can be done for you here: it is your Google account.

1. Open <https://search.google.com/search-console> and sign in with the Google account you want to own it.
2. Choose **Add property**, then **Domain**, and type `elltpulse.com`. (This covers `www` and every address at once.)
3. Google shows a line of text that starts `google-site-verification=`. Copy it.
4. In **Cloudflare**, open the `elltpulse.com` zone, then **DNS**, then **Records**, **Add record**: Type **TXT**, Name **@**, Content = the line you copied. Save.
5. Back in Search Console, press **Verify**. If it says "not yet", wait a few minutes and press it again.
   - *Other way, if you would rather not touch DNS:* choose **URL prefix**, `https://elltpulse.com/`, then **HTML tag**. Copy only the
     long code inside `content="…"`, add it in Cloudflare as a **build** variable named `GOOGLE_SITE_VERIFICATION`, retry the build, then press Verify.
6. **Sitemaps** (left menu): type `sitemap.xml` and press **Submit**. It should say "Success" and list the pages.
7. **URL inspection** (top bar): paste `https://elltpulse.com/`, press Enter, then **Request indexing**. Do the same for `/play`, `/about` and `/help`.
   It is allowed a few times a day. You do not need to do it for every page.
8. Come back after a few days. **Pages** shows what Google has indexed and, for the rest, *why not*. **Performance** shows searches and clicks once there are some.

What to expect: new sites often take days to weeks to show up, and a small site with few pages is listed slowly. The private pages
appearing under "Excluded by noindex tag" is correct. Do not worry about `/app` or `/404` appearing there too.

**Reading the report: the first one (export of 24 December 2026, data to the 21st).** 21 pages indexed, which are exactly the 21 pages of the
sitemap, and 11 not indexed, for two reasons. Both are expected and need no fix (Search Console files both under "Critical issues", which is
its wording, not a fault):

- **Excluded by 'noindex' tag: 2 pages.** `/today` and `/today?signup=1`, which the home page's *Start free* buttons link to. They are the app,
  so they are private on purpose (the tag is in the page and in the `X-Robots-Tag` header). Do not block them in `robots.txt`: Google must be
  able to read the tag.
- **Alternate page with proper canonical tag: 9 pages.** Copies of public pages at addresses the site does not redirect, `https://www.elltpulse.com/…`
  and `http://…` (both answer 200 with the page and a canonical link to `https://elltpulse.com/…`). Google keeps the real address and leaves the
  copy out, which is the right outcome. The two Cloudflare settings below turn these into plain redirects, which is tidier; until then they
  are harmless. Every sitemap page names itself as its canonical address (checked on the live site), so none of the 9 is a real page.

If a sitemap address ever shows up under a *different* reason (crawled or discovered but "currently not indexed", soft 404, redirect error),
that one is worth a look.

## Two Cloudflare settings (not possible from code; both on since 25 December 2026)

- **One address for the site.** A Cloudflare Redirect Rule sends `https://www.elltpulse.com/...` to `https://elltpulse.com/...` with a 301, keeping the
  path and the query string. Before it, `www` showed the same pages as `elltpulse.com`; search engines were told (canonical links) that `elltpulse.com` is
  the real one, which was enough, but a redirect is tidier and keeps one sign-in per visitor. It has to be a Cloudflare Redirect Rule (the click-by-click
  steps, and the one setting that can break the whole site, are in `docs/CLOUDFLARE.md`, "4b"): `www` already goes through Cloudflare, so the rule works
  at once, with no DNS change. It cannot be done in code (`_redirects` cannot match a host, and a Worker that answers every request would spend the free plan).
- **Always use HTTPS.** Same zone, **SSL/TLS**, **Edge Certificates**, **Always Use HTTPS** is switched on.
- **To check both still work** (they are not visible in the code): `curl -sI http://elltpulse.com/` should answer 301 with a `location` of
  `https://elltpulse.com/`, and `curl -sI https://www.elltpulse.com/play` should answer 301 with a `location` of `https://elltpulse.com/play`.
  Also check that `curl -sI https://elltpulse.com/` still answers **200**: a 301 there means the www rule matches the main address too and the whole
  site is looping (see the warning in `docs/CLOUDFLARE.md`, "4b").
  These rules run at Cloudflare before the Worker, so they cost no Worker requests (making the Worker answer every page request for this would).
- Optional: the Worker also answers at a `…workers.dev` address. Search engines are told the canonical address, so it does no harm, but you can switch
  it off under the Worker's **Settings**, **Domains & Routes**.

## Adding a new public page

1. Make the page (look at `src/components/trust/About.jsx`, which uses `Page` from `trust/Doc.jsx`).
2. Give it an entry in `src/lib/seo.js` (`PAGES`, or `TRUST_SEO` for an information page): a title of at most 60 characters, a description of 80 to 160,
   a label for the breadcrumb, and the day it last changed. Write each for people, different from every other page.
3. If it is an information page, add it to `src/lib/trust.js` and `src/components/trust/index.jsx`. If it is not, add it to `src/lib/pages.js`,
   `src/lib/boot.js` (`pageKind`), `src/entry-server.jsx` and `scripts/prerender.mjs` (`SOURCE`).
4. Do not start its address with one of the app's (`/today`, `/learn`, `/det`, `/plan`, …); a test catches that.
5. `npm test`. The built-site tests check the title, description, canonical, one h1, alt text, internal links, structured data and the sitemap for you.

When the content of a page changes in a way a reader would notice, change its `modified` date in `src/lib/seo.js`: that is the date the sitemap
reports. The pages that print "Last updated" must have the same date (a test checks).

## Adding a study guide

1. **The list.** Add an entry to `TOPIC_PAGES` in `src/lib/topics.js`: `path` (what a person would search for, and never starting with an app word such as
   `/learn`, `/practice` or `/det`), `file`, `label`, `group` (`skills` or `exams`), `title` (60 characters at most, ending ` | ELLTPulse`), `description` (80 to 160),
   and `headline` (the page's own heading, different from the title). Write each for people and different from every other guide.
2. **The text.** Copy a short guide in `src/components/topics/` and keep its shape: `export const CONTENT = { path, h1, lead, short, sections, exercise, practise, related }`
   (`h1` is the registry's `headline`; each section is `{ h2, blocks }`) and a default component that returns `<TopicPage content={CONTENT} {...props} />`. Text can use `**bold**` and `[words](/an-address)` and nothing else. Start every section with a sentence.
3. **The wiring.** One line in `topicPages` in `src/lib/pages.js` (loads the guide), and the import and one entry in `GUIDES` in `src/entry-server.jsx` (draws it for the build).
   The routes (`src/App.jsx`), the build's list (`scripts/prerender.mjs`), the footer's **Guides** column and the sitemap read the list in step 1 by themselves.
4. **`npm test`.** `tests/topics.test.mjs` fails with a plain sentence if anything is missing (wiring, a section that starts with a table, an exercise whose answers are
   mostly one letter, two guides sharing text, American spelling, a dash where a comma belongs, a promise of a score, a price, an outside link that is not on the allowed list) and
   `tests/seo-build.test.mjs` builds the site and checks the result.
5. **Tell people.** Add a line to `WHATS_NEW` in `src/lib/trustData.js`. When you change a guide later, give its entry in `TOPIC_PAGES` a `modified: 'YYYY-MM-DD'`.

Facts about an exam are checked against the provider's own pages, and the guide says when. Do not copy text or questions from a book or a website, and do not write a
price, a pass mark you have not read, or "official".

## If something goes wrong

- **A page is blank or the build fails after this change.** The build stops (red check) before deploying, so the live site stays as it was.
- **To go back to the old behaviour** (every address opens the app, no ready-made pages): revert the pull request that added this file. The two settings
  that matter are `not_found_handling` in `wrangler.jsonc` (`"single-page-application"` before) and the rewrites in `vercel.json`.
- **Check a live address.** `curl -sI https://elltpulse.com/nope` should say `404` and `x-robots-tag: noindex, nofollow`;
  `curl -sI https://elltpulse.com/today` should say `200` and the same header; `https://elltpulse.com/about` should say `200` with no `x-robots-tag`.

## Tests

| File | What it checks |
| --- | --- |
| `tests/seo.test.mjs` | The page list (lengths, no duplicates, dates), the head and structured data, safe writing of tags, `applyHead`, the start-up rules for a ready-made page |
| `tests/topics.test.mjs` | The study guides: the list and its wiring (nothing half added), the shape and wording of each guide's text (sections, exercise, spelling, no promises or prices), no ads, no copied text between guides, the drawn page (one heading, contents links, answers, outside links), and the facts that must match the app and the exams |
| `tests/seo-build.test.mjs` | Builds the real site, three times, and checks: the built `_headers` file (one rule for every address, the content security policy naming exactly the inline scripts of the built pages), content in the HTML, one title/description/canonical per page, no accidental noindex, share tags, headings, alt text, every internal link and anchor, structured data, the app shell and 404 page, sitemap and robots, and the Worker's answer for every kind of address |
| `tests/library.test.mjs`, `tests/library-api.test.mjs`, `tests/library-pages.test.mjs`, `tests/library-client.test.mjs` | The Learning Library: the body format, publishing rules and escaping; the API against a stand-in database; the build's templates and the real Worker's answer to every kind of address (index, article, hostile text, 404, redirects, 503, missing table, missing settings, the sitemap), and that the Worker's page and the app's page are identical; the browser helpers |
| `tests/worker.test.mjs` | The Worker's routing: files, the app shell, real 404s, redirects, only-GET, the Vercel and `_headers` rules |
| `tests/headers.test.mjs` | The security headers and content security policy ([SECURITY.md](SECURITY.md)): the policy, the file the build writes, the Worker's headers, `vercel.json`, and that the app's code uses nothing the policy blocks |
| `tests/sponsor.test.mjs`, `tests/trust.test.mjs` | `robots.txt` and `sitemap.xml` text, and that no public page is taken for part of the app |
| `tests/securityFiles.test.mjs` | The database check's text and its read-only promise, `SECURITY.md`, `security.txt`, `dependabot.yml`, and the Daily 5 page's explanation (true words, links, more than 190 words) |

## Things to decide (the owner's, not the code's)

- **Practice material that belongs to the exam providers.** Some practice sets are not written for this site. They were added earlier and carry material from the
  exam providers and their books. In `src/data/listening.js`: 16 sets labelled "Cambridge IELTS 17" (their recordings are in `public/audio`, about 42 MB in all, and anyone
  can download them from the site), 7 labelled "IELTS Academic", and six Oxford ELLT sample tests whose recordings play from oxfordellt.com. Three reading passages are labelled
  "IELTS Academic", and some writing prompts "IELTS Official Sample" or "IELTS Academic" (a label does not say whether the words are the exam's own, so each needs a look).
  The material that is the exam providers' belongs to them, and the site has no licence for it.
  The exam disclaimer now says so, instead of calling everything "not official papers", and a test keeps it saying so while those labels exist.
  **The safe course is to replace it before the site is promoted and before ads are switched on:** with material written for the site, with openly licensed material
  (`content-sources/`, for example the public-domain VOA texts), or with links to the providers' own free sample tests (the Oxford ELLT guide already links to Oxford's).
  Nothing was removed without you deciding. The new study guides and their exercises do not use any of it.
- **Duolingo's sample questions.** The Duolingo English Test practice uses questions, audio and photos from Duolingo's published sample questions booklet, credited on the
  disclaimer (© Duolingo, Inc.). Duolingo publishes it for test preparation, but its terms may not cover a site that earns money from ads. Read Duolingo's terms, or ask them,
  before ads are switched on.
- **A public contact address** (`VITE_CONTACT_EMAIL`, `docs/TRUST.md`). Until one is set the contact page says so. The study guides ask people to "tell us" about mistakes there.
- **A teacher's read.** Each guide says it was written with the help of AI and has not been checked by a teacher yet. If a teacher reads them, take that sentence out of
  `TopicPage.jsx` (a test pins it today) and give the guide a new `modified` date.

## Report

### Stage 1: foundation (live)

**What existed before.** `robots.txt` (blocked the app's addresses by name), a sitemap that only existed when `SITE_URL` was set as a build
variable (it never took effect on Cloudflare, so there was none), one generic title and description for every page, a canonical link and `og:url`
only with `SITE_URL`, a share picture, titles set by script after load on a few pages, and every unknown address answered with the app
and "200 OK". Nothing was in the HTML a crawler downloads except an empty `<div id="root">`.

**Changed.** `src/lib/seo.js` (rewritten), `scripts/prerender.mjs`, `src/entry-server.jsx`, `src/lib/boot.js`, `src/lib/pages.js`, `src/lib/lazyPage.js`,
`src/components/NotFound.jsx`, `vite.config.js`, `index.html`, `src/index.css`, `src/main.jsx`, `src/App.jsx`, `src/components/game/PublicShell.jsx`
(breadcrumb), `src/components/trust/*` and `Play.jsx`/`Privacy.jsx` (titles now come from the list), `worker/router.js`, `wrangler.jsonc`, `vercel.json`,
`public/_headers`, the tests above, this file.

**Result.** Checked against the live site after it went out: every public page answers 200 with its own title, description and canonical in the HTML, an unknown address
answers a real 404, and the signed-in app's addresses answer with `X-Robots-Tag: noindex, nofollow`.

### Stage 2: the nine study guides

**Added.** `src/lib/topics.js` (the list), `src/lib/inline.js`, `src/components/topics/` (the template, its styles and nine guides), `tests/topics.test.mjs`.
**Changed.** `src/lib/seo.js` (guides are articles; `og:type` is `article` for them), `src/lib/pages.js`, `src/lib/boot.js`, `src/entry-server.jsx`, `scripts/prerender.mjs`,
`src/App.jsx`, `src/lib/trustData.js` (the footer's Guides column and a "What's new" line), `src/components/SiteFooter.jsx` and its styles, the exam disclaimer (it now
admits the exam-provider material, see "Things to decide"), the tests that list pages, and the home page's heading (its hidden word "exam" now has a space before it, so the heading
reads "Practise English for your IELTS exam" to a search engine).

**Checked.** `npm test` (builds the site twice and checks every page); each guide drawn in a real browser at 320, 360, 390, 768 and 1280 pixels wide, light and dark, with
no sideways scrolling and no errors in the console.

**Not claimed.** Nothing says a guide is indexed, ranked or rated. Whether Google lists the guides, and when, is up to Google: check **Pages** in Search Console after a few days.

### Stage 3: the Learning Library

**Added.** `docs/LIBRARY.md` and `docs/sql/library.sql`; `src/lib/libraryCore.js`, `library.js`, `libraryStore.js`, `libraryClient.js`, `libraryApi.js`; `api/library.js`; `worker/library.js`;
`src/components/library/` (the list and the article page, with their styles); `src/components/Mentor/Library.jsx` (the mentor's **Library** tab: list, editor, preview, publish, unpublish, delete draft);
four test files and two test helpers (`tests/helpers/fakeLibraryDb.mjs`, `fakeSite.mjs`).
**Changed.** `src/lib/seo.js` (the `/library` entry, `buildLibraryHead`, `buildArticleHead`, `libraryPages`, `dynamic` pages stay out of the file sitemap), `scripts/prerender.mjs` and
`src/entry-server.jsx` (the two templates), `worker/router.js`, `wrangler.jsonc` (`run_worker_first`), `vercel.json`, `public/_headers`, `src/App.jsx`, `src/lib/boot.js`, `src/lib/pages.js`,
`src/components/game/PublicShell.jsx` (an optional breadcrumb trail), `src/components/Mentor/index.jsx`, and the SEO tests that list pages.

**Checked.** `npm test` (builds the real site; the Worker answers every kind of address, with hostile text in articles and with the database missing, broken or empty); the pages and the mentor screen in
a real browser at 320 to 1280 pixels wide, with scripts on and off (the page the server sends and the page the app draws read the same, no layout shift, no sideways scrolling, no errors in the console, search and topic buttons
work, links to other pages stay inside the app); a mentor writing, saving, publishing, changing, taking down and deleting an article against the real API, with the public pages and the sitemap checked after each step;
processing time per library page (1 to 3 ms, free plan limit 10 ms).

**Not claimed.** There are **no articles yet**, so nothing in the library is listed or can rank. Whether Google lists the articles, and when, is up to Google.

### Stage 4: after the audit of 1 January 2027

A full check of the site for search readiness (and speed and safety, which [SECURITY.md](SECURITY.md) reports) found the foundation sound and a few small things to improve. Nothing was redesigned and nothing was removed.

**Checked on the built site** (a one-off scan of every built page; the build test `tests/seo-build.test.mjs` keeps checking most of this on every build): of the **22 pages that may be listed**, **22** have exactly one `<h1>`, a canonical address that points at the page itself, a title of 15 to 60 characters and a description of 80 to 160, a share card (`og:` and `twitter:` tags), structured data that parses, and no picture without alt text; none has a title or a description that another page has; all 22 are in `sitemap.xml`, which lists nothing else; `robots.txt` names the sitemap and blocks no search engine. The shortest titles were 22 to 27 characters.

**Changed.**
- Four short titles say more: `/contact`, `/terms`, `/ai` and `/accessibility` (the table above). The `/whats-new` description is longer.
- The **Daily 5** page (`/play`) had 113 words a crawler could read. It now has 246: a short section under the Start button, "How the Daily 5 works", says what the five questions are, that an answer comes with a short reason, that no account is needed, that what you answered stays on your own device, and links to the study guides and the sign-up. It is shown only before the first question, outside the mascot grid.
- Speed (the same round, pull requests #68 and #69): the first screen shows at once, heavy screens load when opened, and the two typefaces are served from the site itself instead of Google Fonts. Home page, measured on the build machine in a phone-sized browser (lab numbers, not what real visitors see): first paint 3.98 to 4.58 s before and 1.16 s after; largest element 5.2 to 5.9 s before and 2.64 s after; layout shift 0.0014 (the target is 0.1 or less).
- Speed, one more step: every page that already holds its words (each built public page, the not-found page and the library's two templates) now asks the browser to fetch its scripts **after** the stylesheet, the two typefaces and the home page's big picture (`fetchpriority="low"` on the page's script and its preloads, written by `scripts/prerender.mjs`). The signed-in app's empty shell keeps its script at normal priority, because nothing shows until that script runs. Measured on the live home page with the same throttled phone (slow 4G, a processor four times slower), five runs each, the same page once as served and once with the scripts marked low: largest element **2.46 s to 2.09 s** (medians), first paint unchanged at about 1.0 s; the cost is that the app takes over about **0.24 s later** (2.41 s to 2.64 s), while the page is already readable. A browser that does not know the attribute ignores it. `tests/seo-build.test.mjs` fails if a page loses it, or if the app shell gets it.
- Speed, and one more: the home page's biggest element is the mascot picture, and the browser fetched it at **low** priority although the tag says `fetchpriority="high"` (Chromium 158: the request went out as Low, the same as without the attribute). The home page's head now also carries `<link rel="preload" as="image" href="/brand/mascot.webp" type="image/webp" fetchpriority="high">`, which goes out as High. Same throttled phone, live home page, five runs each (medians): largest element **2.11 s as served, 1.69 s with the link**; first paint and the app's take-over time unchanged. The link has no `crossorigin`, because an `<img>` is not a CORS request and a link that differs would fetch the file twice. The build test keeps the link's address equal to the picture's.

**Left as it is, on purpose.** `/play/`, `/index.html`, `/play.html` and `//about` answer with a **307** (temporary) redirect. That status comes from Cloudflare's own handling of static files; changing it to **301** would mean sending every `.html` and trailing-slash address through the Worker (more Worker calls against the free plan's 100,000 a day, and a change to how files are found that cannot be tried in Cloudflare's own runtime from here). Nothing on the site links to those addresses (checked in the built pages and the sitemap), and Google follows a 307 too. If it is ever wanted, a free Cloudflare **Redirect Rule** does it from the dashboard without touching the code.

**Not done, and not claimed.** Nothing says a page is listed, ranked or indexed: that is Google's decision, and Search Console (below) is where to watch it. The scan reads the build, not what Google has stored. The contact page still says the contact address is "being set up"; a public address (`VITE_CONTACT_EMAIL`, see above) helps people and is something Google's quality guidance and ad reviewers look for on a site like this.

### Stage 5: after AdSense said "Low value content" (1 January 2027)

AdSense's first review of `elltpulse.com` came back as **Needs attention: Low value content** (what it said, and what to do before asking again, is in [ADSENSE.md](ADSENSE.md)). A look at the site as a crawler sees it found nine substantial pages (the guides), an empty and unlinked library, a thin Daily 5 page and a site with no search traffic yet.

**Added.**
- **18 original library articles** in `src/data/library/` (about 21,900 words; 800 to 2,600 words each), served by the same pages and sitemap as the database's articles, with no setup. They are merged with anything mentors publish (same address: the mentor's wins), a database that is missing or down does not take them away, and `LIBRARY_BUILTIN=off` turns them off. Each ends with the honest "written with the help of AI, not yet checked by a teacher" note. Topics: grammar (articles, present perfect or past simple, uncountable nouns, the four conditionals, ten common mistakes), vocabulary (collocations, paraphrasing, word families), reading (True, False, Not Given), listening (distractors, numbers, spelling), writing (Task 2 structure, Task 1 graphs, linking words), speaking (Part 2), exam tips (choosing between IELTS, TOEFL, PTE and Duolingo; test-day checklist) and study habits (30-day plan, error log). Exam facts in them were checked against the providers' own pages and point readers to the provider's site for current rules; a test pins the numbers (Task 1 150 words, Task 2 250) and the hedge.
- **Links into the library:** a "Library" link in the footer of every public page, a "Learning Library" section and a header link on the home page, "Read deeper in the library" on each of the nine guides, and links from the Daily 5 page (`src/lib/libraryLinks.js`, kept in step with the articles by a test; the text of the articles never goes into the app everyone downloads).
- **The Daily 5 page** went from 246 to about 490 words: the five question kinds, how the score works, why five a day, where to go next.

**Changed.** `src/lib/libraryStore.js`, `worker/library.js`, `api/library.js` (they read the built-in articles through `src/lib/libraryCatalog.js`), the footer (`src/lib/trustData.js`), the home page, `TopicPage.jsx`, `Play.jsx`, and the sitemap (the Worker lists `/library` and the 18 articles; the static file has no library lines).

**Measured.** Processing time with no database at all: library list 1.0 ms, the longest article 1.5 ms, sitemap 0.5 ms; the first request after a fresh start 4, 6 to 7 and 3 ms (free plan limit 10 ms). `npm test` builds the site and checks every page; the home page, a guide, the library, an article and the Daily 5 page were drawn in a real browser at phone and desktop widths.

**Not done, and not claimed.** Nothing says these pages are indexed, ranked or will get AdSense approval. The contact address is still the owner's to set (`VITE_CONTACT_EMAIL`), Search Console still has to be set up by the owner, and the exam-provider practice material (see "Things to decide") is unchanged.

**Found after release, and fixed.** The live check after the merge showed `/library`, the article pages and **every line of `sitemap.xml`** naming the site's `workers.dev` address instead of `https://elltpulse.com`. The cause: the library's pages and the sitemap the Worker builds (it does so as soon as the library has an article; before that it sent the file the build wrote) read the **runtime** variable `SITE_URL`, and that setting in Cloudflare still held the `workers.dev` address from before the domain. The pages the build writes were right, because the build does not see that variable. The fix: a host's temporary address is never accepted as the site's address (`src/lib/siteHosts.js`, used by `siteOrigin()` and by the email code); three tests reproduce the live failure and pass with the fix. The sitemap the Worker serves was wrong for about a quarter of an hour, before the site had been given to Search Console. Still worth doing: delete the `SITE_URL` runtime variable in Cloudflare (or set it to `https://elltpulse.com`); until then it is harmless, because it is ignored.

### Not done yet

The Search Console and Cloudflare steps above, which only you can do; a public contact address (`VITE_CONTACT_EMAIL`); and **the library's table** (`docs/sql/library.sql`, run once in Supabase) only if mentors will publish their own articles: the 18 built-in ones need no setup.
