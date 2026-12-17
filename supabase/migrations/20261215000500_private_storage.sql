insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('scene-photos', 'scene-photos', false, 51200, array['image/jpeg', 'image/png', 'image/webp']),
  ('location-maps', 'location-maps', false, 71680, array['image/jpeg', 'image/png', 'image/webp']),
  ('portraits', 'portraits', false, 51200, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set name = excluded.name,
    public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create function public.can_read_questroom_asset(p_bucket_id text, p_name text)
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
    );
  elsif p_bucket_id = 'portraits' then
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

create function public.can_insert_questroom_asset(p_bucket_id text, p_name text)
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
  elsif p_bucket_id = 'location-maps' then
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

create function public.can_delete_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
declare
  v_folders text[] := storage.foldername(p_name);
  v_location_id text;
  v_scene_id text;
  v_npc_id text;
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
    v_location_id := v_folders[2];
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
            where s.selected_map_id = m.id and s.status in ('ready', 'completed')
          )
        )
    );
  elsif p_bucket_id = 'portraits' then
    if coalesce(array_length(v_folders, 1), 0) <> 1
      or v_folders[1] <> 'npcs' then
      return false;
    end if;
    v_npc_id := split_part(storage.filename(p_name), '.', 1);
    return not exists (
      select 1
      from public.npcs n
      join public.scene_npcs sn on sn.npc_id = n.id
      join public.scenes s on s.id = sn.scene_id
      where n.id::text = v_npc_id
        and n.portrait_path = p_name
        and s.status in ('ready', 'active', 'completed')
    );
  end if;

  return false;
end;
$$;

revoke all on function public.can_read_questroom_asset(text, text) from public;
revoke all on function public.can_insert_questroom_asset(text, text) from public;
revoke all on function public.can_delete_questroom_asset(text, text) from public;
grant execute on function public.can_read_questroom_asset(text, text) to anon, authenticated;
grant execute on function public.can_insert_questroom_asset(text, text) to anon, authenticated;
grant execute on function public.can_delete_questroom_asset(text, text) to anon, authenticated;

grant select, insert, delete on storage.objects to authenticated;

-- Restrictive policies keep any pre-existing broad Storage policy from exposing these buckets.
create policy questroom_assets_select_guard
on storage.objects as restrictive for select to public
using (
  bucket_id not in ('scene-photos', 'location-maps', 'portraits')
  or (
    auth.role() = 'authenticated'
    and public.can_read_questroom_asset(bucket_id, name)
  )
);

create policy questroom_assets_insert_guard
on storage.objects as restrictive for insert to public
with check (
  bucket_id not in ('scene-photos', 'location-maps', 'portraits')
  or (
    auth.role() = 'authenticated'
    and public.can_insert_questroom_asset(bucket_id, name)
  )
);

create policy questroom_assets_delete_guard
on storage.objects as restrictive for delete to public
using (
  bucket_id not in ('scene-photos', 'location-maps', 'portraits')
  or (
    auth.role() = 'authenticated'
    and public.can_delete_questroom_asset(bucket_id, name)
  )
);

create policy questroom_assets_update_guard
on storage.objects as restrictive for update to public
using (bucket_id not in ('scene-photos', 'location-maps', 'portraits'))
with check (bucket_id not in ('scene-photos', 'location-maps', 'portraits'));

create policy questroom_assets_select
on storage.objects for select to authenticated
using (bucket_id in ('scene-photos', 'location-maps', 'portraits'));

create policy questroom_assets_insert
on storage.objects for insert to authenticated
with check (bucket_id in ('scene-photos', 'location-maps', 'portraits'));

create policy questroom_assets_delete
on storage.objects for delete to authenticated
using (bucket_id in ('scene-photos', 'location-maps', 'portraits'));
