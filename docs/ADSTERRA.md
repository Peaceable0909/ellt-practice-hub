# Adsterra banner on the home page

The plan the owner chose on 1 January 2027: show **one banner from Adsterra on the home page** while Google AdSense is still reviewing the site, then switch to AdSense when Google approves it ([ADSENSE.md](ADSENSE.md)).

**Status: built, switched off.** Nothing from Adsterra is in the site, downloaded, or named on the Privacy, Cookies, Help and Terms pages until the build variable `VITE_ADSTERRA_BANNER` holds a good banner address. The address comes from the owner's own Adsterra account. It must never be made up.

## Owner steps

1. **Make a free publisher account** at [adsterra.com](https://adsterra.com). Publishers must be 18 or over ([terms](https://adsterra.com/publishers-terms-managed/)).
2. **Add the website** `elltpulse.com` (the domain only). Leave **Adult ads off**, because this is a site for students ([how to add a website](https://help-publishers.adsterra.com/en/articles/5056373-adding-a-website)). Approval is usually quick, but it is not guaranteed. If Adsterra asks you to verify the site with a tag or a file, send the exact text it shows and have it added. Never invent one.
3. **Make ONE ad unit**: a banner, size **300x250**. That size fits a phone and a computer. Make one unit and nothing else: no Popunder, no Social Bar, no Direct Link. Google does not allow its ads on a site that contains or triggers pop-unders ([Google's note](https://blog.google/products/adsense/clarification-around-pop-unders/)), and those formats would have to be gone before AdSense looks again.
4. **Copy the code Adsterra shows for the banner.** It looks like this (the values here are made up):

   ```html
   <script>
     atOptions = { 'key': '0123456789abcdef0123456789abcdef', 'format': 'iframe', 'height': 250, 'width': 300, 'params': {} };
   </script>
   <script src="//ads.example.test/0123456789abcdef0123456789abcdef/invoke.js"></script>
   ```

   The key and the address are not secret (every visitor's browser sees them), so the code can be sent in a chat. Some accounts show a second form with `async` and a container `div`. The address after `src=` is what matters in both.
5. **Set the build variable** in Cloudflare (**Workers & Pages** → your Worker → **Settings** → **Build** → **Variables and secrets**, the same place as `VITE_SUPABASE_URL`):

   | Variable | Value |
   | --- | --- |
   | `VITE_ADSTERRA_BANNER` | only the address after `src=`, for example `//ads.example.test/0123456789abcdef0123456789abcdef/invoke.js` |
   | `VITE_ADSTERRA_SIZE` | optional: `300x250` (the default), `320x50`, `468x60`, `728x90`, `160x300` or `160x600` |

   Then **Deployments → Retry build**. The value is baked into the site when it is built. The build log says `the home page alone also allows <host> for the Adsterra banner` when it is on, and warns when the address is not in the right shape (the banner then stays off).
6. **Look at it.** Open the home page in a private tab while signed out. A box "Ads on ELLTPulse" asks first. After **Allow ads** the banner appears under the "Daily 5" section.

To switch it off, delete `VITE_ADSTERRA_BANNER` and retry the build.

## What a visitor sees

- **One banner, on the home page only.** Never on practice, lessons, exams, the Daily 5, the Learning Library, sign-in, or the privacy, cookies and terms pages (those are not the home page).
- **It asks first.** A small box with two equal buttons, "Allow ads" and "No thanks". Nothing from Adsterra is requested before "Allow ads". "No thanks" means no ad code runs, and the site works the same. The answer is kept on the device (`ellt-consent`, with `"n":"adsterra"` in it, so a yes about Google is never read as a yes about Adsterra and the other way round). "Cookie settings" in the footer opens the choice again.
- **Some visitors are never asked and never see it:** anyone signed in, anyone in the Android app (`inPlayApp()`), anyone whose browser sends [Global Privacy Control](https://globalprivacycontrol.org/) (counted as "No thanks"), a page that was not opened at `/`, and a screen narrower than the banner plus 16 pixels.
- **The banner is asked for late.** After a yes, a labelled box of the banner's exact size is drawn, and Adsterra's script is requested only when that box is about to scroll into view. If the script is blocked (an ad blocker) or nothing appears within 8 seconds, the box goes away. The page around it never moves.
- **Leaving the home page after the ad ran reloads the page.** Adsterra's code cannot be taken back out of a page that has run it, and the app is a single page that does not load a new document when a visitor moves around. So if the script ran, moving on (or tapping "Turn them off") starts the page again without it, and the next page comes with its own, strict security policy. A visitor who said no, or never scrolled to the banner, is not reloaded.

## Rules from Adsterra

- **Never click your own ads**, never ask anyone to, and no paid, automated or incentivised traffic ([traffic rules](https://help-publishers.adsterra.com/en/articles/5405880-traffic-quality-and-website-content-restrictions)). Adsterra may suspend an account without notice ([terms](https://adsterra.com/publishers-terms-managed/)).
- **Do not change Adsterra's code** and do not put it inside a frame of our own: the terms do not allow either without written consent. That is why the banner is loaded as Adsterra's own script with its own settings (`atOptions`) straight on the page, exactly as its code does, not inside a sandboxed frame. `src/lib/adsterra.js` only sets `atOptions` and adds the script tag.
- **Keep the privacy and cookies pages true.** The terms ask for a privacy policy that says what is collected and a consent message before cookies are read or written. The Privacy, Cookies, Help and Terms pages follow the switch: they name Adsterra only while the banner is on.
- **Cloudflare Rocket Loader** (if it is ever switched on) must leave Adsterra's script alone ([Adsterra's note](https://help-publishers.adsterra.com/en/articles/5213852-using-adsterra-ads-with-cloudflare)). The script tag already carries `data-cfasync="false"`.
- **There is no `ads.txt` line for Adsterra.** Its help says it does not provide one, because its advertisers do not require it ([Adsterra's help](https://help-publishers.adsterra.com/en/articles/5210780-adding-ads-to-a-static-html-site)). `public/ads.txt` stays exactly Google's line. An earlier note in `ADSENSE.md` said otherwise. It was wrong.
- **Adsterra has been linked to malicious ads in the past** ([TechTarget](https://www.techtarget.com/cybersecurity/feature/Inside-Master134-Adsterras-history-shows-red-flags-abuses); Adsterra disputes it and describes its scanning in [its own post](https://adsterra.com/blog/adsterra-malvertising-prevention-techniques/)). This site is for students, so keep it to one banner, and watch what shows up.
- **Money.** Close to nothing until the site has visitors. The account's Payments page has the limits and methods for the owner's country.

## How it is built

| Piece | File |
| --- | --- |
| The rules (pure code): the address check, the sizes, which visitors can be asked, the loader | `src/lib/adsterra.js` |
| The home page's question and banner box | `src/components/AdBanner.jsx` (loaded by `Landing.jsx` only while the banner is on, and drawn after the page is on screen, so the ready-made copy of the home page that search engines read never holds it) |
| Per-company choice (`readChoice` and `saveChoice` take the company) | `src/lib/adsense.js` |
| "Cookie settings" in the footer, and the box it opens | `src/components/SiteFooter.jsx`, `src/components/AdChoice.jsx` |
| The home page's own security policy | `src/lib/securityHeaders.js`, `scripts/headers.mjs`, `scripts/prerender.mjs` ([SECURITY.md](SECURITY.md)) |
| Privacy, Cookies, Help, Terms wording | `src/components/game/Privacy.jsx` (section `#adsterra`), `src/components/trust/*.jsx`, `src/lib/trustData.js` |
| The tests that hold all of it to the code | `tests/adsterra.test.mjs` |

Only one company per page: if `VITE_ADSENSE_LIVE` is `true` as well, Google wins and the Adsterra banner stays off (the build says so).

## Not verified yet

The real script could not be read or run from the place this was built, because its host was not reachable from there. So everything above was tested with a **stand-in** script that does what Adsterra's code is documented to do (sets `atOptions`, adds a frame next to itself). Before the banner goes live for visitors, check it with the owner's real code:

1. Open the home page in a private tab on a computer with **Allow ads** and the browser's developer console open.
2. Look for lines that start with "Refused to …". The home page's security policy allows only Adsterra's one host for scripts and connections, and a frame from any https address. If Adsterra's script needs a second host, the banner will not appear, and the console names the host. Add it to the **home page's** policy in `src/lib/securityHeaders.js` (never to the whole site), with a test.
3. While testing, the build variable `CSP_MODE` set to `report-only` makes the browser write what the policy would block instead of blocking it (it applies to the whole site, so put it back afterwards).

## When Google approves AdSense

Delete `VITE_ADSTERRA_BANNER`, set `VITE_ADSENSE_LIVE` to `true` as in [ADSENSE.md](ADSENSE.md), and retry the build. The wording follows the switches, `public/ads.txt` is already Google's, and the home page goes back to the one full security policy. Remove the banner's unit in the Adsterra account if it is no longer wanted. The visitors' saved yes or no about Adsterra is ignored by the Google box (a record names its company), so they are asked afresh about Google.
