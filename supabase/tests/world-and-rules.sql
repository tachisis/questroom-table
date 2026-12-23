-- Run in a test database after 20261223000400_world_and_rules.sql. All fixture writes are rolled back.
-- Rights of articles and rules (docs/world-and-rules.md), called the way the browser calls them.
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
insert into auth.users (id, email) values (gen_random_uuid(), 'sql-check-1@example.test');
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_1', 'Проверка 1', u.email, u.id, (select max(position) from public.profiles) + 1
  from auth.users as u where u.email = 'sql-check-1@example.test';
select set_config('test.' || id, auth_user_id::text, true) from public.profiles;
select set_config('test.nobody', gen_random_uuid()::text, true);
select set_config('request.jwt.claim.role', 'authenticated', true);
delete from public.rule_sections where true;
set local role authenticated;

do $$
declare
  v_article uuid;
  v_image text;
  v_sections uuid[];
  v_revision uuid;
begin
  -- ---------- an article is closed until the master opens it ----------
  perform pg_temp.act_as('master');
  select revision into v_revision from public.materials_refresh;
  insert into public.world_articles (title, body) values ('Статья 1', 'Текст') returning id into v_article;
  assert (select revision from public.materials_refresh) <> v_revision, 'a new article is a signal';
  assert pg_temp.refused($q$insert into public.world_articles (title) values ('  ')$q$) = '23514', 'empty title';
  v_image := 'articles/' || v_article || '/picture.webp';
  assert public.can_insert_questroom_asset('world-images', v_image), 'upload to an article';
  assert not public.can_insert_questroom_asset('world-images', 'articles/' || gen_random_uuid() || '/picture.webp'), 'upload to nothing';
  update public.world_articles set image_path = v_image where id = v_article;
  assert not public.can_delete_questroom_asset('world-images', v_image), 'a picture in use stays';

  perform pg_temp.act_as('player_1');
  assert not exists (select from public.world_articles where id = v_article), 'closed article';
  assert not public.can_read_questroom_asset('world-images', v_image), 'closed picture';
  update public.world_articles set is_open_to_players = true where id = v_article;
  delete from public.world_articles where id = v_article;
  assert pg_temp.refused($q$insert into public.world_articles (title) values ('x')$q$) = '42501', 'article by a player';
  assert not public.can_insert_questroom_asset('world-images', v_image), 'upload by a player';

  perform pg_temp.act_as('master');
  assert not (select is_open_to_players from public.world_articles where id = v_article), 'a player changes nothing';
  update public.world_articles set is_open_to_players = true where id = v_article;
  perform pg_temp.act_as('player_1');
  assert (select body from public.world_articles where id = v_article) = 'Текст', 'open article';
  assert public.can_read_questroom_asset('world-images', v_image), 'open picture';
  perform pg_temp.act_as('nobody');
  assert not exists (select from public.world_articles), 'a user without a profile reads no articles';
  assert not public.can_read_questroom_asset('world-images', v_image), 'and no pictures';

  perform pg_temp.act_as('master');
  delete from public.world_articles where id = v_article;
  assert public.can_delete_questroom_asset('world-images', v_image) and public.can_read_questroom_asset('world-images', v_image),
    'the picture of a deleted article can be removed';

  -- ---------- everyone reads the rules, the master moves them ----------
  insert into public.rule_sections (title) values ('Раздел 1'), ('Раздел 2'), ('Раздел 3');
  select array_agg(id order by sort_order) into v_sections from public.rule_sections;
  perform public.move_rule_section(v_sections[3], -1);
  perform public.move_rule_section(v_sections[1], -1);
  assert (select array_agg(title order by sort_order) from public.rule_sections) = array['Раздел 1', 'Раздел 3', 'Раздел 2'], 'order';
  assert pg_temp.refused(format('update public.rule_sections set sort_order = 0 where id = %L', v_sections[1])) = '42501', 'order only through the function';
  assert pg_temp.refused(format('select public.move_rule_section(%L, 2)', v_sections[1])) = '22023', 'wrong direction';
  delete from public.rule_sections where id = v_sections[3];
  perform public.move_rule_section(v_sections[2], -1);
  assert (select array_agg(title order by sort_order) from public.rule_sections) = array['Раздел 2', 'Раздел 1'], 'order after a gap';

  perform pg_temp.act_as('player_1');
  assert (select count(*) from public.rule_sections) = 2, 'a player reads the rules';
  update public.rule_sections set title = 'x' where true;
  delete from public.rule_sections where true;
  assert not exists (select from public.rule_sections where title = 'x') and (select count(*) from public.rule_sections) = 2, 'and changes nothing';
  assert pg_temp.refused(format('select public.move_rule_section(%L, 1)', v_sections[1])) = '42501', 'move by a player';
  perform pg_temp.act_as('nobody');
  assert not exists (select from public.rule_sections), 'a user without a profile reads no rules';
end;
$$;
reset role;
rollback;
