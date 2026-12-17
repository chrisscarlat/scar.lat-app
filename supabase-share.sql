-- app.scar.lat: share links (read-only views of the globe).
-- Run once in the Supabase SQL editor of the Front Style project (dcfuliyfkbeyqmumfagp), AFTER supabase-access.sql.
--
-- What this adds:
--   * a table scarlat_shares: one row per link (random token, the time range it was made with, whether comments are
--     included, and when it was revoked). Only the two readers (scarlat_can_read) can see, create or revoke links.
--   * a function scarlat_share_view(token) that anyone (even signed out) can call. It answers only for a valid, unrevoked
--     token, and returns COUNTS grouped by city, image and like/dislike. It never returns single vote rows, times,
--     devices, languages or ids. Comment texts are returned only if the link was made with "include comments".
-- What stays as today: the public (anon) role still has no grant and no policy on scarlat_votes or scarlat_shares.

begin;

create table if not exists public.scarlat_shares (
  token            text primary key check (token ~ '^[A-Za-z0-9_-]{16,64}$'),
  range_days       integer not null default 30 check (range_days between 0 and 3650),  -- 0 = all time
  include_comments boolean not null default false,
  created_at       timestamptz not null default now(),
  revoked_at       timestamptz
);

alter table public.scarlat_shares enable row level security;
revoke all on public.scarlat_shares from public, anon, authenticated;
grant select, insert on public.scarlat_shares to authenticated;
grant update (revoked_at) on public.scarlat_shares to authenticated;   -- revoking is the only change allowed

drop policy if exists "readers list shares"   on public.scarlat_shares;
drop policy if exists "readers create shares" on public.scarlat_shares;
drop policy if exists "readers revoke shares" on public.scarlat_shares;
create policy "readers list shares"   on public.scarlat_shares for select to authenticated using ((select public.scarlat_can_read()));
create policy "readers create shares" on public.scarlat_shares for insert to authenticated with check ((select public.scarlat_can_read()));
create policy "readers revoke shares" on public.scarlat_shares for update to authenticated using ((select public.scarlat_can_read())) with check ((select public.scarlat_can_read()));

create or replace function public.scarlat_share_view(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  s public.scarlat_shares;
  since timestamptz;
begin
  select * into s from public.scarlat_shares where token = p_token and revoked_at is null;
  if not found then
    return null;
  end if;
  since := case when s.range_days > 0 then now() - make_interval(days => s.range_days) else '-infinity'::timestamptz end;

  return jsonb_build_object(
    'range_days', s.range_days,
    'include_comments', s.include_comments,
    'generated_at', now(),
    -- counts only: how many likes / dislikes per city and image
    'votes', coalesce((
      select jsonb_agg(jsonb_build_object('city', t.city, 'country', t.country, 'cc', t.country_code, 'proxy', t.via_proxy,
                                          'image', t.image, 'project', t.project, 'vote', t.vote, 'n', t.n))
      from (
        select v.city, v.country, v.country_code, v.via_proxy, v.image, v.project, v.vote, count(*) as n
        from public.scarlat_votes v
        where v.created_at >= since and v.vote in ('like', 'dislike')
        group by v.city, v.country, v.country_code, v.via_proxy, v.image, v.project, v.vote
      ) t
    ), '[]'::jsonb),
    -- comment texts: only when the link was made with "include comments" (newest 500, day only, no times)
    'notes', case when s.include_comments then coalesce((
      select jsonb_agg(jsonb_build_object('city', n.city, 'country', n.country, 'cc', n.country_code, 'proxy', n.via_proxy,
                                          'image', n.image, 'project', n.project, 'vote', n.reason_vote, 'reason', n.reason,
                                          'at', date_trunc('day', n.created_at)))
      from (
        select v.* from public.scarlat_votes v
        where v.created_at >= since and coalesce(v.reason, '') <> ''
        order by v.created_at desc limit 500
      ) n
    ), '[]'::jsonb) else '[]'::jsonb end
  );
end;
$$;

revoke all on function public.scarlat_share_view(text) from public;
grant execute on function public.scarlat_share_view(text) to anon, authenticated;

commit;
