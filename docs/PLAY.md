# Putting ELLTPulse on Google Play

ELLTPulse goes to Google Play as a **Trusted Web Activity**: a small Android app that opens `https://elltpulse.com` full screen, with no browser bar. The website stays the only thing to maintain. When the site is updated the app shows the update straight away. The Android file only has to be rebuilt and uploaded again when something in the wrapper itself changes (its icon, name, colours, shortcuts or version).

Everything that can be prepared without a Google account is done. This guide lists what is ready, then the steps that only the owner can take. Google renames pages in Play Console from time to time: if a name below is different, use the search box at the top of the console and look for the nearest one.

## What is ready

| What | Where |
| --- | --- |
| The Android app, a signed `.aab` file for Google Play (and an `.apk` for trying it on a phone) | Built by `android/build.sh` from `android/twa-manifest.json`. Not kept in git. Package name: `com.elltpulse.learning` (the name the Play Console app was created with; it can never be changed). |
| The upload key (`elltpulse-upload.keystore`) and the file that holds its password (`upload-key-password.txt`) | Given to the owner as files. **Never in git.** `.gitignore` blocks them. This is the key Play has on record (made on 24 December); see "Keeping the key safe". |
| The site's half of the handshake between the site and the app | `public/.well-known/assetlinks.json`, served at `https://elltpulse.com/.well-known/assetlinks.json` |
| Store icon (512 × 512), feature graphic (1024 × 500) and eight phone screenshots (1080 × 1920) | `play/en-GB/images/` |
| Title, short description, full description and release notes (English, UK) | `play/en-GB/` |
| Privacy policy address | `https://elltpulse.com/privacy` |

The app targets Android 16 (API 36), which Google requires for new apps (<https://support.google.com/googleplay/android-developer/answer/11926878>).

## The owner's steps

### 1. Make a Google Play developer account

1. Open <https://play.google.com/console> and sign in with the Google account that should own the app for good (not one you might lose).
2. Choose the account type. **Personal** is for one person. **Organisation** needs a registered business and a D-U-N-S number.
3. Pay the one-time registration fee (about US$25; the console shows the exact amount) and finish the identity checks. Google may ask for an ID document, a phone number and a check with the Play Console app on your Android phone. It can take a few days.
4. **The 12-tester rule.** A personal account created after 13 November 2023 must run a **closed test with at least 12 testers who stay opted in for 14 days in a row** before it can publish to everyone (<https://support.google.com/googleplay/android-developer/answer/14151465>). An organisation account does not have this rule. Plan three weeks in all.

### 2. Create the app

Play Console, **Create app**:

- App name: `ELLTPulse: English Exam Prep`
- Default language: English (United Kingdom)
- App or game: **App**
- Free or paid: **Free**. A free app can never be turned into a paid one later.
- Tick the two declarations (Google's developer policies and US export laws).
- If the console asks for a **package name** (newer consoles may), enter exactly `com.elltpulse.learning`. Play ties the app to the package name of the first file uploaded or entered, and it can never be changed afterwards. The Android file is built with this name. If the console already shows another name, send it to me: the file can be rebuilt with any package name, it only has to be the same one on both sides.

### 3. Fill in the store listing

Play Console, **Grow users, Store presence, Main store listing** (or search for "Main store listing"). Copy from `play/en-GB/` (the same files are sent to the owner in the chat, and can be downloaded from the repository on GitHub):

- App name: `title.txt`
- Short description: `short_description.txt`
- Full description: `full_description.txt`
- App icon: `images/icon.png`
- Feature graphic: `images/featureGraphic.png`
- Phone screenshots: `images/phoneScreenshots/1.png` to `8.png`, in order
- Category: **Education**
- Contact details: the email address you want the public to see, and the website `https://elltpulse.com`

### 4. Upload the app to a closed test

1. **Test and release, Testing, Closed testing, Create track** (call it anything, for example "Friends").
2. **Create new release**. Upload `app-release-bundle.aab`. If Play answers "signed with the wrong key", do not rebuild: see "If Play says the file is signed with the wrong key" below.
3. When Play asks about **Play App Signing**, accept the default. Google keeps the real signing key, and the owner keeps only the upload key (see "Keeping the key safe" below).
4. Release name: keep the one Play suggests (for example `3 (1.0.2)`). Paste the release notes from `changelogs/3.txt`.
5. **Testers**: make an email list (or use a Google Group) and add the testers' Gmail addresses. Copy the opt-in link and send it to them.
6. Finish the "Set up your app" tasks on the dashboard (step 6 below), then send the release for review.

### 5. Send me the signing fingerprint (do this as soon as the upload works)

The app only opens full screen, without a browser bar at the top, when the site proves that it belongs to the app. The proof is a fingerprint of the key that signs the app on the phone. Once Play App Signing is on, that is **Google's key**, not ours.

1. In Play Console open **Test and release, App integrity** (older consoles: **Setup, App signing**).
2. Under **App signing key certificate** copy the **SHA-256 certificate fingerprint**. It is a long line of letters, numbers and colons, like `AB:CD:12:...`.
3. Send it to me. It is public information, safe to paste into the chat. I add it to `public/.well-known/assetlinks.json` and `android/twa-manifest.json` and deploy.

Until this is done the app from Google Play works but shows a thin browser bar at the top. After it is done, close the app and open it again (if the bar is still there, uninstall and install it again).

### 6. Answer the app content forms

**Policy and programs, App content.** Suggested answers, taken from what the site really does (`/privacy`, `/cookies`, `/disclaimer`). Answer honestly if anything has changed.

| Form | Suggested answer |
| --- | --- |
| Privacy policy | `https://elltpulse.com/privacy` |
| App access | "All or some functionality is restricted". Give Google a **test account** (an email and a password for a student account made for the reviewer). Today, Learn and Practice need an account. Put the login only in the console: never in the repository or in chat. |
| Ads | **No**, while the site shows no ads (the Google ads and the ad before each unit are switched off). Change it to **Yes** the day any ad is switched on. |
| Content rating | Category "Reference, news or educational". No violence, sexual content, gambling, drugs or bad language. Mentors can send notes and emails to the students they mentor, and students who are friends in the league can send each other short text messages once both have turned chat on, so answer the "users can communicate" questions as the questionnaire explains them (users can interact and exchange text messages; no pictures, files, voice or location are shared). Google works out the rating. |
| Target audience | **16–17** and **18 and over**. Do not tick any group under 13: that triggers Google's rules for children's apps. (The site's own minimum age is 13.) |
| News app, COVID-19, government app, health, financial features | **No** or **none**. No payments are taken inside the app while the paywall is off. |
| Data safety | See the table below. |
| Account deletion | Enter the address **https://elltpulse.com/delete-account**. It is a public page that says how to delete the account, what is deleted and what is kept, and signed-in people can delete there and then. Inside the app the same page is in the account menu, under **Delete my account**. Details: `docs/ACCOUNT.md`. |

**Data safety**, from the privacy page:

| Data type | Collected? | Why | Shared with others? |
| --- | --- | --- | --- |
| Name, email address, user ID (account) | Yes | Account, app functionality | No |
| App interactions (lessons finished, scores, XP, streak, study plan) | Yes | App functionality | No |
| Other user-generated content (written answers, essays, spoken answers as text, AI feedback) | Yes | App functionality | No |
| Other in-app messages (notes from a mentor; and, only if the student turns chat on, the short text messages they write to their friends and the ones friends write to them) | Yes | App functionality | No. Only the two friends in a chat can read it. |
| Other user-generated content, only if the student joins the weekly league (a league name and the buddy picture; friend requests and friend lists hold no text; a report about a chat keeps a copy of the last 12 messages, see [CHAT.md](CHAT.md)) | Yes | App functionality | No. Other students in the app can see it, which is not "sharing" as Google defines it (giving data to another company). |
| Location, contacts, photos, files, health | No | | |
| Audio (voice recordings) | **No**. Speech is turned into text by the phone's browser; only the text reaches ELLTPulse. | | |
| Financial info, purchase history | No, while the paywall is off | | |

- **Encrypted in transit:** yes (HTTPS). **Users can ask for deletion:** yes. The deletion address is the page named above (https://elltpulse.com/delete-account). Everything in the table above is deleted with the account.
- **"Shared"** means given to another company for its own use. The companies that run the site for ELLTPulse (Supabase, Cloudflare, Vercel, the email sender and Google's AI that gives feedback) work on ELLTPulse's behalf, which Google does not count as sharing. **Check which Google AI plan the site uses.** If its terms let Google use the text sent to it to improve its own products, Google may count that as sharing.
- Cloudflare and Vercel keep ordinary server logs (such as the IP address). Being stricter than needed is safe: if in doubt also tick "Device or other IDs", used for "Security, fraud prevention and compliance".

### 7. Run the closed test, then ask for production

1. Ask at least **15** people to open the opt-in link, become testers and install the app from Google Play (some always drop out). They need a Google account on an Android phone.
2. They must **stay opted in for 14 days in a row**. The dashboard shows how many testers and how many days.
3. After 14 days an **Apply for production** button appears, with a short questionnaire about the test. Google then reviews the app, which can take several days.
4. Once approved, **Create production release**, upload the same `.aab` (or a newer one) and roll it out.

### 8. After launch

- **Changes to the site** (lessons, tests, wording, design) need nothing in Play. They show in the app as soon as the site is deployed.
- **Changes to the wrapper** (icon, name, colours, shortcuts, version) need a new build: change `android/twa-manifest.json` (raise `appVersionCode` by one, and `appVersionName`), run `android/build.sh`, and upload the new `.aab` as an update.
- A new **icon** has to be live on the site first: Bubblewrap downloads the icons from `https://elltpulse.com` when it builds.

## Things that could get the app refused or removed

1. **Exam-provider material.** The exam disclaimer (`/disclaimer`) says some practice sets use recordings, passages or prompts from sample tests that exam providers publish, and from published IELTS practice books, and that the Duolingo English Test practice uses Duolingo's official sample questions. Google's copyright rules let a rights holder report the app, and repeated reports can end a developer account, which would take every app with it. **The app now leaves all of it out; the website is unchanged.**
   - **How the site knows it is the app.** Chrome gives the first page of the app the referrer `android-app://com.elltpulse.learning`. `src/lib/playApp.js` reads it once and remembers it for that visit only (`sessionStorage`, listed on the Cookies page; never `localStorage`, because the app shares Chrome's storage with the website). A visit to the website writes nothing.
   - **See the app's view in any browser:** add `?play=1` to an address, for example `https://elltpulse.com/today?play=1`. It lasts for that tab. `?play=0` switches it off again. This is also how to check the change before the app is published.
   - **What is left out:** the 29 Listening sets (6 Oxford ELLT sample tests, 7 "IELTS Academic", 16 "Cambridge IELTS 17"), 3 IELTS reading passages, 18 IELTS writing prompts (Task 1 charts and Task 2), 2 IELTS speaking topics, the whole Duolingo English Test area (`/det`), and the full mock tests (their Listening part plays Oxford's recordings). The menu has no DET or Mock, those addresses send the student to Today, there is no Listening tab, and the study plan has no Listening, mock or provider task (its mock day is a review day).
   - **What stays:** Learn, the Daily 5, 13 Reading passages, 5 Writing prompts and 13 Speaking topics, all written for this site. The app calls them "ELLTPulse" instead of "Oxford ELLT". The app's Listening practice is empty until Listening sets are written for the site.
   - **Where it lives:** the list of provider sets is `src/data/providerSets.js`; `src/lib/playContent.js` is what the screens ask (`openSets`, `openSkills`, `detOpen`, `mockOpen`); `tests/playApp.test.mjs` fails if the list and the practice data disagree, so a new IELTS-labelled set (or one whose recording plays from oxfordellt.com) cannot reach the app by mistake. **A set copied from a provider's sample or a book must carry a `source` that starts with "IELTS" or "Cambridge IELTS", or be listed there by hand.**
   - **Not covered:** the website and its public pages and guides (they still describe the exams, and the disclaimer describes the website as a whole), and Google's own checks of the website. The safest course for the website is still the one in `docs/SEO.md` ("Things to decide"): replace those sets with material written for the site, openly licensed material, or links to the providers' own free sample tests.
2. **Account deletion.** Google requires an app that lets people make an account to also let them delete it from inside the app, and to give a web address where they can ask. Both exist: **Delete my account** in the account menu, and the public page https://elltpulse.com/delete-account. For it to work, the Worker needs the `SUPABASE_SERVICE_ROLE_KEY` secret (the mentor tools use the same one). Without it the page tells people to write to you instead, which Google may not accept. Before applying for production, delete a test account yourself and check that the sign-in account is gone in Supabase. `docs/ACCOUNT.md` has the steps.
3. **Payments.** Keep the paywall **off** in the Play app. If a paid course is ever sold inside the app, Google requires its own billing (Google Play Billing); selling it through Stripe, Paystack or Flutterwave inside the app breaks the rules. I can hide the paywall inside the Play app if it is ever switched on for the website.
4. **Ads.** The first-party ad before a new unit (`ADS_ENABLED`) is part of the site and works in the app, but then the Ads form must say **Yes**. Google AdSense is for websites; apps use AdMob. Check AdSense's rules before turning Google ads on for the Play app.
5. **Names.** `ELLT`, `IELTS`, `PTE`, `TOEFL` and the exam boards' names are used in the listing only to say what kind of practice the app gives, with the "independent, not affiliated" notice from the site. Keep them out of the app name, the icon and the developer name.
6. **The reviewer's test account** must keep working while Google reviews the app.
7. **User-generated content.** The weekly league shows a student's chosen league name to other students, so Google's user-generated content rules apply. The app already has what they ask for: the terms forbid rude, misleading and personal names (`/terms`), every name has a **report** flag in the app, the owner can reset a name or remove a student (Admin → League) and the names are filtered when they are chosen. Friends add one more thing the policy looks for: a student can **block** any other student (and remove a friend, or switch friend requests off) in the app, and a block is not told to the other student. **Chat between friends** (`docs/CHAT.md`) adds the rest of what the policy asks for. The terms have a "Chat between friends" section with the rules (be kind, no personal details, no links or moving to another app); the chat has a **Report** flag and a **Block** button in the app; the owner reads every report and can turn chat off for the student (Admin → League → Chat between friends), and the student is not told who reported them; messages are text only, 300 characters, and refused when they contain a link, a phone number, an email address or a rude word. In the content rating questionnaire answer that **users can interact** and **can exchange text messages**, and that they cannot share pictures, files, voice or their location. Chat is off for every student until they turn it on, and two students can only chat if they are friends and both turned it on. The target age stays 16 and over (the site's minimum is 13): never tick a group under 13, because Google does not allow chat between users in apps for children.

## Keeping the key safe

Two pairs of files were made for the owner. **The upload key in use is the pair made on 24 December** (`elltpulse-upload.keystore`, `upload-key-password.txt`): Play has it on record, and on 30 December it refused a file signed with the other pair. It was first used for a build named `com.elltpulse.app`, which Play refused, and it now signs the real package, `com.elltpulse.learning` (version code 3). The pair made on 30 December (`elltpulse-upload-2.keystore`, `upload-key-password-2.txt`) was made when the first pair looked obsolete. Play never accepted a file signed with it, so it is only a spare. **Keep both pairs**; the names with "-2" are the spare (see "If Play says the file is signed with the wrong key" below).

- Keep both in a password manager and in one more safe place (a private cloud folder or a USB stick). Do not post them in a chat group, an email to many people, or GitHub.
- It is only the **upload** key: it proves that an upload comes from the owner. The real signing key stays at Google (Play App Signing).
- If the upload key is lost or leaked, or Play has a different one on record, Play Console has **Request upload key reset** on the Play app signing page. Google checks who you are and registers a new upload key. The app is not lost. The steps are in the next section.
- Its SHA-256 fingerprint (public, safe to share) is `C8:FC:50:17:D5:E4:A8:18:C4:DC:D6:74:69:2A:98:1E:39:A5:32:05:6B:26:41:41:62:06:91:09:DD:BC:04:72`.

## If Play says the file is signed with the wrong key

The message reads: "Your Android App Bundle is signed with the wrong key ... expected to be signed with the certificate with fingerprint SHA1: ... but the certificate used to sign the App Bundle you uploaded has fingerprint SHA1: ...". Play keeps one **upload key** for each app and refuses a file signed with any other. The file itself is fine.

The two keys that exist (public information, safe to share):

| Key | SHA-1 (this is what Play shows) | SHA-256 |
| --- | --- | --- |
| 24 December, `elltpulse-upload.keystore` | `FA:FE:0B:59:B4:94:B9:8B:7D:34:C8:E6:13:D6:17:DA:6E:5B:81:01` | `C8:FC:50:17:D5:E4:A8:18:C4:DC:D6:74:69:2A:98:1E:39:A5:32:05:6B:26:41:41:62:06:91:09:DD:BC:04:72` |
| 30 December, `elltpulse-upload-2.keystore` | `EB:A8:2A:66:26:44:0E:F1:7D:1A:02:B6:3F:CA:BF:3F:3D:D1:CE:25` | `B4:40:AD:94:F4:56:27:BB:5E:1A:78:E0:28:B4:E3:9B:35:CF:7E:5F:B6:8C:C7:60:09:74:53:BA:E7:A9:47:02` |

On 30 December 2026 Play expected the 24 December key and the file was signed with the 30 December key. Compare the two fingerprints in Play's message with this table first, then choose a way out. That day the owner sent the 24 December files, so Way 2 was used and the file was rebuilt with that key.

**Way 1: ask Google to switch to the new key (nothing to rebuild).**

1. Make the certificate. It is the public half of the key (no password, no private key), so it is safe to send: `keytool -export -rfc -keystore elltpulse-upload-2.keystore -alias elltpulse-upload -file upload_certificate.pem`. Check it with `keytool -printcert -file upload_certificate.pem`: the SHA-256 must be the 30 December one in the table.
2. In Play Console open the app's **Play app signing** page. Google's help page ("Use Play App Signing") gives the path as Protected with Play, Play Store protection, Manage Play app signing; older consoles say Test and release, App integrity. Google says changes to Play app signing need admin permission.
3. In **Upload key certificate** press **Request upload key reset**, give the reason, upload `upload_certificate.pem` and press **Request**.
4. Wait for Google's email. Google's page gives no time; people report one to two days, sometimes with up to 48 hours before the new key works. Do not upload anything else meanwhile.
5. Upload the same `app-release-bundle.aab` again. If Play then says the version code was already used, raise `appVersionCode` by one, rebuild with the same key and upload that file.

**Way 2: sign with the key Play expects (no waiting, but it needs the old files).** Build with the key Play named: `KEYSTORE=... PASSWORD_FILE=... android/build.sh`, using the 24 December `elltpulse-upload.keystore` and `upload-key-password.txt`, which only the owner has. Then put that key's SHA-256 (table above) in `fingerprints` in `android/twa-manifest.json` and in `public/.well-known/assetlinks.json` in place of the other one (`tests/play.test.mjs` checks that the two files agree), and deploy. Never send the password file through a group chat, an email to many people or GitHub.

Either way, keep both pairs of key files until Play has accepted a file, and never change the package name.

## Trying the app on a phone before Play

`app-release-signed.apk` is signed with the upload key. Open it on an Android phone to install it. Android and Play Protect may warn about an app that does not come from the store: tap **More details**, then **Install anyway**. **Uninstall it before you install the Google Play version**, because the two are signed with different keys and Android will not put one over the other.

## For whoever builds the app next

- `android/twa-manifest.json` is the one file that describes the Android app. `tests/play.test.mjs` checks it against `public/.well-known/assetlinks.json` (same package name, same fingerprints), the listing's limits (title 30, short description 80, full description 4000, release notes 500 characters) and the pictures' sizes.
- **Package name.** It must be the one the Play Console app has, on three sides: `packageId` in `android/twa-manifest.json`, `package_name` in `public/.well-known/assetlinks.json` and `PLAY_PACKAGE` in `src/lib/playApp.js` (tests check all three). Play refuses a file with another name ("Your APK or Android App Bundle needs to have the package name ..."), and the name cannot be changed once an app has one.
- **Version.** Play refuses a version code it has seen before, so raise `appVersionCode` (and rename `play/en-GB/changelogs/<code>.txt`) with every file that is uploaded again, even after a file Play refused.
- **Upload key.** Play stores one upload key for the app and refuses a file signed with another ("signed with the wrong key"). Before building with a different key from the one Play last accepted, read "If Play says the file is signed with the wrong key" above.
- Build: `KEYSTORE=... PASSWORD_FILE=... android/build.sh`. It needs JDK 17, the Android command-line tools (platform 36, build-tools 36) and Node. In a sandbox that cannot reach Maven Central directly, set `MAVEN_MIRROR=https://maven-central.storage-download.googleapis.com/maven2/`.
- The script replaces `jcenter()` in Bubblewrap's template (Google shut it down) and reads the password from its file without printing it.
- After a build, check what was made: `apksigner verify --print-certs app-release-signed.apk` must show the upload key's fingerprint above, and `aapt2 dump badging app-release-signed.apk` the package `com.elltpulse.learning` and the version.
- `public/.well-known/assetlinks.json` must list every key that can sign an installed copy: the upload key (the `.apk` made here) and, once Play gives it, the **App signing key** (the copy from Google Play). Never add a made-up fingerprint. Check the live file with `curl -s https://elltpulse.com/.well-known/assetlinks.json`, and Google's own view of it at `https://digitalassetlinks.googleapis.com/v1/statements:list?source.web.site=https://elltpulse.com&relation=delegate_permission/common.handle_all_urls`.
- The service worker (`public/sw.js`) leaves `/.well-known/` alone, so the proof file is never served from a cache.
- Pictures are made from the built site in a phone-sized browser with a pretend student, and set in a green frame with a short caption. Keep them true to the app, and keep price words ("free") and ranking words ("best", "#1") out of pictures and the app name: Google's metadata rules ask for that.
