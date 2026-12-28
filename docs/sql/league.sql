-- The weekly league (docs/LEAGUE.md). OPTIONAL: until this is run the League page says it is not open yet and everything else works as before.
--
-- Run this ONCE in Supabase: open your project, choose "SQL Editor", paste everything below, and press Run.
-- It is safe to run again: it only adds what is missing and never deletes a row.
--
-- What it keeps (only for students who choose to join the league):
--   * league_members  the nickname they chose, their buddy picture (a few ids from a fixed list), their league and board, and the XP
--                     they have earned this week. No name, no address, no scores and no answers.
--   * league_reports  "Report this name" from one student about another: who, which nickname, and why.
--   * league_state    which week the league is in (one row).
-- Who can do what:
--   * Nobody can read or write these tables from a browser, signed in or not (row security is on and there are no rules that allow it).
--   * Only /api/league and /api/admin on the server can, with the service key.
--   * Deleting an account, or leaving the league, deletes the student's rows.

create table if not exists public.league_state (
  id        int primary key check (id = 1),
  week      text not null,
  open      int  not null default 1,
  closed_at timestamptz
);

-- The week the league is in, so the first request after a Monday knows to close the old week. Starts at this week.
insert into public.league_state (id, week)
values (1, to_char(date_trunc('week', now() at time zone 'utc'), 'YYYY-MM-DD'))
on conflict (id) do nothing;

create table if not exists public.league_members (
  user_id         uuid primary key references auth.users (id) on delete cascade,
  pid             text not null unique,
  nickname        text not null,
  nick_key        text not null unique,
  avatar          jsonb,
  tier            int  not null default 1,
  grp             int,
  week            text not null,
  week_xp         int  not null default 0,
  xp_at           timestamptz not null default now(),
  synced_at       timestamptz,
  idle            int  not null default 0,
  last_week       jsonb,
  hidden          boolean not null default false,
  name_changed_at timestamptz,
  joined_at       timestamptz not null default now()
);

create index if not exists league_members_board_idx on public.league_members (tier, grp);

create table if not exists public.league_reports (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter   uuid not null references auth.users (id) on delete cascade,
  target     uuid not null references auth.users (id) on delete cascade,
  nickname   text,
  reason     text not null,
  status     text not null default 'open'
);

-- One open report from one student about one person
create unique index if not exists league_reports_once_idx on public.league_reports (reporter, target) where status = 'open';
create index if not exists league_reports_open_idx on public.league_reports (status, created_at desc);

-- Nobody can read or write these from a browser: only the server, with the service key, which skips these rules.
alter table public.league_state   enable row level security;
alter table public.league_members enable row level security;
alter table public.league_reports enable row level security;
revoke all on public.league_state, public.league_members, public.league_reports from anon, authenticated;

-- Closes a week in one step: moves everyone to their new league and board, and starts the new week at zero.
-- It only does anything for the first call of a new week, so two requests at the same moment cannot move people twice.
create or replace function public.league_apply_week(p_week text, p_open int, p_moves jsonb)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare changed int;
begin
  update public.league_state
     set week = p_week, open = greatest(1, p_open), closed_at = now()
   where id = 1 and week is distinct from p_week;
  get diagnostics changed = row_count;
  if changed = 0 then return false; end if;

  update public.league_members m
     set tier = x.tier, grp = x.grp, idle = x.idle, last_week = x.last_week,
         week = p_week, week_xp = 0, xp_at = now()
    from jsonb_to_recordset(p_moves) as x (user_id uuid, tier int, grp int, idle int, last_week jsonb)
   where m.user_id = x.user_id;

  -- anyone who joined while the week was closing, or who was taken off the boards, starts the new week with nothing
  update public.league_members set week = p_week, week_xp = 0, xp_at = now() where week is distinct from p_week;
  return true;
end;
$$;

revoke all on function public.league_apply_week(text, int, jsonb) from public, anon, authenticated;
grant execute on function public.league_apply_week(text, int, jsonb) to service_role;
