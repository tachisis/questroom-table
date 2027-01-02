-- «Глазами игрока» before the scene starts (docs/view-as-player.md): a viewing tab of the master names a ready scene in
-- the header x-view-scene, and the database answers as if that scene were on the table. Apply after
-- 20270102000100_view_as_player.sql, before the site is published: the previous site keeps working.

-- null: the table as it is. Only the master's read-only viewing request counts. A player may send any headers: with
-- them current_profile_id() stays the player, so the account itself is checked here.
-- A scene that has started or is over is read by the ordinary rules.
create function public.previewed_scene_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id from public.scenes s
  where s.id::text = (nullif(current_setting('request.headers', true), '')::json ->> 'x-view-scene')
    and s.status = 'ready'
    and public.viewed_profile_id() is not null
    and current_setting('transaction_read_only') = 'on'
    and exists (select from public.profiles p where p.auth_user_id = (select auth.uid()) and p.id = 'master');
$$;

-- For everything a player reads of a scene. Writing goes on checking the status itself.
create function public.is_scene_on_table(p_scene_id uuid, p_status text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(p_scene_id = (select public.previewed_scene_id()), p_status = 'active');
$$;

revoke all on function public.previewed_scene_id(), public.is_scene_on_table(uuid, text)
from public, anon, authenticated;
-- The policies below call it with the rights of the reader
grant execute on function public.is_scene_on_table(uuid, text) to authenticated;

-- The start opens the location to those who play, so the preview does too
create or replace function public.is_location_open(p_location_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and (
    exists (select from public.location_materials m where m.location_id = p_location_id and m.is_open_to_players)
    or exists (
      select from public.location_players p
      where p.location_id = p_location_id and p.profile_id = public.current_profile_id()
    )
    or exists (
      select from public.scenes s
      where s.id = (select public.previewed_scene_id()) and s.location_id = p_location_id and public.plays_in(s.player_ids)
    )
  );
$$;

create or replace function public.can_see_location_map(p_map_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and exists (
    select from public.location_maps m
    left join public.scenes s on public.is_scene_on_table(s.id, s.status) and s.selected_map_id = m.id
      and public.plays_in(s.player_ids)
    where m.id = p_map_id and m.is_open_to_players
      and (s.id is not null or public.is_location_open(m.location_id))
  );
$$;

create or replace function public.can_see_location_photo(p_photo_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and exists (
    select from public.location_photos p
    where p.id = p_photo_id and p.is_open_to_players and (
      public.is_location_open(p.location_id)
      or exists (
        select from public.scenes s
        where s.location_id = p.location_id and public.is_scene_on_table(s.id, s.status) and public.plays_in(s.player_ids)
      )
    )
  );
$$;

create or replace function public.can_see_scene_npc(p_scene_id uuid, p_npc_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.is_master() or exists (
    select from public.scene_npcs sn join public.scenes s on s.id = sn.scene_id
    where sn.scene_id = p_scene_id and sn.npc_id = p_npc_id
      and public.is_scene_on_table(s.id, s.status) and public.plays_in(s.player_ids)
      and not exists (select from public.scene_npc_ambush a where a.scene_id = sn.scene_id and a.npc_id = sn.npc_id)
  );
$$;

create or replace function public.list_scene_npcs() returns jsonb
language sql stable security definer set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'name', case when n.revealed then coalesce(nullif(btrim(n.name), ''), public.alias(n)) else '' end,
    'portrait_path', n.portrait_path,
    'revealed', n.revealed
  )), '[]'::jsonb)
  from public.scenes s
  join public.scene_npcs sn on sn.scene_id = s.id
  join public.npcs n on n.id = sn.npc_id
  where public.is_scene_on_table(s.id, s.status) and public.plays_in(s.player_ids)
    and not exists (select from public.scene_npc_ambush a where a.scene_id = s.id and a.npc_id = n.id);
$$;

alter policy scenes_read_master_or_active on public.scenes
  using ((select public.is_master()) or (public.is_scene_on_table(id, status) and public.plays_in(player_ids)));

alter policy scene_photos_read_master_or_visible_active on public.scene_photos
  using (
    (select public.is_master())
    or (not hidden and exists (
      select from public.scenes s where s.id = scene_photos.scene_id and public.is_scene_on_table(s.id, s.status)
    ))
  );
