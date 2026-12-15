-- app.scar.lat: read access to the likes for two email addresses, signed in by magic link.
-- Run once in the Supabase SQL editor of the Front Style project (dcfuliyfkbeyqmumfagp).
--
-- What stays exactly as today:
--   * Likes and dislikes are written only by the scarlat-vote edge function, with the service role.
--     The service role ignores row level security, so nothing here touches that path.
--   * The public (anon) role keeps no grant and no policy: it can neither read nor write the table.
--   * Row level security stays on. Any other policy already on the table is left alone.
-- What this adds:
--   * Signed-in users (role "authenticated") may SELECT, and a policy limits the rows to the two
--     readers below. Everyone else who signs in gets zero rows.
--   * The reader check looks at auth.users, so the address must be confirmed (a magic link confirms it).

begin;

do $$
begin
  if to_regclass('public.scarlat_votes') is null then
    raise exception 'public.scarlat_votes not found. Is this the Front Style project (dcfuliyfkbeyqmumfagp)?';
  end if;
end $$;

-- already on since the first migration; repeating it changes nothing
alter table public.scarlat_votes enable row level security;

-- remove the earlier Google / LinkedIn draft policy, in case it was run
drop policy if exists "owner reads votes" on public.scarlat_votes;
drop policy if exists "scarlat readers can read votes" on public.scarlat_votes;

-- true only for a signed-in user whose confirmed email is one of the two readers
create or replace function public.scarlat_can_read()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = auth.uid()
      and u.email_confirmed_at is not null
      and lower(u.email) in ('cs@simplifium.com', 'chris@cultural.design')
  );
$$;
revoke all on function public.scarlat_can_read() from public, anon;
grant execute on function public.scarlat_can_read() to authenticated;

-- read only, signed-in users only; the policy decides which rows (all or none)
grant select on public.scarlat_votes to authenticated;
grant select on public.scarlat_vote_stats to authenticated;  -- the view runs with the reader's rights (security_invoker)

create policy "scarlat readers can read votes"
  on public.scarlat_votes
  for select
  to authenticated
  using ((select public.scarlat_can_read()));

commit;

-- Check the result (one table, since the SQL editor shows only the last result):
-- expect rls_on = true, one SELECT policy for {authenticated}, no row for anon.
select 'rls_on' as item, relrowsecurity::text as value
  from pg_class where oid = 'public.scarlat_votes'::regclass
union all
select 'policy: ' || policyname, cmd || ' to ' || array_to_string(roles, ', ')
  from pg_policies where schemaname = 'public' and tablename = 'scarlat_votes'
union all
select 'grant: ' || grantee, string_agg(privilege_type, ', ' order by privilege_type)
  from information_schema.role_table_grants
 where table_schema = 'public' and table_name = 'scarlat_votes'
 group by grantee;
