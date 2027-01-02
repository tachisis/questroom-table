-- «Глазами игрока» (docs/view-as-player.md): a tab of the master names a player in the header x-view-as, and the
-- database answers as it would answer that player. Apply before the site is published: the previous site keeps working.

-- null: an ordinary request
create function public.viewed_profile_id() returns text
language sql stable set search_path = pg_catalog as $$
  select nullif(nullif(current_setting('request.headers', true), '')::json ->> 'x-view-as', '');
$$;

-- Null for a guest and for a player removed from the game: every other right depends on this function.
-- The header counts only for the master. Outside a read-only transaction such a request is nobody's: should the
-- function below ever be switched off, the tab stops working instead of writing on behalf of the player.
create or replace function public.current_profile_id() returns text
language sql stable security definer set search_path = pg_catalog, public as $$
  select case
    when p.id <> 'master' or viewed.id is null then p.id
    when current_setting('transaction_read_only') = 'on' then (
      select player.id from public.profiles player
      where player.id = viewed.id and player.id <> 'master' and player.archived_at is null
    )
  end
  from public.profiles p cross join (select public.viewed_profile_id() as id) viewed
  where p.auth_user_id = (select auth.uid()) and p.archived_at is null
  limit 1;
$$;

create or replace function public.is_master() returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.viewed_profile_id() is null and exists (
    select 1
    from public.profiles
    where auth_user_id = (select auth.uid())
      and id = 'master'
  );
$$;

-- PostgREST calls it before every request. A request with the header can only read, whoever sends it.
create function public.restrict_viewing_request() returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if public.viewed_profile_id() is not null then
    perform set_config('transaction_read_only', 'on', true);
  end if;
end;
$$;

revoke all on function public.viewed_profile_id(), public.restrict_viewing_request()
from public, anon, authenticated;
-- Every role of the API: without the right to call it PostgREST would refuse all the requests of the role
grant execute on function public.restrict_viewing_request() to anon, authenticated, service_role;

alter role authenticator set pgrst.db_pre_request = 'public.restrict_viewing_request';
notify pgrst, 'reload config';
