-- «Материалы»: descriptions, backgrounds and player access of locations, copies of scenes (docs/materials.md,
-- docs/scene-editor.md). Goes before the deploy: the site before it keeps working, new locations just stay closed.

-- ---------- tables ----------

-- A table of its own: a player reads the locations row of the active scene, and RLS does not hide single columns
create table public.location_materials (
  location_id uuid primary key references public.locations(id) on delete cascade,
  description text not null default '',
  background_path text,
  is_in_materials boolean not null default true,
  is_open_to_players boolean not null default false,
  updated_at timestamptz not null default now(),
  constraint location_materials_open_in_materials check (is_in_materials or not is_open_to_players)
);
insert into public.location_materials (location_id, updated_at)
select id, created_at from public.locations;

create table public.location_master_notes (
  location_id uuid primary key references public.locations(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now()
);

-- One row whose revision changes when players may see something else in «Материалы». It carries no ID and no text.
create table public.materials_refresh (
  id smallint primary key default 1 check (id = 1),
  revision uuid not null default gen_random_uuid()
);
insert into public.materials_refresh default values;

alter table public.location_maps add column is_open_to_players boolean not null default false;

alter table public.location_materials enable row level security;
alter table public.location_master_notes enable row level security;
alter table public.materials_refresh enable row level security;
revoke all on public.location_materials, public.location_master_notes, public.materials_refresh from anon, authenticated;
grant select on public.location_materials, public.location_master_notes, public.materials_refresh to authenticated;
-- Title, description and notes are saved together by save_location
grant update (background_path, is_in_materials, is_open_to_players) on public.location_materials to authenticated;

-- ---------- who sees what ----------

create function public.is_location_open(p_location_id uuid) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and exists (
    select from public.location_materials m where m.location_id = p_location_id and m.is_open_to_players
  );
$$;
revoke all on function public.is_location_open(uuid) from public, anon, authenticated;
grant execute on function public.is_location_open(uuid) to authenticated;

-- The map on the table, or an open map of an open location. A map hidden on the table is closed in both cases.
-- The row and the file of a map follow the same rule.
create function public.can_see_location_map(p_map_id uuid) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and exists (
    select from public.location_maps m
    left join public.scenes s on s.status = 'active' and s.selected_map_id = m.id
    where m.id = p_map_id
      and (s.id is not null or (m.is_open_to_players and public.is_location_open(m.location_id)))
      and not coalesce(s.map_hidden, false)
  );
$$;
revoke all on function public.can_see_location_map(uuid) from public, anon, authenticated;
grant execute on function public.can_see_location_map(uuid) to authenticated;

create policy location_materials_read_master_or_open on public.location_materials for select to authenticated
using ((select public.is_master()) or public.is_location_open(location_id));
create policy location_materials_update_master on public.location_materials for update to authenticated
using ((select public.is_master())) with check ((select public.is_master()));
create policy location_master_notes_read_master on public.location_master_notes for select to authenticated
using ((select public.is_master()));
create policy materials_refresh_read_participants on public.materials_refresh for select to authenticated
using ((select public.current_profile_id()) is not null);

-- Before: every participant read the titles of all locations
alter policy locations_read_authenticated on public.locations
using (
  (select public.is_master())
  or public.is_location_open(id)
  -- scenes shows players only the active scene
  or exists (select from public.scenes s where s.location_id = locations.id)
);
alter policy locations_read_authenticated on public.locations rename to locations_read_master_open_or_active;

alter policy location_maps_read_master_or_active_scene on public.location_maps
using ((select public.is_master()) or public.can_see_location_map(id));
alter policy location_maps_read_master_or_active_scene on public.location_maps
rename to location_maps_read_master_open_or_active;

-- ---------- completed scenes do not hold locations and maps ----------

alter table public.scenes alter column location_id drop not null;
alter table public.scenes add constraint scenes_location_before_completion
  check (location_id is not null or status = 'completed');

-- History reads its snapshot. Ready and active scenes are still protected by the foreign keys.
create function public.release_location_from_history() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.scenes set location_id = null, selected_map_id = null
  where location_id = old.id and status = 'completed';
  return old;
end;
$$;
create trigger locations_release_from_history before delete on public.locations
for each row execute function public.release_location_from_history();

create function public.release_map_from_history() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.scenes set selected_map_id = null where selected_map_id = old.id and status = 'completed';
  return old;
end;
$$;
create trigger location_maps_release_from_history before delete on public.location_maps
for each row execute function public.release_map_from_history();

-- ---------- order of the list and the signal to players ----------

create function public.add_location_to_materials() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  insert into public.location_materials (location_id) values (new.id);
  return null;
end;
$$;
create trigger locations_add_to_materials after insert on public.locations
for each row execute function public.add_location_to_materials();

-- Recently edited locations go first; opening and closing does not count as an edit
create function public.set_location_materials_updated_at() returns trigger language plpgsql
set search_path = pg_catalog, public as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger location_materials_edited before update on public.location_materials
for each row when ((old.description, old.background_path) is distinct from (new.description, new.background_path))
execute function public.set_location_materials_updated_at();

create function public.touch_location_materials() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if tg_table_name = 'locations' then
    update public.location_materials set updated_at = now() where location_id = new.id;
  else
    update public.location_materials set updated_at = now()
    where location_id = case when tg_op = 'DELETE' then old.location_id else new.location_id end;
  end if;
  return null;
end;
$$;
create trigger locations_renamed after update on public.locations
for each row when (old.title is distinct from new.title) execute function public.touch_location_materials();
create trigger location_maps_added_or_removed after insert or delete on public.location_maps
for each row execute function public.touch_location_materials();
create trigger location_maps_edited after update on public.location_maps
for each row when ((old.label, old.sort_order, old.storage_path) is distinct from (new.label, new.sort_order, new.storage_path))
execute function public.touch_location_materials();

create function public.refresh_materials() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.materials_refresh set revision = gen_random_uuid() where id = 1;
  return null;
end;
$$;
-- Adding a location and every edit of its title or maps also change location_materials
create trigger refresh_materials_on_change after insert or delete on public.location_materials
for each row execute function public.refresh_materials();
create trigger refresh_materials_on_update after update on public.location_materials
for each row when (old.* is distinct from new.*) execute function public.refresh_materials();
create trigger refresh_materials_on_map_access after update on public.location_maps
for each row when (old.is_open_to_players is distinct from new.is_open_to_players)
execute function public.refresh_materials();
-- The map on the table decides which maps of an open location players see
create trigger refresh_materials_on_scene after update on public.scenes
for each row when (
  (old.status = 'active' or new.status = 'active')
  and (old.status, old.location_id, old.selected_map_id, old.map_hidden)
    is distinct from (new.status, new.location_id, new.selected_map_id, new.map_hidden)
) execute function public.refresh_materials();

revoke all on function public.release_location_from_history() from public, anon, authenticated;
revoke all on function public.release_map_from_history() from public, anon, authenticated;
revoke all on function public.add_location_to_materials() from public, anon, authenticated;
revoke all on function public.set_location_materials_updated_at() from public, anon, authenticated;
revoke all on function public.touch_location_materials() from public, anon, authenticated;
revoke all on function public.refresh_materials() from public, anon, authenticated;

alter publication supabase_realtime add table public.materials_refresh;

-- ---------- functions of the master ----------

-- Creates a location (p_id is null) or saves its text fields in one transaction
create function public.save_location(p_id uuid, p_title text, p_description text, p_notes text) returns uuid
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_id uuid := p_id;
  v_title text := btrim(coalesce(p_title, ''), E' \t\r\n');
begin
  if not public.is_master() then
    raise exception 'Only the master edits locations' using errcode = '42501';
  end if;
  if v_title = '' then
    raise exception 'Missing location title' using errcode = '23514';
  end if;
  if v_id is null then
    insert into public.locations (title) values (v_title) returning id into v_id;
  else
    update public.locations set title = v_title where id = v_id;
    if not found then raise exception 'Location not found' using errcode = 'P0002'; end if;
  end if;
  update public.location_materials set description = coalesce(p_description, '') where location_id = v_id;
  insert into public.location_master_notes (location_id, content) values (v_id, coalesce(p_notes, ''))
  on conflict (location_id) do update set content = excluded.content, updated_at = now();
  return v_id;
end;
$$;
revoke all on function public.save_location(uuid, text, text, text) from public, anon, authenticated;
grant execute on function public.save_location(uuid, text, text, text) to authenticated;

-- The update policy of location_maps waits for the end of the active scene; access may change at any time
create function public.set_location_map_access(p_map_id uuid, p_is_open boolean) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_master() then
    raise exception 'Only the master opens maps' using errcode = '42501';
  end if;
  update public.location_maps set is_open_to_players = p_is_open where id = p_map_id;
  if not found then raise exception 'Map not found' using errcode = 'P0002'; end if;
end;
$$;
revoke all on function public.set_location_map_access(uuid, boolean) from public, anon, authenticated;
grant execute on function public.set_location_map_access(uuid, boolean) to authenticated;

-- A new ready scene with everything but the photos: files of Storage cannot be copied in a transaction, so the site
-- does it afterwards. Returns the new scene and what has been deleted since a completed one ended.
create function public.copy_scene(p_scene_id uuid, p_location_id uuid default null) returns jsonb
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene public.scenes;
  v_snapshot jsonb;
  v_location_id uuid;
  v_map_id uuid;
  v_missing_map text;
  v_missing_npcs jsonb := '[]'::jsonb;
  v_base text;
  v_title text;
  v_number integer := 1;
  v_new_id uuid;
begin
  if not public.is_master() then
    raise exception 'Only the master copies scenes' using errcode = '42501';
  end if;
  select * into v_scene from public.scenes where id = p_scene_id for update;
  if not found then raise exception 'Scene not found' using errcode = 'P0002'; end if;
  if v_scene.status = 'active' then
    raise exception 'An active scene cannot be copied' using errcode = '55000';
  end if;
  if v_scene.status = 'completed' then
    select snapshot into v_snapshot from public.scene_history_snapshots where scene_id = p_scene_id;
    if not found then raise exception 'Scene history snapshot is missing' using errcode = '55000'; end if;
  end if;

  if v_scene.location_id is null then
    select id into v_location_id from public.locations where id = p_location_id;
    if not found then raise exception 'Choose a location for the copy' using errcode = '55000'; end if;
  elsif p_location_id is not null then
    raise exception 'The scene still has its location' using errcode = '55000';
  else
    v_location_id := v_scene.location_id;
  end if;

  if v_snapshot is null then
    v_map_id := v_scene.selected_map_id;
  else
    select id into v_map_id from public.location_maps
    where id = nullif(v_snapshot #>> '{selected_map,id}', '')::uuid and location_id = v_location_id;
    if v_map_id is null then v_missing_map := v_snapshot #>> '{selected_map,label}'; end if;
  end if;

  -- A copy of «Имя (копия)» is «Имя (копия 2)»
  v_base := regexp_replace(v_scene.title, ' \(копия( \d+)?\)$', '');
  v_title := v_base || ' (копия)';
  while exists (select from public.scenes where title = v_title) loop
    v_number := v_number + 1;
    v_title := v_base || ' (копия ' || v_number || ')';
  end loop;

  insert into public.scenes (title, location_id, selected_map_id, map_hidden, scene_line_text)
  values (
    v_title, v_location_id, v_map_id, v_scene.map_hidden,
    coalesce(v_snapshot ->> 'scene_line_text', v_scene.scene_line_text)
  ) returning id into v_new_id;

  insert into public.scene_master_notes (scene_id, content)
  select v_new_id, coalesce(
    v_snapshot ->> 'master_notes', (select content from public.scene_master_notes where scene_id = p_scene_id), ''
  );

  if v_snapshot is null then
    insert into public.scene_npcs (scene_id, npc_id)
    select v_new_id, npc_id from public.scene_npcs where scene_id = p_scene_id;
  else
    insert into public.scene_npcs (scene_id, npc_id)
    select v_new_id, n.id from jsonb_array_elements(v_snapshot -> 'npcs') item
    join public.npcs n on n.id = (item ->> 'npc_id')::uuid;
    select coalesce(jsonb_agg(coalesce(nullif(btrim(item #>> '{npc,name}'), ''), item #>> '{npc,alias}', '')), '[]'::jsonb)
    into v_missing_npcs
    from jsonb_array_elements(v_snapshot -> 'npcs') item
    where not exists (select from public.npcs n where n.id = (item ->> 'npc_id')::uuid);
  end if;
  insert into public.scene_npc_ambush (scene_id, npc_id)
  select v_new_id, a.npc_id from public.scene_npc_ambush a
  join public.scene_npcs sn on sn.scene_id = v_new_id and sn.npc_id = a.npc_id
  where a.scene_id = p_scene_id;

  return jsonb_build_object('scene_id', v_new_id, 'missing_map', v_missing_map, 'missing_npcs', v_missing_npcs);
end;
$$;
revoke all on function public.copy_scene(uuid, uuid) from public, anon, authenticated;
grant execute on function public.copy_scene(uuid, uuid) to authenticated;

-- As before, but not without the location, and without a map deleted since the scene was completed
create or replace function public.restore_scene(p_scene_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_snapshot jsonb;
  v_map_id uuid;
  v_scene_line_text text;
  v_photo jsonb;
  v_npc jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can restore a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if exists (select 1 from public.scenes where status = 'active') then
    raise exception 'Another scene is already active' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = p_scene_id and status = 'completed'
  for update;

  if not found then
    raise exception 'Only a completed scene can be restored' using errcode = '55000';
  end if;

  if v_scene.location_id is null then
    raise exception 'The location of this scene is deleted' using errcode = '55000';
  end if;

  select snapshot into v_snapshot
  from public.scene_history_snapshots
  where scene_id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene history snapshot is missing' using errcode = '55000';
  end if;

  -- Deleted since then: the centre of the table stays empty
  select id into v_map_id from public.location_maps
  where id = nullif(v_snapshot #>> '{selected_map,id}', '')::uuid and location_id = v_scene.location_id;
  v_scene_line_text := coalesce(v_snapshot ->> 'scene_line_text', '');

  delete from public.scene_photos where scene_id = p_scene_id;
  delete from public.scene_npcs where scene_id = p_scene_id;

  update public.scenes
  set status = 'active',
      completed_at = null,
      selected_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = p_scene_id;

  for v_photo in select value from jsonb_array_elements(v_snapshot -> 'photos')
  loop
    insert into public.scene_photos (
      id, scene_id, storage_path, caption, hidden, sort_order, created_at
    ) values (
      (v_photo ->> 'id')::uuid,
      p_scene_id,
      v_photo ->> 'storage_path',
      coalesce(v_photo ->> 'caption', ''),
      coalesce((v_photo ->> 'hidden')::boolean, false),
      coalesce((v_photo ->> 'sort_order')::integer, 0),
      coalesce((v_photo ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for v_npc in select value from jsonb_array_elements(v_snapshot -> 'npcs')
  loop
    insert into public.scene_npcs (scene_id, npc_id)
    select p_scene_id, n.id from public.npcs n where n.id = (v_npc ->> 'npc_id')::uuid;
  end loop;

  insert into public.scene_master_notes (scene_id, content)
  values (p_scene_id, coalesce(v_snapshot ->> 'master_notes', ''))
  on conflict (scene_id) do update
  set content = excluded.content;

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;

-- ---------- files ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('location-backgrounds', 'location-backgrounds', false, 71680, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- The buckets of the site in one place: the policies on storage.objects ask this function
create function public.is_questroom_bucket(p_bucket_id text) returns boolean language sql immutable
set search_path = pg_catalog as $$
  select p_bucket_id in ('scene-photos', 'location-maps', 'portraits', 'location-backgrounds');
$$;
-- Policies for every role call it, and it tells nothing: execute stays public

-- A map that a history snapshot shows: the file stays readable to the master and is not deleted
create function public.is_history_map(p_name text) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select exists (
    select from public.scene_history_snapshots h where h.snapshot #>> '{selected_map,storage_path}' = p_name
  );
$$;
revoke all on function public.is_history_map(text) from public, anon, authenticated;

-- As before, plus backgrounds
create or replace function public.can_insert_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
declare
  v_folders text[] := storage.foldername(p_name);
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if not public.is_master() then
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'scenes'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.scenes s
        where s.id::text = v_folders[2] and s.status in ('ready', 'active')
      );
  elsif p_bucket_id in ('location-maps', 'location-backgrounds') then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.locations l where l.id::text = v_folders[2]
      );
  elsif p_bucket_id = 'portraits' then
    return coalesce(array_length(v_folders, 1), 0) = 1
      and v_folders[1] = 'npcs'
      and storage.filename(p_name) <> '';
  end if;

  return false;
end;
$$;

-- As before, plus backgrounds; a completed scene holds a map file only through its snapshot
create or replace function public.can_delete_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
declare
  v_folders text[] := storage.foldername(p_name);
  v_scene_id text;
  v_npc_id text;
  v_filename text;
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if not public.is_master() then
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    if coalesce(array_length(v_folders, 1), 0) <> 2
      or v_folders[1] <> 'scenes' then
      return false;
    end if;
    v_scene_id := v_folders[2];
    return not exists (
      select 1
      from public.scene_photos p
      join public.scenes s on s.id = p.scene_id
      where p.storage_path = p_name and s.status = 'active'
    ) and not exists (
      select 1 from public.scenes s
      where s.id::text = v_scene_id and s.status = 'completed'
    );
  elsif p_bucket_id = 'location-maps' then
    if coalesce(array_length(v_folders, 1), 0) <> 2
      or v_folders[1] <> 'locations' then
      return false;
    end if;
    return not exists (
      select 1
      from public.location_maps m
      where m.storage_path = p_name
        and (
          exists (
            select 1 from public.scenes s
            where s.location_id = m.location_id and s.status = 'active'
          )
          or exists (
            select 1 from public.scenes s
            where s.selected_map_id = m.id and s.status = 'ready'
          )
        )
    ) and not public.is_history_map(p_name);
  elsif p_bucket_id = 'location-backgrounds' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and not exists (select 1 from public.location_materials m where m.background_path = p_name);
  elsif p_bucket_id = 'portraits' then
    if coalesce(array_length(v_folders, 1), 0) <> 1
      or v_folders[1] <> 'npcs' then
      return false;
    end if;
    v_filename := storage.filename(p_name);
    if length(v_filename) < 37 or substring(v_filename from 37 for 1) not in ('-', '.') then
      return false;
    end if;
    v_npc_id := left(v_filename, 36);
    -- A finished scene keeps its own copy of the NPC, portrait path included
    return not exists (
      select 1
      from public.npcs n
      join public.scene_npcs sn on sn.npc_id = n.id
      join public.scenes s on s.id = sn.scene_id
      where n.id::text = v_npc_id
        and n.portrait_path = p_name
        and s.status in ('ready', 'active')
    ) and not public.is_history_portrait(p_name);
  end if;

  return false;
end;
$$;

-- As before, plus backgrounds, maps of open locations and maps of history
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
    -- Upload is INSERT ... RETURNING, which needs SELECT before the DB row exists. Deleting needs SELECT too,
    -- after the row and the location or scene of the file are gone.
    if public.can_insert_questroom_asset(p_bucket_id, p_name) or public.can_delete_questroom_asset(p_bucket_id, p_name) then
      return true;
    end if;

    if p_bucket_id = 'scene-photos' then
      return exists (
        select 1 from public.scene_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'location-maps' then
      return exists (
        select 1 from public.location_maps m where m.storage_path = p_name
      ) or public.is_history_map(p_name);
    elsif p_bucket_id = 'location-backgrounds' then
      return exists (
        select 1 from public.location_materials m where m.background_path = p_name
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
      select 1 from public.location_maps m
      where m.storage_path = p_name and public.can_see_location_map(m.id)
    );
  elsif p_bucket_id = 'location-backgrounds' then
    return exists (
      select 1 from public.location_materials m
      where m.background_path = p_name and public.is_location_open(m.location_id)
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

alter policy questroom_assets_select_guard on storage.objects using (
  not public.is_questroom_bucket(bucket_id)
  or (auth.role() = 'authenticated' and public.can_read_questroom_asset(bucket_id, name))
);
alter policy questroom_assets_insert_guard on storage.objects with check (
  not public.is_questroom_bucket(bucket_id)
  or (auth.role() = 'authenticated' and public.can_insert_questroom_asset(bucket_id, name))
);
alter policy questroom_assets_delete_guard on storage.objects using (
  not public.is_questroom_bucket(bucket_id)
  or (auth.role() = 'authenticated' and public.can_delete_questroom_asset(bucket_id, name))
);
alter policy questroom_assets_update_guard on storage.objects
using (not public.is_questroom_bucket(bucket_id)) with check (not public.is_questroom_bucket(bucket_id));
alter policy questroom_assets_select on storage.objects using (public.is_questroom_bucket(bucket_id));
alter policy questroom_assets_insert on storage.objects with check (public.is_questroom_bucket(bucket_id));
alter policy questroom_assets_delete on storage.objects using (public.is_questroom_bucket(bucket_id));
alter policy questroom_assets_select_participants on storage.objects using (
  not public.is_questroom_bucket(bucket_id) or (select public.current_profile_id()) is not null
);
