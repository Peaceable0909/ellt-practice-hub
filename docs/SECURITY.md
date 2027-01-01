# Security headers and the content security policy

Every page and file of the site is sent with a set of safety headers, and every page is protected by a **content security policy** (CSP): a list, written for the browser, of where a page may load scripts, pictures, fonts and data from. If someone ever managed to put a script into a page, the browser would refuse to run it, because the script is not on the list.

Nothing here changes how the site looks or works. It changes what a browser agrees to do.

**The short version:** the list lives in one file, `src/lib/securityHeaders.js`. The build writes it into `dist/_headers`, the Worker adds the same kind of headers to the answers it writes itself, and the tests hold both to it. If the policy ever blocks something it should not, there is a switch (see "If the policy blocks something" below) and nothing else has to change.

## The headers

| Header | What it does |
| --- | --- |
| `Content-Security-Policy` | The list described below. |
| `Strict-Transport-Security` | "Always use https for this site", for a year. Without `includeSubDomains` and without `preload`: those two reach every address under the domain and cannot be taken back quickly, so they are a decision for the owner, not a default. |
| `X-Content-Type-Options: nosniff` | A browser must believe the file type the server names, never guess that a text file is a script. |
| `Referrer-Policy: strict-origin-when-cross-origin` | Another site is told only that the visit came from elltpulse.com, never which page. (The API answers use `no-referrer`.) |
| `X-Frame-Options: SAMEORIGIN` and `frame-ancestors 'self'` | Another site cannot show ELLTPulse inside its own page (clickjacking). Two headers say the same because older browsers only know the first. |
| `Permissions-Policy` | Camera, location, payment and USB are off (only names Chrome recognises are listed: it writes a console warning for every visitor for a name it does not know). The **microphone stays on for this site** (the speaking practice), and the browser still asks the student first. Device motion is deliberately not listed: the home page's picture card tilts with it. |
| `Cross-Origin-Opener-Policy: same-origin-allow-popups` | A window of another site that opened this one cannot reach back into it. Pop-ups this site opens keep working. |
| `X-Permitted-Cross-Domain-Policies: none` | Old Flash and PDF plug-ins may not read the site's files. |

Left out on purpose: `Cross-Origin-Resource-Policy` on files (the emails show pictures from `/brand/*`, and other sites must be able to show the social-media card), `Cross-Origin-Embedder-Policy` (it breaks pictures from other sites for no gain here), and a `report-uri` (nothing is set up to receive reports).

The API (`/api/*`) is data, never a page. Every answer of it carries `Content-Security-Policy: default-src 'none'; frame-ancestors 'none'`, `Cross-Origin-Resource-Policy: same-origin`, `Referrer-Policy: no-referrer`, `nosniff` and `Cache-Control: no-store`, wherever the code that wrote the answer did not set its own (the small email pages, such as the unsubscribe page, have a policy of their own, and it wins).

## The content security policy, directive by directive

```
default-src 'self';
script-src 'self' 'sha256-…' 'sha256-…' 'sha256-…' https://static.cloudflareinsights.com;
style-src 'self' 'unsafe-inline';
img-src 'self' data: blob: https:;
media-src 'self' blob: data:;
font-src 'self';
connect-src 'self' https://<your project>.supabase.co;
worker-src 'self'; manifest-src 'self';
frame-src 'none'; object-src 'none';
base-uri 'self'; form-action 'self'; frame-ancestors 'self'
```

- **`default-src 'self'`**: anything not named below comes from this site only.
- **`script-src`**: scripts come from this site's own files, from **three inline scripts named by their hash**, and from Cloudflare's analytics file. The inline ones are the start-up script of every page (it marks a signed-in student before the page is drawn, so nothing flashes) and the two small scripts of the offline page. A hash is the fingerprint of one exact script: a script someone injects has a different fingerprint and is refused. There is **no `'unsafe-inline'` and no `'unsafe-eval'` for scripts**.
- **`style-src 'unsafe-inline'`**: the app draws many screens with `style="…"` attributes, so inline styles stay allowed. Styles cannot run code.
- **`img-src … https:`**: pictures may come from any https address (a student's own picture link, for example) and from `data:` and `blob:` (the writing-photo preview and the small inline pictures of the home page).
- **`connect-src`**: the browser may talk to this site and to the database address the site was built with (`VITE_SUPABASE_URL`). When the build has no such address (a local build), any `*.supabase.co` project is allowed.
- **`frame-src 'none'`**: the site shows no other site in a frame. The two email previews (Admin and Mentor) use sandboxed `srcdoc` frames, which this does not affect (checked in a real browser).
- **`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`**: no plug-ins, no `<base>` tag that could re-point every link, forms only to this site.

### How a new inline script gets allowed

It does not need doing by hand. `scripts/headers.mjs` reads every built page (`*.html`, the library templates and the offline page), hashes every classic inline `<script>`, and writes the list into `dist/_headers`. A test (`tests/seo-build.test.mjs`) fails if a page has an inline script that the file does not name, or the other way round. Still, every inline script is one more thing the policy trusts, so keep them few and small: the test allows at most six.

Scripts that only hold data (`application/ld+json`, `application/json`, `text/plain`: the structured data for search engines, the library's data block and Google's inactive ad tag) are never run by the browser and need nothing.

### What the Worker does

Cloudflare applies `_headers` to the files it serves, but **not** to answers the Worker writes itself. So `worker/router.js` adds the headers to: every API answer (including errors), the redirects, the 405 and 404 answers, and the Learning Library pages. A library page is made by the Worker from the template `library.tpl`/`library-article.tpl`, so it takes its policy from that template's own headers (`pageHeadersFrom`): it runs exactly the scripts its template has, and nothing else from the template (its `noindex`, its caching) comes along. The Worker never makes up a policy: it only passes on the one the build worked out.

## Changing the policy

1. Edit `src/lib/securityHeaders.js` (`BASE_HEADERS`, `API_HEADERS`, `buildCsp`).
2. `node --test tests/headers.test.mjs tests/seo-build.test.mjs` and `npm run build`.
3. `vercel.json` carries the same basic headers for the Vercel copy of the site (a test keeps the values equal). Vercel adds its own `Strict-Transport-Security`. The Vercel copy has no policy, because a policy needs the hash of each script and only the Cloudflare build writes it; that copy is a preview and is marked noindex.
4. Open the built site (`npx vite preview`, or any static server that applies `dist/_headers`) in a browser with the console open and look for lines that start with "Refused to" or "Content Security Policy". The build tests cannot see those. What was checked this way when the policy was added is at the bottom of this page.

## If the policy blocks something

A visitor would see a feature not working while the console says "Refused to … because it violates the following Content Security Policy directive". Two build variables in Cloudflare (**Workers & Pages** → your Worker → **Settings** → **Build** → **Variables and secrets**, the same place as `VITE_SUPABASE_URL`, so they apply to the build) act as a switch:

| `CSP_MODE` | Result |
| --- | --- |
| *(not set)* or `enforce` | The policy is in force. |
| `report-only` | The browser does not block anything; it only writes what it would have blocked to the console. Use it to find out what is wrong. |
| `off` | No policy is sent. The other headers stay. |

After changing it, run a new build (**Deployments** → **Retry build**, or push any small commit), because the value is baked into the file at build time. Then tell whoever looks after the code which line the console showed, so the policy can be fixed for good and the switch put back.

## Google ads (AdSense)

While `VITE_ADSENSE_LIVE` is `true`, the build sends **only** `object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'` and leaves out the rules about scripts, pictures and connections. The reason is Google's own guidance: it supports only a policy whose scripts carry a fresh random `nonce` on every page and says it does not support allow-lists (<https://support.google.com/adsense/answer/16283098>). A host that serves ready-made files cannot add a fresh nonce to every page, and Google warns that any other policy "may result in a disruption of ad serving". Ads matter more than this one rule, so they win; the four rules that remain cannot disturb ads. With `VITE_ADSENSE_LIVE` off (today), the full policy is in force. `tests/seo-build.test.mjs` builds the site both ways.

## Things that are not a fault

- **Cloudflare's Bot Fight Mode** (if it is ever switched on with "JavaScript Detections") adds a small inline script of its own to pages. The policy refuses it, the console shows one "Refused to execute inline script" line, and the site is unaffected: the check only loses one signal. If Cloudflare ever needs that script to run, set `CSP_MODE` to `report-only`.
- **Browser extensions** add their own scripts and styles and sometimes show up as violations in the console. They are not the site's.
- **The Cloudflare analytics beacon** is allowed on purpose (`https://static.cloudflareinsights.com` for the script, and this site's own `/cdn-cgi/rum` for what it reports, which `connect-src 'self'` covers).

## What was checked, and with what result

Automated (`node --test tests/*.test.mjs`): the policy's directives, that no script rule contains an inline or eval permission, that a hash that is not a real SHA-256 cannot enter the policy, that the database address is the one the build was given, the three modes, the ads exception, that the built `_headers` file has one rule for every address and names exactly the inline scripts found in every built page and template, that the Worker's API answers (including errors) and its own answers carry the headers, that a library page takes its policy from its template without taking its `noindex`, that `vercel.json` matches, and that the app's source uses nothing the policy would block (`eval`, `new Function`, `javascript:` addresses, workers, sockets, requests to other sites, frames other than the two email previews).

In a real browser (Chromium, phone size, the built site served with its real `dist/_headers`): 12 public addresses (home, About, Play, Privacy, Cookies, Terms, Help, Contact, a study guide, the Library, the 404 page, the offline page) loaded with **no `securitypolicyviolation` event and no console error**, and each started its app. A pretend signed-in student (the backend answered by a stand-in) opened ten screens (Today, Progress, Practice, Mock tests, a lesson, Learn, Profile, League, Admin, Mentor) with none. Probes that must work did: a picture from a `blob:` address, a picture from a `data:` address, a sandboxed `srcdoc` frame, a request to this site, a sound file, an inline `style` attribute, registering the service worker. Probes that must be refused were refused: a script from a `blob:` address, an injected inline script, a frame to another site, a request to another site. A control page with the script hashes removed had its start-up script blocked, which shows the check can fail.

Not done: the live site has not been run through an outside scanner such as <https://securityheaders.com/> or <https://observatory.mozilla.org/>, and the result of those is not claimed here. Run them after deployment and look at the headers, not only at the grade.

## Known limits

- Inline styles are allowed (`style-src 'unsafe-inline'`). A style injection can change how a page looks, not run code.
- Pictures may come from any https address. That is needed for students' own picture links; a picture cannot run code either.
- No report address is set, so a blocked load is visible only in the visitor's own console.
- Only Cloudflare writes the policy. The Vercel copy of the site has the basic headers but no policy.
