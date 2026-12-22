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
begin
  perform pg_temp.act_as('master');
  insert into public.npcs (name, occupation, portrait_path) values ('Тест Альфа', 'secret job', 'npcs/a.webp') returning id into npc_a;
  insert into public.npcs (name) values ('Тест Бета') returning id into npc_b;

  -- players write to each other, a third one sees nothing
  perform pg_temp.act_as('den');
  perform pg_temp.sent('player:den', 'player:kolya', '  привет  ');
  perform pg_temp.act_as('kolya');
  assert jsonb_array_length(public.list_unread_phone_messages()) = 1;
  chat := public.list_phone_messages('player:kolya', 'player:den');
  assert chat #>> '{messages,0,body}' = 'привет' and not (chat #>> '{messages,0,outgoing}')::boolean;
  assert not chat::text like '%read_at%';
  perform pg_temp.act_as('kostya');
  assert public.list_phone_threads('player:kostya') = '[]' and public.list_unread_phone_messages() = '[]';
  assert pg_temp.refused($q$select public.list_phone_threads('player:den')$q$) = '42501';
  assert pg_temp.refused($q$select public.list_phone_threads('master')$q$) = '42501';
  assert pg_temp.refused($q$select public.list_phone_messages('player:den', 'player:kolya')$q$) = '42501';
  assert not exists (select from public.phone_messages) and not exists (select from public.phone_contacts);
  assert (select count(*) from public.phone_refresh) = 1;

  -- what a player may not do
  perform pg_temp.act_as('den');
  assert pg_temp.refused($q$select pg_temp.sent('player:den', 'player:den', 'x')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('player:den', 'player:master', 'x')$q$) = '22023';
  assert pg_temp.refused($q$select pg_temp.sent('player:kolya', 'player:kostya', 'x')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('anon', 'player:kostya', 'x')$q$) = '42501';
  assert pg_temp.refused(format($q$select pg_temp.sent('player:den', 'npc:%s', 'x')$q$, npc_a)) = '42501';
  assert pg_temp.refused(format($q$select public.set_phone_contact('den', '%s', true)$q$, npc_a)) = '42501';
  assert pg_temp.refused($q$select public.resolve_phone_party('anon')$q$) = '42501';
  assert pg_temp.refused($q$select pg_temp.sent('player:den', 'player:kolya', E' \n ')$q$) = '23514';
  assert pg_temp.refused(format($q$select public.send_phone_message('player:den',
    '[{"id":"%s","to":"player:kolya"},{"id":"%s","to":"player:kostya"}]', 'x')$q$, gen_random_uuid(), gen_random_uuid())) = '42501';

  -- two unknown senders: separate threads, different numbers, no name, portrait or id anywhere
  perform pg_temp.act_as('master');
  perform pg_temp.sent('npc:' || npc_a, 'player:den', 'от альфы');
  message := pg_temp.sent('npc:' || npc_b, 'player:den', 'от беты');
  perform pg_temp.act_as('den');
  chat := public.list_phone_threads('player:den');
  assert jsonb_array_length(chat) = 3;
  assert chat #>> '{0,peer,kind}' = 'unknown' and chat #>> '{1,peer,kind}' = 'unknown';
  assert chat #>> '{0,peer,number}' <> chat #>> '{1,peer,number}';
  contact_b := chat #>> '{0,peer,key}';
  contact_a := chat #>> '{1,peer,key}';
  chat := jsonb_build_array(chat, public.list_unread_phone_messages(), public.list_phone_contacts('player:den'),
    public.list_phone_messages('player:den', contact_a));
  assert not (chat::text like '%' || npc_a || '%' or chat::text like '%' || npc_b || '%' or chat::text like '%Тест%'
    or chat::text like '%secret job%' or chat::text like '%npcs/a.webp%');
  -- the book: three players and the anonym, who can be written to first
  assert jsonb_array_length(public.list_phone_contacts('player:den')) = 4;
  assert public.list_phone_contacts('player:den') @> '[{"key": "anon"}]';
  assert public.list_phone_messages('player:den', 'anon') ->> 'locked' is null;
  -- another player cannot use Den's contact
  perform pg_temp.act_as('kolya');
  assert pg_temp.refused(format($q$select pg_temp.sent('player:kolya', '%s', 'x')$q$, contact_a)) = '22023';

  -- Den answers; the master gets it from that NPC, and Den reads up to the shown message only
  perform pg_temp.act_as('den');
  perform pg_temp.sent('player:den', contact_a, 'кто это?');
  thread := public.list_phone_messages('player:den', contact_b) #> '{messages,0}';
  perform public.mark_phone_thread_read('player:den', contact_b, (thread ->> 'created_at')::timestamptz, message);
  assert jsonb_array_length(public.list_unread_phone_messages()) = 1;
  perform pg_temp.act_as('master');
  chat := public.list_unread_phone_messages();
  assert jsonb_array_length(chat) = 1 and chat #>> '{0,self,key}' = 'npc:' || npc_a and chat #>> '{0,peer,key}' = 'player:den';
  assert jsonb_array_length(public.list_phone_threads('master')) = 2;
  assert jsonb_array_length(public.list_phone_threads('npc:' || npc_a)) = 1;

  -- the master looks into Den's phone without touching it
  chat := public.list_phone_threads('player:den');
  assert jsonb_array_length(chat) = 3 and not exists (select from jsonb_array_elements(chat) t where (t ->> 'unread')::int > 0);
  assert public.list_phone_messages('player:den', 'player:kolya') ->> 'locked' = 'view';
  assert pg_temp.refused($q$select pg_temp.sent('player:den', 'player:kolya', 'x')$q$) = '42501';
  assert pg_temp.refused(format($q$select public.mark_phone_thread_read('player:den', 'npc:%s', now(), '%s')$q$, npc_a, message)) = '42501';

  -- the master sees what Den sees, plus who it really is
  assert exists (select from jsonb_array_elements(chat) t where t #>> '{peer,key}' = 'npc:' || npc_a
    and t #>> '{peer,kind}' = 'unknown' and t #>> '{peer,name}' = '' and t #>> '{peer,real_name}' = 'Тест Альфа'
    and t #>> '{peer,number}' is not null and t #>> '{peer,portrait_path}' is null);
  assert not public.list_phone_contacts('anon') @> '[{"key": "anon"}]';

  -- Den saves the unknown number under a name of his own; it says nothing about the NPC
  perform pg_temp.act_as('kolya');
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '22023';
  perform pg_temp.act_as('den');
  assert pg_temp.refused($q$select public.save_phone_contact('anon', 'x')$q$) = '22023';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', repeat('x', 61))$q$, contact_a)) = '23514';
  perform public.save_phone_contact(contact_a, E'  Голос \n из  будки ');
  chat := public.list_phone_contacts('player:den');
  assert jsonb_array_length(chat) = 5 and not chat::text like '%Тест%' and not chat::text like '%' || npc_a || '%';
  assert public.list_phone_messages('player:den', contact_a) #>> '{peer,name}' = 'Голос из будки';
  assert public.list_phone_messages('player:den', contact_a) #>> '{peer,kind}' = 'unknown';
  perform pg_temp.act_as('master');
  chat := public.list_phone_messages('player:den', 'npc:' || npc_a) -> 'peer';
  assert chat ->> 'name' = 'Голос из будки' and chat ->> 'real_name' = 'Тест Альфа';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '42501';

  -- the book opens the name in old messages; out of the book again, the reply stays possible
  perform public.set_phone_contact('den', npc_a, true);
  perform pg_temp.act_as('den');
  assert public.list_phone_messages('player:den', contact_a) #>> '{peer,name}' = 'Тест Альфа';
  assert jsonb_array_length(public.list_phone_contacts('player:den')) = 5;
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_a)) = '42501';
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('den', npc_a, false);
  perform pg_temp.act_as('den');
  chat := public.list_phone_messages('player:den', contact_a);
  assert chat #>> '{peer,kind}' = 'unknown' and chat #>> '{peer,name}' = 'Голос из будки' and chat ->> 'locked' is null;
  perform public.save_phone_contact(contact_a, '');
  assert public.list_phone_messages('player:den', contact_a) #>> '{peer,name}' = '';
  assert jsonb_array_length(public.list_phone_contacts('player:den')) = 4;
  -- a saved number can be written to even when its messages are gone
  perform public.save_phone_contact(contact_b, 'Бродяга');

  -- deletion: only the master, only the anonym's and NPCs' messages; the right to answer goes with them
  assert pg_temp.refused(format($q$select public.delete_phone_message('%s')$q$, message)) = '42501';
  perform pg_temp.act_as('master');
  perform public.delete_phone_message(message);
  perform public.delete_phone_message(message);
  assert pg_temp.refused(format($q$select public.delete_phone_message('%s')$q$,
    (select id from public.phone_messages where sender_profile_id = 'den' limit 1))) = '42501';
  perform pg_temp.act_as('den');
  assert public.list_phone_messages('player:den', contact_b) ->> 'locked' is null;
  perform public.save_phone_contact(contact_b, '');
  assert public.list_phone_messages('player:den', contact_b) ->> 'locked' = 'no-messages';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_b)) = '42501';
  assert pg_temp.refused(format($q$select pg_temp.sent('player:den', '%s', 'x')$q$, contact_b)) = '42501';

  -- added and removed before writing: a different reason
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('kolya', npc_b, true);
  perform pg_temp.act_as('kolya');
  select value ->> 'key' into strict contact_b from jsonb_array_elements(public.list_phone_contacts('player:kolya'))
    where value ->> 'kind' = 'npc';
  perform pg_temp.act_as('master');
  perform public.set_phone_contact('kolya', npc_b, false);
  perform pg_temp.act_as('kolya');
  assert public.list_phone_messages('player:kolya', contact_b) ->> 'locked' = 'not-in-book';
  assert pg_temp.refused(format($q$select public.save_phone_contact('%s', 'x')$q$, contact_b)) = '42501';

  -- everyone at once, a repeat with the same ids adds nothing, a foreign id is refused
  perform pg_temp.act_as('master');
  chat := (select jsonb_agg(jsonb_build_object('id', gen_random_uuid(), 'to', 'player:' || id)) from public.profiles where id <> 'master');
  perform public.send_phone_message('anon', chat, 'всем');
  perform public.send_phone_message('anon', chat, 'всем');
  assert (select count(*) from public.phone_messages where body = 'всем') = 4;
  assert pg_temp.refused(format($q$select public.send_phone_message('anon', '%s', 'другое')$q$, chat)) = '23505';
  assert pg_temp.refused($q$select pg_temp.sent('anon', 'anon', 'x')$q$) = '42501';
  -- one bad recipient cancels the rest
  assert pg_temp.refused(format($q$select public.send_phone_message('anon', '[{"id":"%s","to":"player:den"},{"id":"%s","to":"player:nobody"}]', 'никому')$q$,
    gen_random_uuid(), gen_random_uuid())) = '22023';
  assert not exists (select from public.phone_messages where body = 'никому');
  -- pages
  assert (public.list_phone_messages('anon', 'player:den', 1) ->> 'has_more')::boolean = false;
  perform pg_temp.sent('anon', 'player:den', 'ещё');
  chat := public.list_phone_messages('anon', 'player:den', 1);
  assert (chat ->> 'has_more')::boolean and jsonb_array_length(chat -> 'messages') = 1 and chat #>> '{messages,0,body}' = 'ещё';

  -- signals: Kostya hears nothing about a message to Den; everyone involved hears an NPC's removal
  perform pg_temp.act_as('kostya');
  select revision into strict before_revision from public.phone_refresh;
  perform pg_temp.act_as('master');
  perform pg_temp.sent('anon', 'player:den', 'только Дэну');
  perform pg_temp.act_as('kostya');
  assert before_revision = (select revision from public.phone_refresh);
  perform pg_temp.act_as('den');
  select revision into strict before_revision from public.phone_refresh;
  perform pg_temp.act_as('master');
  delete from public.npcs where id = npc_a;
  perform pg_temp.act_as('den');
  assert before_revision <> (select revision from public.phone_refresh);
  assert not public.list_phone_threads('player:den')::text like '%' || contact_a || '%';
end $$;

reset role;
select 'phone: all checks passed' as result;
rollback;
