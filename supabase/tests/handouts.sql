-- Run in a test database. All fixture writes are rolled back.
-- Rights of handouts (docs/finds.md, section 11), called the way the browser calls them.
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
-- What the caller sees of a handout: the row and its picture always go together
create function pg_temp.sees(p_id uuid, p_image text) returns boolean language plpgsql as $$
declare
  v_row boolean := exists (select from public.handouts where id = p_id);
begin
  assert v_row = public.can_read_questroom_asset('handout-images', p_image), 'the row and the file differ';
  return v_row;
end;
$$;
insert into auth.users (id, email)
  select gen_random_uuid(), 'sql-check-' || n || '@example.test' from generate_series(1, 3) n;
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_' || n, 'Проверка ' || n, u.email, u.id, (select max(position) from public.profiles) + n
  from generate_series(1, 3) n join auth.users u on u.email = 'sql-check-' || n || '@example.test';
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('test.nobody', gen_random_uuid()::text, true);
select set_config('request.jwt.claim.role', 'authenticated', true);
update public.scenes set status = 'completed', completed_at = now() where status = 'active';
do $$
declare
  v_location uuid;
  v_scene uuid;
begin
  insert into public.locations (title) values ('Проверка') returning id into v_location;
  insert into public.scenes (title, location_id, status) values ('Проверка', v_location, 'active') returning id into v_scene;
  insert into public.scene_photos (scene_id, storage_path) values (v_scene, 'scenes/' || v_scene || '/photo.webp');
  perform set_config('test.scene', v_scene::text, true);
end;
$$;
set local role authenticated;

do $$
declare
  v_note uuid := gen_random_uuid();
  v_key uuid := gen_random_uuid();
  v_image text := 'handouts/' || v_key || '/picture.webp';
  v_revision uuid;
  v_updated timestamptz;
  v_photo uuid;
  v_call text;
begin
  -- ---------- one content, saved by the master ----------
  perform pg_temp.act_as('master');
  assert public.can_insert_questroom_asset('handout-images', v_image), 'the picture comes before the handout';
  assert not public.can_insert_questroom_asset('handout-images', 'handouts/other/picture.webp'), 'a folder without an id';
  select revision into v_revision from public.materials_refresh;
  perform public.save_handout(v_note, ' Записка ', 'Текст', null, null, 'Секрет', true);
  perform public.save_handout(v_key, 'Ключ', null, v_image, ' ', '', true);
  assert (select revision from public.materials_refresh) <> v_revision, 'a new handout is a signal';
  assert (select title from public.handouts where id = v_note) = 'Записка';
  assert (select image_caption from public.handouts where id = v_key) is null, 'an empty caption is no caption';
  assert not public.can_delete_questroom_asset('handout-images', v_image), 'a picture in use stays';
  foreach v_call in array array[
    format('select public.save_handout(gen_random_uuid(), %L, null, null, null, null, true)', 'Пусто'),
    format('select public.save_handout(gen_random_uuid(), %L, %L, null, null, null, true)', 'Пусто', '  '),
    format('select public.save_handout(gen_random_uuid(), %L, %L, null, null, null, true)', ' ', 'Текст'),
    format('select public.save_handout(%L, %L, %L, %L, null, null, true)', v_key, 'Оба', 'Текст', v_image),
    format('select public.save_handout(gen_random_uuid(), %L, %L, null, %L, null, true)', 'Подпись', 'Текст', 'Подпись')
  ] loop
    assert pg_temp.refused(v_call) = '23514', 'wrong content: ' || v_call;
  end loop;
  assert pg_temp.refused(format('select public.save_handout(%L, %L, null, %L, null, null, true)', v_note, 'x', v_image)) = '22023',
    'a picture of another handout';
  -- Notes are not a change of the handout
  select revision, h.updated_at into v_revision, v_updated from public.materials_refresh, public.handouts h where h.id = v_note;

  -- ---------- hidden, then open to one player ----------
  perform pg_temp.act_as('player_1');
  assert not pg_temp.sees(v_key, v_image) and not exists (select from public.handouts), 'hidden handout';
  perform pg_temp.act_as('master');
  perform public.set_handout_access(v_key, array['player_1']);
  perform public.set_handout_access(v_note, array['player_1', 'player_2']);
  perform pg_temp.act_as('player_1');
  assert pg_temp.sees(v_key, v_image), 'open handout';
  assert (select array_agg(distinct profile_id) from public.handout_access) = array['player_1'], 'who else reads it is not told';
  assert not exists (select from public.handout_master_notes), 'notes of the master';
  perform public.mark_handout_seen(v_key);
  assert (select seen_at from public.handout_access where handout_id = v_key) is not null;
  select revision into v_revision from public.materials_refresh;
  perform public.mark_handout_seen(v_key);
  assert (select revision from public.materials_refresh) = v_revision, 'the second look is not a signal';
  foreach v_call in array array[
    format('select public.save_handout(%L, %L, %L, null, null, null, true)', v_note, 'x', 'x'),
    format('select public.delete_handout(%L)', v_note),
    format('select public.set_handout_access(%L, array[%L])', v_note, 'player_3'),
    format('select public.show_handout_on_table(%L)', v_note),
    format('select public.set_handout_owner(%L, %L)', v_note, 'player_1'),
    format('select public.stop_handout_show(%L)', v_note),
    -- Open is not owned
    format('select public.transfer_handout(%L, %L)', v_key, 'player_2'),
    format('select public.show_own_handout(%L, array[%L])', v_key, 'player_2'),
    format('select public.transfer_handout(%L, %L)', gen_random_uuid(), 'player_2'),
    format('select public.move_handout(%L, %L)', v_key, 'player_1'),
    format('update public.handouts set title = %L where id = %L', 'x', v_note),
    format('insert into public.handout_owners (handout_id, profile_id) values (%L, %L)', v_note, 'player_1'),
    format('delete from public.handout_access where handout_id = %L', v_note)
  ] loop
    assert pg_temp.refused(v_call) = '42501', 'allowed to a player: ' || v_call;
  end loop;
  assert not public.can_insert_questroom_asset('handout-images', v_image), 'upload by a player';
  perform pg_temp.act_as('player_2');
  assert not pg_temp.sees(v_key, v_image), 'open to another player only';
  perform pg_temp.act_as('nobody');
  assert not pg_temp.sees(v_key, v_image), 'a user without a profile';
  assert pg_temp.refused(format('select public.mark_handout_seen(%L)', v_key)) = '42501';

  -- The mark stays with the access and goes with it
  perform pg_temp.act_as('master');
  assert pg_temp.refused(format('select public.set_handout_access(%L, array[%L])', v_key, 'master')) = '22023', 'the master as a player';
  perform public.set_handout_access(v_key, array['player_1', 'player_2']);
  assert (select seen_at from public.handout_access where handout_id = v_key and profile_id = 'player_1') is not null, 'the mark is lost';
  perform public.set_handout_access(v_key, '{}');
  perform pg_temp.act_as('player_1');
  assert not pg_temp.sees(v_key, v_image), 'closed again';
  perform pg_temp.act_as('master');
  perform public.set_handout_access(v_key, array['player_1']);
  assert (select seen_at from public.handout_access where handout_id = v_key) is null, 'open again is new again';
  perform public.set_handout_access(v_key, '{}');
  assert (select updated_at from public.handouts where id = v_note) = v_updated;

  -- ---------- a thing of a character ----------
  perform public.set_handout_owner(v_key, 'player_1');
  perform pg_temp.act_as('player_1');
  assert pg_temp.sees(v_key, v_image), 'the owner sees it';
  assert pg_temp.refused(format('select public.show_own_handout(%L, array[%L])', v_key, 'player_1')) = '22023', 'to oneself';
  assert pg_temp.refused(format('select public.transfer_handout(%L, %L)', v_key, 'player_1')) = '22023', 'to oneself';
  assert pg_temp.refused(format('select public.transfer_handout(%L, %L)', v_key, 'master')) = '22023', 'to the master';
  assert (select profile_id from public.handout_owners where handout_id = v_key) = 'player_1', 'a refusal changes nothing';
  perform public.show_own_handout(v_key, array['player_2', 'player_3']);
  assert (select count(*) from public.handout_shows) = 2, 'the owner knows who looks';
  perform pg_temp.act_as('player_2');
  assert pg_temp.sees(v_key, v_image), 'shown by the owner';
  assert (select profile_id from public.handout_owners) = 'player_1', 'whose it is';
  assert (select array_agg(profile_id) from public.handout_shows) = array['player_2'], 'who else looks is not told';
  assert pg_temp.refused(format('select public.transfer_handout(%L, %L)', v_key, 'player_3')) = '42501';
  assert pg_temp.refused(format('select public.show_own_handout(%L, array[%L])', v_key, 'player_3')) = '42501';
  perform pg_temp.act_as('player_1');
  perform public.show_own_handout(v_key, array['player_2']);
  perform pg_temp.act_as('player_3');
  assert not pg_temp.sees(v_key, v_image), 'no longer shown';
  perform pg_temp.act_as('master');
  perform public.stop_handout_show(v_key);
  perform pg_temp.act_as('player_2');
  assert not pg_temp.sees(v_key, v_image) and not exists (select from public.handout_owners), 'stopped by the master';

  perform pg_temp.act_as('player_1');
  perform public.show_own_handout(v_key, array['player_2']);
  perform public.transfer_handout(v_key, 'player_3');
  assert not pg_temp.sees(v_key, v_image), 'passed on';
  perform pg_temp.act_as('player_2');
  assert not pg_temp.sees(v_key, v_image), 'the showing ends with the transfer';
  perform pg_temp.act_as('player_3');
  assert pg_temp.sees(v_key, v_image), 'the new owner';
  perform pg_temp.act_as('master');
  perform public.set_handout_owner(v_key, null);
  assert exists (select from public.handouts where id = v_key), 'taken back, not deleted';
  perform pg_temp.act_as('player_3');
  assert not pg_temp.sees(v_key, v_image), 'taken back';

  -- ---------- large on the table ----------
  perform pg_temp.act_as('master');
  select id into v_photo from public.scene_photos where scene_id = current_setting('test.scene')::uuid;
  perform public.show_scene_photo(v_photo);
  perform public.show_handout_on_table(v_key);
  assert (select shown_photo_id is null and shown_photo_at is null and shown_handout_id = v_key and shown_handout_at is not null
    from public.scenes where status = 'active'), 'the handout takes the place of the photo';
  perform pg_temp.act_as('player_2');
  assert pg_temp.sees(v_key, v_image), 'on the table it is open to everyone';
  assert (select shown_handout_id from public.scenes) = v_key;
  perform pg_temp.act_as('master');
  perform public.show_scene_photo(v_photo);
  assert (select shown_photo_id = v_photo and shown_handout_id is null from public.scenes where status = 'active'), 'and back';
  perform public.show_handout_on_table(v_key);
  perform public.show_handout_on_table(null);
  assert exists (select from public.handout_access where handout_id = v_key), 'taken from the table it stays open';
  perform public.show_handout_on_table(v_key);
  perform public.set_handout_access(v_key, '{}');
  assert (select shown_handout_id is null and shown_handout_at is null from public.scenes where status = 'active'), 'hidden from everyone';

  -- ---------- text instead of the picture, then deleted ----------
  perform public.save_handout(v_key, 'Ключ', 'Описание', null, null, '', false);
  assert public.can_delete_questroom_asset('handout-images', v_image) and public.can_read_questroom_asset('handout-images', v_image),
    'the old picture can be removed';
  perform public.set_handout_owner(v_key, 'player_1');
  perform public.show_handout_on_table(v_key);
  perform public.delete_handout(v_key);
  assert not exists (select from public.handout_access where handout_id = v_key)
    and not exists (select from public.handout_owners where handout_id = v_key), 'nothing is left';
  assert (select shown_handout_id from public.scenes where status = 'active') is null, 'not on the table either';
  assert pg_temp.refused(format('select public.set_handout_access(%L, array[%L])', v_key, 'player_1')) = '22023', 'a deleted one';
  assert pg_temp.refused(format('select public.save_handout(%L, %L, %L, null, null, null, false)', v_key, 'x', 'x')) = '22023', 'a deleted one does not come back';

  -- ---------- for the checks below ----------
  perform public.set_handout_access(v_note, array['player_1', 'player_2']);
  perform public.set_handout_owner(v_note, 'player_1');
  perform public.show_handout_on_table(v_note);
  perform set_config('test.note', v_note::text, true);
  perform pg_temp.act_as('player_1');
  perform public.show_own_handout(v_note, array['player_2']);
end;
$$;

-- A removed player: shows nothing, gets nothing, keeps the thing and the access for the return
reset role;
update public.profiles set archived_at = now() where id = 'player_1';
update public.scenes set status = 'completed', completed_at = now() where id = current_setting('test.scene')::uuid;
set local role authenticated;
do $$
declare
  v_note uuid := current_setting('test.note');
begin
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.handouts) and not exists (select from public.handout_owners), 'a removed player';
  perform pg_temp.act_as('master');
  assert not exists (select from public.handout_shows), 'a removed player shows nothing';
  assert (select shown_handout_id is null and shown_handout_at is null from public.scenes where id = current_setting('test.scene')::uuid),
    'a finished scene shows nothing';
  perform public.set_handout_access(v_note, array['player_2']);
  assert exists (select from public.handout_access where handout_id = v_note and profile_id = 'player_1'), 'the access waits';
  assert pg_temp.refused(format('select public.set_handout_owner(%L, %L)', gen_random_uuid(), 'player_1')) = '22023';
  assert pg_temp.refused(format('select public.set_handout_access(%L, array[%L])', v_note, 'player_1')) = '22023', 'to a removed player';
  assert pg_temp.refused(format('select public.show_handout_on_table(%L)', v_note)) = '55000', 'no scene';
  perform public.set_handout_owner(v_note, 'player_2');
  assert (select profile_id from public.handout_owners where handout_id = v_note) = 'player_2', 'the master passes it on';
end;
$$;
reset role;

-- Rights are given one by one: nothing for a guest, no helpers and no direct writes for a player
do $$
declare
  v_helpers constant text[] := array['move_handout', 'lock_handout', 'lock_own_handout', 'check_handout_recipients', 'require_master'];
  v_function record;
  v_table regclass;
begin
  for v_function in
    select p.oid, p.proname from pg_proc p
    where p.pronamespace = 'public'::regnamespace and (p.proname ~ 'handout' or p.proname = 'require_master')
  loop
    assert not has_function_privilege('anon', v_function.oid, 'execute'), 'a guest calls ' || v_function.proname;
    assert has_function_privilege('authenticated', v_function.oid, 'execute') = (v_function.proname <> all (v_helpers)),
      'the wrong right to call ' || v_function.proname;
  end loop;
  foreach v_table in array array['public.handouts', 'public.handout_access', 'public.handout_owners',
    'public.handout_shows', 'public.handout_master_notes']::regclass[]
  loop
    assert not has_table_privilege('anon', v_table, 'select, insert, update, delete, truncate, references, trigger, maintain'),
      'a guest and ' || v_table;
    assert not has_table_privilege('authenticated', v_table, 'insert, update, delete, truncate, references, trigger, maintain'),
      'a direct write to ' || v_table;
  end loop;
end;
$$;
rollback;
