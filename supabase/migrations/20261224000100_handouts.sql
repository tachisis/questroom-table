-- «Находки» and «Вещи» (docs/finds.md): what the master hands out to players. A handout is either a text or one picture.
-- Players see a handout that the master opened to them, that their character has, or that its owner shows to them.
-- Clients write only through the functions below.

create table public.handouts (
  id uuid primary key default gen_random_uuid(),
  title text not null check (btrim(title, E' \t\r\n') <> ''),
  body text check (btrim(body, E' \t\r\n') <> ''),
  image_path text unique,
  image_caption text check (btrim(image_caption, E' \t\r\n') <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint handouts_one_content check (num_nonnulls(body, image_path) = 1),
  constraint handouts_caption_needs_image check (image_caption is null or image_path is not null)
);

-- Whom the master opened it to
create table public.handout_access (
  handout_id uuid not null references public.handouts (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (handout_id, profile_id)
);

-- Whose character has it: one owner at most
create table public.handout_owners (
  handout_id uuid primary key references public.handouts (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  received_at timestamptz not null default now(),
  seen_at timestamptz
);

-- Whom the owner shows it to
create table public.handout_shows (
  handout_id uuid not null references public.handouts (id) on delete cascade,
  profile_id text not null references public.profiles (id) on delete cascade,
  shown_at timestamptz not null default now(),
  seen_at timestamptz,
  primary key (handout_id, profile_id)
);

create table public.handout_master_notes (
  handout_id uuid primary key references public.handouts (id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create index handout_access_profile_id_idx on public.handout_access (profile_id);
create index handout_owners_profile_id_idx on public.handout_owners (profile_id);
create index handout_shows_profile_id_idx on public.handout_shows (profile_id);

-- What is open large on the table, next to the same columns of a photo
alter table public.scenes
  add column shown_handout_id uuid references public.handouts (id) on delete set null,
  add column shown_handout_at timestamptz;
create index scenes_shown_handout_id_idx on public.scenes (shown_handout_id);

-- ---------- who sees what ----------

-- Security definer: the policies of the tables ask about each other
create function public.is_handout_owner(p_handout_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select exists (
    select from public.handout_owners
    where handout_id = p_handout_id and profile_id = public.current_profile_id()
  );
$$;

create function public.can_see_handout(p_handout_id uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, public as $$
  select public.is_master() or public.is_handout_owner(p_handout_id) or exists (
    select from public.handout_access
    where handout_id = p_handout_id and profile_id = public.current_profile_id()
  ) or exists (
    select from public.handout_shows
    where handout_id = p_handout_id and profile_id = public.current_profile_id()
  );
$$;

alter table public.handouts enable row level security;
alter table public.handout_access enable row level security;
alter table public.handout_owners enable row level security;
alter table public.handout_shows enable row level security;
alter table public.handout_master_notes enable row level security;
-- Every right is given explicitly, whatever the default privileges of the database are
revoke all on public.handouts, public.handout_access, public.handout_owners, public.handout_shows,
  public.handout_master_notes from anon, authenticated;
grant select on public.handouts, public.handout_access, public.handout_owners, public.handout_shows,
  public.handout_master_notes to authenticated;

create policy handouts_read on public.handouts for select to authenticated
  using ((select public.is_master()) or public.can_see_handout(id));
create policy handout_access_read on public.handout_access for select to authenticated
  using ((select public.is_master()) or profile_id = (select public.current_profile_id()));
-- The one it is shown to reads whose it is, but not who else looks at it
create policy handout_owners_read on public.handout_owners for select to authenticated
  using (
    (select public.is_master()) or profile_id = (select public.current_profile_id())
    or exists (
      select from public.handout_shows s
      where s.handout_id = handout_owners.handout_id and s.profile_id = (select public.current_profile_id())
    )
  );
create policy handout_shows_read on public.handout_shows for select to authenticated
  using (
    (select public.is_master()) or profile_id = (select public.current_profile_id())
    or public.is_handout_owner(handout_id)
  );
create policy handout_master_notes_read on public.handout_master_notes for select to authenticated
  using ((select public.is_master()));

-- ---------- the signal «read again» ----------
-- Notes of the master are left out: players must not hear about them.

create trigger refresh_materials_on_change after insert or update or delete on public.handouts
  for each statement execute function public.refresh_materials();
create trigger refresh_materials_on_change after insert or update or delete on public.handout_access
  for each statement execute function public.refresh_materials();
create trigger refresh_materials_on_change after insert or update or delete on public.handout_owners
  for each statement execute function public.refresh_materials();
create trigger refresh_materials_on_change after insert or update or delete on public.handout_shows
  for each statement execute function public.refresh_materials();

-- ---------- the master ----------

create function public.require_master() returns void
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if not public.is_master() then
    raise exception 'Only the master may do this' using errcode = '42501';
  end if;
end;
$$;

-- Everything that changes a handout or who has it takes this lock first, so two changes at once do not mix
create function public.lock_handout(p_handout_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform from public.handouts where id = p_handout_id for update;
  if not found then
    -- HTTP 400; P0002 would be a 500, which the client takes for a lost connection
    raise exception 'The handout is gone' using errcode = '22023';
  end if;
end;
$$;

create function public.check_handout_recipients(p_profile_ids text[]) returns void
language plpgsql stable security definer set search_path = pg_catalog, public as $$
begin
  if exists (
    select from unnest(p_profile_ids) as r (id)
    where not exists (
      select from public.profiles p where p.id = r.id and p.id <> 'master' and p.archived_at is null
    )
  ) then
    raise exception 'Only players in the game can get a handout' using errcode = '22023';
  end if;
end;
$$;

-- The client makes the id: the picture is uploaded to its folder first, and a repeated save makes no second handout.
-- p_is_new: only a new one is created. A form that was open while the handout was deleted must not bring it back.
create function public.save_handout(
  p_id uuid, p_title text, p_body text, p_image_path text, p_image_caption text, p_notes text,
  p_is_new boolean
) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_master();
  if p_image_path is not null and not starts_with(p_image_path, 'handouts/' || p_id || '/') then
    raise exception 'The picture belongs to another handout' using errcode = '22023';
  end if;
  if p_is_new is not true then
    perform public.lock_handout(p_id);
  end if;
  insert into public.handouts as h (id, title, body, image_path, image_caption)
  values (
    p_id, btrim(p_title, E' \t\r\n'), nullif(p_body, ''), p_image_path,
    nullif(btrim(p_image_caption, E' \t\r\n'), '')
  )
  on conflict (id) do update
  set title = excluded.title, body = excluded.body, image_path = excluded.image_path,
    image_caption = excluded.image_caption, updated_at = now()
  where (h.title, h.body, h.image_path, h.image_caption)
    is distinct from (excluded.title, excluded.body, excluded.image_path, excluded.image_caption);
  insert into public.handout_master_notes (handout_id, content) values (p_id, coalesce(p_notes, ''))
  on conflict (handout_id) do update set content = excluded.content, updated_at = now();
end;
$$;

create function public.delete_handout(p_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_master();
  delete from public.handouts where id = p_id;
end;
$$;

-- An empty list closes it for everyone, on the table too. Otherwise a removed player keeps the access until the return.
create function public.set_handout_access(p_handout_id uuid, p_profile_ids text[]) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_ids text[] := coalesce(p_profile_ids, '{}');
begin
  perform public.require_master();
  perform public.lock_handout(p_handout_id);
  perform public.check_handout_recipients(v_ids);
  if cardinality(v_ids) = 0 then
    update public.scenes set shown_handout_id = null, shown_handout_at = null where shown_handout_id = p_handout_id;
  end if;
  delete from public.handout_access
  where handout_id = p_handout_id and profile_id <> all (v_ids)
    and (cardinality(v_ids) = 0 or not public.is_archived_profile(profile_id));
  insert into public.handout_access (handout_id, profile_id)
  select distinct p_handout_id, r.id from unnest(v_ids) as r (id)
  on conflict do nothing;
end;
$$;

-- Large for everyone at the table, and open to every player from now on. Null takes it away.
create function public.show_handout_on_table(p_handout_id uuid) returns void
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
  set shown_handout_id = p_handout_id, shown_handout_at = clock_timestamp(), shown_photo_id = null, shown_photo_at = null
  where id = v_scene_id;
end;
$$;

-- A new owner shows it to nobody yet
create function public.move_handout(p_handout_id uuid, p_profile_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  if exists (
    select from public.handout_owners where handout_id = p_handout_id and profile_id = p_profile_id
  ) then
    return;
  end if;
  delete from public.handout_shows where handout_id = p_handout_id;
  delete from public.handout_owners where handout_id = p_handout_id;
  if p_profile_id is not null then
    perform public.check_handout_recipients(array[p_profile_id]);
    insert into public.handout_owners (handout_id, profile_id) values (p_handout_id, p_profile_id);
  end if;
end;
$$;

-- Null takes it back
create function public.set_handout_owner(p_handout_id uuid, p_profile_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_master();
  perform public.lock_handout(p_handout_id);
  perform public.move_handout(p_handout_id, p_profile_id);
end;
$$;

create function public.stop_handout_show(p_handout_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.require_master();
  perform public.lock_handout(p_handout_id);
  delete from public.handout_shows where handout_id = p_handout_id;
end;
$$;

-- ---------- the player ----------

-- Refuses alike for a handout of somebody else and for one that does not exist
create function public.lock_own_handout(p_handout_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform from public.handouts where id = p_handout_id for update;
  if not public.is_handout_owner(p_handout_id) then
    raise exception 'You do not have this handout' using errcode = '42501';
  end if;
end;
$$;

create function public.transfer_handout(p_handout_id uuid, p_to_profile_id text) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
begin
  perform public.lock_own_handout(p_handout_id);
  if p_to_profile_id is null or p_to_profile_id = public.current_profile_id() then
    raise exception 'Choose another player' using errcode = '22023';
  end if;
  perform public.move_handout(p_handout_id, p_to_profile_id);
end;
$$;

-- An empty list stops the showing. The seen marks of those who stay are kept.
create function public.show_own_handout(p_handout_id uuid, p_profile_ids text[]) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_ids text[] := coalesce(p_profile_ids, '{}');
begin
  perform public.lock_own_handout(p_handout_id);
  perform public.check_handout_recipients(v_ids);
  if public.current_profile_id() = any (v_ids) then
    raise exception 'Choose other players' using errcode = '22023';
  end if;
  delete from public.handout_shows where handout_id = p_handout_id and profile_id <> all (v_ids);
  insert into public.handout_shows (handout_id, profile_id)
  select distinct p_handout_id, r.id from unnest(v_ids) as r (id)
  on conflict do nothing;
end;
$$;

create function public.mark_handout_seen(p_handout_id uuid) returns void
language plpgsql security definer set search_path = pg_catalog, public as $$
declare
  v_profile text := public.current_profile_id();
begin
  if v_profile is null then
    raise exception 'Only a participant may do this' using errcode = '42501';
  end if;
  -- Nothing to mark: no update, no signal to everyone
  if exists (select from public.handout_access where handout_id = p_handout_id and profile_id = v_profile and seen_at is null) then
    update public.handout_access set seen_at = now()
    where handout_id = p_handout_id and profile_id = v_profile and seen_at is null;
  end if;
  if exists (select from public.handout_owners where handout_id = p_handout_id and profile_id = v_profile and seen_at is null) then
    update public.handout_owners set seen_at = now()
    where handout_id = p_handout_id and profile_id = v_profile and seen_at is null;
  end if;
  if exists (select from public.handout_shows where handout_id = p_handout_id and profile_id = v_profile and seen_at is null) then
    update public.handout_shows set seen_at = now()
    where handout_id = p_handout_id and profile_id = v_profile and seen_at is null;
  end if;
end;
$$;

-- ---------- rights ----------

revoke all on function
  public.is_handout_owner(uuid), public.can_see_handout(uuid), public.require_master(), public.lock_handout(uuid),
  public.check_handout_recipients(text[]), public.move_handout(uuid, text), public.lock_own_handout(uuid),
  public.save_handout(uuid, text, text, text, text, text, boolean), public.delete_handout(uuid),
  public.set_handout_access(uuid, text[]), public.show_handout_on_table(uuid), public.set_handout_owner(uuid, text),
  public.stop_handout_show(uuid), public.transfer_handout(uuid, text), public.show_own_handout(uuid, text[]),
  public.mark_handout_seen(uuid)
from public, anon, authenticated;
-- The helpers of the functions above stay closed
grant execute on function
  public.is_handout_owner(uuid), public.can_see_handout(uuid),
  public.save_handout(uuid, text, text, text, text, text, boolean), public.delete_handout(uuid),
  public.set_handout_access(uuid, text[]), public.show_handout_on_table(uuid), public.set_handout_owner(uuid, text),
  public.stop_handout_show(uuid), public.transfer_handout(uuid, text), public.show_own_handout(uuid, text[]),
  public.mark_handout_seen(uuid)
to authenticated;

-- ---------- what existed before ----------

-- A photo takes the place of the handout on the table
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
  set shown_photo_id = p_photo_id, shown_photo_at = case when p_photo_id is not null then clock_timestamp() end,
    shown_handout_id = null, shown_handout_at = null
  where id = v_scene_id;
end;
$$;

-- A finished scene shows nothing, and neither does the same scene restored from history
create or replace function public.clear_shown_photo() RETURNS trigger
    LANGUAGE plpgsql
    SET search_path TO ''
    AS $$
begin
  new.shown_photo_id := null;
  new.shown_photo_at := null;
  new.shown_handout_id := null;
  new.shown_handout_at := null;
  return new;
end;
$$;

-- What a removed player was showing to others is closed. The access and the things stay for the return.
create or replace function public.apply_profile_archiving() RETURNS trigger
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $$
begin
  if new.archived_at is not null then
    delete from public.roll_requests where profile_id = new.id;
    delete from public.handout_shows s using public.handout_owners o
    where o.handout_id = s.handout_id and o.profile_id = new.id;
  end if;
  return null;
end;
$$;

-- ---------- pictures ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('handout-images', 'handout-images', false, 71680, array['image/jpeg', 'image/png', 'image/webp']);

create or replace function public.is_questroom_bucket(p_bucket_id text) RETURNS boolean
    LANGUAGE sql IMMUTABLE
    SET search_path TO 'pg_catalog'
    AS $$
  select p_bucket_id in ('scene-photos', 'location-maps', 'portraits', 'location-backgrounds', 'world-images', 'handout-images');
$$;

-- The picture is uploaded before the first save, so the handout may not exist yet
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
  elsif p_bucket_id in ('location-maps', 'location-backgrounds') then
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
  elsif p_bucket_id = 'location-backgrounds' then
    return coalesce(array_length(v_folders, 1), 0) = 2
      and v_folders[1] = 'locations'
      and not exists (select 1 from public.location_materials m where m.background_path = p_name);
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
    elsif p_bucket_id = 'location-backgrounds' then
      return exists (
        select 1 from public.location_materials m where m.background_path = p_name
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
  elsif p_bucket_id = 'location-backgrounds' then
    return exists (
      select 1 from public.location_materials m
      where m.background_path = p_name and public.is_location_open(m.location_id)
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
