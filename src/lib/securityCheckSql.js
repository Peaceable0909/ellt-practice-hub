// The database security check, as text. The same words are in docs/sql/security-check.sql (a test keeps the two together), so the
// System screen can offer a "Copy" button instead of sending the owner to find a file. It only reads: whatever it tries in order to
// test the locks is undone at once (the notes at the top of the text say so, and a test holds it to that).
export const SECURITY_CHECK_SQL = `-- ELLTPulse: database security check. READ-ONLY. Safe to run as many times as you like.
--
-- How to use it (about one minute):
--   1. Supabase dashboard -> your project -> SQL Editor -> New query.
--   2. Paste this whole file and press Run.
--   3. Look at the table that appears. Rows marked PROBLEM are the ones to fix first, then WARNING.
--      The "Summary" row at the top says how many of each there are.
--
-- What it does NOT do: it does not create, change or delete anything that stays. It makes one helper that lives only
-- for this visit (pg_temp) and disappears when the visit ends. The few "try to change someone else's row" tests run
-- inside their own step and are undone at once: nothing is saved. (The one thing a database never takes back is a used-up counter
-- number: a table that numbers its own rows may skip one number after this runs. That does no harm.)
--
-- What it checks, in plain words:
--   Tables      is the lock (row level security) on, and who may touch each table from a browser?
--   Policies    the rules that say which rows a person may see or change
--   Functions   server tricks a browser could call by name
--   Views       shortcuts that can bypass the lock
--   Storage     file buckets and who may upload or read
--   Realtime    live feeds of table changes
--   Roles       the two browser roles must not be allowed to skip the lock
--   Test        really act as two different students (and as a signed-out visitor) and see what each can reach
--
-- The website reads these three tables straight from the browser, always as the signed-in student:
--   profiles, student_schedules, ellt_test_results     (each student must reach their own rows only)
-- and anyone may read published articles in library_articles.
-- Every other table is used only by the website's server with the secret service key, so the browser roles
-- (anon = signed out, authenticated = signed in) should have no access to it at all.

create or replace function pg_temp.ellt_security_check()
returns table (area text, item text, result text, detail text)
language plpgsql
as $check$
declare
  browser_tables constant text[] := array['profiles', 'student_schedules', 'ellt_test_results'];
  public_read    constant text[] := array['library_articles'];
  t record;
  p record;
  f record;
  v record;
  b record;
  q record;
  grants_anon text;
  grants_auth text;
  is_browser boolean;
  is_public_read boolean;
  role_names text;
  has_policies boolean;
  n bigint;
  owner_col text;
  ids uuid[];
  a_id uuid;
  b_id uuid;
  got uuid;
  tb text;
begin
  ------------------------------------------------------------------------------------------------------------------
  -- Tables: the lock, and who may touch each table
  ------------------------------------------------------------------------------------------------------------------
  for t in
    select c.oid, c.relname, c.relrowsecurity as rls,
           has_table_privilege('anon', c.oid, 'select') as anon_select,
           has_table_privilege('anon', c.oid, 'insert') as anon_insert,
           has_table_privilege('anon', c.oid, 'update') as anon_update,
           has_table_privilege('anon', c.oid, 'delete') as anon_delete,
           has_table_privilege('authenticated', c.oid, 'select') as auth_select,
           has_table_privilege('authenticated', c.oid, 'insert') as auth_insert,
           has_table_privilege('authenticated', c.oid, 'update') as auth_update,
           has_table_privilege('authenticated', c.oid, 'delete') as auth_delete,
           exists (select 1 from pg_policy pol where pol.polrelid = c.oid) as any_policy
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p')
    order by c.relname
  loop
    is_browser := t.relname = any (browser_tables);
    is_public_read := t.relname = any (public_read);
    grants_anon := concat_ws(', ', case when t.anon_select then 'read' end, case when t.anon_insert then 'add' end,
                             case when t.anon_update then 'change' end, case when t.anon_delete then 'delete' end);
    grants_auth := concat_ws(', ', case when t.auth_select then 'read' end, case when t.auth_insert then 'add' end,
                             case when t.auth_update then 'change' end, case when t.auth_delete then 'delete' end);

    area := 'Tables'; item := t.relname;
    if not t.rls then
      if grants_anon <> '' or grants_auth <> '' then
        result := 'PROBLEM';
        detail := 'The lock (row level security) is OFF and the browser roles have access (signed out: ' || coalesce(nullif(grants_anon, ''), 'none')
                  || '; signed in: ' || coalesce(nullif(grants_auth, ''), 'none') || '). Anyone with the public key in the website could use this table. Fix: alter table public.'
                  || t.relname || ' enable row level security; and add the policies it needs.';
      else
        result := 'WARNING';
        detail := 'The lock (row level security) is OFF. The browser roles have no access right now, so it is closed, but turn the lock on as a second safety: alter table public.'
                  || t.relname || ' enable row level security;';
      end if;
      return next;
    elsif is_browser then
      if grants_anon <> '' then
        -- Supabase gives every new table to the signed-out role by default, so this is common. It is only a problem if a policy lets them in (see Policies).
        result := 'WARNING';
        detail := 'Lock is on. Signed-out visitors hold the rights to ' || grants_anon || ' but the lock refuses them unless a policy lets them in (check the Policies and Test rows for this table). The site never uses this table while signed out, so take the second lock away: revoke all on public.'
                  || t.relname || ' from anon;';
      else
        result := 'OK';
        detail := 'Lock is on; signed-out visitors have no access. Signed in students can: ' || coalesce(nullif(grants_auth, ''), 'nothing') || ' (each within their own rows, see Policies).';
      end if;
      return next;
    elsif is_public_read then
      if t.anon_insert or t.anon_update or t.anon_delete or t.auth_insert or t.auth_update or t.auth_delete then
        result := 'PROBLEM';
        detail := 'Browsers are allowed to write to the library. Only the server (service key) may. Fix: revoke insert, update, delete on public.' || t.relname || ' from anon, authenticated;';
      else
        result := 'OK';
        detail := 'Lock is on; browsers can only read (published articles only, see Policies); writing is for the server only.';
      end if;
      return next;
    else
      -- every other table belongs to the server only
      if grants_anon <> '' or grants_auth <> '' then
        if t.any_policy then
          result := 'WARNING';
          detail := 'Only the server should use this table, but the browser roles hold rights (signed out: ' || coalesce(nullif(grants_anon, ''), 'none') || '; signed in: '
                    || coalesce(nullif(grants_auth, ''), 'none') || ') and it has policies, so read those rows carefully. Fix: revoke all on public.' || t.relname || ' from anon, authenticated;';
        else
          result := 'WARNING';
          detail := 'Lock is on and there are no policies, so rows are blocked, but the browser roles still hold rights (signed out: ' || coalesce(nullif(grants_anon, ''), 'none')
                    || '; signed in: ' || coalesce(nullif(grants_auth, ''), 'none') || '). Take the second lock away: revoke all on public.' || t.relname || ' from anon, authenticated;';
        end if;
      else
        result := 'OK';
        detail := 'Lock is on and the browser roles have no rights: only the server (service key) can use this table.';
      end if;
      return next;
    end if;
  end loop;

  ------------------------------------------------------------------------------------------------------------------
  -- Policies: which rows a person may see or change
  ------------------------------------------------------------------------------------------------------------------
  for p in
    select pol.polname, c.relname, pol.polcmd, pol.polpermissive,
           (pol.polroles = array[0::oid]) as for_everyone,
           coalesce((select string_agg(r.rolname, ', ' order by r.rolname) from pg_roles r where r.oid = any (pol.polroles)), 'everyone') as role_names,
           pg_get_expr(pol.polqual, pol.polrelid) as using_expr,
           pg_get_expr(pol.polwithcheck, pol.polrelid) as check_expr
    from pg_policy pol
    join pg_class c on c.oid = pol.polrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
    order by c.relname, pol.polname
  loop
    area := 'Policies'; item := p.relname || ': ' || p.polname;
    role_names := case when p.for_everyone then 'everyone' else p.role_names end;
    is_browser := p.relname = any (browser_tables);
    detail := 'Applies to ' || case p.polcmd when 'r' then 'reading' when 'a' then 'adding' when 'w' then 'changing' when 'd' then 'deleting' else 'everything' end
              || ' by ' || role_names || '. Rule: ' || coalesce('rows where ' || p.using_expr, '') || coalesce(case when p.check_expr is not null then ' (new values must satisfy: ' || p.check_expr || ')' end, '');
    if (p.for_everyone or p.role_names like '%anon%')
       and p.polcmd in ('a', 'w', 'd', '*')
       and (coalesce(p.using_expr, 'true') = 'true' or coalesce(p.check_expr, 'true') = 'true') then
      result := 'PROBLEM';
      detail := 'Lets signed-out visitors change rows of this table with no condition. ' || detail;
    elsif p.polpermissive and p.polcmd in ('r', '*') and coalesce(p.using_expr, 'true') = 'true'
          and (p.for_everyone or p.role_names like '%anon%' or p.role_names like '%authenticated%') then
      if p.relname = any (public_read) then
        result := 'WARNING';
        detail := 'Lets everyone read EVERY row, drafts included. Articles should be readable only when published (status = ''published''). ' || detail;
      elsif is_browser then
        result := 'PROBLEM';
        detail := 'Lets ' || case when p.for_everyone or p.role_names like '%anon%' then 'anyone, even signed out,' else 'every signed-in student' end
                  || ' read EVERY student''s rows in this table. It should be limited to the student''s own rows (user_id = auth.uid()). ' || detail;
      else
        result := 'PROBLEM';
        detail := 'Lets browsers read every row of a table that only the server should use. ' || detail;
      end if;
    elsif p.polpermissive and p.polcmd in ('a', 'w', 'd', '*') and coalesce(p.using_expr, 'true') = 'true' and coalesce(p.check_expr, 'true') = 'true'
          and p.role_names like '%authenticated%' then
      result := 'PROBLEM';
      detail := 'Lets every signed-in student add, change or delete ANY row. ' || detail;
    elsif is_browser and p.polcmd <> 'r' and coalesce(p.using_expr, '') || coalesce(p.check_expr, '') not like '%auth.uid()%' then
      result := 'WARNING';
      detail := 'This rule for changing rows does not mention auth.uid(), so it may not be tied to the signed-in student. ' || detail;
    elsif is_browser and p.polcmd = 'r' and coalesce(p.using_expr, '') not like '%auth.uid()%' then
      result := 'WARNING';
      detail := 'This rule for reading rows does not mention auth.uid(), so it may not be tied to the signed-in student. ' || detail;
    else
      result := 'OK';
    end if;
    return next;
  end loop;

  ------------------------------------------------------------------------------------------------------------------
  -- Functions a browser could call by name (/rest/v1/rpc/<name>)
  ------------------------------------------------------------------------------------------------------------------
  for f in
    select pr.oid, pr.proname, pr.prosecdef, pr.proconfig,
           pg_get_function_identity_arguments(pr.oid) as args,
           (pr.prorettype = 'pg_catalog.trigger'::regtype) as is_trigger,
           has_function_privilege('anon', pr.oid, 'execute') as anon_run,
           has_function_privilege('authenticated', pr.oid, 'execute') as auth_run
    from pg_proc pr join pg_namespace n on n.oid = pr.pronamespace
    where n.nspname = 'public' and pr.prokind in ('f', 'p')
      and not exists (select 1 from pg_depend d where d.objid = pr.oid and d.deptype = 'e')
    order by pr.proname
  loop
    area := 'Functions'; item := f.proname || '(' || f.args || ')';
    if f.is_trigger then
      result := 'OK'; detail := 'A trigger function: the database runs it, it cannot be called from a browser.';
    elsif f.prosecdef and (f.anon_run or f.auth_run) then
      result := 'PROBLEM';
      detail := 'Runs with its owner''s full power and ' || case when f.anon_run then 'a signed-out visitor' else 'any signed-in student' end
                || ' may call it. Fix: revoke execute on function public.' || f.proname || '(' || f.args || ') from public, anon, authenticated;';
    elsif f.prosecdef then
      result := case when f.proconfig is null or not exists (select 1 from unnest(f.proconfig) c where c like 'search_path=%') then 'WARNING' else 'OK' end;
      detail := case when result = 'OK' then 'Runs with its owner''s power, but only the server may call it and its search_path is fixed.'
                     else 'Only the server may call it (good), but its search_path is not fixed. Add: alter function public.' || f.proname || '(' || f.args || ') set search_path = public;' end;
    elsif f.anon_run then
      result := 'WARNING';
      detail := 'A signed-out visitor may call this function by name. If the site does not need that: revoke execute on function public.' || f.proname || '(' || f.args || ') from public, anon;';
    elsif f.auth_run then
      result := 'OK'; detail := 'Signed-in students may call it (runs with the caller''s own rights, so the lock still applies).';
    else
      result := 'OK'; detail := 'Only the server may call it.';
    end if;
    return next;
  end loop;

  ------------------------------------------------------------------------------------------------------------------
  -- Views: a view reads with its owner's power unless it says security_invoker
  ------------------------------------------------------------------------------------------------------------------
  for v in
    select c.oid, c.relname, c.relkind,
           coalesce(c.reloptions::text ~ 'security_invoker=(true|on)', false) as invoker,
           has_table_privilege('anon', c.oid, 'select') as anon_select,
           has_table_privilege('authenticated', c.oid, 'select') as auth_select
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('v', 'm')
    order by c.relname
  loop
    area := 'Views'; item := v.relname;
    if (v.anon_select or v.auth_select) and (v.relkind = 'm' or not v.invoker) then
      result := 'PROBLEM';
      detail := case when v.relkind = 'm' then 'A materialized view has no lock at all' else 'This view reads with its owner''s power, so it skips the lock of the tables under it' end
                || ' and browsers may read it. Fix: revoke all on public.' || v.relname || ' from anon, authenticated;'
                || case when v.relkind = 'v' then ' (or: alter view public.' || v.relname || ' set (security_invoker = true);)' else '' end;
    else
      result := 'OK'; detail := 'Browsers cannot read it, or it respects the lock of the tables under it.';
    end if;
    return next;
  end loop;

  ------------------------------------------------------------------------------------------------------------------
  -- Storage (file buckets), only if the project has it
  ------------------------------------------------------------------------------------------------------------------
  area := 'Storage';
  if to_regclass('storage.buckets') is null then
    item := 'Buckets'; result := 'OK'; detail := 'This project has no storage schema.'; return next;
  else
    n := 0;
    for b in execute 'select to_jsonb(x) as j from storage.buckets x order by 1' loop
      n := n + 1;
      item := 'Bucket ' || coalesce(b.j ->> 'name', b.j ->> 'id');
      if (b.j ->> 'public')::boolean then
        result := 'WARNING';
        detail := 'PUBLIC bucket: anyone who knows a file''s address can read it. Fine for pictures meant for everyone, wrong for anything private. The ELLTPulse website does not use storage at all.';
      else
        result := 'OK'; detail := 'Private bucket.';
      end if;
      if b.j ->> 'file_size_limit' is null or b.j -> 'allowed_mime_types' is null or b.j ->> 'allowed_mime_types' is null then
        detail := detail || ' No file size limit or no file type list is set on it (set both in Storage -> bucket settings).';
        if result = 'OK' then result := 'WARNING'; end if;
      end if;
      return next;
    end loop;
    if n = 0 then
      item := 'Buckets'; result := 'OK'; detail := 'There are no file buckets. The website does not store uploaded files, which is what it expects.'; return next;
    end if;
    if to_regclass('storage.objects') is not null then
      for q in
        select pol.polname, pol.polcmd, (pol.polroles = array[0::oid]) as for_everyone,
               coalesce((select string_agg(r.rolname, ', ') from pg_roles r where r.oid = any (pol.polroles)), 'everyone') as role_names,
               pg_get_expr(pol.polqual, pol.polrelid) as using_expr, pg_get_expr(pol.polwithcheck, pol.polrelid) as check_expr
        from pg_policy pol where pol.polrelid = 'storage.objects'::regclass order by pol.polname
      loop
        item := 'File policy: ' || q.polname;
        detail := 'Applies to ' || case q.polcmd when 'r' then 'reading' when 'a' then 'uploading' when 'w' then 'replacing' when 'd' then 'deleting' else 'everything' end
                  || ' by ' || case when q.for_everyone then 'everyone' else q.role_names end || '. Rule: ' || coalesce(q.using_expr, '') || coalesce(' / ' || q.check_expr, '');
        if q.polcmd in ('a', 'w', 'd', '*') and (q.for_everyone or q.role_names like '%anon%') then
          result := 'PROBLEM'; detail := 'Signed-out visitors may change files. ' || detail;
        elsif q.polcmd in ('a', 'w', 'd', '*') and coalesce(q.using_expr, '') || coalesce(q.check_expr, '') not like '%auth.uid()%' then
          result := 'WARNING'; detail := 'Signed-in students may change files and the rule is not tied to their own folder (auth.uid()). ' || detail;
        else
          result := 'OK';
        end if;
        return next;
      end loop;
    end if;
  end if;

  ------------------------------------------------------------------------------------------------------------------
  -- Realtime: tables whose changes are streamed live to browsers
  ------------------------------------------------------------------------------------------------------------------
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    n := 0;
    for q in select schemaname, tablename from pg_publication_tables where pubname = 'supabase_realtime' order by 1, 2 loop
      n := n + 1;
      area := 'Realtime'; item := q.schemaname || '.' || q.tablename; result := 'WARNING';
      detail := 'Changes to this table are streamed live to browsers (the lock still applies). The website does not use live feeds, so remove it unless you added it on purpose: alter publication supabase_realtime drop table '
                || q.schemaname || '.' || q.tablename || ';';
      return next;
    end loop;
    if n = 0 then area := 'Realtime'; item := 'Live feeds'; result := 'OK'; detail := 'No table is streamed live.'; return next; end if;
  end if;

  ------------------------------------------------------------------------------------------------------------------
  -- Roles: the two browser roles must not skip the lock
  ------------------------------------------------------------------------------------------------------------------
  for q in select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('anon', 'authenticated') order by rolname loop
    area := 'Roles'; item := q.rolname;
    if q.rolsuper or q.rolbypassrls then
      result := 'PROBLEM'; detail := 'This browser role can skip row level security. It must not. Fix: alter role ' || q.rolname || ' nobypassrls;';
    else
      result := 'OK'; detail := 'Cannot skip the lock.';
    end if;
    return next;
  end loop;

  ------------------------------------------------------------------------------------------------------------------
  -- Test: act as a signed-out visitor and as two real students, and count what each can reach.
  -- Every change attempt is made inside its own step and undone at once; nothing is saved.
  ------------------------------------------------------------------------------------------------------------------
  foreach tb in array browser_tables loop
    area := 'Test'; item := tb;
    if to_regclass('public.' || tb) is null then
      result := 'INFO'; detail := 'The table does not exist here, so nothing to test.'; return next; continue;
    end if;
    owner_col := case when tb = 'profiles' then 'id' else 'user_id' end;
    if not exists (select 1 from pg_attribute where attrelid = ('public.' || tb)::regclass and attname = owner_col and not attisdropped) then
      result := 'INFO'; detail := 'The table has no column "' || owner_col || '" to tell whose row it is, so the test was skipped.'; return next; continue;
    end if;

    -- a signed-out visitor
    begin
      perform set_config('request.jwt.claims', '', true);
      set local role anon;
      execute format('select count(*) from public.%I', tb) into n;
      reset role;
      item := tb || ' (signed out)';
      if n > 0 then result := 'PROBLEM'; detail := 'A signed-out visitor can read ' || n || ' row(s). Nobody should see these without signing in.';
      else result := 'OK'; detail := 'A signed-out visitor can read 0 rows.'; end if;
      return next;
    exception when insufficient_privilege then
      reset role;
      item := tb || ' (signed out)'; result := 'OK'; detail := 'A signed-out visitor is refused outright.'; return next;
    when others then
      reset role;
      item := tb || ' (signed out)'; result := 'INFO'; detail := 'Could not test: ' || sqlerrm; return next;
    end;

    -- two students that really have rows here
    execute format('select coalesce(array_agg(x.k), ''{}'') from (select %1$I as k from public.%2$I where %1$I is not null group by %1$I order by count(*) desc limit 2) x', owner_col, tb) into ids;
    if coalesce(array_length(ids, 1), 0) < 2 then
      item := tb || ' (students)'; result := 'INFO'; detail := 'Needs rows from at least two different students to compare; only ' || coalesce(array_length(ids, 1), 0) || ' found. Run this check again later.'; return next; continue;
    end if;
    a_id := ids[1]; b_id := ids[2];

    begin
      perform set_config('request.jwt.claims', json_build_object('sub', a_id, 'role', 'authenticated')::text, true);
      set local role authenticated;
      execute format('select count(*) from public.%I where %I is distinct from %L', tb, owner_col, a_id) into n;
      reset role;
      item := tb || ' (one student reading)';
      if n > 0 then result := 'PROBLEM'; detail := 'Signed in as one real student, I could read ' || n || ' row(s) that belong to OTHER students. Students must see only their own.';
      else result := 'OK'; detail := 'Signed in as a real student, the rows of other students are invisible.'; end if;
      return next;
    exception when others then
      reset role;
      item := tb || ' (one student reading)'; result := 'INFO'; detail := 'Could not test: ' || sqlerrm; return next;
    end;

    -- try to change another student's rows (undone at once)
    begin
      begin
        perform set_config('request.jwt.claims', json_build_object('sub', a_id, 'role', 'authenticated')::text, true);
        set local role authenticated;
        execute format('update public.%I set %I = %I where %I = %L', tb, owner_col, owner_col, owner_col, b_id);
        get diagnostics n = row_count;
        raise exception using errcode = 'P0001', message = 'undo';
      exception when others then
        reset role;
        if sqlstate <> 'P0001' then n := -1; end if;
      end;
      item := tb || ' (one student changing another''s row)';
      if n > 0 then result := 'PROBLEM'; detail := 'A student could change ' || n || ' row(s) of another student (the change was undone).';
      elsif n = 0 then result := 'OK'; detail := 'A student cannot change another student''s rows.';
      else result := 'OK'; detail := 'A student is refused when trying to change another student''s rows.'; end if;
      return next;
    end;

    -- try to add a row in another student's name (undone at once)
    begin
      got := null;
      begin
        perform set_config('request.jwt.claims', json_build_object('sub', a_id, 'role', 'authenticated')::text, true);
        set local role authenticated;
        execute format('insert into public.%I (%I) values (%L) returning %I', tb, owner_col, b_id, owner_col) into got;
        raise exception using errcode = 'P0001', message = 'undo';
      exception when others then
        reset role;
        if sqlstate = '42501' then got := '00000000-0000-0000-0000-000000000000'; n := 1;
        elsif sqlstate <> 'P0001' then n := -1; end if;
      end;
      item := tb || ' (one student adding a row for another)';
      if got = b_id then result := 'PROBLEM'; detail := 'A student could add a row in another student''s name (the row was undone).';
      elsif got = a_id then result := 'OK'; detail := 'The database forces the owner of a new row to be the signed-in student.';
      elsif got = '00000000-0000-0000-0000-000000000000'::uuid then result := 'OK'; detail := 'A student is refused when adding a row in another student''s name.';
      else result := 'INFO'; detail := 'Could not finish this test (the table needs other columns filled in first). The Policies rows above still apply.'; end if;
      return next;
    end;
  end loop;

  return;
end
$check$;

-- The answer: a Summary row first, then every finding with PROBLEM first, WARNING next, then OK and INFO.
with r as (select * from pg_temp.ellt_security_check())
select area, item, result, detail
from (
  select 'Summary' as area, 'Overall' as item,
         case when count(*) filter (where result = 'PROBLEM') > 0 then 'PROBLEM'
              when count(*) filter (where result = 'WARNING') > 0 then 'WARNING' else 'OK' end as result,
         count(*) filter (where result = 'PROBLEM') || ' problem(s), ' || count(*) filter (where result = 'WARNING') || ' warning(s), '
           || count(*) filter (where result = 'OK') || ' ok, ' || count(*) filter (where result = 'INFO') || ' note(s)' as detail,
         0 as ord
  from r
  union all
  select area, item, result, detail,
         case result when 'PROBLEM' then 1 when 'WARNING' then 2 when 'OK' then 3 else 4 end
  from r
) x
order by ord, area, item;
`
