# The information pages: privacy, terms, cookies, AI, accessibility and the rest

Visitors and students can read what ELLTPulse is, what it keeps, who sees it and how to reach us, without signing in. Every page says only what the code does, and tests fail when the two drift apart.

| Page | Address | Where its facts come from |
| --- | --- | --- |
| Privacy | `/privacy` | `src/components/game/Privacy.jsx` (older than the rest; `tests/privacy.test.mjs` holds it to the code) |
| About | `/about` | The features in the README |
| Help centre | `/help` | The app itself. The numbers (review days, challenge size, the five Daily 5 kinds) are the constants the home page uses |
| Contact and "Report a problem" | `/contact`, `/contact#report` | The build variable `VITE_CONTACT_EMAIL` |
| Terms of use | `/terms` | How the app works (see "What a person has to decide" below) |
| Cookies and storage | `/cookies` | `STORAGE_ITEMS` in `src/lib/trustData.js`, checked against the code |
| How we use AI | `/ai` | `api/feedback.js` (the one place that talks to an AI service) |
| Exam disclaimer | `/disclaimer` | The credit in the DET area, `docs/LEARN.md`, `content-sources/CREDITS.md` |
| Accessibility | `/accessibility` | What the code really does, plus what has not been checked |
| What's new | `/whats-new` | `WHATS_NEW` in `src/lib/trustData.js` |

All of them share one frame (`PublicShell`) and one footer (`SiteFooter`, four columns: Explore, Support, Guides, Legal), so the links are the same on the home page, the Daily 5, the privacy page and these pages. The list of pages is `TRUST_PAGES` in `src/lib/trust.js`. It drives the footer, the routes in `src/App.jsx` and `sitemap.xml`. Each page is also written into the build as ready-made HTML (its title and description come from `TRUST_SEO` in `src/lib/seo.js`, see [SEO.md](SEO.md)), so a search engine or a slow phone sees the text at once. The pages load as one piece on first visit, so students never download them with the app.

## When you change the app, change the page in the same pull request

| You are adding… | Change this first | A test fails if you forget |
| --- | --- | --- |
| Anything kept on a device (`localStorage`, `sessionStorage`) | `STORAGE_ITEMS` in `src/lib/trustData.js`, and the privacy page if it is about the person | Yes: any new storage key, or any file that starts using storage |
| A cookie (browser or server) | Do not, unless you also add a consent choice. Then the Cookies page, the privacy page and `tests/trust.test.mjs` | Yes: `document.cookie` and `Set-Cookie` |
| Analytics, an ad network, a pixel or an error tracker | A consent choice shown before the script loads, the Cookies page, the privacy page, then the list in `tests/trust.test.mjs`. (Google AdSense is the one ad network already wired in, and only through `src/lib/adsense.js`: `docs/ADSENSE.md`. The site's own visit counter is not one of these: it has no script from another company, no cookie, nothing on the device and keeps only whole numbers, `docs/VISITS.md`. Anything that identifies a visitor, stores something on their device or sends data to another company is.) | Yes: a list of well-known tracker names |
| Anything that changes what the visit counter keeps (`src/lib/visitRules.js`, `api/visit.js`) | The "Counting visits" section of the privacy page, the Cookies page and `docs/VISITS.md` | Yes: `tests/visits.test.mjs` pins the wording and that nothing is stored on the device or written down |
| Another AI service, or more data sent to the current one | The AI page and the privacy page | Yes: any other AI host, and a name or email in the prompts |
| A new payment provider | The privacy page (`tests/privacy.test.mjs` already checks) | Yes |
| Content from `content-sources/` (VOA, OneStopEnglish, NGSL, NAWL, CEFR-J, Tatoeba) | The credit lines from `content-sources/CREDITS.md` on the exam disclaimer | Yes |
| Something a student would notice | A line at the top of `WHATS_NEW` | Order and dates are checked |
| A new information page | `TRUST_PAGES`, the page file, `src/components/trust/index.jsx` | Yes |

## What there is no banner for, and when that changes

There is no cookie banner today, on purpose. The site sets no cookies and loads no analytics or advertising scripts from other companies (it counts visits itself, with no cookie and nothing kept on the device, which the privacy page explains), so there is nothing to ask a person about, and a banner with switches for things that do not exist would be misleading. The Cookies page says so and promises to ask first if that changes.

**Google AdSense is connected but switched off** (`docs/ADSENSE.md`). Its tag is in the page head as an inert `type="text/plain"` tag, so nothing loads. The consent choice for it is built: `src/components/AdChoice.jsx` (a box with two equal buttons, "Allow ads" and "No thanks"), a remembered choice (`ellt-consent`, listed on the Cookies page), a "Cookie settings" button in the footer, and Privacy and Cookies pages that describe both states. All of it appears only when the owner sets the build variable `VITE_ADSENSE_LIVE` to `true`, and Google's code loads only after a visitor says yes, on pages that can carry ads (`AD_PAGE_PREFIXES`). Google also requires its own certified consent tool for visitors in the EEA, the UK and Switzerland, which ELLTPulse's box is not.

**The Adsterra banner is built but switched off** (`docs/ADSTERRA.md`). It follows the same pattern: the build variable `VITE_ADSTERRA_BANNER` switches it on, the home page itself asks first ("Allow ads" and "No thanks"), the choice is saved per company in `ellt-consent`, the footer's "Cookie settings" button opens it again, and the Privacy, Cookies, Help and Terms pages name Adsterra only while it is on.

It still changes again when **analytics**, **rewarded ads** or yet another advertising network arrive. Then build, in the same pull request: a consent choice that appears before anything loads, a remembered choice, the updated Cookies and privacy pages, and an entry in the lists in `tests/trust.test.mjs` and `tests/adsense.test.mjs`. `docs/ADS.md` has the rest.

## What a person has to decide (the code cannot)

These were left out on purpose. Do not let anyone, a tool included, invent them.

1. **A public contact address.** Make a forward: a free address on your own domain that lands in your own inbox. While the domain's DNS is on Cloudflare (it is, if `elltpulse.com` opens the Worker), use Cloudflare **Email Routing** ([steps](https://developers.cloudflare.com/email-service/get-started/route-emails/)): in the Cloudflare dashboard open **Compute → Email Service → Email Routing** (older dashboards say **Email → Email Routing**), add your own inbox under **Destination addresses** and press **Verify email address** in the message Cloudflare sends, then choose the domain, **Routing Rules → Create routing rule**, type the name before the `@` (for example `support`), action **Send to an email**, pick your verified inbox and **Save**. If Cloudflare asks to add its mail records (`MX` and `SPF`) to the domain, accept, and create the rule straight away (until there is a rule, mail sent to the domain is refused). Test it by writing to the new address from another account. Do this only if the domain has no other mailbox service; if it does, use a forward there instead. Then add the build variable `VITE_CONTACT_EMAIL` with that address in Cloudflare (Worker → Settings → Build → Variables and secrets) and retry the build. Until then the Contact and Privacy pages say "Our contact address is being set up". A test fails if an address is ever written into the pages themselves.
2. **Who runs the site.** The pages say "ELLTPulse" and "an independent study tool". If you want a legal name, a company or a country shown, decide it and add it to the privacy page, the terms and the About page.
3. **Which country's law applies**, and anything else a lawyer would add to the terms (limits of liability, how disputes are settled). The terms are written in plain language to match the app, and have **not** been reviewed by a lawyer. Have them looked at for your country before ads or payments carry real money.
4. **A refund policy**, once payments are switched on (`docs/PAYMENTS.md` says the same). The terms promise only that the price and what you get are shown before paying.
5. **How long information is kept** after an account is deleted, if you want to say more than the privacy page does.
6. **The Duolingo sample questions in the DET area.** They are credited as "© Duolingo, Inc.", and Duolingo publishes the booklet for people to prepare with. That may not extend to another site carrying the questions, so read Duolingo's terms (or ask them) before you run ads or take payments.

## Not built yet

- Download my data. (Deleting an account from inside the app is built: `docs/ACCOUNT.md`.)
- Recording which version of the terms a student accepted, consent records and privacy-request tracking.
- A teacher's review of the lessons (the pages say they have not been checked).
- An accessibility audit (the page says so).
