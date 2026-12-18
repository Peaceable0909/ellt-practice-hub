# Payments: the one-time unlock

Unit 1 of the Learn path is free. Every unit after it opens with **one payment of $1** (the price and the currency are settings). The payment is made once, stays on the student's account and works on every device. There is no subscription.

**It is off.** A payment key on its own changes nothing: payments start only when you also add `UNLOCK_ENABLED` with the value `true` (see "Turning it on"). Until then every unit is open, as before. A key can sit in your settings for as long as you like.

## What is built, and what is not

| | |
| --- | --- |
| Stripe (cards, Apple Pay and Google Pay where Stripe offers them) | Built |
| Paystack (cards, bank and mobile-money payments, in the countries Paystack serves) | Built |
| Flutterwave (cards, bank transfer, USSD and mobile-money payments in the countries Flutterwave serves; its v3 API) | Built |
| PayPal, Lemon Squeezy, Paddle | Not built |
| Refunds from the app | Not built (refund in the provider's dashboard, then see "Refunds") |
| Coupons, other prices for other countries, a second paid course | Not built |

**Read this before you rely on it.** All three providers were written from their public documentation and tested against faithful *fakes* of them (`tests/helpers/fakePayments.mjs`). The code has never talked to a real Stripe, Paystack or Flutterwave account. That is why the checklist below starts in **test mode**, where no real money moves, and why you should walk through it yourself before you tell a student to pay.

## Before you charge anyone

Do these in order. Stop at the first thing that does not work, and do not switch to a live key until every line is ticked.

1. [ ] Use a **test** secret key first (`sk_test_...`; for Flutterwave `FLWSECK_TEST-...`). The mentor area says "Test mode: no real money is taken" while one is in use.
2. [ ] Sign in as a **student**, not as a mentor (mentors always have everything open). A second email address of yours is fine.
3. [ ] Finish Unit 1, press **Unlock**, pay with the provider's test card (Stripe: `4242 4242 4242 4242`, any future date, any three digits. Paystack: use the test card listed in its dashboard. Flutterwave: card `5531886652142950`, expiry `09/32`, CVV `564`, PIN `3310`, one-time code `12345`, which Flutterwave lists on its testing page for test mode only), and check that you land on "You are in. Everything is open!" and that Unit 2 now opens.
4. [ ] In Supabase open **Authentication, Users**, open that user and check that its *app metadata* has `unlocks.learn` with `provider`, `ref` and `amount`.
5. [ ] Try it again on a **second device** or a private window: it should still be open.
6. [ ] Close the tab on the provider's payment page *after* paying, then open the site again: the unlock page should check by itself and open the course. (With the webhook set up it opens even if the student never comes back.)
7. [ ] Set up the **webhook** (below) and use the provider's "send test event" button.
8. [ ] Make a payment that **fails** (the provider's declined-card test number) and check that the student sees a plain message and nothing opens.
9. [ ] Decide your **refund and terms** wording and tell students (see "Things that need a person's decision"). Put a way to reach you where the payment page leads.
10. [ ] Only then switch to the **live** key.

## Which provider

Fees change and differ by country. Check each provider's current pricing page for your country before you decide. Roughly:

- **Card fees are mostly a fixed part plus a percentage, and at $1 the fixed part is most of it.** Stripe's usual card price in the US is about 2.9% plus 30 cents, so a $1 payment leaves you roughly 67 cents. Merchant-of-record services such as Lemon Squeezy or Paddle charge about 5% plus 50 cents and handle sales tax for you, which at $1 leaves even less.
- **Paystack** charges a percentage with a fixed part that is waived on small local payments, so it is usually much cheaper than a card on Stripe for $1-sized amounts, if your students pay in a currency Paystack supports for your account.
- **Flutterwave** takes cards, bank transfers, USSD and mobile money in many African countries, and cards in a few other currencies such as US dollars, euros and pounds. Its fees depend on the country, the currency and the payment method, so read its pricing page for your country before you decide.
- **Where you can open an account matters most.** Stripe is not available in every country, and Paystack and Flutterwave accept businesses from a list of countries. Check "supported countries" first.

If the fees feel too heavy at $1, raise the price (for example `UNLOCK_PRICE=3`) or sell the full course for a longer period later. The app does not need changing for either.

## Turning it on

You set everything in your hosting dashboard (Vercel: Settings, Environment Variables. Cloudflare: Worker, Settings, Variables and Secrets) and then **redeploy**. **Never** paste a key in chat, in code or into a file in the project.

| Name | Where it comes from | Notes |
| --- | --- | --- |
| `STRIPE_SECRET_KEY` | Stripe: Developers, API keys, *Secret key* | Secret. `sk_test_...` or `sk_live_...` (or a restricted key `rk_...` that can create and read Checkout Sessions) |
| `STRIPE_WEBHOOK_SECRET` | Stripe: Developers, Webhooks, the endpoint's *Signing secret* | Secret. Starts with `whsec_`. See the webhook step |
| `PAYSTACK_SECRET_KEY` | Paystack: Settings, API Keys & Webhooks, *Secret Key* | Secret. `sk_test_...` or `sk_live_...` |
| `FLUTTERWAVE_SECRET_KEY` | Flutterwave: Settings, API Keys, *Secret key* | Secret. `FLWSECK_TEST-...` (test) or `FLWSECK-...` (live). **Not** the Public key (`FLWPUBK...`) and **not** the Encryption key (`FLWSECK_TEST` followed by letters and numbers with no dash): those are refused |
| `FLUTTERWAVE_SECRET_HASH` | You make it up, and type it in Flutterwave: Settings, Webhooks, *Secret hash* | Secret. A long random word (twenty or more letters and numbers). See the webhook step |
| `PAYMENT_PROVIDER` | You | Only if you set more than one key: `stripe`, `paystack` or `flutterwave`. Otherwise the one with a key is used (Stripe first, then Paystack, then Flutterwave) |
| `UNLOCK_PRICE` | You | A number, default `1`. Whole units of the currency (`1`, `2.5`, `500`). At most 10000 |
| `UNLOCK_CURRENCY` | You | Three letters, default `USD`. It must be a currency your provider account can take |
| `UNLOCK_ENABLED` | You | **The switch.** Set it to `true` to switch payments on. Without it payments stay off, even when a key is saved. Set it to `false` (or remove it) to switch them off again without removing the key |
| `SUPABASE_SERVICE_ROLE_KEY` | Supabase: Project Settings, API | **Required.** This is how a payment is written onto the student's account. Without it payments stay off |
| `SITE_URL` | You | Your site's address. The provider sends the student back to it |

Payments are on only when `UNLOCK_ENABLED` is `true` **and** a provider key **and** `SUPABASE_SERVICE_ROLE_KEY` are both set. Add `UNLOCK_ENABLED` last, once the rest is saved. The **Today** tab of the mentor area has an optional line, "Charge for the full course", that says whether they are on, the price, whether it is test mode, and lists anything that looks wrong (a key that does not look like a key, a price that is not a number).

### Stripe, step by step

1. Create a Stripe account and stay in **test mode**.
2. Developers, API keys: copy the **Secret key** into `STRIPE_SECRET_KEY`.
3. Developers, Webhooks, *Add endpoint*: the address is `https://YOUR-SITE/api/unlock-webhook`; send the events `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Copy the endpoint's **Signing secret** into `STRIPE_WEBHOOK_SECRET`.
4. Add `UNLOCK_ENABLED` with the value `true`, then redeploy.

### Paystack, step by step

1. Create a Paystack account and stay on the **test** keys.
2. Settings, API Keys & Webhooks: copy the **Secret Key** into `PAYSTACK_SECRET_KEY`, and set the **Webhook URL** to `https://YOUR-SITE/api/unlock-webhook`. Paystack signs with your secret key, so there is nothing else to copy.
3. Set `UNLOCK_CURRENCY` to a currency your Paystack account takes (for example `NGN`) and `UNLOCK_PRICE` in that currency.
4. Add `UNLOCK_ENABLED` with the value `true`, then redeploy.

### Flutterwave, step by step

This uses Flutterwave's **v3** API with the *Secret key* from Settings, API Keys. If your dashboard only shows a "Client ID" and a "Client secret" (the newer v4 API) and no *Secret key*, stop here: that is not built yet.

1. Open your Flutterwave dashboard and stay in **Test mode** (the Test/Live switch is in the side menu; the keys shown change with it, and test keys have `TEST` in them). Live payments only work after Flutterwave has finished checking your business (KYC).
2. **Settings, API Keys**: copy the **Secret key** into `FLUTTERWAVE_SECRET_KEY`. Do not copy the Public key or the Encryption key.
3. **Settings, Webhooks** (optional but worth it): set the **Webhook URL** to `https://YOUR-SITE/api/unlock-webhook`. Invent a **Secret hash**: a long random word of twenty or more letters and numbers. Type it here *and* put the very same word in `FLUTTERWAVE_SECRET_HASH`. Tick the boxes, switch **webhook retries** on, and save. Flutterwave does not sign its notices; it repeats this word in every one, and our server also asks Flutterwave about each payment before it believes it. The test and the live dashboard have their own webhook settings, so do this again when you go live.
4. Set `UNLOCK_CURRENCY` to a currency your Flutterwave account takes (for example `NGN`) and `UNLOCK_PRICE` in that currency. Flutterwave counts in whole units: `500` is five hundred naira.
5. Add `UNLOCK_ENABLED` with the value `true`, then redeploy.

Three things to know. First, Flutterwave may have no record of a payment until the student first tries to pay on its page, so until then the app says "We cannot see a finished payment yet", which is correct. Second, the reference of every payment starts with `ellf_` (you can find it under *Transactions* in the Flutterwave dashboard) and contains the student's private account number, which is how the payment is matched to the right account. Third, Flutterwave payments are compared with the price **as it is now**, not as it was when the student pressed **Unlock** (the notes on a payment could have been written by anyone who has your Flutterwave public key, so they are not believed). Change the price when nobody is in the middle of paying; a student who paid at the old price just before a rise can be opened with **Give full access**.

The webhook is optional but worth it. Without it a student who pays and then closes the tab before the site loads again is unlocked the next time they open the unlock page *on the same device*. With it they are unlocked straight away.

## How a payment works

1. The student presses **Unlock** on `/learn/unlock`. The browser asks `/api/unlock` (signed in) for a checkout; the server asks the provider to create one for **this student** and **this price**, and returns the provider's page.
2. The student pays **on the provider's page**. We never see or keep card details.
3. The provider sends the student back to `/learn/unlock?...`. The page does not believe anything in the address: it asks our server, and the server asks the **provider** whether *that* payment was paid in full, for *that student*, for the amount *we asked for* when we created it.
4. Only then does the server write `app_metadata.unlocks.learn = { at, provider, ref, amount, currency }` on the student's account (with the service key; a student cannot write `app_metadata`, so a student cannot unlock themselves). The same check runs for the webhook, which is the same record written by a second route, so a double delivery changes nothing.
5. The student's sign-in is refreshed, the page says "You are in", and every screen opens.

What the server refuses, and says so in plain words: a payment for someone else's account, a payment that is not paid yet (it says "still on its way" and checks again later), a payment of the wrong amount or currency, a webhook with a wrong signature. A student can ask for a new checkout at most 10 times an hour and check a payment at most 40 times an hour.

### Who needs no payment

- **Mentors** (the confirmed addresses in `MENTOR_EMAILS`) always have everything open. To try the payment yourself, sign in as a different, non-mentor student.
- **A gift.** On a student's page in the mentor area, **Give full access** opens everything for that student, and **Take the gift back** closes it again. A student who paid is never changed from there.
- **Work already finished** stays open: a student who finished a lesson in a later unit before payments were switched on can replay it, and their reviews and weak-spot practice keep working. Only lessons and unit challenges they have **not** finished are behind the payment.

### If something goes wrong

| What you see | What it means |
| --- | --- |
| The unlock page says "We cannot see a finished payment yet" | The provider says it was not paid. If the student was charged, wait a minute and press **Check again**; the provider's dashboard shows what it knows. Check too that the dashboard is in the same mode (test or live) as the key you set |
| "Your payment went through, but we could not record it yet" | The provider took the money but our database write failed. Pressing **Check again** or opening the unlock page again repeats the write safely. Or open the course for them with **Give full access** and sort it out later |
| The student paid and nothing opened | Ask them to open `/learn/unlock` once on the device they paid on. If it still does not open, check the provider's dashboard for the payment, then use **Give full access** |
| Everyone suddenly has everything open | The server could not be asked, or payments were switched off. This is on purpose: a payment problem must never lock students out of learning |

## Refunds

Refund in the provider's dashboard. **That does not close the course by itself**, because the app does not listen for refunds. To close it, remove the record from the student's account in Supabase: open the **SQL editor** and run (with the student's id from Authentication, Users):

```sql
update auth.users
set raw_app_meta_data = raw_app_meta_data - 'unlocks'
where id = 'THE-STUDENT-ID';
```

## Turning it off

Set `UNLOCK_ENABLED` to `false` (or remove it, or remove the provider key) and redeploy. Every unit is open for everyone again. Students who paid keep their record, and it counts again if you switch payments back on.

## This is a soft gate

The text of the later lessons is part of the app's files, so a student who knows how to read a browser's network tab can read it without paying. And because a payment problem must never lock anyone out, the app **fails open**: a student who blocks the request to `/api/unlock` in their browser gets the units too. The paywall keeps honest students honest and pays for the work; it is not copy protection. If that ever matters, the way to make it hard is to stop shipping the unit files with the app and have a server route hand a unit's text out only to a signed-in student whose account carries the unlock (`loadUnit` in `src/data/learn/index.js` is the one place that would change). That is not built.

## Things that need a person's decision

This is a plain description of what to look into. It is **not legal or tax advice**.

- **Refund and terms wording.** Many countries give buyers of digital goods certain rights (a cooling-off period, a clear description of what is sold, a way to reach you). Decide your refund policy, write it down, and link it from where students pay.
- **Taxes.** Selling to people in other countries can mean sales tax or VAT. Merchant-of-record services handle that for you for a larger fee; with Stripe, Paystack or Flutterwave it is your responsibility (Stripe Tax can help). Keep the records your country requires.
- **Who can pay.** The app says it is for people aged 13 and over. A younger person paying with a parent's card is a different question; decide what you accept.
- **Provider account checks.** Every provider asks for identity and bank details before they pay you out, and may hold payouts at first.
- **The privacy page** says what is kept about a payment and who receives what (`src/components/game/Privacy.jsx`). If you add a provider or change what is sent to one, change the page in the same pull request. `tests/privacy.test.mjs` fails when the code and the page disagree.
- **What $1 buys.** The lessons are original and have **not** been checked by a teacher yet (see `docs/LEARN.md`). Have someone who teaches English read them before you ask anyone to pay.

## Where things are in the code

| What | File |
| --- | --- |
| Who may open what (free unit, the gate, the shape of the record, the price label) | `src/lib/learn/access.js` |
| The route guards (`paywall` and `checking` reasons) | `src/lib/learn/plan.js` |
| The settings (`STRIPE_SECRET_KEY`, price, provider) and what is wrong with them | `src/lib/payments/config.js` |
| Stripe, Paystack and Flutterwave: create a checkout, check a payment, check a webhook | `src/lib/payments/stripe.js`, `src/lib/payments/paystack.js`, `src/lib/payments/flutterwave.js`, `src/lib/payments/crypto.js` |
| Writing and removing the record on the student's account | `src/lib/payments/grant.js` |
| The server: status, checkout, confirm | `api/unlock.js` |
| The provider notifications | `api/unlock-webhook.js` |
| Mentor: gift, take back, the setup line | `api/mentor.js` (`unlock` action, `payments` summary), `src/components/Mentor/StudentView.jsx`, `Students.jsx`, `Setup.jsx` |
| The browser side: asking the server, failing open, the payment waiting on this device | `src/lib/unlockApi.js` |
| Screens: the unlock page, the offer on the path, on Today, in a lesson address and on a result | `src/components/learn/Unlock.jsx`, `Learn.jsx`, `Path.jsx`, `Runner.jsx`, `Result.jsx`, `LearnCard.jsx` |
| Tests | `tests/learn-access.test.mjs`, `tests/unlock-api.test.mjs`, `tests/mentorApi.test.mjs`, `tests/privacy.test.mjs`, with the fake providers in `tests/helpers/fakePayments.mjs` |
