# Security policy

ELLTPulse is a free English practice site at https://elltpulse.com. Students trust it with their accounts and their practice records, so a security report is welcome and is taken seriously.

## How to report a problem

Please report it **privately**. Do not put the details in a public issue, a post or a message to other students.

1. **Best way:** use GitHub's private report. On this repository open the **Security** tab and choose **Report a vulnerability**. Only the owner can read it.
2. **If that button is not there:** open a public issue that says only "I have a security report" and nothing else (no details, no links to the problem). We will answer with a private way to send the details.

It helps if you say where you found it (an address or a screen), the steps to see it again, and what you think someone could do with it. A short message is fine.

## What to expect

ELLTPulse is a small project run by one person, so there is no guaranteed timetable. We read every report, usually reply within a week, fix confirmed problems as soon as we can, and tell you when it is fixed. We cannot pay rewards. If you would like to be thanked by name in the notes for the fix, say so.

## Please

- Use only accounts you made yourself. Never read, change or delete another person's data. Stop as soon as you have shown that the problem is real.
- Do not overload the site or send floods of requests, and do not try to trick or pressure people (students, mentors, or the companies that host this site).
- Give us a reasonable time to fix a problem before you tell anyone else about it.

If you follow these rules, we will treat your report as help.

## What is covered

- The website at https://elltpulse.com and the code in this repository: the pages, the `/api/*` endpoints, the Cloudflare Worker (`worker/`) and the database scripts in `docs/sql/`.

Not covered: other websites we link to, and the services this site runs on (Cloudflare, Supabase, Vercel, Google). Report a problem in those to the company that runs them. Reports that only say a best-practice setting is missing, with no way to use it against the site, and output from a scanner with no working example, are not useful to us.

## What is already in place

Security headers and a content security policy on every page; every API request body read only up to a limit; the API refusing requests made by other websites; row level security on the database with a read-only check script (`docs/sql/security-check.sql`); passwords handled by Supabase, never by this site's code; and no keys or passwords in the repository (the server's keys are Secrets in Cloudflare). The details, and what was and was not tested, are in [docs/SECURITY.md](docs/SECURITY.md).
