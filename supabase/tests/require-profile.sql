-- Run in a test database after 20261222000600_npc_reveal.sql. Everything is rolled back.
-- A signed-in account without a profile reads nothing; a player still reads the shared data and the active scene.
begin;
select set_config('test.player', auth_user_id::text, true) from public.profiles where id <> 'master' order by id limit 1;

-- An active scene with every kind of material, whatever is on the table now
do $$
declare
  v_location uuid;
  v_map uuid;
  v_scene uuid;
  v_npc uuid;
begin
  set local session_replication_role = replica;
  update public.scenes set status = 'completed' where status = 'active';
  insert into public.locations (title) values ('Profile check') returning id into v_location;
  insert into public.location_maps (location_id, storage_path, label)
    values (v_location, 'profile-check/map.webp', 'Profile check') returning id into v_map;
  insert into public.scenes (title, location_id, selected_map_id, status)
    values ('Profile check', v_location, v_map, 'active') returning id into v_scene;
  insert into public.npcs (name) values ('Profile check') returning id into v_npc;
  insert into public.scene_npcs (scene_id, npc_id) values (v_scene, v_npc);
  insert into public.scene_photos (scene_id, storage_path) values (v_scene, 'profile-check/photo.webp');
  insert into storage.objects (bucket_id, name)
    values ('scene-photos', 'profile-check/photo.webp'), ('location-maps', 'profile-check/map.webp');
  set local session_replication_role = origin;
end;
$$;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user, true),
    set_config('request.jwt.claim.role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true),
    set_config('realtime.topic', 'questroom-table-presence', true);
$$;
create function pg_temp.visible() returns jsonb language sql as $$
  select jsonb_build_object(
    'characters', (select count(*) from public.characters),
    'locations', (select count(*) from public.locations),
    'table_state', (select count(*) from public.table_state),
    'scenes', (select count(*) from public.scenes),
    'scene_npc_list', jsonb_array_length(public.list_scene_npcs()),
    'scene_npcs', (select count(*) from public.scene_npcs),
    'scene_photos', (select count(*) from public.scene_photos),
    'location_maps', (select count(*) from public.location_maps),
    'files', (select count(*) from storage.objects)
  );
$$;
create function pg_temp.can_track(p_extension text) returns boolean language plpgsql as $$
begin
  insert into realtime.messages (topic, extension) values ('questroom-table-presence', p_extension);
  return true;
exception when insufficient_privilege then return false;
end;
$$;
set local role authenticated;

do $$
declare
  v_seen jsonb;
begin
  perform pg_temp.act_as(gen_random_uuid()::text);
  v_seen := pg_temp.visible();
  assert not exists (select from jsonb_each_text(v_seen) where value <> '0'), 'no profile: ' || v_seen::text;
  assert not exists (select from public.rolls), 'no profile: rolls';
  assert not exists (select from public.character_secrets), 'no profile: secrets';
  assert not pg_temp.can_track('presence'), 'no profile: presence';

  perform pg_temp.act_as(current_setting('test.player'));
  v_seen := pg_temp.visible();
  assert not exists (select from jsonb_each_text(v_seen) where value = '0'), 'player: ' || v_seen::text;
  assert pg_temp.can_track('presence'), 'player: presence';
  assert not pg_temp.can_track('broadcast'), 'player: broadcast';
end;
$$;
rollback;
