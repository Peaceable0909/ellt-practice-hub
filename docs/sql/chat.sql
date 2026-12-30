-- Chat between friends in the weekly league (docs/CHAT.md). OPTIONAL: until this is run the League page has no Chat tab and everything else works as before.
--
-- Run this ONCE in Supabase, AFTER the friends step (docs/sql/friends.sql): open your project, choose "SQL Editor", paste everything below,
-- and press Run. It is safe to run again: it only adds what is missing and never deletes a row.
--
-- What it keeps (only for students who are in the league, are friends, and have both switched chat on):
--   * chat_prefs     a student who switched chat on (nobody has chat on until they choose it), or whom the ELLTPulse team turned chat off for.
--   * chat_messages  the messages between two friends: who sent it, the text (at most 300 characters) and when. Only text. The newest 100
--                    messages of each pair are kept; older ones are deleted as new ones arrive.
--   * chat_threads   for each pair of friends who have written to each other: when the newest message was sent, who sent it, and when each
--                    of them last opened the chat (that is how "new message" is known).
--   * chat_reports   "Report" from one student about another: who, why, and a copy of the last few messages so the team can see what was said.
--   These hold account numbers and the messages: no name, no address and no score.
-- Who can do what:
--   * Nobody can read or write these tables from a browser, signed in or not (row security is on and there are no rules that allow it).
--   * Only /api/chat, /api/league and /api/admin on the server can, with the service key. A student is only ever sent their own chats.
--   * Removing a friend, blocking, leaving the league, or deleting the account deletes the messages between the two students.
--   * A report keeps its copy of the messages until the team has looked at it, or until either account is deleted.
-- It deletes nothing when you run it. The one "delete" below is inside a small function that keeps the newest 100 messages of a pair, and
-- it runs only when a message is added.

-- Who has chat on. No row means off. "banned" is the team turning chat off for one student: they cannot switch it back on.
create table if not exists public.chat_prefs (
  user_id    uuid primary key references public.league_members (user_id) on delete cascade,
  enabled    boolean not null default false,
  banned     boolean not null default false,
  updated_at timestamptz not null default now()
);

-- A message between two friends. The pair is the friendship (the smaller account number is in "a", as in friend_links), so ending the
-- friendship deletes the messages with it.
create table if not exists public.chat_messages (
  id         bigint generated always as identity primary key,
  a          uuid not null,
  b          uuid not null,
  sender     uuid not null,
  body       text not null,
  created_at timestamptz not null default now(),
  foreign key (a, b) references public.friend_links (a, b) on delete cascade,
  check (sender = a or sender = b),
  check (char_length(body) between 1 and 300)
);
create index if not exists chat_messages_pair_idx on public.chat_messages (a, b, id desc);

-- One row for each pair who have written to each other. The function below keeps it up to date, so nothing else has to.
create table if not exists public.chat_threads (
  a         uuid not null,
  b         uuid not null,
  last_at   timestamptz not null,
  last_from uuid not null,
  a_seen    timestamptz,
  b_seen    timestamptz,
  primary key (a, b),
  foreign key (a, b) references public.friend_links (a, b) on delete cascade,
  check (last_from = a or last_from = b)
);
create index if not exists chat_threads_b_idx on public.chat_threads (b);

-- A report about someone's messages, with a copy of the last few so that it can be understood later. One open report from one student
-- about one person. It goes when either account is deleted.
create table if not exists public.chat_reports (
  id         bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  reporter   uuid not null references auth.users (id) on delete cascade,
  target     uuid not null references auth.users (id) on delete cascade,
  reason     text not null,
  snapshot   jsonb not null,
  status     text not null default 'open'
);
create unique index if not exists chat_reports_once_idx on public.chat_reports (reporter, target) where status = 'open';
create index if not exists chat_reports_open_idx on public.chat_reports (status, created_at desc);

-- When a message is added: note it on the pair's row (the sender has seen everything so far), and keep only the newest 100 of the pair.
create or replace function public.chat_after_message()
returns trigger
language plpgsql
as $$
begin
  insert into public.chat_threads as t (a, b, last_at, last_from, a_seen, b_seen)
  values (new.a, new.b, new.created_at, new.sender,
          case when new.sender = new.a then new.created_at end,
          case when new.sender = new.b then new.created_at end)
  on conflict (a, b) do update
     set last_at   = excluded.last_at,
         last_from = excluded.last_from,
         a_seen    = case when new.sender = new.a then new.created_at else t.a_seen end,
         b_seen    = case when new.sender = new.b then new.created_at else t.b_seen end;

  delete from public.chat_messages
   where a = new.a and b = new.b
     and id <= (select id from public.chat_messages where a = new.a and b = new.b order by id desc offset 100 limit 1);
  return null;
end;
$$;

revoke all on function public.chat_after_message() from public, anon, authenticated;

drop trigger if exists chat_messages_after on public.chat_messages;
create trigger chat_messages_after after insert on public.chat_messages for each row execute function public.chat_after_message();

-- Nobody can read or write these from a browser: only the server, with the service key, which skips these rules.
alter table public.chat_prefs    enable row level security;
alter table public.chat_messages enable row level security;
alter table public.chat_threads  enable row level security;
alter table public.chat_reports  enable row level security;
revoke all on public.chat_prefs, public.chat_messages, public.chat_threads, public.chat_reports from anon, authenticated;
