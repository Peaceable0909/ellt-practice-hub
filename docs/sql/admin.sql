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

-- Emails written ahead of time ("Send later" on the Email screen). OPTIONAL: without this table the Email screen only offers Send now.
-- A timed job (the Cloudflare Worker, every ten minutes) sends each one out in small batches at the time chosen. It keeps the subject and
-- the message, the people who were in the group when it was written (as ids, never addresses), and how far it has got. The ids are
-- cleared as soon as the email is finished, cancelled or stopped.
create table if not exists public.admin_scheduled (
  id           uuid primary key default gen_random_uuid(),
  created_at   timestamptz not null default now(),
  created_by   text not null,
  send_at      timestamptz not null,
  status       text not null default 'pending',
  campaign     text not null,
  audience     text not null default 'custom',
  subject      text not null,
  message      text not null,
  button_label text,
  button_path  text,
  ids          jsonb not null default '[]'::jsonb,
  total        integer not null default 0,
  next         integer not null default 0,
  sent         integer not null default 0,
  skipped      integer not null default 0,
  failed       integer not null default 0,
  tries        integer not null default 0,
  last_run     timestamptz,
  note         text
);

create index if not exists admin_scheduled_open_idx on public.admin_scheduled (status, send_at);

alter table public.admin_scheduled enable row level security;
revoke all on public.admin_scheduled from anon, authenticated;

-- Counting visits (docs/VISITS.md). Whole numbers per day and nothing about any person: no address, no cookie, no name.
-- "dim" is the kind of count (all, page, from, tag, country, device, who, app) and "value" is the group inside it.
create table if not exists public.site_visits (
  day   date    not null,
  dim   text    not null,
  value text    not null,
  views integer not null default 0,
  loads integer not null default 0,
  primary key (day, dim, value)
);

alter table public.site_visits enable row level security;
revoke all on public.site_visits from anon, authenticated;

-- Adds one visit. Only the server (with the service key) may call it. A made-up link label cannot grow the table without limit:
-- once a day holds 60 different labels, new ones are counted as "other".
create or replace function public.count_visit(p_day date, p_pairs jsonb, p_load boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  pair jsonb;
  d text;
  v text;
begin
  if p_day is null or jsonb_typeof(p_pairs) <> 'array' or jsonb_array_length(p_pairs) > 12 then
    return;
  end if;
  for pair in select * from jsonb_array_elements(p_pairs) loop
    d := left(coalesce(pair ->> 0, ''), 12);
    v := left(coalesce(pair ->> 1, ''), 40);
    if d = '' or v = '' then
      continue;
    end if;
    if d = 'tag'
       and not exists (select 1 from public.site_visits where day = p_day and dim = 'tag' and value = v)
       and (select count(*) from public.site_visits where day = p_day and dim = 'tag') >= 60 then
      v := 'other';
    end if;
    insert into public.site_visits as s (day, dim, value, views, loads)
    values (p_day, d, v, 1, case when p_load then 1 else 0 end)
    on conflict (day, dim, value)
    do update set views = s.views + 1, loads = s.loads + case when p_load then 1 else 0 end;
  end loop;
end;
$$;

revoke all on function public.count_visit(date, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.count_visit(date, jsonb, boolean) to service_role;
