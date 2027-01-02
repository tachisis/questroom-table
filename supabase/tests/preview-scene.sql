-- Run in a test database, while no scene is active. Everything is rolled back.
-- The header x-view-scene: the master sees a ready scene as a player will see it once it starts. For anybody else, and
-- without the header x-view-as, it changes nothing.
begin;
insert into auth.users (id, email) values
  ('00000000-0000-4000-8000-0000000000b1', 'preview-in@example.local'),
  ('00000000-0000-4000-8000-0000000000b2', 'preview-out@example.local');
insert into public.profiles (id, name, email, auth_user_id, position)
select v.id, v.name, v.email, v.auth_user_id::uuid, (select max(position) from public.profiles) + v.place
from (values
  ('preview_in', 'Сцена 1', 'preview-in@example.local', '00000000-0000-4000-8000-0000000000b1', 1),
  ('preview_out', 'Сцена 2', 'preview-out@example.local', '00000000-0000-4000-8000-0000000000b2', 2)
) v (id, name, email, auth_user_id, place);

create function pg_temp.act_as(p_user uuid, p_headers jsonb) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claims', json_build_object('sub', p_user, 'role', 'authenticated')::text, true);
  perform set_config('request.headers', p_headers::text, true);
end;
$$;
create function pg_temp.expect(p_ok boolean, p_what text) returns void language plpgsql as $$
begin
  if p_ok is not true then raise exception 'FAILED: %', p_what; end if;
end;
$$;
create function pg_temp.master() returns uuid language sql security definer as $$
  select auth_user_id from public.profiles where id = 'master'
$$;

-- b: the scene in the editor, a: the one on the table, c: another ready one
insert into public.locations (id, title) select ('00000000-0000-4000-8000-00000000010' || n)::uuid, 'Проверка ' || n from generate_series(1, 3) n;
insert into public.location_maps (id, location_id, label, storage_path, is_open_to_players)
select ('00000000-0000-4000-8000-00000000020' || n)::uuid, ('00000000-0000-4000-8000-00000000010' || n)::uuid, 'Карта', 'preview/' || n || '.webp', true
from generate_series(1, 3) n;
insert into public.location_maps (id, location_id, label, storage_path, is_open_to_players) values
  ('00000000-0000-4000-8000-000000000209', '00000000-0000-4000-8000-000000000102', 'Скрытая', 'preview/9.webp', false);
insert into public.location_photos (location_id, storage_path, caption, is_open_to_players) values
  ('00000000-0000-4000-8000-000000000102', 'preview/place-open.webp', 'Открытое', true),
  ('00000000-0000-4000-8000-000000000102', 'preview/place-closed.webp', 'Скрытое', false);
insert into public.npcs (id, name, occupation) values
  ('00000000-0000-4000-8000-000000000301', 'Видимый', ''), ('00000000-0000-4000-8000-000000000302', 'В засаде', '');
insert into public.scenes (id, title, location_id, selected_map_id, player_ids)
select ('00000000-0000-4000-8000-00000000040' || n)::uuid, 'Сцена ' || n, ('00000000-0000-4000-8000-00000000010' || n)::uuid,
  ('00000000-0000-4000-8000-00000000020' || n)::uuid, case when n = 2 then array['preview_in'] end
from generate_series(1, 3) n;
insert into public.scene_photos (scene_id, storage_path, caption, hidden) values
  ('00000000-0000-4000-8000-000000000402', 'preview/open.webp', 'Открытое', false),
  ('00000000-0000-4000-8000-000000000402', 'preview/hidden.webp', 'Скрытое', true);
insert into public.scene_npcs (scene_id, npc_id) values
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000301'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000302');
insert into public.scene_npc_ambush (scene_id, npc_id) values
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000302');
update public.scenes set status = 'active' where id = '00000000-0000-4000-8000-000000000401';
update public.table_state set active_scene_id = '00000000-0000-4000-8000-000000000401' where id = 1;

-- What is readable of the three scenes. The security is that of the reader
create function pg_temp.visible() returns text[] language sql as $$
  select array(
    select 'scene ' || right(id::text, 1) from public.scenes where id::text like '00000000-0000-4000-8000-00000000040_'
    union all select 'map ' || right(id::text, 1) from public.location_maps where id::text like '00000000-0000-4000-8000-00000000020_'
    union all select 'location ' || right(id::text, 1) from public.locations where id::text like '00000000-0000-4000-8000-00000000010_'
    union all select caption || ' фото сцены' from public.scene_photos where storage_path like 'preview/%'
    union all select caption || ' фото места' from public.location_photos where storage_path like 'preview/%'
    union all select 'npc ' || right(npc_id::text, 1) from public.scene_npcs where npc_id::text like '00000000-0000-4000-8000-00000000030_'
    union all select 'listed ' || right(n ->> 'id', 1) from jsonb_array_elements(public.list_scene_npcs()) n
    order by 1
  );
$$;
grant execute on all functions in schema pg_temp to authenticated;

select pg_temp.expect(not has_function_privilege(role, 'public.previewed_scene_id()', 'execute'), role || ' cannot call it')
from unnest(array['anon', 'authenticated']) role;
select pg_temp.expect(not has_function_privilege('anon', 'public.is_scene_on_table(uuid, text)', 'execute'), 'nor a guest');

set local role authenticated;
\set scene '00000000-0000-4000-8000-000000000402'
\set ordinary '''{location 1,map 1,scene 1}'''
-- Scene 1 opened its location when it started, so the place and the map stay known
\set known '''{location 1,map 1}'''
\set previewed '''{listed 1,location 1,location 2,map 1,map 2,npc 1,scene 2,Открытое фото места,Открытое фото сцены}'''

-- While writing is possible the request is nobody's
select pg_temp.act_as(pg_temp.master(), jsonb_build_object('x-view-as', 'preview_in', 'x-view-scene', :'scene'));
select pg_temp.expect(pg_temp.visible() = '{}', 'nothing before the transaction only reads');
savepoint before_viewing;
select public.restrict_viewing_request();

select pg_temp.expect((select array_agg(x order by x) from unnest(pg_temp.visible()) x) = (select array_agg(x order by x) from unnest((:previewed)::text[]) x),
  'the scene as after the start, and not the one on the table: ' || pg_temp.visible()::text);

select pg_temp.act_as(pg_temp.master(), jsonb_build_object('x-view-as', 'preview_out', 'x-view-scene', :'scene'));
select pg_temp.expect(pg_temp.visible() = :known, 'nothing for somebody who does not play in it: ' || pg_temp.visible()::text);

-- A scene that is on the table, an unknown one and rubbish: the real table
select pg_temp.act_as(pg_temp.master(), jsonb_build_object('x-view-as', 'preview_in', 'x-view-scene', id)),
  pg_temp.expect(pg_temp.visible() = :ordinary, id || ': the real table')
from unnest(array['00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000499', 'x', '']) id;

-- A player who sends both headers, with any name, sees no more than without them
select pg_temp.act_as('00000000-0000-4000-8000-0000000000b1', jsonb_build_object('x-view-as', id, 'x-view-scene', :'scene')),
  pg_temp.expect(public.current_profile_id() = 'preview_in' and pg_temp.visible() = :ordinary, 'a player as ' || id)
from unnest(array['preview_in', 'preview_out', 'master']) id;
select pg_temp.act_as('00000000-0000-4000-8000-0000000000b1', jsonb_build_object('x-view-scene', :'scene'));
select pg_temp.expect(pg_temp.visible() = :ordinary, 'a player with the scene alone');

-- Without x-view-as it is an ordinary request of the master
select pg_temp.act_as(pg_temp.master(), jsonb_build_object('x-view-scene', :'scene'));
select pg_temp.expect(public.is_master() and 'scene 3' = any (pg_temp.visible()), 'the master sees every scene');

rollback to before_viewing;
rollback;
select 'preview-scene: ok' as result;
