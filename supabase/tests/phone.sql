-- Run in a test database after 20261222000100_phone.sql and 20261222000150_phone_saved_contacts.sql. All fixture writes are rolled back.
-- Rights and the «who may write to whom» table of docs/phone.md, called the way the browser calls them.
begin;
create function pg_temp.act_as(p_profile text) returns void language sql as $$
  select set_config('request.jwt.claim.sub', current_setting('test.' || p_profile), true),
    set_config('request.jwt.claims', json_build_object('sub', current_setting('test.' || p_profile), 'role', 'authenticated')::text, true);
$$;
create function pg_temp.sent(p_self text, p_to text, p_body text) returns uuid language plpgsql as $$
declare v_id uuid := gen_random_uuid();
begin
  perform public.send_phone_message(p_self, jsonb_build_array(jsonb_build_object('id', v_id, 'to', p_to)), p_body);
  return v_id;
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
-- Own players, so that the checks do not depend on who plays in the test project
insert into auth.users (id, email)
  select gen_random_uuid(), 'sql-check-' || n || '@example.test' from generate_series(1, 3) as n;
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_' || n, 'Проверка ' || n, u.email, u.id, (select max(position) from public.profiles) + n
  from generate_series(1, 3) as n join auth.users as u on u.email = 'sql-check-' || n || '@example.test';
insert into public.characters (profile_id, name) select 'player_' || n, 'Персонаж ' || n from generate_series(1, 3) as n;
insert into public.character_refresh (recipient) select 'player_' || n from generate_series(1, 3) as n;
insert into public.phone_refresh (recipient) select 'player_' || n from generate_series(1, 3) as n;
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('request.jwt.claim.role', 'authenticated', true);
delete from public.phone_messages where true;
delete from public.phone_contacts where true;
set local role authenticated;

do $$
declare
  npc_a uuid;
  npc_b uuid;
  message uuid;
  contact_a text;
  contact_b text;
  thread jsonb;
  chat jsonb;
  before_revision uuid;
  -- The book of a player who saved nothing: every other player and the anonym
  book_size integer := (select count(*) from public.profiles where id <> 'master');
begin
  perform pg_temp.act_as('master');
  insert into public.npcs (name, occupation, portrait_path) values ('Тест Альфа', 'secret job', 'npcs/a.webp') returning id into npc_a;
  insert into public.npcs (name) values ('Тест Бета') returning id into npc_b;

  -- players write to each other, a third one sees nothing
  perform pg_temp.act_as('player_1');
  perform pg_temp.sent('player:player_1', 'player:player_2', '  привет  ');
  perform pg_temp.act_as('player_2');
  assert jsonb_array_length(public.list_unread_phone_messages()) = 1;
  chat := public.list_phone_messages('player:player_2', 'player:player_1');
  assert chat #>> '{messages,0,body}' = 'привет' and not (chat #>> '{messages,0,outgoing}')::boolean;
  assert not chat::text like '%read_at%';
  perform pg_temp.act_as('player_3');
  assert public.list_phone_threads('player:player_3') = '[]' and public.list_unread_phone_messages() = '[]';
  assert pg_temp.refused($q$select public.list_phone_threads('player:player_1')$q$) = '42501';
  assert pg_temp.refused($q$select public.list_phone_threads('master')$q$) = '42501';
  assert pg_temp.refused($q$select public.list_phone_messages('player:player_1', 'player:player_2')$q$) = '42501';
  assert not exists (select from public.phone_messages) and not exists (select from public.phone_contacts);
  assert (select count(*) from public.phone_refresh) = 1;

  -- what a player may not do
  perform pg_temp.act_as('player_1');
  assert pg_temp.refused($q$select pg_temp.sent('player:player_1', 'player:player_1', 'x')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('player:player_1', 'player:master', 'x')$q$) = '22023';
  assert pg_temp.refused($q$select pg_temp.sent('player:player_2', 'player:player_3', 'x')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('anon', 'player:player_3', 'x')$q$) = '42501';
  assert pg_temp.refused(format($q$select pg_temp.sent('player:player_1', 'npc:%s', 'x')$q$, npc_a)) = '42501';
  assert pg_temp.refused(format($q$select public.set_phone_contact('player_1', '%s', true)$q$, npc_a)) = '42501';
  assert pg_temp.refused($q$select public.resolve_phone_party('anon')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('player:player_1', 'player:player_2', E' \n ')$q$) = '23514';
  assert pg_temp.refused(format($q$select public.send_phone_message('player:player_1',
    '[{"id":"%s","to":"player:player_2"},{"id":"%s","to":"player:player_3"}]', 'x')$q$, gen_random_uuid(), gen_random_uuid())) = '42501';

  -- two unknown senders: separate threads, different numbers, no name, portrait or id anywhere
  perform pg_temp.act_as('master');
  perform pg_temp.sent('npc:' || npc_a, 'player:player_1', 'от альфы');
  message := pg_temp.sent('npc:' || npc_b, 'player:player_1', 'от беты');
  perform pg_temp.act_as('player_1');
  chat := public.list_phone_threads('player:player_1');
  assert jsonb_array_length(chat) = 3;
  assert chat #>> '{0,peer,kind}' = 'unknown' and chat #>> '{1,peer,kind}' = 'unknown';
  assert chat #>> '{0,peer,number}' <> chat #>> '{1,peer,number}';
  contact_b := chat #>> '{0,peer,key}';
  contact_a := chat #>> '{1,peer,key}';
  chat := jsonb_build_array(chat, public.list_unread_phone_messages(), public.list_phone_contacts('player:player_1'),
    public.list_phone_messages('player:player_1', contact_a));
  assert not (chat::text like '%' || npc_a || '%' or chat::text like '%' || npc_b || '%' or chat::text like '%Тест%'
    or chat::text like '%secret job%' or chat::text like '%npcs/a.webp%');
  -- the book: the other players and the anonym, who can be written to first
  assert jsonb_array_length(public.list_phone_contacts('player:player_1')) = book_size;
  assert public.list_phone_contacts('player:player_1') @> '[{"key": "anon"}]';
  assert public.list_phone_messages('player:player_1', 'anon') ->> 'locked' is null;
  -- another player cannot use player 1's contact
  perform pg_temp.act_as('player_2');
  assert pg_temp.refused(format($q$select pg_temp.sent('player:player_2', '%s', 'x')$q$, contact_a)) = '22023';

  -- player 1 answers; the master gets it from that NPC, and player 1 reads up to the shown message only
  perform pg_temp.act_as('player_1');
  perform pg_temp.sent('player:player_1', contact_a, 'кто это?');
  thread := public.list_phone_messages('player:player_1', contact_b) #> '{messages,0}';
  perform public.mark_phone_thread_read('player:player_1', contact_b, (thread ->> 'created_at')::timestamptz, message);
  assert jsonb_array_length(public.list_unread_phone_messages()) = 1;
  perform pg_temp.act_as('master');
  chat := public.list_unread_phone_messages();
  assert jsonb_array_length(chat) = 1 and chat #>> '{0,self,key}' = 'npc:' || npc_a and chat #>> '{0,peer,key}' = 'player:player_1';
  assert jsonb_array_length(public.list_phone_threads('master')) = 2;
  assert jsonb_array_length(public.list_phone_threads('npc:' || npc_a)) = 1;

  -- the master looks into player 1's phone without touching it
  chat := public.list_phone_threads('player:player_1');
  assert jsonb_array_length(chat) = 3 and not exists (select from jsonb_array_elements(chat) t where (t ->> 'unread')::int > 0);
  assert public.list_phone_messages('player:player_1', 'player:player_2') ->> 'locked' = 'view';
  assert pg_temp.refused($q$select pg_temp.sent('player:player_1', 'player:player_2', 'x')$q$) = '42501';
  assert pg_temp.refused(format($q$select public.mark_phone_thread_read('player:player_1', 'npc:%s', now(), '%s')$q$, npc_a, message)) = '42501';

  -- the master sees what player 1 sees, plus who it really is
  assert exists (select from jsonb_array_elements(chat) t where t #>> '{peer,key}' = 'npc:' || npc_a
    and t #>> '{peer,kind}' = 'unknown' and t #>> '{peer,name}' = '' and t #>> '{peer,real_name}' = 'Тест Альфа'
    and t #>> '{peer,number}' is not null and t #>> '{peer,portrait_path}' is null);
  assert not public.list_phone_contacts('anon') @> '[{"key": "anon"}]';

  -- player 1 saves the unknown number under a name of his own; it says nothing about the NPC
  perform pg_temp.act_as('player_2');
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '22023';
  perform pg_temp.act_as('player_1');
  assert pg_temp.refused($q$select public.save_phone_contact('anon', 'x')$q$) = '22023';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', repeat('x', 61))$q$, contact_a)) = '23514';
  perform public.save_phone_contact(contact_a, E'  Голос \n из  будки ');
  chat := public.list_phone_contacts('player:player_1');
  assert jsonb_array_length(chat) = book_size + 1 and not chat::text like '%Тест%' and not chat::text like '%' || npc_a || '%';
  assert public.list_phone_messages('player:player_1', contact_a) #>> '{peer,name}' = 'Голос из будки';
  assert public.list_phone_messages('player:player_1', contact_a) #>> '{peer,kind}' = 'unknown';
  perform pg_temp.act_as('master');
  chat := public.list_phone_messages('player:player_1', 'npc:' || npc_a) -> 'peer';
  assert chat ->> 'name' = 'Голос из будки' and chat ->> 'real_name' = 'Тест Альфа';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '42501';

  -- the book opens the name in old messages; out of the book again, the reply stays possible
  perform public.set_phone_contact('player_1', npc_a, true);
  perform pg_temp.act_as('player_1');
  assert public.list_phone_messages('player:player_1', contact_a) #>> '{peer,name}' = 'Тест Альфа';
  assert jsonb_array_length(public.list_phone_contacts('player:player_1')) = book_size + 1;
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '42501';
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('player_1', npc_a, false);
  perform pg_temp.act_as('player_1');
  chat := public.list_phone_messages('player:player_1', contact_a);
  assert chat #>> '{peer,kind}' = 'unknown' and chat #>> '{peer,name}' = 'Голос из будки' and chat ->> 'locked' is null;
  perform public.save_phone_contact(contact_a, '');
  assert public.list_phone_messages('player:player_1', contact_a) #>> '{peer,name}' = '';
  assert jsonb_array_length(public.list_phone_contacts('player:player_1')) = book_size;
  -- a saved number can be written to even when its messages are gone
  perform public.save_phone_contact(contact_b, 'Бродяга');

  -- deletion: only the master, only the anonym's and NPCs' messages; the right to answer goes with them
  assert pg_temp.refused(format($q$select public.delete_phone_message('%s')$q$, message)) = '42501';
  perform pg_temp.act_as('master');
  perform public.delete_phone_message(message);
  perform public.delete_phone_message(message);
  assert pg_temp.refused(format($q$select public.delete_phone_message('%s')$q$,
    (select id from public.phone_messages where sender_profile_id = 'player_1' limit 1))) = '42501';
  perform pg_temp.act_as('player_1');
  assert public.list_phone_messages('player:player_1', contact_b) ->> 'locked' is null;
  perform public.save_phone_contact(contact_b, '');
  assert public.list_phone_messages('player:player_1', contact_b) ->> 'locked' = 'no-messages';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_b)) = '42501';
  assert pg_temp.refused(format($q$select pg_temp.sent('player:player_1', '%s', 'x')$q$, contact_b)) = '42501';

  -- added and removed before writing: a different reason
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('player_2', npc_b, true);
  perform pg_temp.act_as('player_2');
  select value ->> 'key' into strict contact_b from jsonb_array_elements(public.list_phone_contacts('player:player_2'))
    where value ->> 'kind' = 'npc';
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('player_2', npc_b, false);
  perform pg_temp.act_as('player_2');
  assert public.list_phone_messages('player:player_2', contact_b) ->> 'locked' = 'not-in-book';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_b)) = '42501';

  -- everyone at once, a repeat with the same ids adds nothing, a foreign id is refused
  perform pg_temp.act_as('master');
  chat := (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'to', 'player:' || id)) from public.profiles where id <> 'master');
  perform public.send_phone_message('anon', chat, 'всем');
  perform public.send_phone_message('anon', chat, 'всем');
  assert (select count(*) from public.phone_messages where body = 'всем') = book_size;
  assert pg_temp.refused(format($q$select public.send_phone_message('anon', '%s', 'другое')$q$, chat)) = '23505';
  assert pg_temp.refused($q$select pg_temp.sent('anon', 'anon', 'x')$q$) = '42501';
  -- one bad recipient cancels the rest
  assert pg_temp.refused(format($q$select public.send_phone_message('anon', '[{"id":"%s","to":"player:player_1"},{"id":"%s","to":"player:nobody"}]', 'никому')$q$,
    gen_random_uuid(), gen_random_uuid())) = '22023';
  assert not exists (select from public.phone_messages where body = 'никому');
  -- pages
  assert (public.list_phone_messages('anon', 'player:player_1', 1) ->> 'has_more')::boolean = false;
  perform pg_temp.sent('anon', 'player:player_1', 'ещё');
  chat := public.list_phone_messages('anon', 'player:player_1', 1);
  assert (chat ->> 'has_more')::boolean and jsonb_array_length(chat -> 'messages') = 1 and chat #>> '{messages,0,body}' = 'ещё';

  -- signals: player 3 hears nothing about a message to player 1; everyone involved hears an NPC's removal
  perform pg_temp.act_as('player_3');
  select revision into strict before_revision from public.phone_refresh;
  perform pg_temp.act_as('master');
  perform pg_temp.sent('anon', 'player:player_1', 'только первому');
  perform pg_temp.act_as('player_3');
  assert before_revision = (select revision from public.phone_refresh);
  perform pg_temp.act_as('player_1');
  select revision into strict before_revision from public.phone_refresh;
  perform pg_temp.act_as('master');
  delete from public.npcs where id = npc_a;
  perform pg_temp.act_as('player_1');
  assert before_revision <> (select revision from public.phone_refresh);
  assert not public.list_phone_threads('player:player_1')::text like '%' || contact_a || '%';
end $$;

reset role;
select 'phone: all checks passed' as result;
rollback;
