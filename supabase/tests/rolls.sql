-- Run in a test database after 20261223000100_roll_labels.sql. All fixture writes are rolled back.
-- Rights of rolls, roll requests and hidden rolls (docs/rolls.md), called the way the browser calls them.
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
-- Own players, so that the checks do not depend on who plays in the test project
insert into auth.users (id, email)
  select gen_random_uuid(), 'sql-check-' || n || '@example.test' from generate_series(1, 2) as n;
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_' || n, 'Проверка ' || n, u.email, u.id, (select max(position) from public.profiles) + n
  from generate_series(1, 2) as n join auth.users as u on u.email = 'sql-check-' || n || '@example.test';
insert into public.characters (profile_id, name, mental) select 'player_' || n, 'Персонаж ' || n, 5 + n from generate_series(1, 2) as n;
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('test.nobody', gen_random_uuid()::text, true);
select set_config('request.jwt.claim.role', 'authenticated', true);
delete from public.rolls where true;
delete from public.roll_requests where true;
delete from public.hidden_rolls where true;
set local role authenticated;

do $$
declare
  v_roll public.rolls;
  v_request uuid;
  v_old uuid;
  v_hidden uuid;
begin
  -- Labels and stats
  perform pg_temp.act_as('player_1');
  v_roll := public.record_roll(14, ' Менталка ', 'mental');
  assert v_roll.profile_id = 'player_1' and v_roll.label = 'Менталка' and v_roll.stat_value = 6, 'stat roll: ' || v_roll;
  v_roll := public.record_roll(3, '  ');
  assert v_roll.label is null and v_roll.stat_value is null, 'roll without a label';
  assert pg_temp.refused($q$select public.record_roll(21)$q$) = '23514', 'value over 20';
  assert pg_temp.refused($q$select public.record_roll(5, repeat('я', 41))$q$) = '23514', 'long label';
  assert pg_temp.refused($q$select public.record_roll(5, 'Сила', 'strength')$q$) = '22023', 'unknown stat';
  -- The previous version of the site
  insert into public.rolls (profile_id, value) values ('player_1', 7);
  assert pg_temp.refused($q$insert into public.rolls (profile_id, value) values ('player_2', 7)$q$) = '42501', 'roll for another';
  assert pg_temp.refused($q$insert into public.rolls (profile_id, value, stat_value) values ('player_1', 7, 10)$q$) = '42501', 'own stat value';

  -- A player asks nobody and sees nothing hidden
  assert pg_temp.refused($q$select public.request_rolls(array['player_2'], 'Удача')$q$) = '42501', 'request by a player';
  assert pg_temp.refused($q$insert into public.roll_requests (profile_id, label) values ('player_1', 'x')$q$) = '42501', 'direct request';
  assert pg_temp.refused($q$insert into public.hidden_rolls (value) values (5)$q$) = '42501', 'hidden roll by a player';
  assert pg_temp.refused(format('select public.reveal_hidden_roll(%L)', gen_random_uuid())) = '42501', 'reveal by a player';

  perform pg_temp.act_as('master');
  v_roll := public.record_roll(9, 'Менталка', 'mental');
  assert v_roll.stat_value is null, 'the master has no stats';
  perform public.request_rolls(array['player_1', 'player_2', 'master'], 'Инициатива');
  assert (select count(*) from public.roll_requests) = 2, 'requests without the master';
  select id into v_old from public.roll_requests where profile_id = 'player_1';
  perform public.request_rolls(array['player_1'], 'Менталка', 'mental');
  assert (select count(*) from public.roll_requests) = 2, 'a new request replaces the old one';

  -- One request is one roll
  perform pg_temp.act_as('player_1');
  assert (select array_agg(profile_id) from public.roll_requests) = array['player_1'], 'only own request';
  select id into v_request from public.roll_requests;
  assert v_request <> v_old, 'a new id';
  delete from public.roll_requests where id = v_request;
  assert exists (select from public.roll_requests where id = v_request), 'a player cannot dismiss a request';
  v_roll := public.record_roll(11, 'Удача', null, v_old);
  assert v_roll.label = 'Удача' and exists (select from public.roll_requests), 'a replaced request stays open';
  v_roll := public.record_roll(12, 'Удача', null, v_request);
  assert v_roll.label = 'Менталка' and v_roll.stat_value = 6, 'the label comes from the request';
  assert not exists (select from public.roll_requests), 'the request is closed';

  perform pg_temp.act_as('master');
  select id into v_request from public.roll_requests where profile_id = 'player_2';
  perform pg_temp.act_as('player_1');
  perform public.record_roll(12, null, null, v_request);
  perform pg_temp.act_as('master');
  assert exists (select from public.roll_requests where id = v_request), 'a request of another player';
  delete from public.roll_requests where id = v_request;
  assert not exists (select from public.roll_requests), 'the master cancels';

  -- Hidden rolls
  insert into public.hidden_rolls (value, label) values (20, 'Заметить') returning id into v_hidden;
  for i in 1..29 loop insert into public.hidden_rolls (value) values (1); end loop;
  assert (select count(*) from public.hidden_rolls) = 30, 'thirty hidden rolls';
  assert (select count(*) from public.rolls) between 1 and 29, 'hidden rolls are not in the log';
  perform pg_temp.act_as('player_1');
  assert not exists (select from public.hidden_rolls), 'a player sees no hidden rolls';
  perform pg_temp.act_as('nobody');
  assert not exists (select from public.hidden_rolls) and not exists (select from public.roll_requests), 'no profile';
  assert pg_temp.refused($q$select public.record_roll(5)$q$) = '42501', 'roll without a profile';
  perform pg_temp.act_as('master');
  v_roll := public.reveal_hidden_roll(v_hidden);
  assert v_roll.id = v_hidden and v_roll.value = 20 and v_roll.label = 'Заметить', 'revealed';
  assert not exists (select from public.hidden_rolls where id = v_hidden), 'no longer hidden';
  assert pg_temp.refused(format('select public.reveal_hidden_roll(%L)', v_hidden)) = 'P0002', 'revealed once';
  perform pg_temp.act_as('player_2');
  assert exists (select from public.rolls where id = v_hidden and profile_id = 'master'), 'everyone sees the revealed roll';
end;
$$;

reset role;
do $$
begin
  assert not exists (
    select from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'hidden_rolls'
  ), 'hidden rolls must stay out of Realtime';
end;
$$;
rollback;
