-- Run in a test database, while no scene is active. Everything is rolled back.
-- Photos of a location: who sees them, showing to everyone, moving from a scene, history (docs/materials.md).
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
select set_config('request.jwt.claim.role', 'authenticated', true);

do $$
begin
  assert not has_table_privilege('anon', 'public.location_photos', 'select'), 'a guest reads photos';
  assert not has_column_privilege('authenticated', 'public.location_photos', 'is_open_to_players', 'update'), 'access without the function';
  assert not has_column_privilege('authenticated', 'public.location_photos', 'is_open_to_players', 'insert'), 'a new photo is open';
  assert not has_column_privilege('authenticated', 'public.scenes', 'shown_location_photo_id', 'update'), 'showing without the function';
  assert not exists (
    select from pg_proc where pronamespace = 'public'::regnamespace and proname in (
      'can_see_location_photo', 'set_location_photo_access', 'show_location_photo', 'move_scene_photo_to_location'
    ) and has_function_privilege('anon', oid, 'execute')
  ), 'a guest calls the functions';
  assert not exists (
    select from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'location_photos'
  ), 'photos are not in Realtime';
end;
$$;
set local role authenticated;

do $$
declare
  v_location uuid;
  v_other uuid;
  v_photos uuid[];
  v_foreign uuid;
  v_path text;
  v_new_path text;
  v_scene uuid;
  v_second uuid;
  v_scene_photos uuid[];
  v_unseen uuid;
  v_copy jsonb;
  v_revision uuid;
  v_shown_at timestamptz;
begin
  -- ---------- a new photo is closed, also in an open location ----------
  perform pg_temp.act_as('master');
  v_location := public.save_location(null, 'Локация 1', '', '');
  v_other := public.save_location(null, 'Локация 2', '', '');
  update public.location_materials set is_open_to_players = true where location_id = v_location;
  v_path := 'locations/' || v_location || '/photo.webp';
  insert into public.location_photos (location_id, storage_path, caption, sort_order)
  values (v_location, v_path, 'Фото 1', 0), (v_location, v_path || '2', '', 1);
  select array_agg(id order by sort_order) into v_photos from public.location_photos where location_id = v_location;
  insert into public.location_photos (location_id, storage_path)
  values (v_other, 'locations/' || v_other || '/photo.webp') returning id into v_foreign;
  assert public.can_read_questroom_asset('location-photos', v_path), 'the master reads the file';
  assert not public.can_delete_questroom_asset('location-photos', v_path), 'the file of a photo stays';
  assert public.can_insert_questroom_asset('location-photos', v_path || '3'), 'the master uploads';

  perform pg_temp.act_as('player_1');
  assert not exists (select from public.location_photos), 'closed photos';
  assert not public.can_read_questroom_asset('location-photos', v_path), 'closed file';
  assert not public.can_insert_questroom_asset('location-photos', v_path || '3'), 'upload by a player';
  assert pg_temp.refused(format('select public.set_location_photo_access(%L, true)', v_photos[1])) = '42501', 'access by a player';
  assert pg_temp.refused(format('select public.show_location_photo(%L)', v_photos[1])) = '42501', 'showing by a player';
  assert pg_temp.refused(format('insert into public.location_photos (location_id, storage_path) values (%L, ''x'')', v_location)) = '42501',
    'a photo by a player';

  perform pg_temp.act_as('master');
  select revision into v_revision from public.materials_refresh;
  perform public.set_location_photo_access(v_photos[1], true);
  assert (select revision from public.materials_refresh) <> v_revision, 'opening is a signal';
  assert pg_temp.refused('select public.set_location_photo_access(gen_random_uuid(), true)') = 'P0002', 'no such photo';
  perform pg_temp.act_as('player_1');
  assert (select array_agg(id) from public.location_photos) = v_photos[1:1], 'one open photo';
  assert public.can_read_questroom_asset('location-photos', v_path), 'open file';
  update public.location_photos set caption = 'x';
  delete from public.location_photos;
  perform pg_temp.act_as('master');
  assert (select caption from public.location_photos where id = v_photos[1]) = 'Фото 1', 'changed by a player';

  -- ---------- closed location: only on the table, in every scene ----------
  update public.location_materials set is_open_to_players = false where location_id = v_location;
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.location_photos), 'closed with the location';
  perform pg_temp.act_as('master');
  insert into public.scenes (title, location_id) values ('Сцена 1', v_location) returning id into v_scene;
  insert into public.scenes (title, location_id) values ('Сцена 2', v_location) returning id into v_second;
  insert into public.scene_photos (scene_id, storage_path, caption, hidden, sort_order)
  values (v_scene, 'scenes/' || v_scene || '/1.webp', 'Общее', false, 0), (v_scene, 'scenes/' || v_scene || '/2.webp', '', true, 1),
    (v_scene, 'scenes/' || v_scene || '/3.webp', '', false, 2);
  select array_agg(id order by sort_order) into v_scene_photos from public.scene_photos where scene_id = v_scene;
  perform public.start_scene(v_scene);
  -- The start opens the location, the master closes it again
  update public.location_materials set is_open_to_players = false where location_id = v_location;
  perform pg_temp.act_as('player_1');
  assert (select array_agg(id) from public.location_photos) = v_photos[1:1], 'on the table';
  assert public.can_read_questroom_asset('location-photos', v_path), 'its file';
  assert not exists (select from public.location_materials where location_id = v_location), 'the location itself is closed';

  -- ---------- showing to everyone ----------
  perform pg_temp.act_as('master');
  assert pg_temp.refused(format('select public.show_location_photo(%L)', v_foreign)) = '22023', 'a photo of another location';
  perform public.show_scene_photo(v_scene_photos[1]);
  perform public.show_location_photo(v_photos[2]);
  assert exists (select from public.scenes where id = v_scene and shown_location_photo_id = v_photos[2]
    and shown_photo_id is null and shown_photo_at is not null), 'it takes the place of the photo of the scene';
  perform pg_temp.act_as('player_1');
  assert exists (select from public.location_photos where id = v_photos[2]), 'a shown photo is open';
  perform pg_temp.act_as('master');
  perform public.set_location_photo_access(v_photos[1], false);
  assert (select shown_location_photo_id from public.scenes where id = v_scene) = v_photos[2], 'hiding another one';
  perform public.set_location_photo_access(v_photos[2], false);
  assert exists (select from public.scenes where id = v_scene and shown_location_photo_id is null and shown_photo_at is null),
    'hiding ends the showing';
  perform public.show_location_photo(v_photos[2]);
  perform public.show_scene_photo(v_scene_photos[1]);
  assert (select shown_location_photo_id from public.scenes where id = v_scene) is null, 'a photo of the scene takes its place';
  perform public.show_location_photo(v_photos[2]);
  perform public.show_scene_photo(null);
  assert (select shown_location_photo_id from public.scenes where id = v_scene) is null, 'taken away';
  assert pg_temp.refused(format('delete from public.location_photos where id = %L', v_photos[1])) = 'P0001', 'deleting during the scene';
  update public.location_photos set caption = 'Новая подпись' where id = v_photos[1];

  -- ---------- a photo of the scene becomes a photo of the location ----------
  perform public.show_scene_photo(v_scene_photos[1]);
  select shown_photo_at into v_shown_at from public.scenes where id = v_scene;
  v_new_path := 'locations/' || v_location || '/' || v_scene_photos[1] || '.webp';
  assert pg_temp.refused(format('select public.move_scene_photo_to_location(%L, %L)', v_scene_photos[1],
    'locations/' || v_other || '/x.webp')) = '22023', 'a file of another location';
  assert pg_temp.refused(format('delete from public.scene_photos where id = %L', v_scene_photos[1])) in ('allowed', 'P0001');
  assert exists (select from public.scene_photos where id = v_scene_photos[1]), 'a photo of an active scene is not deleted directly';
  perform public.move_scene_photo_to_location(v_scene_photos[1], v_new_path);
  perform public.move_scene_photo_to_location(v_scene_photos[1], v_new_path);
  assert not exists (select from public.scene_photos where id = v_scene_photos[1]), 'it is no longer in the scene';
  assert (select (caption, is_open_to_players, sort_order, storage_path) from public.location_photos where id = v_scene_photos[1])
    = ('Общее'::text, true, 2, v_new_path), 'caption, access and place';
  assert exists (select from public.scenes where id = v_scene and shown_location_photo_id = v_scene_photos[1]
    and shown_photo_id is null and shown_photo_at = v_shown_at), 'the showing goes on';
  assert public.can_delete_questroom_asset('scene-photos', 'scenes/' || v_scene || '/1.webp'), 'the old file is free';
  perform public.move_scene_photo_to_location(v_scene_photos[2], 'locations/' || v_location || '/2.webp');
  assert not (select is_open_to_players from public.location_photos where id = v_scene_photos[2]), 'a hidden one stays hidden';
  perform pg_temp.act_as('player_1');
  assert pg_temp.refused(format('select public.move_scene_photo_to_location(%L, %L)', v_scene_photos[3], v_new_path)) = '42501',
    'moving by a player';

  -- ---------- after the scene ----------
  perform pg_temp.act_as('master');
  perform public.complete_active_scene();
  assert (select shown_location_photo_id from public.scenes where id = v_scene) is null, 'a completed scene shows nothing';
  assert (select jsonb_array_length(snapshot -> 'location_photos') from public.scene_history_snapshots where scene_id = v_scene) = 4,
    'history knows the photos of the location';
  assert pg_temp.refused(format('select public.move_scene_photo_to_location(%L, %L)', v_scene_photos[3],
    'locations/' || v_location || '/3.webp')) = '55000', 'a completed scene keeps its photos';
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.location_photos), 'closed after the scene';

  perform pg_temp.act_as('master');
  -- The photo of a scene that has not started is still unknown to players: moving does not open it
  insert into public.scene_photos (scene_id, storage_path, hidden)
  values (v_second, 'scenes/' || v_second || '/1.webp', false) returning id into v_unseen;
  update public.location_materials set is_open_to_players = true where location_id = v_location;
  perform public.move_scene_photo_to_location(v_unseen, 'locations/' || v_location || '/4.webp');
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.location_photos where id = v_unseen), 'a photo from a ready scene is closed';
  assert not public.can_read_questroom_asset('location-photos', 'locations/' || v_location || '/4.webp'), 'and so is its file';
  perform pg_temp.act_as('master');
  delete from public.location_photos where id = v_unseen;
  update public.location_materials set is_open_to_players = false where location_id = v_location;

  v_copy := public.copy_scene(v_scene);
  assert (select count(*) from public.location_photos where location_id = v_location) = 4, 'a copy does not repeat them';
  delete from public.location_photos where id = v_photos[1];
  assert public.can_delete_questroom_asset('location-photos', v_path), 'a completed scene does not hold the file';
  assert public.can_read_questroom_asset('location-photos', v_path), 'Storage needs to read what it deletes';

  -- The next scene of the same location has the same photos
  perform public.start_scene(v_second);
  update public.location_materials set is_open_to_players = false where location_id = v_location;
  perform public.show_location_photo(v_scene_photos[1]);
  perform pg_temp.act_as('player_1');
  assert (select count(*) from public.location_photos) = 2, 'open photos in the next scene';
  perform pg_temp.act_as('master');
  update public.scenes set location_id = v_other where id = v_second;
  assert exists (select from public.scenes where id = v_second and shown_location_photo_id is null and shown_photo_at is null),
    'another location ends the showing';
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.location_photos), 'photos of the previous location are closed';
  perform pg_temp.act_as('master');
  perform public.complete_active_scene();
  delete from public.scenes where location_id = v_location and status = 'ready';
  delete from public.locations where id = v_location;
  assert not exists (select from public.location_photos where location_id = v_location), 'photos go with the location';
  raise notice 'location photos checked';
end;
$$;
rollback;
