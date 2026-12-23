-- Run in a test database after 20261223000300_location_materials.sql. All fixture writes are rolled back.
-- Access to locations, completed scenes without a location and copies of scenes (docs/materials.md), called the way
-- the browser calls them. No scene may be active before the start.
begin;
create function pg_temp.act_as(p_profile text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', current_setting('test.' || p_profile), true),
    set_config('request.jwt.claims', json_build_object('sub', current_setting('test.' || p_profile), 'role', 'authenticated')::text, true);
$$;
-- The error code of a call that must fail
create function pg_temp.refused(p_call text) returns text language plpgsql as $$
begin
  execute p_call;
  return 'allowed';
exception when others then return sqlstate;
end;
$$;
insert into auth.users (id, email) values (gen_random_uuid(), 'sql-check-1@example.test');
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_1', 'Проверка 1', u.email, u.id, (select max(position) from public.profiles) + 1
  from auth.users as u where u.email = 'sql-check-1@example.test';
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('test.nobody', gen_random_uuid()::text, true);
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

do $$
declare
  v_location uuid;
  v_other uuid;
  v_maps uuid[];
  v_path text;
  v_background text;
  v_scene uuid;
  v_npcs uuid[];
  v_copy jsonb;
  v_revision uuid;
  v_updated timestamptz;
begin
  -- ---------- a new location is closed ----------
  perform pg_temp.act_as('master');
  v_location := public.save_location(null, ' Проверка локации ', 'Описание', 'Секрет');
  assert (select title from public.locations where id = v_location) = 'Проверка локации', 'title is trimmed';
  assert exists (select from public.location_materials where location_id = v_location and is_in_materials
    and not is_open_to_players and description = 'Описание'), 'a new location is closed';
  assert (select content from public.location_master_notes where location_id = v_location) = 'Секрет', 'notes';
  assert pg_temp.refused($q$select public.save_location(null, '  ', '', '')$q$) = '23514', 'empty title';
  assert pg_temp.refused(format('update public.location_materials set description = ''x'' where location_id = %L', v_location)) = '42501',
    'description only through the function';
  v_path := 'locations/' || v_location || '/' || gen_random_uuid() || '.webp';
  insert into public.location_maps (location_id, label, storage_path, sort_order)
  values (v_location, 'Карта 1', v_path, 0), (v_location, 'Карта 2', v_path || '2', 1);
  select array_agg(id order by sort_order) into v_maps from public.location_maps where location_id = v_location;
  v_background := 'locations/' || v_location || '/background.webp';
  update public.location_materials set background_path = v_background where location_id = v_location;

  perform pg_temp.act_as('player_1');
  assert not exists (select from public.locations where id = v_location), 'closed: title';
  assert not exists (select from public.location_materials where location_id = v_location), 'closed: description';
  assert not exists (select from public.location_maps where location_id = v_location), 'closed: maps';
  assert not public.can_read_questroom_asset('location-maps', v_path), 'closed: map file';
  assert not public.can_read_questroom_asset('location-backgrounds', v_background), 'closed: background';
  assert pg_temp.refused(format('select public.save_location(%L, ''x'', '''', '''')', v_location)) = '42501', 'edit by a player';
  assert pg_temp.refused(format('select public.set_location_map_access(%L, true)', v_maps[1])) = '42501', 'access by a player';
  update public.location_materials set is_open_to_players = true where location_id = v_location;
  assert not public.is_location_open(v_location), 'open by a player';

  -- ---------- an open location shows its background, but not its maps ----------
  perform pg_temp.act_as('master');
  select revision into v_revision from public.materials_refresh;
  update public.location_materials set is_open_to_players = true where location_id = v_location;
  assert (select revision from public.materials_refresh) <> v_revision, 'opening is a signal';
  perform pg_temp.act_as('player_1');
  assert exists (select from public.locations where id = v_location), 'open: title';
  assert (select description from public.location_materials where location_id = v_location) = 'Описание', 'open: description';
  assert public.can_read_questroom_asset('location-backgrounds', v_background), 'open: background';
  assert not exists (select from public.location_maps where location_id = v_location), 'maps are opened one by one';
  assert not exists (select from public.location_master_notes), 'notes are for the master only';
  perform pg_temp.act_as('master');
  perform public.set_location_map_access(v_maps[1], true);
  perform pg_temp.act_as('player_1');
  assert (select array_agg(id) from public.location_maps where location_id = v_location) = v_maps[1:1], 'one open map';
  assert public.can_read_questroom_asset('location-maps', v_path), 'open map file';
  assert not public.can_read_questroom_asset('location-maps', v_path || '2'), 'closed map file';
  perform pg_temp.act_as('nobody');
  assert not exists (select from public.locations), 'a user without a profile sees no locations';
  assert not exists (select from public.location_materials), 'a user without a profile sees no materials';
  assert not public.can_read_questroom_asset('location-maps', v_path), 'a user without a profile reads no files';

  -- ---------- a scene in a location removed from materials ----------
  perform pg_temp.act_as('master');
  assert pg_temp.refused(format('update public.location_materials set is_in_materials = false where location_id = %L', v_location)) = '23514',
    'removing closes the location';
  update public.location_materials set is_in_materials = false, is_open_to_players = false where location_id = v_location;
  insert into public.npcs (name) values ('Имя NPC 1'), ('Имя NPC 2');
  select array_agg(id order by name) into v_npcs from public.npcs where name in ('Имя NPC 1', 'Имя NPC 2');
  insert into public.scenes (title, location_id, selected_map_id, scene_line_text)
  values ('Проверка сцены', v_location, v_maps[2], 'Строка') returning id into v_scene;
  insert into public.scene_master_notes (scene_id, content) values (v_scene, 'Заметки сцены')
  on conflict (scene_id) do update set content = excluded.content;
  insert into public.scene_npcs (scene_id, npc_id) select v_scene, unnest(v_npcs);

  -- ---------- copying a ready scene ----------
  v_copy := public.copy_scene(v_scene);
  assert exists (select from public.scenes where id = (v_copy ->> 'scene_id')::uuid and title = 'Проверка сцены (копия)'
    and status = 'ready' and selected_map_id = v_maps[2] and scene_line_text = 'Строка'), 'copy of a ready scene';
  assert (select count(*) from public.scene_npcs where scene_id = (v_copy ->> 'scene_id')::uuid) = 2, 'copied NPCs';
  assert (select content from public.scene_master_notes where scene_id = (v_copy ->> 'scene_id')::uuid) = 'Заметки сцены', 'copied notes';
  v_copy := public.copy_scene((v_copy ->> 'scene_id')::uuid);
  assert (select title from public.scenes where id = (v_copy ->> 'scene_id')::uuid) = 'Проверка сцены (копия 2)', 'second copy';
  assert pg_temp.refused(format('select public.copy_scene(%L, %L)', v_scene, v_location)) = '55000', 'another location is not needed';
  delete from public.scenes where title like 'Проверка сцены (копия%';

  perform public.start_scene(v_scene);
  assert pg_temp.refused(format('select public.copy_scene(%L)', v_scene)) = '55000', 'copy of an active scene';
  perform pg_temp.act_as('player_1');
  assert (select count(*) from public.locations where id = v_location) = 1, 'the location of the active scene';
  assert not exists (select from public.location_materials where location_id = v_location), 'its description stays closed';
  assert (select array_agg(id) from public.location_maps where location_id = v_location) = v_maps[2:2], 'the map on the table';
  assert pg_temp.refused(format('select public.copy_scene(%L)', v_scene)) = '42501', 'copy by a player';

  -- A map hidden on the table is closed in materials too, and access changes during the scene
  perform pg_temp.act_as('master');
  update public.location_materials set is_in_materials = true, is_open_to_players = true where location_id = v_location;
  perform public.set_location_map_access(v_maps[2], true);
  select revision into v_revision from public.materials_refresh;
  update public.scenes set map_hidden = true where id = v_scene;
  assert (select revision from public.materials_refresh) <> v_revision, 'hiding the map on the table is a signal';
  update public.location_maps set label = 'Другая' where id = v_maps[2];
  assert (select label from public.location_maps where id = v_maps[2]) = 'Карта 2', 'labels wait for the end of the scene';
  perform pg_temp.act_as('player_1');
  assert (select array_agg(id) from public.location_maps where location_id = v_location) = v_maps[1:1], 'the hidden map is closed';
  assert not public.can_read_questroom_asset('location-maps', v_path || '2'), 'and its file';
  perform pg_temp.act_as('master');
  update public.scenes set map_hidden = false where id = v_scene;
  assert pg_temp.refused(format('delete from public.locations where id = %L', v_location)) <> 'allowed', 'the active scene holds its location';
  perform public.complete_active_scene();

  -- ---------- a completed scene does not hold its map, NPC and location ----------
  select updated_at into v_updated from public.location_materials where location_id = v_location;
  delete from public.location_maps where id = v_maps[2];
  assert (select selected_map_id from public.scenes where id = v_scene) is null, 'a deleted map';
  assert not public.can_delete_questroom_asset('location-maps', v_path || '2'), 'history keeps the file';
  assert public.can_read_questroom_asset('location-maps', v_path || '2'), 'and shows it to the master';
  delete from public.npcs where id = v_npcs[2];
  v_copy := public.copy_scene(v_scene);
  assert v_copy ->> 'missing_map' = 'Карта 2' and v_copy -> 'missing_npcs' = '["Имя NPC 2"]'::jsonb, 'what is missing: ' || v_copy;
  delete from public.scenes where id = (v_copy ->> 'scene_id')::uuid;
  perform public.restore_scene(v_scene);
  assert exists (select from public.scenes where id = v_scene and status <> 'completed' and selected_map_id is null), 'restored without the map';
  if (select status from public.scenes where id = v_scene) = 'ready' then perform public.start_scene(v_scene); end if;
  perform public.complete_active_scene();

  delete from public.locations where id = v_location;
  assert exists (select from public.scenes where id = v_scene and location_id is null), 'the scene stays in history';
  assert public.can_delete_questroom_asset('location-backgrounds', v_background)
    and public.can_read_questroom_asset('location-backgrounds', v_background), 'the file of a deleted location can be removed';
  assert pg_temp.refused(format('select public.restore_scene(%L)', v_scene)) = '55000', 'no location to restore';
  assert pg_temp.refused(format('select public.copy_scene(%L)', v_scene)) = '55000', 'a copy needs a location';
  v_other := public.save_location(null, 'Другая локация', '', '');
  v_copy := public.copy_scene(v_scene, v_other);
  assert exists (select from public.scenes where id = (v_copy ->> 'scene_id')::uuid and location_id = v_other
    and selected_map_id is null and scene_line_text = 'Строка'), 'a copy in another location';
  assert pg_temp.refused(format('delete from public.locations where id = %L', v_other)) <> 'allowed', 'a ready scene holds its location';
end;
$$;
reset role;
rollback;
