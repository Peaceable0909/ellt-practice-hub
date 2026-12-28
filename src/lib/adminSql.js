// The one table the Admin area can use, as text. The same words are in docs/sql/admin.sql (a test keeps the two together), so the
// System screen can offer a "Copy" button instead of sending the owner to find a file.
export const ADMIN_SQL = `create table if not exists public.admin_log (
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
`
