-- Photos of a location (docs/materials.md): the same in every scene of the location, next to the photos of the scene itself.
-- A new one is closed. The master opens it once, and players see it on the table in every scene of the location, and in
-- «Материалы» while the location is open there.

create table public.location_photos (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations (id) on delete cascade,
  storage_path text not null unique,
  caption text not null default '',
  is_open_to_players boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create index location_photos_location_order_idx on public.location_photos (location_id, sort_order);

-- What is open large on the table: shown_photo_at belongs to a photo of either kind
alter table public.scenes
  add column shown_location_photo_id uuid references public.location_photos (id) on delete set null;
create index scenes_shown_location_photo_id_idx on public.scenes (shown_location_photo_id);

-- ---------- who sees and changes what ----------

-- The row and the file of a photo follow the same rule
create function public.can_see_location_photo(p_photo_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.current_profile_id() is not null and exists (
    select from public.location_photos p
    where p.id = p_photo_id and p.is_open_to_players and (
      public.is_location_open(p.location_id)
      or exists (select from public.scenes s where s.location_id = p.location_id and s.status = 'active')
    )
  );
$$;

alter table public.location_photos enable row level security;
revoke all on public.location_photos from public, anon, authenticated;
-- Players get a photo only through set_location_photo_access, show_location_photo or move_scene_photo_to_location
grant select, delete on public.location_photos to authenticated;
grant insert (id, location_id, storage_path, caption, sort_order) on public.location_photos to authenticated;
grant update (caption, sort_order) on public.location_photos to authenticated;
create policy location_photos_read on public.location_photos for select to authenticated
  using ((select public.is_master()) or public.can_see_location_photo(id));
create policy location_photos_insert_master on public.location_photos for insert to authenticated
  with check ((select public.is_master()));
create policy location_photos_update_master on public.location_photos for update to authenticated
  using ((select public.is_master())) with check ((select public.is_master()));
create policy location_photos_delete_master on public.location_photos for delete to authenticated
  using ((select public.is_master()));

-- ---------- triggers ----------

-- Like the photos of the scene: nothing disappears from the table while the scene is on
create function public.prevent_delete_active_location_photo() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if exists (select from public.scenes s where s.location_id = old.location_id and s.status = 'active') then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Photo belongs to the active scene location' using errcode = 'P0001';
  end if;
  return old;
end;
$$;

-- The scene has moved to another location: its photo is no longer on the table
create function public.clear_shown_location_photo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.shown_location_photo_id is not null then
    new.shown_location_photo_id := null;
    new.shown_photo_at := null;
  end if;
  return new;
end;
$$;

create trigger location_photos_prevent_active_delete before delete on public.location_photos
  for each row execute function public.prevent_delete_active_location_photo();
create trigger scenes_clear_shown_location_photo before update of location_id on public.scenes
  for each row when (old.location_id is distinct from new.location_id)
  execute function public.clear_shown_location_photo();
-- An edited location goes first in the list; access does not count as an edit and only gives
-- the signal «read again», which an edit gives through location_materials
create trigger location_photos_added_or_removed after insert or delete on public.location_photos
  for each row execute function public.touch_location_materials();
create trigger location_photos_edited after update on public.location_photos
  for each row when (old.caption is distinct from new.caption or old.sort_order is distinct from new.sort_order)
  execute function public.touch_location_materials();
create trigger refresh_materials_on_photo_access after update on public.location_photos
  for each row when (old.is_open_to_players is distinct from new.is_open_to_players)
  execute function public.refresh_materials();

-- ---------- the master ----------
-- Everywhere the scene is locked before the photo, so that hiding and showing at once cannot wait for each other

create function public.set_location_photo_access(p_photo_id uuid, p_is_open boolean) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_master();
  perform from public.scenes where status = 'active' for update;
  update public.location_photos set is_open_to_players = p_is_open where id = p_photo_id;
  if not found then raise exception 'Photo not found' using errcode = 'P0002'; end if;
  -- A hidden photo leaves the screens it was shown on
  if not p_is_open then
    update public.scenes set shown_location_photo_id = null, shown_photo_at = null
    where shown_location_photo_id = p_photo_id;
  end if;
end;
$$;

-- Large for everyone at the table, and open to players from now on. show_scene_photo(null) takes it away.
create function public.show_location_photo(p_photo_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene public.scenes;
begin
  perform public.require_master();
  select * into v_scene from public.scenes where status = 'active' for update;
  if not found then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;
  update public.location_photos set is_open_to_players = true
  where id = p_photo_id and location_id = v_scene.location_id;
  if not found then
    raise exception 'The photo is not in the active scene' using errcode = '22023';
  end if;
  update public.scenes
  set shown_location_photo_id = p_photo_id, shown_photo_id = null, shown_photo_at = clock_timestamp(),
    shown_handout_id = null, shown_handout_at = null
  where id = v_scene.id;
end;
$$;

-- A photo of a scene becomes a photo of its location, with the same id: whoever has it open keeps it open.
-- The file is copied to p_storage_path before. A repeat after a lost answer changes nothing.
create function public.move_scene_photo_to_location(p_photo_id uuid, p_storage_path text) returns public.location_photos
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene public.scenes;
  v_photo public.scene_photos;
  v_moved public.location_photos;
begin
  perform public.require_master();
  select s.* into v_scene from public.scenes s
  where s.id = (select scene_id from public.scene_photos where id = p_photo_id) for update;
  select * into v_photo from public.scene_photos where id = p_photo_id for update;
  if not found then
    select * into v_moved from public.location_photos where id = p_photo_id;
    if found then return v_moved; end if;
    raise exception 'Photo not found' using errcode = 'P0002';
  end if;
  if v_scene.status = 'completed' then
    raise exception 'A completed scene keeps its photos' using errcode = '55000';
  end if;
  -- The location of the scene may have been changed meanwhile
  if p_storage_path is null or not starts_with(p_storage_path, 'locations/' || v_scene.location_id || '/') then
    raise exception 'The file belongs to another location' using errcode = '22023';
  end if;
  -- Before the scene starts players have not seen the photo yet, and it must not open to them by being moved
  insert into public.location_photos (id, location_id, storage_path, caption, is_open_to_players, sort_order)
  values (
    p_photo_id, v_scene.location_id, p_storage_path, v_photo.caption,
    v_scene.status = 'active' and not v_photo.hidden,
    (select coalesce(max(sort_order), -1) + 1 from public.location_photos where location_id = v_scene.location_id)
  ) returning * into v_moved;
  update public.scenes set shown_location_photo_id = p_photo_id, shown_photo_id = null
  where id = v_scene.id and shown_photo_id = p_photo_id;
  delete from public.scene_photos where id = p_photo_id;
  return v_moved;
end;
$$;

revoke all on function
  public.can_see_location_photo(uuid), public.prevent_delete_active_location_photo(),
  public.clear_shown_location_photo(), public.set_location_photo_access(uuid, boolean),
  public.show_location_photo(uuid), public.move_scene_photo_to_location(uuid, text)
from public, anon, authenticated;
grant execute on function
  public.can_see_location_photo(uuid), public.set_location_photo_access(uuid, boolean),
  public.show_location_photo(uuid), public.move_scene_photo_to_location(uuid, text)
to authenticated;

-- ---------- what existed before ----------

-- A photo of the scene takes the place of a photo of the location, and so does a handout
create or replace function public.show_scene_photo(p_photo_id uuid) RETURNS void
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_scene_id uuid;
begin
  if not public.is_master() then
    raise exception 'Only the master shows photos to everyone' using errcode = '42501';
  end if;
  select id into v_scene_id from public.scenes where status = 'active' for update;
  if v_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;
  if p_photo_id is not null then
    update public.scene_photos set hidden = false where id = p_photo_id and scene_id = v_scene_id;
    if not found then
      raise exception 'The photo is not in the active scene' using errcode = '22023';
    end if;
  end if;
  update public.scenes
  set shown_photo_id = p_photo_id, shown_location_photo_id = null,
    shown_photo_at = case when p_photo_id is not null then clock_timestamp() end,
    shown_handout_id = null, shown_handout_at = null
  where id = v_scene_id;
end;
$$;

create or replace function public.show_handout_on_table(p_handout_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_scene_id uuid;
begin
  perform public.require_master();
  if p_handout_id is not null then
    perform public.lock_handout(p_handout_id);
  end if;
  select id into v_scene_id from public.scenes where status = 'active' for update;
  if v_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;
  if p_handout_id is null then
    update public.scenes set shown_handout_id = null, shown_handout_at = null where id = v_scene_id;
    return;
  end if;
  -- The access first: the player hears about the scene and reads the handout
  insert into public.handout_access (handout_id, profile_id)
  select p_handout_id, id from public.profiles where id <> 'master' and archived_at is null
  on conflict do nothing;
  update public.scenes
  set shown_handout_id = p_handout_id, shown_handout_at = clock_timestamp(), shown_photo_id = null,
    shown_location_photo_id = null, shown_photo_at = null
  where id = v_scene_id;
end;
$$;

create or replace function public.clear_shown_photo() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.shown_photo_id := null;
  new.shown_location_photo_id := null;
  new.shown_photo_at := null;
  new.shown_handout_id := null;
  new.shown_handout_at := null;
  return new;
end;
$$;

-- Except when it is moving to the location: by then the photo of the location is there
create or replace function public.prevent_delete_active_photo() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if exists (
    select 1 from public.scenes s
    where s.id = old.scene_id and s.status = 'active'
  ) and not exists (select from public.location_photos where id = old.id) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Photo belongs to an active scene'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

-- The snapshot also remembers which photos the location had. They are not kept: a deleted one leaves history too.
create or replace function public.complete_active_scene() RETURNS uuid
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_master_notes text;
  v_location jsonb;
  v_map jsonb;
  v_photos jsonb;
  v_location_photos jsonb;
  v_npcs jsonb;
  v_snapshot jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can complete a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if v_state.active_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = v_state.active_scene_id and status = 'active'
  for update;

  if not found then
    raise exception 'Active scene state is inconsistent' using errcode = '55000';
  end if;

  select to_jsonb(l) into v_location
  from public.locations l where l.id = v_scene.location_id;

  select to_jsonb(m) into v_map
  from public.location_maps m
  where m.id = coalesce(v_state.active_map_id, v_scene.selected_map_id);

  select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order, p.id), '[]'::jsonb)
  into v_photos
  from public.scene_photos p
  where p.scene_id = v_scene.id;

  select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order, p.id), '[]'::jsonb)
  into v_location_photos
  from public.location_photos p
  where p.location_id = v_scene.location_id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('npc_id', n.id, 'npc', to_jsonb(n) || jsonb_build_object('alias', public.alias(n)))
      order by coalesce(nullif(n.name, ''), public.alias(n)), n.id
    ),
    '[]'::jsonb
  )
  into v_npcs
  from public.scene_npcs sn
  join public.npcs n on n.id = sn.npc_id
  where sn.scene_id = v_scene.id;

  select content into v_master_notes
  from public.scene_master_notes
  where scene_id = v_scene.id;

  v_snapshot := jsonb_build_object(
    'scene', to_jsonb(v_scene) || jsonb_build_object(
      'status', 'completed',
      'completed_at', now(),
      'selected_map_id', coalesce(v_state.active_map_id, v_scene.selected_map_id),
      'scene_line_text', v_state.scene_line_text
    ),
    'location', v_location,
    'selected_map', v_map,
    'scene_line_text', v_state.scene_line_text,
    'photos', v_photos,
    'location_photos', v_location_photos,
    'npcs', v_npcs,
    'master_notes', coalesce(v_master_notes, '')
  );

  insert into public.scene_history_snapshots (scene_id, snapshot)
  values (v_scene.id, v_snapshot)
  on conflict (scene_id) do update
  set snapshot = excluded.snapshot,
      created_at = now();

  update public.scenes
  set status = 'completed',
      completed_at = now(),
      selected_map_id = coalesce(v_state.active_map_id, v_scene.selected_map_id),
      scene_line_text = v_state.scene_line_text
  where id = v_scene.id;

  update public.table_state
  set active_scene_id = null,
      active_map_id = null,
      scene_line_text = ''
  where id = 1;

  return v_scene.id;
end;
$$;

-- ---------- a location has photos instead of a background ----------

-- Nobody has uploaded a background yet. If somebody does before this runs, stop instead of losing the picture.
do $$
begin
  if exists (select from public.location_materials where background_path is not null)
    or exists (select from storage.objects where bucket_id = 'location-backgrounds') then
    raise exception 'A location has a background: move it to the photos first';
  end if;
end;
$$;
drop trigger location_materials_edited on public.location_materials;
alter table public.location_materials drop column background_path;
create trigger location_materials_edited before update on public.location_materials for each row
  when (old.description is distinct from new.description) execute function public.set_location_materials_updated_at();
-- Storage refuses to delete from its tables without this setting
select set_config('storage.allow_delete_query', 'true', true);
delete from storage.buckets where id = 'location-backgrounds';
select set_config('storage.allow_delete_query', 'false', true);

-- ---------- files ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('location-photos', 'location-photos', false, 51200, array['image/jpeg', 'image/png', 'image/webp']);

create or replace function public.is_questroom_bucket(p_bucket_id text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
  select p_bucket_id in ('scene-photos', 'location-maps', 'portraits', 'world-images', 'handout-images',
    'location-photos');
$$;

create or replace function public.can_insert_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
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
  elsif p_bucket_id in ('location-maps', 'location-photos') then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.locations l where l.id::text = v_folders[2]
      );
  elsif p_bucket_id = 'world-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'articles'
      and storage.filename(p_name) <> ''
      and exists (
        select 1 from public.world_articles a where a.id::text = v_folders[2]
      );
  elsif p_bucket_id = 'handout-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'handouts'
      and v_folders[2] ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'
      and storage.filename(p_name) <> '';
  elsif p_bucket_id = 'portraits' then
    return coalesce(array_length(v_folders, 1), 0) = 1
      and v_folders[1] = 'npcs'
      and storage.filename(p_name) <> '';
  end if;

  return false;
end;
$$;

create or replace function public.can_delete_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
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
  elsif p_bucket_id = 'location-photos' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and not exists (select 1 from public.location_photos p where p.storage_path = p_name);
  elsif p_bucket_id = 'world-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'articles'
      and not exists (select 1 from public.world_articles a where a.image_path = p_name);
  elsif p_bucket_id = 'handout-images' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'handouts'
      and not exists (select 1 from public.handouts h where h.image_path = p_name);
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

create or replace function public.can_read_questroom_asset(p_bucket_id text, p_name text) RETURNS boolean
    LANGUAGE plpgsql STABLE SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public', 'storage'
    AS $$
begin
  if auth.role() is distinct from 'authenticated' or public.current_profile_id() is null then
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
    elsif p_bucket_id = 'location-photos' then
      return exists (
        select 1 from public.location_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'world-images' then
      return exists (
        select 1 from public.world_articles a where a.image_path = p_name
      );
    elsif p_bucket_id = 'handout-images' then
      return exists (
        select 1 from public.handouts h where h.image_path = p_name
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
  elsif p_bucket_id = 'location-photos' then
    return exists (
      select 1 from public.location_photos p
      where p.storage_path = p_name and public.can_see_location_photo(p.id)
    );
  elsif p_bucket_id = 'world-images' then
    return public.current_profile_id() is not null and exists (
      select 1 from public.world_articles a where a.image_path = p_name and a.is_open_to_players
    );
  elsif p_bucket_id = 'handout-images' then
    return exists (
      select 1 from public.handouts h where h.image_path = p_name and public.can_see_handout(h.id)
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
