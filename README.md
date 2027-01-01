# ELLTPulse — practice for any English test

Independent study tool. Not affiliated with, endorsed by, or sponsored by Oxford University Press, Cambridge, IELTS, Duolingo, Pearson, TOEFL or any exam board.

Live at: https://elltpulse.com (also reachable at https://ellt-practice-hub.vercel.app while Vercel is kept as a safety net)

Supabase project: elltpulse (eu-west-1, dedicated)
Last updated: 2026-05-24 09:24 UTC

## Hosting

The app runs on Vercel today and is ready to run on Cloudflare as a single Worker (the website, the `/api/*` routes and the daily reminder emails). Both hosts use the same code, so you can switch either way. Step by step: [docs/CLOUDFLARE.md](docs/CLOUDFLARE.md).

## Email

Mentor messages and the daily study reminders go out through a Google Apps Script (`apps-script/Code.gs`), sharing one design from `src/lib/email/`. Reminders show the student's real sessions for the day and their real practice streak. Sign-up and password emails come from Supabase, and ready-made designs for them are in `docs/emails/`. Everything about setting it up, changing the sender and Gmail's daily limit is in [docs/EMAIL.md](docs/EMAIL.md).

## Home page

Visitors who are not signed in see a home page at the bare address (`/`). It scrolls: a cobalt poster with the exam name rolling through IELTS, ELLT, DET, PTE and TOEFL, a one-question "try it" card, a tape of what the app covers, the four skills as cards that pile up as you scroll (each with a small moving picture of the real feature), the exam cards (IELTS, ELLT, DET and one for any other test), a lesson path that fills in as you scroll, the level and buddy card, the Daily 5, and a short FAQ. Every other address still opens the sign-in screen, so `/today` is "Log in", `/today?signup=1` is "Sign up", and the links in confirmation and password-reset emails still work (`showsLanding` in `src/lib/landing.js` decides, and is tested). Signed-in students go straight to Today as before.

- Code: `src/components/Landing.jsx` (the page) and `src/components/landing/` (styles in `landing.css`, the stacking cards in `ScrollStack.jsx`, the tilting tiles in `Cubes.jsx`, the holographic buddy card in `ProfileCard.jsx`, the four skill pictures in `demos.jsx`, and the scroll helpers in `hooks.js`). `ScrollStack`, `Cubes` and `ProfileCard` come from the open-source React Bits collection and were adapted for this page (the stack is pinned by the browser with `position: sticky`, the tiles never block a finger from scrolling, and the card takes any picture, so it shows the app's own buddy).
- It loads on its own, so signed-in students never download it. The tiles need `gsap`, so they come in a second, later download; smooth mouse-wheel scrolling uses `lenis` and is switched on only for a mouse or trackpad.
- Everything moves only when the visitor has not asked their device for less motion: with "reduce motion" on, the cards simply follow one another, the tiles and strip stand still, and every little picture shows its finished state.
- Everything it says is a real feature of the app, so change the page when the app changes. The numbers it quotes (review days, challenge size, which buddy parts unlock at which level) are checked against the app by `tests/landing.test.mjs`.
- Both typefaces (Nunito for text, Fredoka for the home page's headlines) are files in `src/fonts/`, served by the site itself: no request goes to Google Fonts and the privacy page says so. Their licence (SIL Open Font License) is `public/fonts/LICENSE.txt`.

## Game layer: XP, levels and the Daily 5

Every finished practice earns XP, XP builds levels, and a small daily goal keeps students coming back. XP is effort, not English level, and it never unlocks anything of real value: the app says so in a "What is XP for?" panel, shows "up to N XP" before a lesson or the Daily 5, lists recent XP on Progress, and every level from 2 to 10 gives the buddy a new part, announced once with a level-up message. **Achievements** (19 badges, shown on Progress) and a **weekly goal** of 3, 5 or 7 practice days (on Today) are worked out from the same results, never stored, and get their own short messages when earned. **Sounds and vibration** (on by default, each with an off switch) mark right and wrong answers, finishing, wins, confetti and those messages; they are made in the browser, so there are no audio files. The **Daily 5** is five original questions a day, the same for everyone, with a share card; `/play` lets anyone try it without an account, and `/privacy` explains in plain words what the app keeps. An optional, clearly labelled sponsor slot is off until you set `VITE_SPONSOR_URL` and `VITE_SPONSOR_TITLE`. XP rules, how to add questions, the sponsor and privacy notes, and the search-engine files are in [docs/GAME.md](docs/GAME.md).

## Information pages

About, Help centre, Contact (with "Report a problem"), Delete your account, Terms of use, Cookies and storage, How we use AI, Exam disclaimer, Accessibility and What's new sit next to the privacy page, behind one shared footer (Explore, Support, Guides, Legal) that is also on the home page and the Daily 5. They need no account, are written into the build as ready-made HTML, and are in `sitemap.xml`. Every page says only what the code does: the Cookies page is built from a list that a test checks against every place the app touches the browser's storage, and other tests fail if a cookie, an analytics or advertising script, a second AI service or a hard-coded email address appears. What a person still has to decide (a public contact address, who runs the site, the country's law, a refund policy) is listed in [docs/TRUST.md](docs/TRUST.md), together with what to change when the app changes.

A student can **delete their own account** (account menu → Delete my account, or `/delete-account`): their results, plan and sign-in account go straight away, with no one to ask. Google Play requires this. It needs `SUPABASE_SERVICE_ROLE_KEY` on the host; the steps, what is kept and what to do for a request that comes by email are in [docs/ACCOUNT.md](docs/ACCOUNT.md).

## Search engines (SEO)

Every public page (the home page, the Daily 5, the privacy page, the ten information pages and the nine study guides) is written into the build as ready-made HTML: its own title, description, canonical link, share card and structured data, with the page text already inside, so Google, WhatsApp and slow phones all read it without running any script. The signed-in app (`/today`, `/learn`, `/practice`, ...) is answered with an empty page marked `noindex`, an address that does not exist gets a real 404, and `sitemap.xml` and `robots.txt` are generated from one list of pages (`PAGES` in `src/lib/seo.js`). `tests/seo.test.mjs` and `tests/seo-build.test.mjs` build the real site and fail on a missing or duplicate title or description, a missing canonical link, a bad sitemap address, a broken internal link, an image without alt text, a stray `noindex` on a public page, an indexable private page, a wrong `robots.txt` or invalid structured data. The nine study guides (one for each skill, one for the Duolingo English Test and one for the Oxford ELLT) are long original pages with a short exercise each: the list is `src/lib/topics.js`, the text is in `src/components/topics/`, and `tests/topics.test.mjs` checks them. Which pages are public, which are private, how to verify the site in Google Search Console, how to add a page or a guide, and the practice material that still belongs to the exam providers: [docs/SEO.md](docs/SEO.md). Nothing here claims that Google has indexed the site or improved its ranking; that has to be checked in Search Console.

## Learning Library (articles you publish)

`/library` is a searchable list of English study articles that mentors write, preview, publish, change and take down from the app (**Mentor → Library**), with no new build or deploy: a published article is on the site, in the list, in `sitemap.xml` and findable by Google at once, each at its own address (`/library/<address>`), as a complete page with its own title, description, share card and structured data. Because articles change without a build, the Worker draws these pages for each visit from a new Supabase table (`docs/sql/library.sql`, run once); a missing table or a broken database never affects any other page, and `/library` asks search engines not to list it until there is at least one published article. Articles are written in a small, safe format (headings, lists, a quotation, tables, bold, italic, links; no HTML and no pictures). **The library starts empty**, so nothing in it is listed or can rank yet. Setup, how to write and publish, what it costs on the free Cloudflare plan and how it works: [docs/LIBRARY.md](docs/LIBRARY.md).

## Learn path: guided lessons

`/learn` teaches, where the rest of the app practises and tests. It is a winding path of short lessons: a rule in a few lines, eight or nine exercises with a reason after every answer, then anything missed is asked again. There are 27 lessons in seven units (Section 1, "Foundations", roughly A2 to B1). Each of the first six units ends with a ten-question challenge that doubles as a test-out for students who already know it, and unit 7 is a *Checkpoint*: three lessons that mix units 1 to 6, then a 20-question test of the whole section. Finished lessons come back for a quick review 1, 3 and 7 days later, and a weak-spot practice appears when one idea keeps going wrong. Lessons earn XP and count towards the streak and the daily goal. Everything is saved as ordinary result rows (`game:learn:...`), so there is no database change, and a lesson finished without a connection waits on the device and uploads later. All lesson text is original and **has not been checked by a teacher yet**. The design, the unlocking rules, how to add a lesson and what is not built yet are in [docs/LEARN.md](docs/LEARN.md).

### Paying for the full course (optional, off by default)

Unit 1 is free. When you switch payments on, one payment of **$1** (a setting) opens every unit after it, once, on every device. It uses **Stripe**, **Paystack** or **Flutterwave**: add the provider's secret key (and `SUPABASE_SERVICE_ROLE_KEY`) in your hosting settings, add `UNLOCK_ENABLED` with the value `true`, and redeploy. Until you add that switch every unit is open, exactly as before, even if a key is saved. Mentors always have everything open and can open the full course for a student as a gift. If the payment server cannot be reached, nobody is locked out. **The providers were tested only against fakes made from their documentation, so start with a test key and work through the checklist in [docs/PAYMENTS.md](docs/PAYMENTS.md)**, which also covers fees at $1, refunds, taxes, and why this is a soft gate rather than copy protection.

### An ad before each new unit (optional, off by default)

A student who is about to start a new unit can be shown **one short ad first** (about 8 seconds), once per unit; Unit 1 has none. Switch it on by adding `ADS_ENABLED` with the value `true` in your hosting settings and redeploying. Until you add your own picture, video or words (`AD_IMAGE_URL`, `AD_VIDEO_URL`, `AD_TITLE`, `AD_TEXT`, `AD_LINK_URL`, `AD_SPONSOR`, `AD_ALT`, `AD_SECONDS`) students see a built-in ELLTPulse message. The ad is always marked "Advertisement", only counts while it is on screen, lets a student through if it cannot load, and is never shown to mentors or to anyone who paid. There is **no ad network yet**: an ad from a sponsor you deal with directly fits as it is. **Google ads are planned, and they need a different page:** Google does not allow its ads on a page that is only an ad and a timer, so the allowed way is Google's opt-in *rewarded ads* (the student taps "Watch a short ad to open Unit 2"), which also needs an approved AdSense account on a domain of your own, a consent message, and a privacy-page change. Details, sizes, Google's rules with links, and what is not built are in [docs/ADS.md](docs/ADS.md).

### Google AdSense (connected, switched off)

The site is connected to AdSense: `public/ads.txt`, the account meta tag and Google's script tag (kept inactive with `type="text/plain"`) are in place. Google's ad code loads only when the build variable `VITE_ADSENSE_LIVE` is `true` **and** the visitor taps "Allow ads", and only on pages that can carry ads (`AD_PAGE_PREFIXES` in `src/lib/adsense.js`). The steps, and why it is built this way, are in `docs/ADSENSE.md`.

## Security headers

Every page and file is sent with safety headers (https only, no framing by other sites, no guessing of file types, a short list of what the browser may ask for) and a **content security policy**: a list of where scripts, pictures and data may come from, so that a script someone injects into a page is refused. The list is in `src/lib/securityHeaders.js`; the build writes it into `dist/_headers`, and the Worker adds the same kind of headers to the answers it writes itself. A build variable `CSP_MODE` (`report-only` or `off`) is the emergency switch if the policy ever blocks something, and the policy steps aside for Google's ad code while `VITE_ADSENSE_LIVE` is `true`. See [docs/SECURITY.md](docs/SECURITY.md).

## Profile pictures

Each student builds a **buddy** at `/profile` (husky, cat, bear or bunny, with fur, face, extras and a background; a new part unlocks at every level from 2 to 10, from an explorer hat to a golden halo). It shows in the top bar, on the level card and to mentors. There are no uploads, so nothing needs moderating, and the choice is saved in the student's own account with no new table. See [docs/PROFILE.md](docs/PROFILE.md).

## Computer screens

From 1000px up the site uses the width of a computer screen instead of one narrow, phone-sized column: Today, Learn and Progress get a second column, a listening test keeps its audio in view, the Daily 5 page and the study guides are laid out for a wide window, and every public page has a wide header and a four-column footer. Below 1000px nothing is different, and a test keeps it that way. How it is built, how to add a two-column screen and how it was checked: [docs/DESKTOP.md](docs/DESKTOP.md).

## The app (installs on a phone, opens without a connection)

ELLTPulse can be installed from the browser: **Install app** in the account menu (or the card on Today after a student's first lesson or test) puts it on an Android home screen and opens it full screen with its own icon and four shortcuts; on an iPhone it is Share, then Add to Home Screen. There is no second codebase: it is the same site, plus a manifest, a small service worker (`public/sw.js`) and an offline page. The worker asks the internet first for every page, keeps copies of the app's own pages, scripts and pictures (never an account's data, a sign-in link or anything from `/api/`), and shows the last copy only when the connection fails. Pages already opened open again offline; the plan and results still need a connection, and the Help centre says so. A one-word switch in `public/sw.js` (`SWITCHED_OFF`) removes it from every device. Real-browser checks, the install rules and how to switch it off: [docs/APP.md](docs/APP.md). The Google Play version is the same site in a thin Android wrapper (a Trusted Web Activity, package `com.elltpulse.learning`): `android/` builds it, `play/` holds the store listing and pictures, `public/.well-known/assetlinks.json` is the site's half of the handshake, and [docs/PLAY.md](docs/PLAY.md) is the step-by-step guide for the owner (developer account, the 12-tester closed test, the forms Google asks for, keeping the upload key safe).

## Duolingo English Test (DET) practice

`/det` has practice for every DET question type: Read and Complete, Read and Select, Fill in the Blanks, Listen and Type, Interactive Reading, Interactive Listening, Read Aloud, Write/Speak About the Photo, Interactive Writing, Read Then Speak, Listen Then Speak, Writing Sample and Speaking Sample, plus a Quick Check mix.

- The questions, audio and photos come from Duolingo's official "Sample Questions" booklet (March 2025), which Duolingo publishes for test preparation. Content (c) Duolingo, Inc. This site is independent and not affiliated with Duolingo.
- Code: `src/components/DET/` (screens and drills) and `src/lib/det/` (question types, scoring, speech, AI feedback). Data: `src/data/det/*.js`. Media: `public/audio/det/` and `public/img/det/photos/`.
- Reading and listening are scored in the browser. Writing and speaking go through `/api/feedback` (signed-in users only, see the env vars above). Speaking uses the browser's own speech recognition (Chrome, Edge, Safari); without it, students type their answer.
- Results are saved to `ellt_test_results` with `test_id = det:<question type>:<session>` and are kept out of the ELLT band statistics, because DET scores are practice estimates on a different scale.

## Open content library (not on the site yet)

`content-sources/` holds material we are allowed to reuse, including commercially, for building new reading, listening and vocabulary practice: VOA Learning English articles and audio, the OneStopEnglish articles at three reading levels, the NGSL, NAWL and CEFR-J word lists, and Tatoeba sentences with recordings. Nothing in it is served by the site. Each file keeps its own licence; [content-sources/README.md](content-sources/README.md) lists the rules (credit lines, share-alike) and what was deliberately left out, and `npm test` checks that the licence records still match the files.

## Promo video (not part of the site)

`marketing/video/` makes a 29-second vertical video about ELLTPulse for WhatsApp Status, TikTok, Reels and Shorts, from the app's real screens, colours, fonts and mascot, with a voice-over, music and sound effects (all made on the computer, nothing to license), and a second copy without the voice for recording your own. It renders to an MP4 in about a minute, so a new web address or new words take one command; it is not built or deployed with the site. How it works and how to change it: [marketing/video/README.md](marketing/video/README.md).

## Mentor tools

`/mentor` is for the people guiding students. It shows who needs a nudge, who deserves a shout-out and whose exam is close; gives each student a coach page (what to do next, skills over time, latest writing and speaking, a pinned note); emails groups; summarises the week; prints a one-page progress report; and includes a short mentoring guide. Students see a pinned "From your mentor" note and an exam-date card on their Today screen.

- **Who is a mentor:** confirmed email addresses listed in `MENTOR_EMAILS` (comma separated), default `myinterviewhub@gmail.com`. Every request is checked on the server in `api/mentor.js`; the browser only decides what to show. The old client-side admin panel (hard-coded password) is gone.
- **Full mode** needs `SUPABASE_SERVICE_ROLE_KEY` as a Vercel environment variable, never in code. It lists every student with names and lets you pin notes. Without it the area still opens, but shows only what your own database policies allow, and the Today tab says what to add.
- **Email from the app** needs `APPS_SCRIPT_URL` and `APPS_SCRIPT_SECRET` (the mailer script in `apps-script/`; set-up in [docs/EMAIL.md](docs/EMAIL.md)). Mentors can send themselves a test of any message first. At most 25 emails per request and 150 a day per mentor; addresses are looked up on the server, never taken from the browser.
- **Where the data lives:** the mentor's note is in the student's `app_metadata.mentor` (only the server can write it); the exam date is saved by the student in `user_metadata.exam`; the buddy in `user_metadata.avatar`; and a payment or a gift in `app_metadata.unlocks.learn` (also server-only). There are no new tables.
- **Full course:** a student's page shows whether they paid or were given the full course, and lets you give it or take a gift back. A payment is never removed from the screen (see [docs/PAYMENTS.md](docs/PAYMENTS.md)).
- **Privacy:** the sign-up screen tells students their mentor can see their practice progress. The CSV export neutralises spreadsheet formulas.
- **Code:** `api/mentor.js` (server), `src/lib/mentorInsights.js` (flags, streaks, trends; shared by server and browser), `src/components/Mentor/` (screens).
- **Tests:** `npm test` runs the unit tests: insights, message templates, and the API against an in-memory fake of Supabase and the email script.

## Admin area (the owner's control room)

`/admin` is for the owner: an overview of who is joining and practising (numbers, charts, who needs a look), every account with search, twenty filters and a spreadsheet download, one page per person, a live activity feed, an email screen for announcements, a Visits screen, and a System screen that says in plain words what is switched on and what is missing. The owner can write to a group or one person (with a preview, a test to themselves, a confirmation, batches of 25, an unsubscribe link in every email, and nobody who is unconfirmed, blocked or unsubscribed written to), **write now and send at a set time**, get a **short summary email every morning** of new people and who needs a nudge, see **how often the site is opened and from where** (a private counter: plain numbers per day, no cookie, nothing kept about any one person), block or unblock an account, mark an address confirmed, give or take back the full course, keep private notes, and delete an account after typing its address.

- **Who:** the confirmed addresses in `ADMIN_EMAILS` (a Text variable you type in your hosting settings; the address is never in this repository). Until it is set, mentors can open Admin to look but cannot change anything. Owners are always mentors too. Everything is checked on the server in `api/admin.js`.
- **Needs** `SUPABASE_SERVICE_ROLE_KEY`, like the mentor tools. Private notes, the "what admins did" history, emails for later and the visit counter need three optional tables and one function (`docs/sql/admin.sql`, run once; the System screen has it with a Copy button). The timed jobs (emails for later, the morning summary) run on the Cloudflare Worker's ten-minute timer and need `CRON_ENABLED` and `CRON_SECRET`. Deleting an account, by the owner or by the student, clears every line about it.
- **Code:** `api/admin.js`, `api/admin-jobs.js` (the timed jobs), `api/visit.js` (the visit counter), `src/lib/adminList.js` (who), `src/lib/adminInsights.js` (every number, shared by server and browser), `src/components/Admin/` (screens). Setup, what each screen shows, the email rules, what is kept and what the free Cloudflare plan allows: [docs/ADMIN.md](docs/ADMIN.md). The visit counter in full: [docs/VISITS.md](docs/VISITS.md).

## Weekly league (students rank each other by XP)

An optional board on `/league` (and a card on Today): a student picks a league name (never their real name) and joins a board of up to 30 students, ranked by the XP they earn from Monday to Sunday (UTC). Every Monday the top of each board moves up a league (Bronze to Diamond) and the bottom moves down. This is stage 1 of the social layer; friends are stage 2 and a small chat between friends is stage 3 (both below).

- **Private by design:** other students see only the league name, the buddy picture and this week's XP. Never a real name, an email address, a score or an answer. A flag next to every name reports it; the owner sees the reports in **Admin → League** and can reset a name, remove someone, or dismiss the report. Leaving deletes the league name and every report about it.
- **Fair:** the weekly XP is worked out on the server from the practice results already saved, with the same rules as the level card, so it cannot be typed in.
- **Needs** `SUPABASE_SERVICE_ROLE_KEY` and one SQL step, once: `docs/sql/league.sql` (the Admin League and System screens show it with a Copy button). `LEAGUE=off` switches it off. No timer: the week closes on the first visit after Monday.
- **Code:** `api/league.js`, `src/lib/league.js` (the rules, shared by server and browser), `src/lib/leagueServer.js`, `src/components/League/` (screens), `src/components/Admin/League.jsx`. Rules, limits and moderation: [docs/LEAGUE.md](docs/LEAGUE.md).

### Friends (stage 2)

Students in the league can add each other as friends: a request and a yes, a private friends board ranked by this week's XP, a friend code to share, block and report. Friends see only what every league member sees (league name, buddy, league, weekly XP); nobody else sees who is friends with whom. It rides on the same endpoint (`api/league.js`, action `friend`) and needs one more SQL step, once, **after** the league step: `docs/sql/friends.sql` (Admin → System shows it with a Copy button once the league is set up). Until then the league works as before and nothing about friends shows. Rules, limits and privacy: [docs/FRIENDS.md](docs/FRIENDS.md). Code: `src/lib/friends.js`, `src/lib/friendsServer.js`, `src/components/League/Friends.jsx` and `Person.jsx`.

### Chat between friends (stage 3)

Two students who are friends can send each other short text messages. It is **off for every student until they turn it on** (the Chat tab on the league page), it works only when **both** have turned it on, and a message is text only (300 characters, no links, phone numbers, email addresses or rude words). Every chat has Report and Block, the owner reads reports in **Admin → League → Chat between friends** (a copy of the last 12 messages) and can turn chat off for one student, and the newest 100 messages per pair are kept. It rides on `api/chat.js` (`thread`, `send`, `report`) and the league endpoint's `chat_set`, and needs one more SQL step, once, **after** the friends step: `docs/sql/chat.sql` (Admin → System shows it with a Copy button). Until then nothing about chat shows. `CHAT=off` switches it off. Messages are not end-to-end encrypted, and the team does not read chats unless one is reported. Rules, limits and privacy: [docs/CHAT.md](docs/CHAT.md). Code: `src/lib/chat.js`, `src/lib/chatServer.js`, `src/lib/chatApi.js`, `src/components/League/Chat.jsx` and `src/components/Admin/ChatReports.jsx`.

