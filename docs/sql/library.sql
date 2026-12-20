-- The Learning Library (docs/LIBRARY.md).
--
-- Run this ONCE in Supabase: open your project, choose "SQL Editor", paste everything below, and press Run.
-- It is safe to run again: it only adds what is missing and never deletes an article.
--
-- Who can do what:
--   * Anyone (even someone who is not signed in) can READ articles whose status is 'published'. Nothing else is readable.
--   * Nobody can write through the public or signed-in keys. Saving, publishing and deleting go through /api/library on the
--     server, which checks that the person is a mentor (MENTOR_EMAILS) and then uses the service key.

create table if not exists public.library_articles (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique,
  title        text not null,
  description  text not null,
  category     text not null,
  body         text not null,
  word_count   integer not null default 0,
  status       text not null default 'draft',
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),

  -- The same limits the editor enforces (src/lib/library.js), so a mistake in the code cannot store a broken article
  constraint library_slug_shape    check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) between 3 and 80),
  constraint library_title_len     check (char_length(title) between 10 and 70),
  constraint library_desc_len      check (char_length(description) between 70 and 160),
  constraint library_body_len      check (char_length(body) between 20 and 30000),
  constraint library_category_ok   check (category in ('grammar', 'vocabulary', 'reading', 'listening', 'writing', 'speaking', 'exam-tips', 'study-habits')),
  constraint library_status_ok     check (status in ('draft', 'published')),
  constraint library_published_day check (status = 'draft' or published_at is not null)
);

-- The list of published articles, newest first, is what every visitor and every search engine asks for
create index if not exists library_articles_published_idx
  on public.library_articles (published_at desc)
  where status = 'published';

-- Keep updated_at honest, whoever changes a row
create or replace function public.library_touch_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists library_articles_touch on public.library_articles;
create trigger library_articles_touch
  before update on public.library_articles
  for each row execute function public.library_touch_updated_at();

-- Row-level security: switched on, with one rule that lets everyone read published articles and nothing else.
alter table public.library_articles enable row level security;

drop policy if exists "Anyone can read published library articles" on public.library_articles;
create policy "Anyone can read published library articles"
  on public.library_articles
  for select
  to anon, authenticated
  using (status = 'published');

-- There is deliberately no insert, update or delete policy: the public and signed-in keys cannot change anything here.
-- The server uses the service key (SUPABASE_SERVICE_ROLE_KEY), which is not held back by row-level security.
revoke all on public.library_articles from anon, authenticated;
grant select on public.library_articles to anon, authenticated;
grant all on public.library_articles to service_role;
