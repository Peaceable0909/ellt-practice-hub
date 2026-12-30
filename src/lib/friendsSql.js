// The friends tables, as text. The same words are in docs/sql/friends.sql (a test keeps the two together), so the System screen can offer a
// "Copy" button instead of sending the owner to find a file. They need the weekly league's tables first (docs/sql/league.sql).
export const FRIENDS_SQL = `-- Friends: one row for each pair. The smaller account number is always in "a", so the same pair can never be stored twice.
create table if not exists public.friend_links (
  a          uuid not null references public.league_members (user_id) on delete cascade,
  b          uuid not null references public.league_members (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friend_links_b_idx on public.friend_links (b);

-- A request that has been sent and not answered yet. Answering it (or the sender taking it back) deletes the row.
create table if not exists public.friend_requests (
  from_user  uuid not null references public.league_members (user_id) on delete cascade,
  to_user    uuid not null references public.league_members (user_id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (from_user, to_user),
  check (from_user <> to_user)
);
create index if not exists friend_requests_to_idx on public.friend_requests (to_user);

-- A student who has blocked another one. The block is the blocker's own record: it stays if the blocked student leaves the league and
-- comes back, and goes when the blocker leaves the league or either account is deleted.
create table if not exists public.friend_blocks (
  blocker    uuid not null references public.league_members (user_id) on delete cascade,
  blocked    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists friend_blocks_blocked_idx on public.friend_blocks (blocked);

-- Only students who switched "Let students send me friend requests" off have a row here (no row means on).
create table if not exists public.friend_prefs (
  user_id  uuid primary key references public.league_members (user_id) on delete cascade,
  requests boolean not null default true
);

-- Nobody can read or write these from a browser: only the server, with the service key, which skips these rules.
alter table public.friend_links    enable row level security;
alter table public.friend_requests enable row level security;
alter table public.friend_blocks   enable row level security;
alter table public.friend_prefs    enable row level security;
revoke all on public.friend_links, public.friend_requests, public.friend_blocks, public.friend_prefs from anon, authenticated;`
