-- A scene can keep its selected map private while the master still sees and edits it.
alter table public.scenes
  add column map_hidden boolean not null default false;

grant update (map_hidden) on public.scenes to authenticated;
grant insert (map_hidden) on public.scenes to authenticated;

-- Renamed in 20261217000200; a second permissive policy would be OR-ed in and keep the hidden map readable.
drop policy location_maps_read_master_or_active_scene on public.location_maps;
create policy location_maps_read_master_or_active_scene
on public.location_maps for select to authenticated
using (
  (select public.is_master())
  or exists (
    select 1 from public.scenes s
    where s.status = 'active'
      and s.selected_map_id = location_maps.id
      and not s.map_hidden
  )
);

-- Same function as in 20261220000100_game_table.sql plus the map_hidden check for players.
create or replace function public.can_read_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if public.is_master() then
    -- Upload is INSERT ... RETURNING, which needs SELECT before the DB row exists.
    if public.can_insert_questroom_asset(p_bucket_id, p_name) then
      return true;
    end if;

    if p_bucket_id = 'scene-photos' then
      return exists (
        select 1 from public.scene_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'location-maps' then
      return exists (
        select 1 from public.location_maps m where m.storage_path = p_name
      );
    elsif p_bucket_id = 'portraits' then
      return exists (
        select 1 from public.npcs n where n.portrait_path = p_name
      ) or exists (
        select 1 from public.characters c where c.portrait_path = p_name
      );
    end if;
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    return exists (
      select 1
      from public.scene_photos p
      join public.scenes s on s.id = p.scene_id
      where p.storage_path = p_name
        and p.hidden = false
        and s.status = 'active'
    );
  elsif p_bucket_id = 'location-maps' then
    return exists (
      select 1
      from public.location_maps m
      join public.scenes s on s.selected_map_id = m.id
      where m.storage_path = p_name
        and s.status = 'active'
        and not s.map_hidden
    );
  elsif p_bucket_id = 'portraits' then
    -- Player character portraits are visible to everyone at the table, like the characters rows.
    if exists (select 1 from public.characters c where c.portrait_path = p_name) then
      return true;
    end if;
    return exists (
      select 1
      from public.npcs n
      join public.scene_npcs sn on sn.npc_id = n.id
      join public.scenes s on s.id = sn.scene_id
      where n.portrait_path = p_name
        and s.status = 'active'
    );
  end if;

  return false;
end;
$$;
