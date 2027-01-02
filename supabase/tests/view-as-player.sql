-- Run in a test database. Everything is rolled back.
-- The header x-view-as: the master reads as the player and writes nothing, for anybody else it changes no rights.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000a1', 'view-as-one@example.local'),
  ('00000000-0000-4000-8000-0000000000a2', 'view-as-two@example.local'),
  ('00000000-0000-4000-8000-0000000000a3', 'view-as-gone@example.local'),
  ('00000000-0000-4000-8000-0000000000a4', 'view-as-nobody@example.local');
insert into public.profiles (id, name, email, auth_user_id, position, archived_at)
select v.id, v.name, v.email, v.auth_user_id::uuid, (select max(position) from public.profiles) + v.place, v.archived_at
from (values
  ('view_as_one', 'Смотрим 1', 'view-as-one@example.local', '00000000-0000-4000-8000-0000000000a1', 1, null::timestamptz),
  ('view_as_two', 'Смотрим 2', 'view-as-two@example.local', '00000000-0000-4000-8000-0000000000a2', 2, null),
  ('view_as_gone', 'Смотрим 3', 'view-as-gone@example.local', '00000000-0000-4000-8000-0000000000a3', 3, now())
) v (id, name, email, auth_user_id, place, archived_at);
insert into public.characters (profile_id, name) values ('view_as_one', 'Один'), ('view_as_two', 'Два');
insert into public.character_notes (profile_id, content) values ('view_as_one', 'заметка 1'), ('view_as_two', 'заметка 2')
on conflict (profile_id) do update set content = excluded.content;

create function pg_temp.sign_in(p_user uuid, p_view_as text) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', case when p_view_as is null then '' else json_build_object('x-view-as', p_view_as)::text end, true);
end;
$$;
create function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
end;
$$;
-- The error code of a call that must fail
create function pg_temp.refused(p_call text) returns text language plpgsql as $$
begin
  execute p_call;
  return 'allowed';
exception when others then return sqlstate;
end;
$$;
create function pg_temp.master() returns uuid language sql security definer as $$
  select auth_user_id from public.profiles where id = 'master'
$$;
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.expect(
  (select 'pgrst.db_pre_request=public.restrict_viewing_request' = any (setconfig) from pg_db_role_setting s
    join pg_roles r on r.oid = s.setrole where r.rolname = 'authenticator'),
  'PostgREST calls the function before a request');
select pg_temp.expect(has_function_privilege(role, 'public.restrict_viewing_request()', 'execute'), role || ' may call it')
from unnest(array['anon', 'authenticated', 'service_role']) role;

set local role authenticated;

-- An ordinary request of the master
select pg_temp.sign_in(pg_temp.master(), null);
select public.restrict_viewing_request();
select pg_temp.expect(current_setting('transaction_read_only') = 'off', 'an ordinary request may write');
select pg_temp.expect(public.is_master() and public.current_profile_id() = 'master', 'the master is the master');

-- Before the transaction is read-only the header gives nobody's rights
select pg_temp.sign_in(pg_temp.master(), 'view_as_one');
select pg_temp.expect(not public.is_master() and public.current_profile_id() is null, 'no rights while writing is possible');
select pg_temp.expect((select count(*) = 0 from public.character_notes), 'and nothing to read');

-- A savepoint: the database does not let a transaction back to writing, only a rollback does
savepoint before_viewing;
select public.restrict_viewing_request();
select pg_temp.expect(current_setting('transaction_read_only') = 'on', 'a viewing request only reads');
select pg_temp.expect(not public.is_master() and public.current_profile_id() = 'view_as_one', 'the master sees as the player');
select pg_temp.expect((select array_agg(profile_id) = array['view_as_one'] from public.character_notes), 'own notes only');
select pg_temp.expect((select count(*) = 0 from public.npcs), 'no list of NPCs');
select public.list_phone_threads('player:view_as_one');
select public.list_unread_phone_messages();

-- 25006: the database itself refuses to write in a read-only transaction
select pg_temp.expect(pg_temp.refused(call) = code, call || ': ' || code) from (values
  ($$update public.character_notes set content = 'x' where profile_id = 'view_as_one'$$, '25006'),
  ($$insert into public.character_notes (profile_id, content) values ('view_as_one', 'x')$$, '25006'),
  ($$select public.record_roll(7)$$, '25006'),
  ($$select public.send_phone_message('player:view_as_one',
    jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'to', 'player:view_as_two')), 'x')$$, '25006'),
  ($$select public.complete_active_scene()$$, '42501'),
  ($$select set_config('transaction_read_only', 'off', true)$$, '25001')
) as calls (call, code);

-- Somebody who is not a player in the game
select pg_temp.sign_in(pg_temp.master(), id), pg_temp.expect(public.current_profile_id() is null and not public.is_master(), id)
from unnest(array['view_as_gone', 'no_such_player', 'master']) id;
select pg_temp.expect(public.current_profile_id() is null, 'the last of them is nobody');

-- For a player the header changes nothing but the right to write
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a1', 'view_as_two');
select pg_temp.expect(public.current_profile_id() = 'view_as_one' and not public.is_master(), 'a player stays themselves');
select pg_temp.expect((select array_agg(profile_id) = array['view_as_one'] from public.character_notes), 'with their own notes');
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a1', 'master');
select pg_temp.expect(public.current_profile_id() = 'view_as_one' and not public.is_master(), 'and does not become the master');

-- A removed player and an account without a profile
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a3', 'view_as_one');
select pg_temp.expect(public.current_profile_id() is null, 'a removed player gets nothing');
select pg_temp.sign_in('00000000-0000-4000-8000-0000000000a4', 'view_as_one');
select pg_temp.expect(public.current_profile_id() is null and not public.is_master(), 'a stranger gets nothing');

rollback to before_viewing;
rollback;
select 'view-as-player: ok' as result;
