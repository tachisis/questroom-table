-- A completed scene no longer locks the NPCs, locations and maps it used: its history comes
-- from scene_history_snapshots, which keeps its own copy of them. Deleting still follows the
-- old rules (an NPC or a map that a scene points to cannot be deleted).

drop policy npcs_update_without_history on public.npcs;
create policy npcs_update_master
on public.npcs for update to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

drop policy locations_update_without_history on public.locations;
create policy locations_update_master
on public.locations for update to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

-- Maps of the location on the table still wait for the scene to end
drop policy location_maps_update_without_history on public.location_maps;
create policy location_maps_update_outside_active_scene
on public.location_maps for update to authenticated
using (
  (select public.is_master())
  and not exists (
    select 1 from public.scenes s
    where s.location_id = location_maps.location_id and s.status = 'active'
  )
)
with check (
  (select public.is_master())
  and not exists (
    select 1 from public.scenes s
    where s.location_id = location_maps.location_id and s.status = 'active'
  )
);

-- A portrait that a history snapshot shows: the file stays readable to the master and is not deleted
create function public.is_history_portrait(p_name text)
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.scene_history_snapshots h,
      jsonb_array_elements(h.snapshot -> 'npcs') item
    where item #>> '{npc,portrait_path}' = p_name
  );
$$;
revoke all on function public.is_history_portrait(text) from public, anon, authenticated;

-- The snapshot also keeps the alias: an NPC without a full name is shown by it
create or replace function public.complete_active_scene()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_master_notes text;
  v_location jsonb;
  v_map jsonb;
  v_photos jsonb;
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

-- Catalog saves: no history check any more
create or replace function public.save_character_dossier(payload jsonb) returns uuid language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  d public.character_dossiers;
  full_name text := regexp_replace(payload->>'name','^[[:space:]]+|[[:space:]]+$','','g');
  nickname text := regexp_replace(payload->>'alias','^[[:space:]]+|[[:space:]]+$','','g');
  photo text := payload->>'portrait_path';
  job text := payload->>'occupation';
  item jsonb;
  secret_id_new uuid;
  sequence_number integer := 0;
  old_secrets jsonb;

  linked uuid[];
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if coalesce(full_name,'')='' and coalesce(nickname,'')='' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  full_name := coalesce(full_name,'');
  nickname := coalesce(nickname,'');
  if payload->>'id' is null then
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then payload->>'npc_id' else '' end, true);
    insert into public.npcs(id,name,occupation,portrait_path)
      values((payload->>'npc_id')::uuid,full_name,job,photo);
    select * into strict d from public.character_dossiers where npc_id=(payload->>'npc_id')::uuid;
  else
    select * into strict d from public.character_dossiers where id=(payload->>'id')::uuid for update;
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then d.npc_id::text else '' end, true);
    if d.npc_id is not null then
      update public.npcs set name=full_name,occupation=job,portrait_path=photo
        where id=d.npc_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    else
      update public.characters set name=full_name,occupation=job,portrait_path=photo
        where profile_id=d.profile_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    end if;
  end if;
  update public.character_dossiers set alias=nickname,role_description=payload->>'role_description',
    age=payload->>'age',status=payload->>'status',biography=payload->>'biography',updated_at=now()
    where id=d.id and (alias,role_description,age,status,biography) is distinct from
      (nickname,payload->>'role_description',payload->>'age',payload->>'status',payload->>'biography');
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  if d.alias is distinct from nickname then
    -- The scene editor and the table listen to their own tables: touch the row so they reread the alias.
    update public.npcs set updated_at=now() where id=d.npc_id;
    update public.characters set updated_at=now() where profile_id=d.profile_id;
  end if;

  perform set_config('questroom.npc_with_alias', '', true);
  linked := array(select value::uuid from jsonb_array_elements_text(payload->'relations') order by 1);
  if linked <> array(select case when first_id=d.id then second_id else first_id end
    from public.character_relations where d.id in(first_id,second_id) order by 1) then
    delete from public.character_relations where d.id in(first_id,second_id);
    insert into public.character_relations select least(d.id,x),greatest(d.id,x) from unnest(linked) x;
    update public.character_refresh set revision = gen_random_uuid() where true;
  end if;

  old_secrets := public.read_character_secrets(d.id);
  if payload ? 'original_secrets' and old_secrets is distinct from payload->'original_secrets' then
    raise exception 'Secret access changed';
  end if;
  if old_secrets is distinct from payload->'secrets' then
    if jsonb_typeof(payload->'secrets') is distinct from 'array' then raise exception 'Missing secrets'; end if;

    delete from public.character_secrets where dossier_id=d.id;
    for item in select value from jsonb_array_elements(payload->'secrets') loop
      sequence_number := sequence_number+1;
      insert into public.character_secrets(dossier_id,body,visibility,position)
        values(d.id,item->>'body',item->>'visibility',sequence_number) returning id into secret_id_new;
      if item->>'visibility'='selected' then
        insert into public.character_secret_readers
          select distinct secret_id_new, c.profile_id
          from jsonb_array_elements_text(item->'readers') r join public.characters c on c.profile_id = r.value
          where c.profile_id <> 'master';
        if not found then raise exception 'Missing secret recipients'; end if;
        if exists (select from jsonb_array_elements_text(item->'readers') r
          where r.value = 'master' or not exists (select from public.characters c where c.profile_id = r.value)) then
          raise exception 'Unknown secret recipient';
        end if;
      end if;
    end loop;
    update public.character_refresh set revision=gen_random_uuid()
      where recipient='master' or
        array(select value->>'body' from jsonb_array_elements(old_secrets)
          where value->>'visibility'='all' or (value->'readers') ? recipient)
        is distinct from
        array(select value->>'body' from jsonb_array_elements(public.read_character_secrets(d.id))
          where value->>'visibility'='all' or (value->'readers') ? recipient);
  end if;
  return d.id;
end;
$$;

create or replace function public.save_scene_editor_npc(
  p_id uuid, p_name text, p_alias text, p_occupation text,
  p_sleep smallint, p_hunger smallint, p_physical smallint, p_mental smallint
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  full_name text := btrim(coalesce(p_name, ''));
  nickname text := btrim(coalesce(p_alias, ''));
  npc_key uuid := coalesce(p_id, gen_random_uuid());
  saved public.npcs;
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if full_name = '' and nickname = '' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  perform set_config('questroom.npc_with_alias', case when nickname <> '' then npc_key::text else '' end, true);
  if p_id is null then
    insert into public.npcs(id, name, occupation, sleep, hunger, physical, mental)
      values (npc_key, full_name, btrim(coalesce(p_occupation, '')), p_sleep, p_hunger, p_physical, p_mental)
      returning * into saved;
  else
    update public.npcs set name = full_name, occupation = btrim(coalesce(p_occupation, '')),
      sleep = p_sleep, hunger = p_hunger, physical = p_physical, mental = p_mental
      where id = p_id returning * into saved;
    if not found then raise exception 'NPC not found' using errcode = 'P0002'; end if;
  end if;
  perform set_config('questroom.npc_with_alias', '', true);
  update public.character_dossiers set alias = nickname, updated_at = now()
    where npc_id = saved.id and alias is distinct from nickname;
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  return to_jsonb(saved) || jsonb_build_object('alias', nickname);
end;
$$;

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
      exists (select 1 from public.characters c where c.portrait_path = p_name) or
      exists (select 1 from public.npcs n where n.portrait_path = p_name)
    );
  end if;
  return false;
end;
$$;

create or replace function public.can_delete_questroom_asset(p_bucket_id text, p_name text)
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
