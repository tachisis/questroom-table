-- A map has one access for players, `location_maps.is_open_to_players`: in «Материалы», in the scene editor and on the
-- table. A scene no longer hides its map by itself. A scene that starts opens its location (docs/materials.md).
-- Applied before the deploy. The previous version of the site works with it; `scenes.map_hidden` goes with
-- the next migration, after the deploy.

-- Nothing changes on the screens of players when this is applied
update public.location_maps m set is_open_to_players = not s.map_hidden
from public.scenes s
where s.status = 'active' and s.selected_map_id = m.id and m.is_open_to_players = s.map_hidden;

-- A map hidden only in a scene that is not on the table would open with its start: it closes, and the start asks about it.
-- In an open location players see the map in «Материалы» already, so there it stays open.
update public.location_maps m set is_open_to_players = false
where m.is_open_to_players
  and exists (select from public.scenes s where s.status <> 'active' and s.selected_map_id = m.id and s.map_hidden)
  and not exists (select from public.scenes s where s.status = 'active' and s.selected_map_id = m.id)
  and not exists (
    select from public.location_materials l where l.location_id = m.location_id and l.is_open_to_players
  );

-- The open map on the table, or an open map of an open location. The row and the file of a map follow the same rule.
create or replace function public.can_see_location_map(p_map_id uuid) RETURNS boolean
    LANGUAGE sql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
  select public.current_profile_id() is not null and exists (
    select from public.location_maps m
    left join public.scenes s on s.status = 'active' and s.selected_map_id = m.id
    where m.id = p_map_id and m.is_open_to_players
      and (s.id is not null or public.is_location_open(m.location_id))
  );
$$;

-- Puts a token on the map everyone sees now or moves it. p_map_id is the map the participant sees:
-- if the master has just switched it, the token must not land on the new one.
create or replace function public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real) RETURNS public.map_tokens
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_scene public.scenes;
  v_token public.map_tokens;
begin
  if not public.is_master() and (p_npc_id is not null or p_profile_id is distinct from public.current_profile_id()) then
    raise exception 'A player moves only their own token' using errcode = '42501';
  end if;
  if public.is_archived_profile(p_profile_id) then
    raise exception 'The player is removed from the game' using errcode = '55000';
  end if;
  select * into v_scene from public.scenes
  where status = 'active' and selected_map_id = p_map_id and (public.is_master() or public.can_see_location_map(p_map_id))
  for update;
  if not found then
    raise exception 'This map is not on the table' using errcode = '55000';
  end if;
  if p_npc_id is not null and not exists (
    select from public.scene_npcs where scene_id = v_scene.id and npc_id = p_npc_id
  ) then
    raise exception 'The NPC is not in the scene' using errcode = '55000';
  end if;
  update public.map_tokens set x = p_x, y = p_y
  where scene_id = v_scene.id and map_id = p_map_id
    and profile_id is not distinct from p_profile_id and npc_id is not distinct from p_npc_id
  returning * into v_token;
  if not found then
    insert into public.map_tokens (scene_id, map_id, profile_id, npc_id, x, y)
    values (v_scene.id, p_map_id, p_profile_id, p_npc_id, p_x, p_y)
    returning * into v_token;
  end if;
  return v_token;
end;
$$;

create or replace function public.point_at_map(p_map_id uuid, p_point_id uuid, p_x real, p_y real) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_profile_id text := public.current_profile_id();
begin
  if v_profile_id is null then
    raise exception 'Only participants point at the map' using errcode = '42501';
  end if;
  if p_x is null or p_y is null or p_x not between 0 and 1 or p_y not between 0 and 1 then
    raise exception 'The point is outside the map' using errcode = '22023';
  end if;
  if not exists (
    select from public.scenes s join public.location_maps m on m.id = s.selected_map_id
    where s.status = 'active' and m.id = p_map_id and m.is_open_to_players
  ) then
    raise exception 'Players do not see this map' using errcode = '55000';
  end if;
  perform realtime.send(
    jsonb_build_object('point_id', p_point_id, 'map_id', p_map_id, 'profile_id', v_profile_id, 'x', p_x, 'y', p_y),
    'point', 'questroom-table-map', true
  );
end;
$$;

alter policy map_tokens_read_allowed on public.map_tokens using (
  (select public.is_master())
  or (
    exists (
      select from public.scenes s where s.id = map_tokens.scene_id and s.selected_map_id = map_tokens.map_id
    )
    and public.can_see_location_map(map_id)
    and (npc_id is null or public.can_see_scene_npc(scene_id, npc_id))
  )
);

-- In the transaction of the start: a scene that does not start does not give its location away.
-- The master may close the location again while the scene goes on.
create function public.open_location_of_started_scene() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.location_materials set is_open_to_players = true
  where location_id = new.location_id and not is_open_to_players;
  return new;
end;
$$;
revoke all on function public.open_location_of_started_scene() from public, anon, authenticated;

create trigger scenes_open_location_on_start after update of status on public.scenes
  for each row when (new.status = 'active' and old.status <> 'active')
  execute function public.open_location_of_started_scene();
