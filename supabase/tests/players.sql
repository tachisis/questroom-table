-- Run in a test database after 20261223000700_manage_players.sql. Everything is rolled back.
-- Only the master changes the list of players; eight seats, names, icons and places are checked by the database.
begin;
create function pg_temp.act_as(p_profile text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', coalesce(current_setting('test.' || p_profile, true), ''), true),
    set_config('request.jwt.claim.role', 'authenticated', true),
    set_config('request.jwt.claims', json_build_object('sub', current_setting('test.' || p_profile, true), 'role', 'authenticated')::text, true);
$$;
-- The code and the message of a call that must fail
create function pg_temp.refused(p_call text) returns text language plpgsql as $$
begin
  execute p_call;
  return 'allowed';
exception when others then return sqlstate || ' ' || sqlerrm;
end;
$$;
create function pg_temp.add(p_number integer, p_name text, p_after text, p_icon text, p_svg text default null) returns text
language sql as $$
  select format('select public.create_player(%L, %L, %L, %L, %L)', 'player_check0000' || lpad(p_number::text, 3, '0'),
    p_name, p_after, p_icon, p_svg);
$$;
-- The players at the table in their order, by the numbers of this check
create function pg_temp.places() returns text language sql as $$
  select string_agg(right(id, 1), '' order by position) from public.profiles
  where id like 'player_check%' and archived_at is null;
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

-- Own list of players: those of the project leave the table until the rollback
update public.profiles set archived_at = now() where id <> 'master' and archived_at is null;
insert into auth.users (id, email)
  select gen_random_uuid(), 'player_check0000' || lpad(n::text, 3, '0') || '@questroom.local' from generate_series(1, 9) as n;
insert into auth.sessions (id, user_id)
  select gen_random_uuid(), id from auth.users where email like 'player_check%';
select set_config('test.master', auth_user_id::text, true) from public.profiles where id = 'master';
select set_config('test.player', id::text, true) from auth.users where email = 'player_check0000001@questroom.local';

set local role authenticated;
select pg_temp.act_as('master');
do $$
declare
  v_p1 constant text := 'player_check0000001';
  v_p2 constant text := 'player_check0000002';
  v_p3 constant text := 'player_check0000003';
begin
  -- Names, icons and the first places
  execute pg_temp.add(1, 'Проверка 1', null, 'snake');
  execute pg_temp.add(2, 'Проверка 2', '', 'dog');
  execute pg_temp.add(3, 'Проверка ё', v_p2, 'ferret');
  assert pg_temp.places() = '231', 'a new player is not where the master has put them: ' || pg_temp.places();
  assert (select position from public.profiles where id = 'master') = 0, 'the master has lost the first place';
  assert pg_temp.refused(pg_temp.add(4, 'ПРОВЕРКА Е', null, 'key')) like '%PLAYER_NAME_TAKEN', 'a taken name';
  assert pg_temp.refused(pg_temp.add(4, 'аноним', null, 'key')) like '%PLAYER_NAME_TAKEN', 'the name of the anonymous sender';
  assert pg_temp.refused(pg_temp.add(4, 'Мастер', null, 'key')) like '%PLAYER_NAME_TAKEN', 'the name of the master';
  assert pg_temp.refused(pg_temp.add(4, 'Проверка 4', null, 'dog')) like '%PLAYER_ICON_TAKEN', 'a taken icon';
  assert pg_temp.refused(pg_temp.add(4, 'Проверка 4', null, null)) like '22023%', 'a player without an icon';
  assert pg_temp.refused(pg_temp.add(4, 'Проверка 4', null, 'key', '<svg/>')) like '22023%', 'two icons at once';
  assert pg_temp.refused(pg_temp.add(4, 'Проверка 4', null, null, '<html/>')) like '23514%', 'an icon that is not an SVG';
  assert pg_temp.refused(pg_temp.add(4, 'Проверка 4', null, null, '<svg>' || repeat('я', 5120) || '</svg>')) like '23514%',
    'an icon over 10 KB';
  assert pg_temp.refused(pg_temp.add(4, '  ', null, 'key')) <> 'allowed', 'an empty name';
  assert pg_temp.refused(pg_temp.add(4, 'Одиннадцать', null, 'key')) <> 'allowed', 'a name of more than 10 characters';
  assert pg_temp.refused('select public.create_player(''den'', ''Проверка 4'', null, ''key'', null)') like '22023%', 'any id';
  assert pg_temp.refused(pg_temp.add(99, 'Проверка 4', null, 'key')) like '22023%', 'a player without an Auth user';

  -- What comes with a player
  assert exists (select from public.characters where profile_id = v_p1 and name = '' and sleep = 10 and mental = 10),
    'no character';
  assert (select alias from public.character_dossiers where profile_id = v_p1) = 'Проверка 1', 'the character has no name';

  -- Changing a player: places in both directions, the alias follows the name until there is a full name or another alias
  perform public.update_player(v_p1, 'Проверка 1', '', 'snake', null);
  assert pg_temp.places() = '123', 'moved to the beginning: ' || pg_temp.places();
  perform public.update_player(v_p1, 'Новое имя', v_p3, null, '<svg viewBox="0 0 1 1"/>');
  assert pg_temp.places() = '231', 'moved to the end: ' || pg_temp.places();
  assert (select count(distinct position) = count(*) from public.profiles), 'two players on one place';
  assert (select icon is null and icon_svg like '<svg%' from public.profiles where id = v_p1), 'the own icon is not saved';
  assert (select alias from public.character_dossiers where profile_id = v_p1) = 'Новое имя', 'the alias has not followed';
  assert pg_temp.refused(format('select public.update_player(%L, %L, null, %L, null)', v_p1, 'Проверка 2', 'snake'))
    like '%PLAYER_NAME_TAKEN', 'renamed to a taken name';
  assert pg_temp.refused('select public.update_player(''master'', ''Ведущий'', null, ''key'', null)')
    like '%PLAYER_NOT_FOUND', 'the master is not a player';

  -- Seven at the table and one removed: there is a seat for one more, the ninth is refused
  for n in 4..8 loop execute pg_temp.add(n, 'Проверка ' || n, null, 'free-' || n); end loop;
  assert pg_temp.refused(pg_temp.add(9, 'Проверка 9', null, 'free-9')) like '%PLAYERS_FULL', 'the ninth player';
  perform public.archive_player(v_p2);
  assert pg_temp.refused(pg_temp.add(9, 'Проверка 2', null, 'free-9')) like '%PLAYER_NAME_REMOVED', 'the name of a removed player';
  assert pg_temp.refused(format('select public.update_player(%L, %L, null, %L, null)', v_p2, 'Проверка 2', 'dog'))
    like '%PLAYER_NOT_FOUND', 'a removed player is changed';
  execute pg_temp.add(9, 'Проверка 9', null, 'dog');
  assert pg_temp.refused(format('select public.restore_player(%L, array[''key''])', v_p2)) like '%PLAYERS_FULL', 'returned as the ninth';
  assert pg_temp.refused('select public.archive_player(''master'')') like '%PLAYER_NOT_FOUND', 'the master is removed';
  assert public.player_auth_user('master') is null, 'the account of the master is within reach';

  -- The table does nothing with a removed player
  assert pg_temp.refused(format('select public.set_player_stat(%L, ''sleep'', 5)', v_p2)) like '42501%', 'the stat of a removed player';
  assert pg_temp.refused(format('select public.place_map_token(gen_random_uuid(), %L, null, 0.5, 0.5)', v_p2)) like '55000%removed%',
    'the token of a removed player';

  -- The way back: the end of the list, and the first free icon because the old one is taken
  perform public.archive_player(v_p3);
  assert public.restore_player(v_p2, array['dog', 'free-4', 'moon', 'eye']) = 'moon', 'not the first free icon';
  assert pg_temp.places() = '14567892', 'returned not to the end: ' || pg_temp.places();
  assert public.restore_player(v_p2, array['eye']) is null, 'the second return has changed something';
  assert (select icon from public.profiles where id = v_p2) = 'moon', 'the second return has changed the icon';
  perform public.archive_player('player_check0000009');
  assert pg_temp.refused(format('select public.restore_player(%L, array[''moon''])', v_p3)) = 'allowed', 'an own free icon is enough';
  assert (select icon from public.profiles where id = v_p3) = 'ferret', 'the free icon has been replaced';
  perform public.end_player_sessions('player_check0000004');
end;
$$;

-- Sessions end with the removal and with a new password, and only for that player
reset role;
do $$
begin
  assert (
    select array_agg(right(p.id, 1) order by p.id) from public.profiles as p
    where p.id like 'player_check%' and not exists (select from auth.sessions where user_id = p.auth_user_id)
  ) = array['2', '3', '4', '9'], 'wrong sessions are closed';
end;
$$;

-- A player and a guest reach none of it
set local role authenticated;
select pg_temp.act_as('player');
do $$
declare
  v_call text;
begin
  assert public.current_profile_id() = 'player_check0000001', 'the check does not act as a player';
  foreach v_call in array array[
    pg_temp.add(9, 'Проверка 0', null, 'eye'),
    'select public.update_player(''player_check0000001'', ''Я'', null, ''eye'', null)',
    'select public.archive_player(''player_check0000004'')',
    'select public.restore_player(''player_check0000009'', array[''eye''])',
    'select public.player_auth_user(''player_check0000004'')',
    'select public.end_player_sessions(''player_check0000004'')',
    'select public.drop_player_sessions(''player_check0000004'')',
    'select public.place_player(''player_check0000001'', '''')',
    'update public.profiles set name = ''Я'''
  ] loop
    assert pg_temp.refused(v_call) like '42501%', 'a player may: ' || v_call;
  end loop;
end;
$$;
set local role anon;
do $$
declare
  v_name text;
begin
  for v_name in
    select oid::regprocedure::text from pg_proc where pronamespace = 'public'::regnamespace and proname in (
      'create_player', 'update_player', 'archive_player', 'restore_player', 'player_auth_user', 'end_player_sessions',
      'lock_player_list', 'check_player_seat', 'check_player_form', 'place_player', 'drop_player_sessions'
    )
  loop
    assert not has_function_privilege('anon', v_name, 'execute'), 'a guest may call ' || v_name;
  end loop;
  assert (select icon_svg from public.profiles where id = 'player_check0000001') like '<svg%', 'the login screen has no own icon';
  assert not exists (select from public.profiles where id = 'player_check0000009'), 'a guest sees a removed player';
end;
$$;
rollback;
