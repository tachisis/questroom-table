-- A scene does not hide its map any more (20261224000500_one_map_access.sql).
-- Applied after the deploy: the previous version of the site reads and writes the column.
create or replace function public.copy_scene(p_scene_id uuid, p_location_id uuid DEFAULT NULL::uuid) RETURNS jsonb
    LANGUAGE plpgsql SECURITY DEFINER
    SET search_path TO 'pg_catalog', 'public'
    AS $_$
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

  insert into public.scenes (title, location_id, selected_map_id, scene_line_text)
  values (
    v_title, v_location_id, v_map_id,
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
$_$;

drop trigger refresh_materials_on_scene on public.scenes;
alter table public.scenes drop column map_hidden;
-- The map on the table decides which maps players see
create trigger refresh_materials_on_scene after update on public.scenes
  for each row when (
    (old.status = 'active' or new.status = 'active')
    and (
      old.status is distinct from new.status
      or old.location_id is distinct from new.location_id
      or old.selected_map_id is distinct from new.selected_map_id
    )
  )
  execute function public.refresh_materials();
