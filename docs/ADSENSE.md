# Google AdSense

ELLTPulse is connected to your AdSense account (publisher ID `ca-pub-9621185672226779`; the ID is public, every site that shows AdSense prints it in its pages). **Ads are switched off.** Nothing from Google loads on any page until you switch ads on **and** a visitor taps "Allow ads". This page says what is in place, why it is built that way, and what you do next.

This is separate from the short ad before each new unit (`docs/ADS.md`), which is your own picture, video or words and involves no advertising network.

## What is already in the site

| Google asked for | Where it is | State |
| --- | --- | --- |
| The `ads.txt` line | `public/ads.txt`, served at `https://elltpulse.com/ads.txt` | Live. It holds exactly `google.com, pub-9621185672226779, DIRECT, f08c47fec0942fa0`. |
| The account meta tag `google-adsense-account` | In the `<head>` of `index.html`, so on every page | Live. It sets no cookies and loads nothing. |
| Google's script tag (`adsbygoogle.js`) | In the same `<head>`, with `type="text/plain"` | In every page but **switched off**: the browser does not download or run it. |

Any **one** of the three is enough for Google to confirm the site is yours. If AdSense asks you to verify, choose **Meta tag** (or **ads.txt**) and press Verify once the new version of the site is live.

## Why the script tag is switched off

Google's script sets advertising cookies the moment it loads. If it ran on every page for everyone:

- the Privacy and Cookies pages would be wrong ("no advertising or tracking cookies", "we will ask you first");
- visitors in the EU, the UK and Switzerland would get advertising cookies before being asked, which their law does not allow, and Google itself requires a consent tool there;
- people aged 13 to 17, who are allowed to use ELLTPulse, would be tracked for ads without anyone asking.

So the tag is kept in the page exactly as Google gave it, but inert. `src/lib/adsense.js` turns it into a real script only when **all three** are true:

1. **Ads are live**: the build variable `VITE_ADSENSE_LIVE` is `true` (see below);
2. **The visitor said yes**: they tapped "Allow ads" in the box (`src/components/AdChoice.jsx`); their answer is kept on their device as `ellt-consent` and listed on the Cookies page;
3. **The page can carry ads**: its address starts with one of `AD_PAGE_PREFIXES` in `src/lib/adsense.js` (today only `/library`, the pages with something to read).

Ads never load on practice, lessons, exams, the Daily 5, sign-in, the home page, the study guides, or the privacy, cookies and terms pages. `tests/adsense.test.mjs` checks every one of these rules, and that the Privacy, Cookies, Terms and Help pages say what is true for the state the site is in.

## The first review: "Low value content" (1 January 2027)

AdSense looked at `elltpulse.com` and marked it **Needs attention: Low value content**. Google's message says a site must offer substantial unique value, a consistent presence on the web and real user interest. It does not name pages, and it does not say what to change, so what follows is our reading of it, not Google's.

**What was true then.** Nine real pages to read (the study guides), a Learning Library that was empty and not linked from anywhere, a Daily 5 page with little on it besides the quiz, a contact page that said the address was being set up, and a site that is new and has no search traffic yet. To a reviewer the site looked like a small app with a few pages in front of it.

**What has been done** (details in `docs/SEO.md`, "Stage 5", and `docs/LIBRARY.md`):

- **18 original articles** now come with the site, about 21,900 words in all, in the Learning Library: grammar, vocabulary, reading, listening, writing, speaking, choosing a test, a 30-day plan, an error log and a test-day checklist. Each has examples and a short check with answers, and each says honestly that it was written with the help of AI and has not been checked by a teacher yet.
- The library is linked from **every footer**, the **home page** (a section and a header link), the **Daily 5 page** and a "Read deeper in the library" list on **each study guide**, so readers and Google can reach the articles.
- The **Daily 5 page** explains what each question type is, how the score works and why five a day (about 490 words, up from 246).

**What only you can do**, and why it matters more than any code:

1. **Do not press "I confirm I have fixed the issues" yet.** A review you ask for too early can fail, and it then takes longer to ask again.
2. **Give the site a public contact address** (`VITE_CONTACT_EMAIL`, `docs/TRUST.md`). The Contact and Privacy pages still say the address is "being set up", which reads as unfinished.
3. **Let Google find the pages.** In Search Console add `elltpulse.com`, submit `https://elltpulse.com/sitemap.xml` (it now lists the library and all 18 articles), and ask it to index the home page, `/play`, `/library` and a few articles. Pages Google has not indexed cannot count for anything.
4. **Give it a few weeks** to index and to see some visitors. "A consistent presence" and "user interest" cannot be built in a day, and posting on Facebook and other places is what brings the first ones. Google's own page on site statuses ([Check the status of your AdSense sites](https://support.google.com/adsense/answer/12170222)) says a site review usually takes a few days and can take 2 to 4 weeks, and that removing a site and adding it again can slow things down, so keep the site in the account and change nothing there.
5. **Decide about the exam-provider material** (step 3 below). It can count against a site in a review.
6. **Then** press the button and ask for a review. Nobody can promise the outcome. If Google says no again, read the new message, write down what it says, and change the next thing (more articles are the next step: add them as described in `docs/LIBRARY.md`).

## What you do, in order

1. **Let the review happen.** In AdSense, add the site `elltpulse.com` if it is not already there and let Google review it. This usually takes days, sometimes weeks. Google wants a site with real, original pages to read and the usual pages (about, contact, privacy, terms), which ELLTPulse has. Google cannot see pages behind a login, and pages that are mostly quizzes count for little, so the pages with something to read (the nine study guides and the 18 articles of the Learning Library: [docs/LIBRARY.md](LIBRARY.md)) are what help most. The guides carry no ads, and that is on purpose: Google reads them, and nothing on them gets in the way. If you later want ads on them, `AD_PAGE_PREFIXES` in `src/lib/adsense.js` is the place, and the tests that pin it have to be changed on purpose. Nobody can promise approval, and Google does not always say exactly why when it says no.
2. **Add a contact address** (`VITE_CONTACT_EMAIL`, `docs/TRUST.md`). AdSense and visitors expect one.
3. **Deal with the exam-provider material.** Some practice sets carry recordings, passages and prompts that belong to Cambridge, Oxford and the IELTS owners (the list is in `docs/SEO.md`, "Things to decide"). Google's programme policies do not allow its ads on a site that shows other people's copyrighted material without permission, and a review looks at the whole site, not only the pages that carry ads. Replace that material, or get permission for it, as early as you can: ideally before Google's review ends, and in any case before you switch ads on. If a review says no because of it, fix that and ask for another one.
4. **Switch ads on, only after Google approves the site.** In Cloudflare: your Worker, **Settings**, **Build**, **Variables and secrets**, add `VITE_ADSENSE_LIVE` with the value `true`, then retry the build. It is a **build** variable (baked in when the site is built), so a runtime variable does nothing. The pages rewrite themselves: the Privacy and Cookies pages switch to the wording for live ads, the footer gets a **Cookie settings** button, and the box appears on pages that can carry ads.
5. **Turn on Auto ads for the site in AdSense** (the Ads section). The site loads Google's script on the pages that can carry ads and Google chooses where ads go. If you want ads in places you choose, tell me and I will add ad units.
6. **Visitors from the EU, the UK and Switzerland.** Google requires its own certified consent tool for them (AdSense, **Privacy & messaging**, which is free). ELLTPulse's box asks properly and loads nothing before a yes, but it is not Google-certified, so Google may limit or stop ads for visitors there until that tool is added. Ask me to add it when you reach this step.
7. **Have a lawyer read the Terms and Privacy pages** before the ads earn real money (`docs/TRUST.md`, "What a person has to decide"). Nobody has done this yet.

To turn ads off again: set `VITE_ADSENSE_LIVE` to `false` (or remove it) and retry the build. Anyone who allowed ads keeps a "yes" on their device, but nothing loads. Cookies Google already set stay until the visitor clears their browser data.

## What a visitor sees

On a page that can carry ads, the first time: a small box at the bottom, "Ads on ELLTPulse", says that ads help pay for the site and that Google may store cookies if they allow ads. It has two buttons of the same size and look, **Allow ads** and **No thanks**, and a link to the cookies page. It does not cover the page, and the site works the same whichever they choose.

Afterwards, **Cookie settings** (footer, Legal column, only when ads are live) opens the box again. Changing from yes to no reloads the page, because Google's code cannot be taken back out of a page that already loaded it.

## Rules from Google you must keep

- **Never click your own ads** and never ask anyone to click them. It is the quickest way to lose the account.
- Do not edit the script tag, and do not put ads on answers, results or exam screens.
- The site is for people aged 13 and over. If AdSense asks whether the site is directed at children under 13, the true answer is no.
- Keep the Privacy and Cookies pages true. They already describe Google's cookies for the live state, including the opt-out links Google requires (Ads Settings, aboutads.info, Google's partner-sites page).
- **The site's content security policy steps aside while ads are on.** With `VITE_ADSENSE_LIVE=true` the build sends only the rules that cannot disturb ads, because Google supports only a per-page random-nonce policy for its ad code (<https://support.google.com/adsense/answer/16283098>). Details in [SECURITY.md](SECURITY.md). If ads ever stop showing after a change to the headers, set the build variable `CSP_MODE` to `off`, rebuild, and look again.

## To-do: Adsterra in the meantime, AdSense after (not built yet)

The plan the owner chose on 1 January 2027: show ads from Adsterra while AdSense is still reviewing the site, then switch to AdSense when Google approves it. **Nothing of Adsterra is in the site yet.** It waits for the owner's go and for the ad code from their own Adsterra account (the code is public, but only the account holder can get it, and it must never be made up).

What to know before building it:

- **Banner or native-banner formats only.** Google does not allow its ads on a site that contains or triggers pop-unders, and it holds the site owner responsible for how other networks show their ads ([Google's note on pop-unders](https://blog.google/products/adsense/clarification-around-pop-unders/), [AdSense policy](https://support.google.com/adsense/answer/1346295?hl=en)). Adsterra's Popunder is exactly that. Its Direct Link and Social Bar formats send visitors to other pages or open new tabs, so treat them the same way (off) unless Google's policy pages say otherwise when the time comes. Anything like that must be gone before Google is asked to review the site again.
- **Adsterra does not help or pause the AdSense review.** "Low value content" is about the site's own pages, so keep the site in the AdSense account and keep adding original pages. Waiting for the review with no ads at all is also fine.
- **Library pages only, only after "Allow ads", never inside the Play app.** The same three rules as for AdSense: `AD_PAGE_PREFIXES` in `src/lib/adsense.js`, the choice box, and `inPlayApp()` in `src/lib/playApp.js`. Adsterra has been linked to malicious ads in the past ([TechTarget](https://www.techtarget.com/cybersecurity/feature/Inside-Master134-Adsterras-history-shows-red-flags-abuses); Adsterra disputes it and describes its scanning in [its own post](https://adsterra.com/blog/adsterra-malvertising-prevention-techniques/)), and this site is for students, so keep it small and off anything to do with an exam.
- **Consent.** Nothing from Adsterra may load before the visitor taps "Allow ads", which is how the site already treats AdSense ([why, from a consent vendor](https://www.consentstack.io/vendors/adsterra)).
- **`public/ads.txt` gets Adsterra's line next to Google's**, exactly as their dashboard shows it. Never write it from memory.
- **Privacy, Cookies and Terms name Adsterra only while it is on**, the way they follow `VITE_ADSENSE_LIVE` today.
- **Content security policy.** Adsterra's ad addresses change, so if the policy has to be loosened, do it for the library pages only, not the whole site.
- **Adsterra's own rules.** Real visitors only: no clicking your own ads, no paid or bot traffic. Approval is quick for small sites ([Adsterra says there is no minimum traffic](https://adsterra.com/blog/google-adsense-requirements/)) but not guaranteed. Payment limits and methods depend on the country; the owner reads them on the Payments page of the account (outside summaries: [minimum payout](https://adsterra.com/blog/adsterra-minimum-payout-for-publishers/)).
- **Money.** Close to nothing until the site has visitors, so Search Console, the sitemap and steady posting come first.

**When Google approves AdSense:** turn Adsterra off (its build variable), set `VITE_ADSENSE_LIVE=true` as in step 4 above, take Adsterra's line out of `ads.txt` and its name out of the Privacy, Cookies and Terms wording, and check a library page. Only one network should be on a page.

## Where everything is

| File | What it does |
| --- | --- |
| `public/ads.txt` | The line Google asked for, served from the root of the site |
| `index.html` | The account meta tag and Google's tag (inactive) |
| `src/lib/adsense.js` | The switch, the remembered choice, which pages can carry ads, and the one function that turns the tag on |
| `src/components/AdChoice.jsx` | The box. Only built into the site when ads are live; loaded on demand |
| `src/components/SiteFooter.jsx` | Holds the box and the Cookie settings button, both only when ads are live |
| `src/components/game/Privacy.jsx`, `trust/Cookies.jsx`, `trust/Terms.jsx`, `trust/Help.jsx` | The wording, which follows the switch |
| `tests/adsense.test.mjs` | Checks all of the above |

## How to check it yourself

- Open `https://elltpulse.com/ads.txt`: it shows the one line.
- On a computer, open the site, right-click, **View page source**, and look in the head for `google-adsense-account`. The Google tag is there too, with `type="text/plain"`.
- With the browser's developer tools open on the Network tab, load any page: there is no request to Google's ad servers, and none to any other company either: the typefaces are served by the site itself.
