-- Run in a test database. Everything is rolled back.
-- A removed player with a live token reads and does nothing, keeps all the data, and gets everything back on return.
begin;
create function pg_temp.act_as(p_profile text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', current_setting('test.' || p_profile), true),
    set_config('request.jwt.claim.role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', current_setting('test.' || p_profile), 'role', 'authenticated')::text, true),
    set_config('realtime.topic', 'questroom-table-presence', true);
$$;
-- The error code of a call that must fail
create function pg_temp.refused(p_call text) returns text language plpgsql as $$
begin
  execute p_call;
  return 'allowed';
exception when others then return sqlstate;
end;
$$;
create function pg_temp.send(p_self text, p_to text) returns text language sql as $$
  select format('select public.send_phone_message(%L, %L, %L)', p_self,
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'to', p_to)), 'text');
$$;
create function pg_temp.readers(p_dossier uuid) returns jsonb language sql as $$
  select public.read_character_secrets(p_dossier) -> 0 -> 'readers';
$$;
create function pg_temp.has_contact(p_self text, p_key text) returns boolean language sql as $$
  select exists (select from jsonb_array_elements(public.list_phone_contacts(p_self)) c where c ->> 'key' = p_key);
$$;
create function pg_temp.in_catalog(p_dossier uuid) returns boolean language sql as $$
  select exists (select from jsonb_array_elements(public.list_character_dossiers()) d where d ->> 'id' = p_dossier::text);
$$;

-- Own players, so that the checks do not depend on who plays in the test project. player_1 is the one removed
insert into auth.users (id, email)
  select gen_random_uuid(), 'sql-check-' || n || '@example.test' from generate_series(1, 2) as n;
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_' || n, 'Проверка ' || n, u.email, u.id, (select max(position) from public.profiles) + n
  from generate_series(1, 2) as n join auth.users as u on u.email = 'sql-check-' || n || '@example.test';
insert into public.characters (profile_id, name, portrait_path)
  select 'player_' || n, 'Персонаж ' || n, 'archived-check/player-' || n || '.webp' from generate_series(1, 2) as n;
insert into public.character_refresh (recipient) select 'player_' || n from generate_series(1, 2) as n;
insert into public.phone_refresh (recipient) select 'player_' || n from generate_series(1, 2) as n;
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('test.dossier_' || right(profile_id, 1), id::text, true)
  from public.character_dossiers where profile_id in ('player_1', 'player_2');

-- At least one row that a player may read in every table and bucket, whatever is in the database now
do $$
declare
  v_location uuid;
  v_map uuid;
  v_scene uuid;
  v_handout uuid;
  v_npc uuid;
begin
  set local session_replication_role = replica;
  update public.scenes set status = 'completed' where status = 'active';
  insert into public.locations (title) values ('Archived check') returning id into v_location;
  insert into public.location_materials (location_id, is_open_to_players) values (v_location, true);
  insert into public.location_players (location_id, profile_id) values (v_location, 'player_1');
  insert into public.location_maps (location_id, storage_path, label, is_open_to_players)
    values (v_location, 'archived-check/map.webp', 'Archived check', true) returning id into v_map;
  insert into public.location_photos (location_id, storage_path, is_open_to_players)
    values (v_location, 'archived-check/location-photo.webp', true);
  insert into public.location_map_drawings (map_id, elements) values (v_map, '[]');
  insert into public.scenes (title, location_id, selected_map_id, status)
    values ('Archived check', v_location, v_map, 'active') returning id into v_scene;
  insert into public.npcs (name, revealed) values ('Archived check', true) returning id into v_npc;
  insert into public.character_dossiers (npc_id) values (v_npc);
  insert into public.scene_npcs (scene_id, npc_id) values (v_scene, v_npc);
  insert into public.scene_photos (scene_id, storage_path) values (v_scene, 'archived-check/photo.webp');
  insert into public.map_tokens (scene_id, map_id, profile_id, x, y) values (v_scene, v_map, 'player_1', 0.5, 0.5);
  insert into public.world_articles (title, is_open_to_players, image_path)
    values ('Archived check', true, 'archived-check/article.webp');
  insert into public.rule_sections (title, sort_order) values ('Archived check', 1000000);
  insert into public.handouts (title, image_path) values ('Archived check', 'archived-check/handout.webp') returning id into v_handout;
  insert into public.handout_access (handout_id, profile_id) values (v_handout, 'player_1');
  insert into public.handout_owners (handout_id, profile_id) values (v_handout, 'player_1');
  insert into public.handout_shows (handout_id, profile_id) values (v_handout, 'player_2');
  insert into public.rolls (profile_id, value, label) values ('player_1', 7, 'Archived check');
  insert into public.roll_requests (profile_id, label) values ('player_1', 'Archived check');
  insert into public.stat_changes (profile_id, stat, delta, reason) values ('player_1', 'sleep', -1, '');
  insert into public.character_notes (profile_id, content) values ('player_1', 'Archived check');
  insert into storage.objects (bucket_id, name) values
    ('scene-photos', 'archived-check/photo.webp'), ('location-maps', 'archived-check/map.webp'),
    ('world-images', 'archived-check/article.webp'),
    ('handout-images', 'archived-check/handout.webp'), ('location-photos', 'archived-check/location-photo.webp'),
    ('portraits', 'archived-check/player-1.webp'), ('portraits', 'archived-check/player-2.webp');
  set local session_replication_role = origin;
  perform set_config('test.handout', v_handout::text, true), set_config('test.npc', v_npc::text, true), set_config('test.map', v_map::text, true);
end;
$$;

-- How many rows the caller sees in every table of the site, also in those that a later migration adds
create function pg_temp.visible() returns jsonb language plpgsql as $$
declare
  v_table text;
  v_count bigint;
  v_result jsonb := '{}'::jsonb;
begin
  for v_table in
    select format('%I.%I', schemaname, tablename) from pg_tables
    where schemaname = 'public' or (schemaname, tablename) = ('storage', 'objects')
  loop
    begin
      execute format('select count(*) from %s', v_table) into v_count;
    exception when insufficient_privilege then v_count := null;
    end;
    v_result := v_result || jsonb_build_object(v_table, v_count);
  end loop;
  return v_result;
end;
$$;
-- What the caller can write directly, in every table. Without reading a column only the rights and policies of writing
-- decide, so a write policy that lets the caller through is not hidden behind the closed reading
create function pg_temp.writable() returns text[] language plpgsql as $$
declare
  v_table regclass;
  v_column text;
  v_call text;
  v_rows bigint;
  v_result text[] := '{}';
begin
  -- Otherwise a trigger of Storage refuses every direct delete and hides what the policies say
  perform set_config('storage.allow_delete_query', 'true', true);
  for v_table in
    select format('%I.%I', schemaname, tablename)::regclass from pg_tables
    where schemaname = 'public' or (schemaname, tablename) = ('storage', 'objects')
  loop
    select quote_ident(attname) into v_column from pg_attribute
      where attrelid = v_table and attnum > 0 and not attisdropped and attgenerated = '' and attidentity = ''
        and has_column_privilege(v_table, attnum, 'update')
      order by attnum limit 1;
    foreach v_call in array array[
      format('insert into %s default values', v_table),
      format('delete from %s', v_table),
      'update ' || v_table || ' set ' || v_column || ' = null'
    ] loop
      continue when v_call is null;
      begin
        execute v_call;
        get diagnostics v_rows = row_count;
        if v_rows > 0 then raise exception 'written'; end if;
      exception
        when insufficient_privilege then null;
        -- Any other error comes after the policies have let the row through
        when others then v_result := v_result || v_call;
      end;
    end loop;
  end loop;
  return v_result;
end;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Functions that bypass the policies and are open to players. A new one must refuse a removed player:
-- check that it asks current_profile_id() or is_master(), then add it here
do $$
declare
  v_unknown text;
begin
  select string_agg(oid::regprocedure::text, ', ') into v_unknown from pg_proc
  where pronamespace = 'public'::regnamespace and prosecdef and has_function_privilege('authenticated', oid, 'execute')
    and proname not in (
      'alias', 'archive_player', 'can_delete_questroom_asset', 'can_insert_questroom_asset', 'can_read_dossier',
      'can_read_questroom_asset', 'can_see_handout', 'can_see_location_map', 'can_see_location_photo', 'can_see_scene_npc', 'can_see_table_state', 'complete_active_scene',
      'copy_scene', 'create_player', 'current_profile_id', 'delete_handout', 'delete_phone_message', 'delete_scene',
      'end_player_sessions', 'is_character_secret_reader', 'is_handout_owner', 'is_location_open', 'is_master', 'is_scene_on_table', 'list_character_dossiers', 'list_phone_contacts', 'list_phone_messages',
      'list_phone_threads', 'list_scene_npcs', 'list_unread_phone_messages', 'mark_handout_seen', 'mark_phone_thread_read',
      'move_rule_section', 'move_scene_photo_to_location', 'place_map_token', 'player_auth_user', 'plays_in', 'point_at_map', 'read_character_secrets', 'record_roll',
      'request_rolls', 'restore_player', 'restore_scene', 'reveal_hidden_roll', 'save_character_dossier', 'save_drawn_map', 'save_handout', 'save_location',
      'save_phone_contact', 'save_scene_editor_npc', 'send_phone_message', 'set_handout_access', 'set_handout_owner', 'set_location_access', 'set_location_map_access', 'set_location_photo_access',
      'set_npc_ambush', 'set_npc_stat', 'set_phone_contact', 'show_handout_on_table', 'show_location_photo', 'show_own_handout', 'show_scene_photo',
      'restrict_viewing_request', 'start_scene', 'stop_handout_show', 'transfer_handout', 'update_player'
    );
  assert v_unknown is null, 'functions not checked for a removed player: ' || v_unknown;
end;
$$;

set local role authenticated;
do $$
declare
  dossier_1 uuid := current_setting('test.dossier_1');
  dossier_2 uuid := current_setting('test.dossier_2');
  map uuid := current_setting('test.map');
  v_payload jsonb;
  v_seen jsonb;
  v_phone uuid;
  v_catalog uuid;
  v_list uuid;
begin
  -- Before the removal: the characters know each other, player_1 reads two secrets and has written to player_2
  perform pg_temp.act_as('master');
  v_payload := jsonb_build_object('id', dossier_2, 'name', 'Персонаж 2', 'alias', '', 'occupation', '',
    'portrait_path', 'archived-check/player-2.webp', 'role_description', '', 'age', '', 'status', 'alive', 'biography', '',
    'relations', jsonb_build_array(dossier_1, (select id from public.character_dossiers where npc_id = current_setting('test.npc')::uuid)),
    'secrets', jsonb_build_array(
      jsonb_build_object('body', 'first', 'visibility', 'selected', 'readers', jsonb_build_array('player_1')),
      jsonb_build_object('body', 'second', 'visibility', 'all', 'readers', '[]'::jsonb)));
  perform public.save_character_dossier(v_payload);
  perform pg_temp.act_as('player_1');
  execute pg_temp.send('player:player_1', 'player:player_2');
  execute pg_temp.send('player:player_1', 'anon');
  v_seen := pg_temp.visible();
  -- What a player never reads: tables of the master and those behind functions
  assert not exists (
    select from jsonb_each_text(v_seen) where value = '0' and key not in (
      'public.character_secret_readers', 'public.hidden_rolls', 'public.location_map_drawings', 'public.location_master_notes', 'public.npc_notes',
      'public.handout_master_notes', 'public.npcs', 'public.phone_contacts', 'public.phone_messages', 'public.scene_history_snapshots',
      'public.scene_master_notes', 'public.scene_npc_ambush'
    )
  ), 'a table without a fixture: ' || v_seen::text;
  assert jsonb_array_length(public.read_character_secrets(dossier_2)) = 2;
  assert cardinality(pg_temp.writable()) > 0, 'the check of writing finds nothing even for an active player';

  select revision into v_phone from public.phone_refresh where recipient = 'player_1';
  select revision into v_catalog from public.character_refresh where recipient = 'player_1';
  select revision into v_list from public.profile_list_refresh;
  perform set_config('test.phone', v_phone::text, true), set_config('test.catalog', v_catalog::text, true),
    set_config('test.list', v_list::text, true), set_config('test.payload', v_payload::text, true);

  -- Nobody but the functions of the site changes a profile
  assert pg_temp.refused($q$update public.profiles set archived_at = null where id = 'player_1'$q$) = '42501';
  perform pg_temp.act_as('master');
  assert pg_temp.refused($q$update public.profiles set archived_at = now() where id = 'player_1'$q$) = '42501';
end;
$$;

reset role;
update public.profiles set archived_at = now() where id = 'player_1';
do $$
begin
  assert pg_temp.refused($q$update public.profiles set archived_at = now() where id = 'master'$q$) = '23514', 'master archived';
  assert not exists (select from public.phone_refresh where revision::text = current_setting('test.phone')), 'no phone signal';
  assert not exists (select from public.character_refresh where revision::text = current_setting('test.catalog')), 'no catalog signal';
  assert not exists (select from public.profile_list_refresh where revision::text = current_setting('test.list')), 'no list signal';
  assert not exists (select from public.roll_requests where profile_id = 'player_1'), 'the request is still there';
end;
$$;

set local role authenticated;
do $$
declare
  dossier_1 uuid := current_setting('test.dossier_1');
  dossier_2 uuid := current_setting('test.dossier_2');
  map uuid := current_setting('test.map');
  v_seen jsonb;
  v_call text;
  v_refused text;
  v_payload jsonb := current_setting('test.payload');
begin
  -- The removed player: not a row, not a file; of the list only what a guest sees, and the signal without data
  perform pg_temp.act_as('player_1');
  v_seen := pg_temp.visible() - 'public.profiles' - 'public.profile_list_refresh';
  assert not exists (select from jsonb_each_text(v_seen) where value <> '0'), 'removed player reads: ' || v_seen::text;
  assert not exists (select from public.profiles where archived_at is not null), 'removed player reads the removed';
  assert pg_temp.writable() = '{}', 'removed player writes: ' || pg_temp.writable()::text;
  assert exists (select from public.profile_list_refresh), 'removed player gets no signal';
  assert jsonb_array_length(public.list_character_dossiers()) = 0;
  assert jsonb_array_length(public.list_scene_npcs()) = 0;
  assert jsonb_array_length(public.read_character_secrets(dossier_2)) = 0;
  assert not public.can_read_questroom_asset('scene-photos', 'archived-check/photo.webp');
  assert not public.can_read_questroom_asset('location-photos', 'archived-check/location-photo.webp');
  assert not public.can_read_questroom_asset('portraits', 'archived-check/player-1.webp');
  foreach v_call in array array[
    pg_temp.send('player:player_1', 'player:player_2'),
    $q$select public.list_phone_threads('player:player_1')$q$,
    $q$select public.list_phone_contacts('player:player_1')$q$,
    $q$select public.list_phone_messages('player:player_1', 'player:player_2')$q$,
    $q$select public.list_unread_phone_messages()$q$,
    $q$select public.record_roll(5)$q$,
    $q$insert into public.rolls (profile_id, value) values ('player_1', 5)$q$,
    $q$insert into public.character_notes (profile_id, content) values ('player_1', 'x')$q$,
    format('select public.mark_handout_seen(%L)', current_setting('test.handout')),
    format('select public.transfer_handout(%L, ''player_2'')', current_setting('test.handout')),
    format('select public.show_own_handout(%L, array[''player_2''])', current_setting('test.handout')),
    format('select public.point_at_map(%L, gen_random_uuid(), 0.5, 0.5)', map),
    format('select public.place_map_token(%L, ''player_1'', null, 0.5, 0.5)', map),
    $q$insert into realtime.messages (topic, extension) values ('questroom-table-presence', 'presence')$q$
  ] loop
    v_refused := pg_temp.refused(v_call);
    assert v_refused = '42501', v_refused || ' for the removed player: ' || v_call;
  end loop;

  -- The others: the removed player is out of the lists, the name and the conversation stay
  perform pg_temp.act_as('player_2');
  assert (select name from public.profiles where id = 'player_1') = 'Проверка 1';
  assert exists (select from public.rolls where profile_id = 'player_1');
  assert not pg_temp.in_catalog(dossier_1) and pg_temp.in_catalog(dossier_2);
  assert not public.can_read_dossier(dossier_1);
  assert not pg_temp.has_contact('player:player_2', 'player:player_1');
  assert jsonb_array_length(public.list_phone_messages('player:player_2', 'player:player_1') -> 'messages') = 1;
  assert public.list_phone_messages('player:player_2', 'player:player_1') ->> 'locked' = 'archived';
  assert pg_temp.refused(pg_temp.send('player:player_2', 'player:player_1')) = '42501';

  perform pg_temp.act_as('master');
  assert not pg_temp.in_catalog(dossier_1);
  assert not pg_temp.has_contact('anon', 'player:player_1') and pg_temp.has_contact('anon', 'player:player_2');
  assert public.list_phone_messages('anon', 'player:player_1') ->> 'locked' = 'archived';
  assert public.list_phone_messages('anon', 'player:player_2') -> 'locked' = 'null'::jsonb;
  assert pg_temp.refused(pg_temp.send('anon', 'player:player_1')) = '42501';
  perform public.request_rolls(array['player_1', 'player_2'], 'Archived check');
  assert (select array_agg(profile_id) from public.roll_requests where profile_id in ('player_1', 'player_2')) = array['player_2'];
  perform public.adjust_player_stat(array['player_1', 'player_2'], 'sleep', -1);
  assert (select array_agg(sleep order by profile_id) from public.characters where profile_id in ('player_1', 'player_2'))
    = array[10, 9]::smallint[], 'stats of the removed player changed';

  -- The master saves the other character: the form knows nothing of the relation with the removed one
  v_payload := v_payload || jsonb_build_object('biography', 'changed', 'original_secrets', public.read_character_secrets(dossier_2),
    'relations', (select d -> 'relations' from jsonb_array_elements(public.list_character_dossiers()) d where d ->> 'id' = dossier_2::text));
  assert jsonb_array_length(v_payload -> 'relations') = 1, 'the relation with the removed player is in the form';
  perform public.save_character_dossier(v_payload);
  assert pg_temp.readers(dossier_2) = '["player_1"]'::jsonb;
end;
$$;

-- A guest: active players only
select set_config('request.jwt.claim.sub', '', true), set_config('request.jwt.claims', '', true),
  set_config('request.jwt.claim.role', 'anon', true);
set local role anon;
do $$
begin
  assert (select array_agg(id) from public.profiles where id in ('player_1', 'player_2')) = array['player_2'];
end;
$$;

reset role;
update public.profiles set archived_at = null where id = 'player_1';
set local role authenticated;
do $$
declare
  dossier_1 uuid := current_setting('test.dossier_1');
  dossier_2 uuid := current_setting('test.dossier_2');
begin
  perform pg_temp.act_as('player_1');
  assert jsonb_array_length(public.read_character_secrets(dossier_2)) = 2, 'a secret is lost';
  assert exists (
    select from jsonb_array_elements(public.list_character_dossiers()) d
    where d ->> 'id' = dossier_2::text and d -> 'relations' ? dossier_1::text
  ), 'the relation is lost';
  assert exists (select from public.character_notes where profile_id = 'player_1');
  assert exists (select from public.map_tokens where profile_id = 'player_1');
  assert exists (select from public.handout_owners where profile_id = 'player_1');
  assert not exists (select from public.handout_shows), 'the showing came back';
  assert public.list_phone_messages('player:player_1', 'player:player_2') -> 'locked' = 'null'::jsonb;
  perform pg_temp.act_as('player_2');
  assert pg_temp.has_contact('player:player_2', 'player:player_1') and pg_temp.in_catalog(dossier_1);
end;
$$;
rollback;
