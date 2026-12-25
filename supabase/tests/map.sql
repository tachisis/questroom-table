-- Run in a test database, while no scene is active. Everything is rolled back.
-- The map of the table: who moves tokens, what an ambush hides, who points, and what a restored scene keeps.
begin;
select set_config('test.master', auth_user_id::text, true) from public.profiles where id = 'master';
select set_config('test.player', c.profile_id, true), set_config('test.player_user', p.auth_user_id::text, true)
from public.characters c join public.profiles p on p.id = c.profile_id order by c.profile_id limit 1;
select set_config('test.other', c.profile_id, true)
from public.characters c join public.profiles p on p.id = c.profile_id order by c.profile_id desc limit 1;

create function pg_temp.act_as(p_user text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', p_user, true),
    set_config('request.jwt.claim.role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
$$;
set local role authenticated;

do $$
declare
  v_master text := current_setting('test.master');
  v_player text := current_setting('test.player_user');
  v_id text := current_setting('test.player');
  v_other text := current_setting('test.other');
  v_location uuid;
  v_map uuid;
  v_second_map uuid;
  v_scene uuid;
  v_npc uuid;
  v_token uuid;
  v_portrait text;
begin
  perform pg_temp.act_as(v_master);
  insert into public.locations (title) values ('Map check') returning id into v_location;
  insert into public.location_maps (location_id, label, storage_path) values (v_location, 'Map 1', 'map-check/1.webp')
    returning id into v_map;
  insert into public.location_maps (location_id, label, storage_path) values (v_location, 'Map 2', 'map-check/2.webp')
    returning id into v_second_map;
  perform public.set_location_map_access(v_map, true);
  perform public.set_location_map_access(v_second_map, true);
  insert into public.scenes (title, location_id, selected_map_id) values ('Map check', v_location, v_map)
    returning id into v_scene;
  insert into public.npcs (name, occupation) values ('Secret name', 'Secret job') returning id into v_npc;
  v_portrait := 'npcs/' || v_npc || '-check.webp';
  update public.npcs set portrait_path = v_portrait where id = v_npc;

  -- An ambush is prepared before the scene and puts the NPC into it
  perform public.set_npc_ambush(v_scene, v_npc, true);
  assert exists (select from public.scene_npcs where scene_id = v_scene and npc_id = v_npc), 'ambush adds the NPC';
  begin
    perform public.place_map_token(v_map, v_id, null, 0.5, 0.5);
    raise exception 'A token was placed before the scene';
  exception when object_not_in_prerequisite_state then null;
  end;
  perform public.start_scene(v_scene);
  perform public.place_map_token(v_map, null, v_npc, 0.2, 0.3);

  -- The player sees nothing of the NPC in ambush
  perform pg_temp.act_as(v_player);
  assert public.list_scene_npcs() = '[]'::jsonb, 'ambush in the list';
  assert not exists (select from public.scene_npcs), 'ambush in scene_npcs';
  assert not exists (select from public.scene_npc_ambush), 'ambush table';
  assert not exists (select from public.map_tokens), 'ambush token';
  assert not public.can_read_questroom_asset('portraits', v_portrait), 'ambush portrait';
  begin
    perform public.set_npc_ambush(v_scene, v_npc, false);
    raise exception 'A player ended an ambush';
  exception when insufficient_privilege then null;
  end;

  -- The player moves only their own token, only on the map everyone sees, and removes none
  v_token := (public.place_map_token(v_map, v_id, null, 0.4, 0.5)).id;
  assert (public.place_map_token(v_map, v_id, null, 0.6, 0.5)).id = v_token, 'a move keeps the token';
  begin
    perform public.place_map_token(v_map, v_other, null, 0.5, 0.5);
    raise exception 'A player moved the token of another one';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.place_map_token(v_map, null, v_npc, 0.5, 0.5);
    raise exception 'A player moved an NPC';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.place_map_token(v_second_map, v_id, null, 0.5, 0.5);
    raise exception 'A token was placed on a map that is not on the table';
  exception when object_not_in_prerequisite_state then null;
  end;
  begin
    perform public.place_map_token(v_map, v_id, null, 1.5, 0.5);
    raise exception 'A token was placed outside the map';
  exception when check_violation then null;
  end;
  begin
    insert into public.map_tokens (scene_id, map_id, profile_id, x, y) values (v_scene, v_second_map, v_id, 0, 0);
    raise exception 'map_tokens is writable';
  exception when insufficient_privilege then null;
  end;
  delete from public.map_tokens where id = v_token;
  assert exists (select from public.map_tokens where id = v_token), 'a player removed a token';

  -- Pointing
  perform public.point_at_map(v_map, gen_random_uuid(), 0.5, 0.5);
  begin
    perform public.point_at_map(v_map, gen_random_uuid(), 2, 0.5);
    raise exception 'Pointed outside the map';
  exception when invalid_parameter_value then null;
  end;
  begin
    perform public.point_at_map(v_second_map, gen_random_uuid(), 0.5, 0.5);
    raise exception 'Pointed at a map that is not on the table';
  exception when object_not_in_prerequisite_state then null;
  end;

  -- The end of the ambush
  perform pg_temp.act_as(v_master);
  perform public.set_npc_ambush(v_scene, v_npc, false);
  perform pg_temp.act_as(v_player);
  assert jsonb_array_length(public.list_scene_npcs()) = 1, 'NPC after the ambush';
  assert (select count(*) from public.map_tokens) = 2, 'token after the ambush';
  assert public.can_read_questroom_asset('portraits', v_portrait), 'portrait after the ambush';

  -- A hidden map hides the tokens and cannot be pointed at
  perform pg_temp.act_as(v_master);
  perform public.set_location_map_access(v_map, false);
  begin
    perform public.point_at_map(v_map, gen_random_uuid(), 0.5, 0.5);
    raise exception 'Pointed at a hidden map';
  exception when object_not_in_prerequisite_state then null;
  end;
  perform public.place_map_token(v_map, null, v_npc, 0.7, 0.3);
  perform pg_temp.act_as(v_player);
  assert not exists (select from public.map_tokens), 'tokens of a hidden map';
  begin
    perform public.place_map_token(v_map, v_id, null, 0.5, 0.5);
    raise exception 'A player moved on a hidden map';
  exception when object_not_in_prerequisite_state then null;
  end;

  -- A completed scene keeps places and ambushes for the restored one
  perform pg_temp.act_as(v_master);
  perform public.set_location_map_access(v_map, true);
  perform public.set_npc_ambush(v_scene, v_npc, true);
  perform public.complete_active_scene();
  perform pg_temp.act_as(v_player);
  assert not exists (select from public.map_tokens), 'tokens of a completed scene';
  perform pg_temp.act_as(v_master);
  perform public.restore_scene(v_scene);
  assert (select count(*) from public.map_tokens where scene_id = v_scene) = 2, 'places after restoring';
  assert exists (select from public.scene_npc_ambush where scene_id = v_scene), 'ambush after restoring';

  assert not exists (
    select from pg_publication_tables
    where pubname = 'supabase_realtime' and tablename in ('scene_npcs', 'scene_npc_ambush')
  ), 'the set of NPCs has events of its own';

  -- An NPC taken off the scene is forgotten
  delete from public.scene_npcs where scene_id = v_scene and npc_id = v_npc;
  assert not exists (select from public.map_tokens where npc_id = v_npc), 'token of a removed NPC';
  assert not exists (select from public.scene_npc_ambush where npc_id = v_npc), 'ambush of a removed NPC';
end;
$$;
rollback;
