-- Run in a test database after 20261222000800_stat_changes.sql, while no scene is active. Everything is rolled back.
-- What players get from the scene: NPCs without a name until opened, the photo shown to everyone, stat changes.
begin;
select set_config('test.master', auth_user_id::text, true) from public.profiles where id = 'master';
select set_config('test.player', c.profile_id, true), set_config('test.player_user', p.auth_user_id::text, true)
from public.characters c join public.profiles p on p.id = c.profile_id order by c.profile_id limit 1;
select set_config('test.other_user', p.auth_user_id::text, true)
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
  v_location uuid;
  v_scene uuid;
  v_npc uuid;
  v_photo uuid;
  v_foreign_photo uuid;
  v_touched timestamptz;
  v_portrait text;
begin
  perform pg_temp.act_as(v_master);
  insert into public.locations (title) values ('Scene check') returning id into v_location;
  insert into public.scenes (title, location_id) values ('Another scene', v_location) returning id into v_scene;
  insert into public.scene_photos (scene_id, storage_path) values (v_scene, 'scene-check/foreign.webp')
    returning id into v_foreign_photo;
  insert into public.scenes (title, location_id) values ('Scene check', v_location) returning id into v_scene;
  insert into public.npcs (name, occupation) values ('Secret name', 'Secret job') returning id into v_npc;
  v_portrait := 'npcs/' || v_npc || '-check.webp';
  update public.npcs set portrait_path = v_portrait where id = v_npc;
  insert into public.scene_npcs (scene_id, npc_id) values (v_scene, v_npc);
  insert into public.scene_photos (scene_id, storage_path, hidden) values (v_scene, 'scene-check/photo.webp', true)
    returning id into v_photo;

  -- NPCs: a ready scene gives nothing away
  perform pg_temp.act_as(v_player);
  assert public.list_scene_npcs() = '[]'::jsonb, 'ready scene';
  assert not public.can_read_questroom_asset('portraits', v_portrait), 'portrait before the scene';
  perform pg_temp.act_as(v_master);
  perform public.start_scene(v_scene);
  perform pg_temp.act_as(v_player);
  assert public.list_scene_npcs() = jsonb_build_array(jsonb_build_object(
    'id', v_npc, 'name', '', 'portrait_path', v_portrait, 'revealed', false)), 'hidden NPC';
  assert public.can_read_questroom_asset('portraits', v_portrait), 'portrait on the table';
  assert not exists (select from public.npcs), 'player reads npcs';
  perform pg_temp.act_as(v_master);
  -- now() stands still inside a transaction, so the touch is checked against an old time
  set local role postgres;
  alter table public.scenes disable trigger user;
  update public.scenes set updated_at = '2020-01-01' where id = v_scene;
  alter table public.scenes enable trigger user;
  set local role authenticated;
  update public.npcs set revealed = true where id = v_npc;
  select updated_at into v_touched from public.scenes where id = v_scene;
  assert v_touched > '2020-01-02', 'opening an NPC touches the scene';
  perform pg_temp.act_as(v_player);
  assert public.list_scene_npcs() #>> '{0,name}' = 'Secret name', 'opened NPC';

  -- The photo for everyone
  begin
    perform public.show_scene_photo(v_photo);
    raise exception 'A player showed a photo';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act_as(v_master);
  begin
    perform public.show_scene_photo(v_foreign_photo);
    raise exception 'Showed a photo of another scene';
  exception when invalid_parameter_value then null;
  end;
  begin
    update public.scenes set shown_photo_id = v_photo where id = v_scene;
    raise exception 'shown_photo_id is writable';
  exception when insufficient_privilege then null;
  end;
  perform public.show_scene_photo(v_photo);
  perform pg_temp.act_as(v_player);
  assert (select shown_photo_id from public.scenes) = v_photo, 'shown photo';
  assert exists (select from public.scene_photos where id = v_photo), 'a shown photo is visible';
  perform pg_temp.act_as(v_master);
  update public.scene_photos set hidden = true where id = v_photo;
  assert (select shown_photo_id from public.scenes where id = v_scene) is null, 'hiding ends the showing';
  perform public.show_scene_photo(v_photo);
  perform public.show_scene_photo(null);
  assert (select shown_photo_id from public.scenes where id = v_scene) is null, 'the showing ended';
  perform public.show_scene_photo(v_photo);
  perform public.complete_active_scene();
  perform public.restore_scene(v_scene);
  assert (select shown_photo_id from public.scenes where id = v_scene) is null, 'a restored scene shows nothing';

  -- Stat changes
  begin
    delete from public.stat_changes;
    raise exception 'The log is writable';
  exception when insufficient_privilege then null;
  end;
  perform public.set_player_stat(v_id, 'mental', 6, 'start');
  perform public.set_player_stat(v_id, 'mental', 4, '  a cold   wind ');
  assert exists (select from public.stat_changes
    where profile_id = v_id and stat = 'mental' and delta = -2 and reason = 'a cold wind'), 'reason';
  perform public.adjust_player_stat(array[v_id], 'mental', 1);
  assert exists (select from public.stat_changes where profile_id = v_id and delta = 1 and reason = ''), 'no reason';
  perform pg_temp.act_as(v_player);
  assert exists (select from public.stat_changes where reason = 'a cold wind'), 'own changes';
  begin
    perform public.set_player_stat(v_id, 'mental', 10);
    raise exception 'A player changed a stat';
  exception when insufficient_privilege then null;
  end;
  perform pg_temp.act_as(current_setting('test.other_user'));
  assert not exists (select from public.stat_changes where profile_id = v_id), 'changes of another player';
  raise notice 'scene for players checked';
end;
$$;
rollback;
