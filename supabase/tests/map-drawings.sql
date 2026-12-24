-- Run in a test database. All fixture writes are rolled back.
-- Maps drawn on the site (docs/map-editor.md), called the way the browser calls them. No scene may be active before the start.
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

-- Rights do not depend on what the database gives by default
do $$
begin
  assert not has_function_privilege('anon', 'public.save_drawn_map(uuid, uuid, text, text, jsonb)', 'execute'), 'anon draws';
  assert has_function_privilege('authenticated', 'public.save_drawn_map(uuid, uuid, text, text, jsonb)', 'execute');
  assert not has_table_privilege('anon', 'public.location_map_drawings', 'select,insert,update,delete,truncate,trigger,references'), 'anon';
  assert has_table_privilege('authenticated', 'public.location_map_drawings', 'select');
  assert not has_table_privilege('authenticated', 'public.location_map_drawings', 'insert,update,delete,truncate,trigger,references'),
    'the table is written only by the function';
end;
$$;

insert into auth.users (id, email) values (gen_random_uuid(), 'sql-check-1@example.test');
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_1', 'Проверка 1', u.email, u.id, (select max(position) from public.profiles) + 1
  from auth.users as u where u.email = 'sql-check-1@example.test';
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('request.jwt.claim.role', 'authenticated', true);
set local role authenticated;

do $$
declare
  v_location uuid;
  v_other uuid;
  v_uploaded uuid;
  v_id uuid := gen_random_uuid();
  v_map public.location_maps;
  v_path text;
  v_scene uuid;
  v_call text := 'select public.save_drawn_map(%L, %L, %L, %L, %L)';
begin
  perform pg_temp.act_as('master');
  v_location := public.save_location(null, 'Локация 1', '', '');
  v_other := public.save_location(null, 'Локация 2', '', '');
  v_path := 'locations/' || v_location || '/';
  insert into public.location_maps (location_id, label, storage_path, sort_order)
    values (v_location, 'Карта 1', v_path || 'uploaded.webp', 4) returning id into v_uploaded;

  v_map := public.save_drawn_map(v_id, v_location, ' Карта 2 ', v_path || '1.webp', '[{"id": "a"}]');
  assert v_map.id = v_id and v_map.label = 'Карта 2' and v_map.sort_order = 5 and v_map.is_drawn
    and not v_map.is_open_to_players, 'a new map is the last one and hidden: ' || v_map::text;
  -- The answer was lost and the browser repeats
  v_map := public.save_drawn_map(v_id, v_location, 'Карта 2', v_path || '2.webp', '[{"id": "a"}, {"id": "b"}]');
  assert v_map.storage_path = v_path || '2.webp' and v_map.sort_order = 5, 'the same map with a new picture';
  assert (select count(*) from public.location_maps where location_id = v_location) = 2, 'no second map';
  assert (select jsonb_array_length(elements) from public.location_map_drawings where map_id = v_id) = 2, 'new elements';
  assert public.can_delete_questroom_asset('location-maps', v_path || '1.webp'), 'the old picture can go';

  assert pg_temp.refused(format(v_call, v_id, v_location, '  ', v_path || '3.webp', '[]')) = '23514', 'no label';
  assert pg_temp.refused(format(v_call, v_id, v_location, 'Карта', v_path || '3.webp', '{}')) = '23514', 'not a list';
  assert pg_temp.refused(format(v_call, v_id, v_location, 'Карта', 'locations/' || v_other || '/3.webp', '[]')) = '23514',
    'a file of another location';
  assert pg_temp.refused(format(v_call, v_id, v_other, 'Карта', 'locations/' || v_other || '/3.webp', '[]')) = '23514',
    'a map does not move to another location';
  assert pg_temp.refused(format(v_call, v_uploaded, v_location, 'Карта', v_path || '3.webp', '[]')) = '23514',
    'an uploaded picture is not replaced';
  assert pg_temp.refused(format(v_call, gen_random_uuid(), v_location, 'Карта', v_path || '3.webp',
    jsonb_build_array(repeat('x', 300000)))) = '23514', 'too long';
  assert (select storage_path from public.location_maps where id = v_id) = v_path || '2.webp', 'refusals change nothing';

  -- The player sees the open map, not what it is made of
  perform public.set_location_map_access(v_id, true);
  update public.location_materials set is_open_to_players = true where location_id = v_location;
  perform pg_temp.act_as('player_1');
  assert exists (select from public.location_maps where id = v_id), 'an open map';
  assert not exists (select from public.location_map_drawings), 'elements are for the master';
  assert pg_temp.refused(format(v_call, v_id, v_location, 'Карта', v_path || '3.webp', '[]')) = '42501', 'a player does not draw';

  -- During the scene in this location its drawn maps are closed, a new one can be added
  perform pg_temp.act_as('master');
  insert into public.scenes (title, location_id, selected_map_id) values ('Сцена 1', v_location, v_id) returning id into v_scene;
  perform public.start_scene(v_scene);
  assert pg_temp.refused(format(v_call, v_id, v_location, 'Карта', v_path || '3.webp', '[]')) = '55000', 'the map is on the table';
  perform public.save_drawn_map(gen_random_uuid(), v_location, 'Карта 3', v_path || '4.webp', '[]');
  perform public.complete_active_scene();
  perform public.save_drawn_map(v_id, v_location, 'Карта 2', v_path || '5.webp', '[]');
  assert not public.can_delete_questroom_asset('location-maps', v_path || '2.webp'), 'history keeps the picture of the finished scene';

  delete from public.location_maps where id = v_id;
  assert not exists (select from public.location_map_drawings where map_id = v_id), 'the elements go with the map';
end;
$$;
reset role;
rollback;
