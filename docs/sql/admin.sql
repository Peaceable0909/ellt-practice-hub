-- The Admin history (docs/ADMIN.md). OPTIONAL: the Admin area works without it, but it cannot keep private notes or a record of what
-- was done (emails sent, accounts blocked or removed) until this table exists.
--
-- Run this ONCE in Supabase: open your project, choose "SQL Editor", paste everything below, and press Run.
-- It is safe to run again: it only adds what is missing and never deletes a row.
--
-- Who can do what:
--   * Nobody can read or write this table from a browser, signed in or not (row security is on and there are no rules that allow it).
--   * Only /api/admin on the server can, with the service key, and only for someone listed in ADMIN_EMAILS.
--   * It stores the admin's address, what they did, and who it was done to (as an id). Deleting an account also clears every line
--     about it here; only its id and the day it joined are kept, never its address.

create table if not exists public.admin_log (
  id     bigint generated always as identity primary key,
  at     timestamptz not null default now(),
  admin  text not null,
  kind   text not null,
  target text,
  detail jsonb not null default '{}'::jsonb
);

create index if not exists admin_log_at_idx     on public.admin_log (at desc);
create index if not exists admin_log_target_idx on public.admin_log (target);

-- Nobody can read or write it from a browser: only the server, with the service key, which skips these rules.
alter table public.admin_log enable row level security;
revoke all on public.admin_log from anon, authenticated;
