# The app: installing ELLTPulse on a phone, and opening it without a connection

ELLTPulse is a web app that can be **installed**. A student puts it on their home screen (or desktop) from the browser, and it then opens from its own icon, full screen, with no address bar, like any other app. There is no store, no separate build and no second codebase: it is the same website, so every change you deploy reaches installed apps the next time they open.

| Piece | What it does | Where it lives |
| --- | --- | --- |
| **Manifest** | Tells the phone the app's name, icon, colours, start page and the four shortcuts on a long press of the icon. | `public/manifest.webmanifest` |
| **Service worker** | A small program the browser runs for the site. It keeps copies of the app's own files so the app opens fast, and shows the last copy of a page when the connection drops. | `public/sw.js`, started by `src/lib/serviceWorker.js` |
| **Offline page** | What a visitor sees when a page cannot be reached and was never opened before. | `public/offline.html` (served at `/offline`) |
| **Install button** | A card on Today (after the first lesson or test), an "Install app" row in the account menu, and the answer in the Help centre. | `src/lib/install.js`, `src/components/InstallCard.jsx`, `src/components/trust/Help.jsx` |

## How a student installs it

- **Android (Chrome, Edge, Samsung Internet):** open the account menu and tap **Install app**, or tap the card on Today. The browser asks once; "Install" puts the icon on the home screen. The browser's own menu has the same choice ("Install app" or "Add to Home screen").
- **iPhone and iPad (Safari):** there is no install button on Apple's side. Tap the Share button, then **Add to Home Screen**. The card and the menu row show these steps on an iPhone.
- **Computer (Chrome, Edge):** the same "Install app" button; the app opens in its own window.

"Not now" on the card hides it for two weeks (kept on the device, listed on the Cookies page). The menu row stays. Nothing is shown when the app is already installed or when the browser cannot install it.

## What works without a connection, and what does not

Honest version, because it is easy to promise too much:

- **Works:** the app opens. Pages a student has already opened open again. The scripts, styles and pictures the app has used are kept. A practice test's typed answers are already saved on the device (`ellt-draft-…`), and a lesson finished without a connection already waits on the device and uploads later (`ellt-learn-pending:…`, see `docs/LEARN.md`).
- **Does not work:** anything that comes from the database. Today's plan, results, XP and mentor messages need a connection to load; offline, Today shows its "Could not load your plan" message with a "Try again" button. Audio files for listening tests are not kept (they are large), nor is anything from another site (the sign-in service, fonts, ads).
- **A page that was never opened** shows the "You are offline" page, which reloads itself when the connection returns.

The Help answer says exactly this, and the tests keep the Help wording, the Cookies page and the code from drifting apart.

## What the service worker does, and never does

It follows five rules, and `tests/app.test.mjs` runs the real file with a pretend browser to hold it to them:

1. **The internet first for pages.** Every page is asked for from the internet, so a visitor always gets the newest one. Only when the internet does not answer (or takes more than six seconds, and only if a copy exists) is the last copy shown. A server error (5xx) also falls back to a copy; a 404 never does.
2. **Scripts and styles come from the copy.** Files under `/assets/` have a hash in their name, so a copy is never out of date. Pictures show their copy at once and fetch a fresh one for next time.
3. **Nothing personal is kept.** It stores pages and files that every visitor gets. Never a query string (a sign-in link carries a one-time code in it), never an answer that says `no-store`, never an error page, never anything from `/api/` or another website. Every signed-in address shares one copy of the empty app shell (`/app`). A browser check confirms that no kept copy contains the test account's email address or sign-in token.
4. **It leaves everything else alone:** other sites (Supabase, Google, ads), `/api/*`, `sitemap.xml`, `robots.txt`, `ads.txt`, `/.well-known/` (needed for the Play Store step below) and `sw.js` itself go to the internet exactly as they would without it.
5. **It cannot fill the phone.** At most 40 pages and 300 files are kept; the oldest go first, but never the offline page or the app shell.

If you add a new signed-in address (a new first segment like `/today` or `/learn`), add it to `APP_PATHS` in `src/lib/seo.js` **and** in `public/sw.js`; a test fails until both agree.

### Changing the worker

- **Behaviour change that old copies must not survive:** raise `VERSION` in `public/sw.js`. The new worker deletes the caches of older versions when it takes over.
- Browsers look for a new `sw.js` on every visit, at least once a day (`public/_headers` sends `Cache-Control: no-cache` for it), install it at once and take over the open pages. There is no "refresh to update" step for students.

### Switching it off

If the worker ever misbehaves, the fix is one word. In `public/sw.js` change

```js
const SWITCHED_OFF = false
```

to `true` and deploy. Each browser that visits (or has the app open) then deletes its copies, removes the worker and goes back to plain network behaviour, within a day at most. Leave it like that for a month or two before removing the code, because the browsers that have not visited yet still hold the old worker. Registration (`registerServiceWorker` in `src/main.jsx`) can stay: a switched-off worker registers, empties itself and removes itself. To stop **new** visitors from getting a worker at all, remove that one call as well.

## How it was checked in a real browser

`tests/app.test.mjs` and `tests/install.test.mjs` hold the rules (the worker's behaviour with a pretend browser, the manifest, the headers, the install flow and the "Not now" memory). A real Chrome on a phone-sized screen was also used on the built site, by hand and by script (Playwright and the Chrome debugger):

- Chrome's own installability check (`Page.getInstallabilityErrors`) finds nothing in the way, and the manifest parses with no complaints.
- The worker registers, activates, takes over the first page, and keeps the offline page, the app shell and the scripts the shell starts with.
- Offline: a page opened before opens again, an address of the signed-in app opens the app (for a visitor who is not signed in, the sign-in screen), a page never opened shows the offline page, and the connection coming back loads the real page by itself.
- The install card appears after the first result, holds back the browser's own bar, asks the browser once, rests for two weeks after "Not now", shows the steps on an iPhone, and looks right in light and dark.

To repeat it by hand: `npm run build`, serve `dist/` (any static server that answers `/about` with `about.html` and the app's addresses with `app.html`; the real host does), open the site in Chrome, then DevTools → Application → Manifest and Service workers, and tick "Offline" to try the offline behaviour. Lighthouse's "Installable" check should pass.

## The Google Play Store (next step, needs the owner)

Installing from the browser already gives an app icon, full screen and shortcuts. The Play Store adds **being found in the store** and the look of a "real" app. A web app goes there as a *Trusted Web Activity*: a thin Android wrapper that opens the website full screen. Nothing in the site's code has to change, and the site stays the only thing to maintain.

What it takes, none of which can be done from this repository alone:

1. **A Google Play developer account.** A one-time registration fee (about $25; check the Play Console for the current amount) and identity checks. A *personal* account created after 13 November 2023 must also run a **closed test with at least 12 testers, opted in for 14 days in a row**, before it may publish to everyone (Google's rule: <https://support.google.com/googleplay/android-developer/answer/14151465>). Plan two to three weeks.
2. **The Android package.** Build it with Bubblewrap (`npx @bubblewrap/cli init --manifest https://elltpulse.com/manifest.webmanifest`, then `build`) or with PWABuilder (pwabuilder.com, "Package for stores"). Suggested package name: `com.elltpulse.app`. It produces a signed bundle (`.aab`) and a signing key.
3. **The key stays secret.** The signing key and its password are kept by the owner (a password manager and a backup), never in this repository, never in a chat. Prefer *Play App Signing*: Google keeps the real signing key, and the owner keeps only an *upload key*.
4. **Proving the site and the app belong together** (so the app opens with no browser bar): the site must serve `https://elltpulse.com/.well-known/assetlinks.json` containing the package name and the **SHA-256 fingerprint of the app signing key** (Play Console, Release → Setup → App integrity). With Play App Signing that is Google's key, not the upload key. Put the file in `public/.well-known/assetlinks.json` and deploy. The service worker already leaves `/.well-known/` alone. **Do not add the file with a made-up fingerprint:** it is created when the real one is known.
5. **The store listing:** icon 512 × 512 (`public/icon-512.png`), a feature graphic 1024 × 500, two to eight phone screenshots, a short and a full description (keep to what the app really does; the "independent, not affiliated with any exam board" wording from the home page applies here too), the privacy policy address `https://elltpulse.com/privacy`, and the forms Google asks for (Data safety, content rating, target audience, ads declaration).
6. **Ads and payments inside the app.** Google AdSense banners are web-only and are off in the site today; the first-party ad before a unit (`ADS_ENABLED`) is part of the site and works in the wrapper. If payments are switched on later, Google Play has rules about digital goods sold inside apps (they must use Google's billing); check them before enabling the paywall in the Android app.

When the owner has an account and a key, the Android package can be built and tested on a phone first (an unsigned or debug build can be installed directly to look at it), before anything is sent to the store.

## Not built (on purpose, for now)

- Push notifications (the daily reminder is an email; web push needs its own permission flow, server keys and a privacy-page change).
- Saving results while offline for practice tests and the Daily 5 (lessons already do; practice results are sent when the student finishes, and need a connection then).
- A "Get the app" button for people who have never signed in (the install card is for students who already did something; the Help answer and the browser's own menu cover the rest).
