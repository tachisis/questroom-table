-- The map of the table: tokens of characters and NPCs, NPCs in ambush, «look here» (docs/map.md).
-- Goes before the deploy: the site before it does not know about ambushes, so nobody can set one from it.

-- ---------- ambush ----------

-- An NPC of a scene the players do not know is there. A table of its own and not a column of scene_npcs:
-- restore_scene writes scene_npcs anew, and Realtime sends DELETE events of a published table to everyone.
create table public.scene_npc_ambush (
  scene_id uuid not null references public.scenes(id) on delete cascade,
  npc_id uuid not null references public.npcs(id) on delete cascade,
  primary key (scene_id, npc_id)
);
create index scene_npc_ambush_npc_idx on public.scene_npc_ambush (npc_id);
alter table public.scene_npc_ambush enable row level security;
grant select on public.scene_npc_ambush to authenticated;
create policy scene_npc_ambush_read_master on public.scene_npc_ambush for select to authenticated
using ((select public.is_master()));

-- For a player an NPC in ambush gives the same answer as an NPC that is not in the scene
create function public.can_see_scene_npc(p_scene_id uuid, p_npc_id uuid) returns boolean language sql stable
security definer set search_path = pg_catalog, public as $$
  select public.is_master() or (public.current_profile_id() is not null and exists (
    select from public.scene_npcs sn join public.scenes s on s.id = sn.scene_id
    where sn.scene_id = p_scene_id and sn.npc_id = p_npc_id and s.status = 'active'
      and not exists (select from public.scene_npc_ambush a where a.scene_id = sn.scene_id and a.npc_id = sn.npc_id)
  ));
$$;
revoke all on function public.can_see_scene_npc(uuid, uuid) from public, anon, authenticated;
grant execute on function public.can_see_scene_npc(uuid, uuid) to authenticated;

alter policy scene_npcs_read_master_or_active_scene on public.scene_npcs
  using ((select public.is_master()) or public.can_see_scene_npc(scene_id, npc_id));

-- Hiding also puts the NPC into the scene, in one transaction: players never see it in between
create function public.set_npc_ambush(p_scene_id uuid, p_npc_id uuid, p_ambush boolean) returns void language plpgsql
security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_master() then
    raise exception 'Only the master sets an ambush' using errcode = '42501';
  end if;
  perform from public.scenes where id = p_scene_id and status in ('ready', 'active') for update;
  if not found then
    raise exception 'The scene is over or does not exist' using errcode = '55000';
  end if;
  if p_ambush then
    insert into public.scene_npc_ambush (scene_id, npc_id) values (p_scene_id, p_npc_id) on conflict do nothing;
    insert into public.scene_npcs (scene_id, npc_id) values (p_scene_id, p_npc_id) on conflict do nothing;
  else
    delete from public.scene_npc_ambush where scene_id = p_scene_id and npc_id = p_npc_id;
  end if;
  -- The only signal: the table of ambushes is not published
  update public.scenes set updated_at = now() where id = p_scene_id;
end;
$$;
revoke all on function public.set_npc_ambush(uuid, uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_npc_ambush(uuid, uuid, boolean) to authenticated;

-- As before, without NPCs in ambush
create or replace function public.list_scene_npcs() returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'name', case when n.revealed then coalesce(nullif(btrim(n.name), ''), public.alias(n)) else '' end,
    'portrait_path', n.portrait_path,
    'revealed', n.revealed
  )), '[]'::jsonb)
  from public.scenes s
  join public.scene_npcs sn on sn.scene_id = s.id
  join public.npcs n on n.id = sn.npc_id
  where s.status = 'active' and public.current_profile_id() is not null
    and not exists (select from public.scene_npc_ambush a where a.scene_id = s.id and a.npc_id = n.id);
$$;

-- As before, but the portrait of an NPC in ambush stays closed like the one of an NPC outside the scene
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
      ) or public.is_history_portrait(p_name);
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
    return public.current_profile_id() is not null and (
      exists (select 1 from public.characters c where c.portrait_path = p_name)
      or exists (
        select 1 from public.npcs n
        where n.portrait_path = p_name and (
          n.revealed
          or exists (
            select 1 from public.scene_npcs sn
            where sn.npc_id = n.id and public.can_see_scene_npc(sn.scene_id, sn.npc_id)
          )
          or exists (
            select 1 from public.phone_contacts pc
            where pc.npc_id = n.id and pc.in_book and pc.profile_id = public.current_profile_id()
          )
        )
      )
    );
  end if;
  return false;
end;
$$;

-- ---------- tokens ----------

-- A place on one map of one scene. A completed scene keeps its rows, so a restored one has them back.
create table public.map_tokens (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null references public.scenes(id) on delete cascade,
  map_id uuid not null references public.location_maps(id) on delete cascade,
  profile_id text references public.characters(profile_id) on delete cascade check (profile_id <> 'master'),
  npc_id uuid references public.npcs(id) on delete cascade,
  -- Fractions of the width and the height of the picture
  x real not null check (x between 0 and 1),
  y real not null check (y between 0 and 1),
  check (num_nonnulls(profile_id, npc_id) = 1),
  unique (scene_id, map_id, profile_id),
  unique (scene_id, map_id, npc_id)
);
create index map_tokens_map_idx on public.map_tokens (map_id);
create index map_tokens_profile_idx on public.map_tokens (profile_id);
create index map_tokens_npc_idx on public.map_tokens (npc_id);
alter table public.map_tokens enable row level security;
grant select, delete on public.map_tokens to authenticated;
create policy map_tokens_read_allowed on public.map_tokens for select to authenticated
using (
  (select public.is_master())
  or (
    -- scenes shows players only the active scene
    exists (
      select from public.scenes s
      where s.id = map_tokens.scene_id and s.selected_map_id = map_tokens.map_id and not s.map_hidden
    )
    and (npc_id is null or public.can_see_scene_npc(scene_id, npc_id))
  )
);
create policy map_tokens_delete_master on public.map_tokens for delete to authenticated
using ((select public.is_master()));

-- Puts a token on the map everyone sees now or moves it. p_map_id is the map the participant sees:
-- if the master has just switched it, the token must not land on the new one.
create function public.place_map_token(p_map_id uuid, p_profile_id text, p_npc_id uuid, p_x real, p_y real)
returns public.map_tokens language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene public.scenes;
  v_token public.map_tokens;
begin
  if not public.is_master() and (p_npc_id is not null or p_profile_id is distinct from public.current_profile_id()) then
    raise exception 'A player moves only their own token' using errcode = '42501';
  end if;
  select * into v_scene from public.scenes
  where status = 'active' and selected_map_id = p_map_id and (public.is_master() or not map_hidden)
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
revoke all on function public.place_map_token(uuid, text, uuid, real, real) from public, anon, authenticated;
grant execute on function public.place_map_token(uuid, text, uuid, real, real) to authenticated;

-- An NPC taken off the table leaves the maps and the ambush. Not in a completed scene: restore_scene deletes
-- and writes scene_npcs anew, and the places must survive it.
create function public.forget_scene_npc() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if exists (select from public.scenes where id = old.scene_id and status in ('ready', 'active')) then
    delete from public.map_tokens where scene_id = old.scene_id and npc_id = old.npc_id;
    delete from public.scene_npc_ambush where scene_id = old.scene_id and npc_id = old.npc_id;
  end if;
  return null;
end;
$$;
revoke all on function public.forget_scene_npc() from public, anon, authenticated;
create trigger scene_npcs_forget after delete on public.scene_npcs
for each row execute function public.forget_scene_npc();

alter publication supabase_realtime add table public.map_tokens;

-- ---------- «look here» ----------

-- The database sends the point itself: participants cannot write to the channel, so the author is always real
create function public.point_at_map(p_map_id uuid, p_point_id uuid, p_x real, p_y real) returns void language plpgsql
security definer set search_path = pg_catalog, public as $$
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
    select from public.scenes where status = 'active' and selected_map_id = p_map_id and not map_hidden
  ) then
    raise exception 'Players do not see this map' using errcode = '55000';
  end if;
  perform realtime.send(
    jsonb_build_object('point_id', p_point_id, 'map_id', p_map_id, 'profile_id', v_profile_id, 'x', p_x, 'y', p_y),
    'point', 'questroom-table-map', true
  );
end;
$$;
revoke all on function public.point_at_map(uuid, uuid, real, real) from public, anon, authenticated;
grant execute on function public.point_at_map(uuid, uuid, real, real) to authenticated;

create policy table_map_read_participants on realtime.messages
  for select to authenticated
  using (
    extension = 'broadcast'
    and (select realtime.topic()) = 'questroom-table-map'
    and (select public.current_profile_id()) is not null
  );
