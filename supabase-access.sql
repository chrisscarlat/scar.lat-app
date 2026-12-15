-- app.scar.lat: let ONE signed-in account read the likes, nobody else.
-- Run once in the Supabase SQL editor (project dcfuliyfkbeyqmumfagp).
-- Sign-in is with Google or LinkedIn; both give a verified email in the login token.
-- Anyone can sign in, but only chris@cultural.design gets rows back: everyone else sees nothing.

grant select on public.scarlat_votes to authenticated;
grant select on public.scarlat_vote_stats to authenticated;

drop policy if exists "owner reads votes" on public.scarlat_votes;
create policy "owner reads votes" on public.scarlat_votes
  for select to authenticated
  using (lower(auth.jwt() ->> 'email') = 'chris@cultural.design');

-- The public (anon) key still can neither read nor write: no anon grant, no anon policy.
-- The scarlat_vote_stats view runs with the reader's rights (security_invoker), so the same rule applies to it.
