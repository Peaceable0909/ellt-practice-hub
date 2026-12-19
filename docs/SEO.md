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
- Tests build the site and check all of this (`npm test`).
- **You** only need to do the Search Console steps below (about ten minutes, once) and, if you like, the two Cloudflare settings.

## The public pages (ready to be listed)

| Address | Title | What it is |
| --- | --- | --- |
| `/` | ELLTPulse: free English exam practice (ELLT, IELTS, DET) | The home page |
| `/play` | Daily 5: five free English questions a day | The Daily 5, no account needed |
| `/privacy` | Privacy policy | What is kept, who sees it |
| `/about` | About ELLTPulse: free English exam practice | What the site is, what it is not |
| `/whats-new` | What's new: latest changes | Changes people can see |
| `/help` | Help centre and FAQ | Common questions |
| `/contact` | Contact us | How to reach us, report a problem |
| `/terms` | Terms of use | The rules, in plain language |
| `/cookies` | Cookies and storage | Everything kept in the browser |
| `/ai` | How we use AI | Where AI is used and how far to trust it |
| `/disclaimer` | Exam disclaimer | Independent study tool, not an exam board |
| `/accessibility` | Accessibility | What helps, what is still missing |

The full list, with the description of each, is `PAGES` in `src/lib/seo.js`. The sitemap, the title and description, the structured data
and the breadcrumb all come from that one list.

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
| The Worker | `worker/router.js`, `wrangler.jsonc` (`not_found_handling: "none"`) | A real file is served straight from the static files. Anything else reaches the Worker: the app's addresses get `app.html` (200, noindex); a public address typed in capitals is redirected; every other address gets `404.html` with the status 404 |
| Taking over | `src/main.jsx`, `src/lib/pages.js`, `src/lib/lazyPage.js`, `src/lib/boot.js` | The app loads the page's script, then replaces the ready-made copy with the same page in one step. A reader who had scrolled keeps their place. Signed-in browsers (and sign-in links) skip the ready-made copy and go through the loading screen as before |
| The head follows the address | `src/App.jsx` (`applyHead`) | When the app moves from one page to another without loading a new document, the title, description, canonical link, share tags, robots tag and structured data follow |
| Early script | `index.html` (inline, first thing in `<body>`) | Sets the dark or light theme before anything is drawn (no white flash) and marks the page when a sign-in is stored |

The **home page** is the one page that is animated. Its ready-made copy is hidden while the app loads (so the animation plays once, as
before), and shown after six seconds if the app is very slow, or at once when scripts are off. All other public pages show their
ready-made copy immediately, so text appears before the app has loaded.

### Settings (both optional)

| Variable | Where | What it does |
| --- | --- | --- |
| `SITE_URL` | Cloudflare **build** variable (and Vercel) | The site's address, for canonical links, share cards, the sitemap and the structured data. **Not needed**: without it the real domain `https://elltpulse.com` is used. Set it only to try the site on another domain. It must be a plain `https://…` address |
| `GOOGLE_SITE_VERIFICATION` | Cloudflare **build** variable | The token Google Search Console gives for the "HTML tag" way of proving the site is yours (see below). Written on the home page only. **Not needed** if you verify with DNS |

Note: `SITE_URL` as a *runtime* variable still sets where links in emails point. As a build variable it only affects the pages above.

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

## Two Cloudflare settings to check (not possible from code)

- **One address for the site.** `https://www.elltpulse.com` currently shows the same pages as `https://elltpulse.com`. Search engines are told
  (canonical links) that `elltpulse.com` is the real one, which is enough, but a redirect is tidier: Cloudflare, `elltpulse.com` zone,
  **Rules**, **Redirect Rules**, **Create rule**: *When* hostname equals `www.elltpulse.com`, *then* dynamic redirect to
  `concat("https://elltpulse.com", http.request.uri.path)`, status 301, preserve query string.
- **Always use HTTPS.** Same zone, **SSL/TLS**, **Edge Certificates**, switch on **Always Use HTTPS**.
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
| `tests/seo-build.test.mjs` | Builds the real site, twice, and checks: content in the HTML, one title/description/canonical per page, no accidental noindex, share tags, headings, alt text, every internal link and anchor, structured data, the app shell and 404 page, sitemap and robots, and the Worker's answer for every kind of address |
| `tests/worker.test.mjs` | The Worker's routing: files, the app shell, real 404s, redirects, only-GET, the Vercel and `_headers` rules |
| `tests/sponsor.test.mjs`, `tests/trust.test.mjs` | `robots.txt` and `sitemap.xml` text, and that no public page is taken for part of the app |

## Report for this stage

**What existed before.** `robots.txt` (blocked the app's addresses by name), a sitemap that only existed when `SITE_URL` was set as a build
variable (it never took effect on Cloudflare, so there was none), one generic title and description for every page, a canonical link and `og:url`
only with `SITE_URL`, a share picture, titles set by script after load on a few pages, and every unknown address answered with the app
and "200 OK". Nothing was in the HTML a crawler downloads except an empty `<div id="root">`.

**Changed.** `src/lib/seo.js` (rewritten), `scripts/prerender.mjs`, `src/entry-server.jsx`, `src/lib/boot.js`, `src/lib/pages.js`, `src/lib/lazyPage.js`,
`src/components/NotFound.jsx`, `vite.config.js`, `index.html`, `src/index.css`, `src/main.jsx`, `src/App.jsx`, `src/components/game/PublicShell.jsx`
(breadcrumb), `src/components/trust/*` and `Play.jsx`/`Privacy.jsx` (titles now come from the list), `worker/router.js`, `wrangler.jsonc`, `vercel.json`,
`public/_headers`, the tests above, this file.

**Still to do by hand.** The Search Console steps and the two Cloudflare settings above.

**Not done yet (later stages).** The topic pages (grammar, vocabulary, reading, listening, writing, speaking, the DET and the ELLT, English learning),
the Learning Library with its admin screen, and its own articles' structured data. Nothing on the site claims to be indexed, ranked or rated.
