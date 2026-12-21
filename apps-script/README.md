# ELLTPulse mailer (Google Apps Script)

`Code.gs` (version 3) is the small web app that sends ELLTPulse's emails (mentor messages, daily reminders and the welcome and progress emails) from a Gmail account. It never sends the same keyed email twice within three days.

Set-up, changing the sender, limits and troubleshooting are in [`docs/EMAIL.md`](../docs/EMAIL.md). In short:

1. Create a project at script.google.com, paste in `Code.gs`.
2. Run `setup` (creates the secret and shows it in the log), then `sendMeATest` (allows sending).
3. Deploy as a **Web app**, **Execute as: Me**, **Who has access: Anyone**.
4. Put the web-app address in `APPS_SCRIPT_URL` and the secret in `APPS_SCRIPT_SECRET` in your hosting settings.

The secret lives in the script's Script Properties, never in the code. It uses only `MailApp`, so it can send email but cannot read any.
