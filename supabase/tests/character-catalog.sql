-- Run in a test database after all migrations. All fixture writes are rolled back.
begin;
-- Own players, so that the checks do not depend on who plays in the test project
insert into auth.users (id, email)
  select gen_random_uuid(), 'sql-check-' || n || '@example.test' from generate_series(1, 3) as n;
insert into public.profiles (id, name, email, auth_user_id, position)
  select 'player_' || n, 'Проверка ' || n, u.email, u.id, (select max(position) from public.profiles) + n
  from generate_series(1, 3) as n join auth.users as u on u.email = 'sql-check-' || n || '@example.test';
insert into public.characters (profile_id, name) select 'player_' || n, 'Персонаж ' || n from generate_series(1, 3) as n;
insert into public.character_refresh (recipient) select 'player_' || n from generate_series(1, 3) as n;
insert into public.phone_refresh (recipient) select 'player_' || n from generate_series(1, 3) as n;
select set_config('request.jwt.claim.sub', auth_user_id::text, true)
from public.profiles where id = 'master';
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('test.player_1', auth_user_id::text, true) from public.profiles where id='player_1';
select set_config('test.player_2', auth_user_id::text, true) from public.profiles where id='player_2';
select set_config('test.master', auth_user_id::text, true) from public.profiles where id='master';
set local role authenticated;

do $$
declare
  player jsonb;
  draft jsonb;
  target uuid;
  npc uuid := gen_random_uuid();
  before_revision uuid;
  location_key uuid;
  scene_key uuid;
begin
  select value into strict player from jsonb_array_elements(public.list_character_dossiers())
    where value->>'profile_id'='player_1';
  draft := player || jsonb_build_object('id',null,'npc_id',npc,'name','','alias','Test',
    'portrait_path','npcs/'||npc||'-test.jpg','relations',jsonb_build_array(player->>'id'),
    'secrets','[{"body":"private","visibility":"master","readers":[]},
                {"body":"shared","visibility":"selected","readers":["player_1"]},
                {"body":"public","visibility":"all","readers":[]}]'::jsonb);
  target := public.save_character_dossier(draft);
  draft := draft || jsonb_build_object('id',target);
  assert exists(select from jsonb_array_elements(public.list_character_dossiers())
    where value->>'id'=player->>'id' and (value->'relations') ? target::text);
  assert jsonb_array_length(public.read_character_secrets(target))=3;

  -- A new NPC is hidden: no dossier, no portrait, no open secrets, not even an id among the relations
  perform set_config('request.jwt.claim.sub',current_setting('test.player_1'),true);
  assert not public.can_read_questroom_asset('portraits',draft->>'portrait_path');
  assert public.read_character_secrets(target)='[]'::jsonb;
  assert not exists(select from public.character_secrets where dossier_id=target);
  assert not exists(select from public.character_dossiers where id=target);
  assert not exists(select from jsonb_array_elements(public.list_character_dossiers())
    where value->>'id'=target::text or (value->'relations') ? target::text);
  update public.npcs set revealed=true where id=npc;
  assert not found, 'player opened an NPC';
  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  assert (select not (value->>'revealed')::boolean from jsonb_array_elements(public.list_character_dossiers())
    where value->>'id'=target::text);
  update public.npcs set revealed=true where id=npc;

  perform set_config('request.jwt.claim.sub',current_setting('test.player_1'),true);
  assert exists(select from jsonb_array_elements(public.list_character_dossiers()) where value->>'id'=target::text);
  assert public.can_read_questroom_asset('portraits',draft->>'portrait_path');
  assert not public.can_read_questroom_asset('portraits','npcs/'||npc||'-unused.jpg');
  assert public.read_character_secrets(target)='[{"body":"shared"},{"body":"public"}]'::jsonb;
  select revision into strict before_revision from public.character_refresh;
  begin
    perform public.save_character_dossier(draft);
    raise exception 'Player could write a dossier';
  exception when insufficient_privilege then null;
  end;
  assert (select count(*) from public.character_secrets where dossier_id=target)=2;
  assert not exists(select from public.character_secrets where dossier_id=target and body='private');
  assert not exists(select from public.character_secret_readers);
  begin
    perform position from public.character_secrets;
    raise exception 'Secret positions are readable';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  draft := jsonb_set(draft,'{secrets,0,body}','"changed"');
  perform public.save_character_dossier(draft);
  perform set_config('request.jwt.claim.sub',current_setting('test.player_1'),true);
  assert before_revision=(select revision from public.character_refresh);
  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  perform public.save_character_dossier(jsonb_set(draft,'{secrets,1,readers}','["player_2"]'));
  perform set_config('request.jwt.claim.sub',current_setting('test.player_1'),true);
  assert before_revision<>(select revision from public.character_refresh);
  assert public.read_character_secrets(target)='[{"body":"public"}]'::jsonb;
  perform set_config('request.jwt.claim.sub',current_setting('test.player_2'),true);
  assert public.read_character_secrets(target)='[{"body":"shared"},{"body":"public"}]'::jsonb;

  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  begin
    delete from public.characters where profile_id='player_1';
    raise exception 'Deleted a player card';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.save_character_dossier(jsonb_set(draft,'{secrets,1,readers}','["master"]'));
    raise exception 'Master became a secret recipient';
  exception when raise_exception then
    if sqlerrm = 'Master became a secret recipient' then raise; end if;
  end;
  insert into public.locations(title) values ('Catalog test') returning id into location_key;
  insert into public.scenes(location_id,title) values (location_key,'Catalog test') returning id into scene_key;
  insert into public.scene_npcs(scene_id,npc_id) values (scene_key,npc);
  begin
    delete from public.npcs where id=npc;
    raise exception 'Deleted an NPC in a scene';
  exception when restrict_violation or foreign_key_violation then null;
  end;
  delete from public.scene_npcs where npc_id=npc and scene_id=scene_key;
  delete from public.npcs where id=npc;
  assert not exists(select from jsonb_array_elements(public.list_character_dossiers())
    where value->>'id'=target::text or (value->'relations') ? target::text);
  assert public.read_character_secrets(target)='[]'::jsonb;

  -- Alias only: the full name stays empty, the alias is shown instead
  draft := public.save_scene_editor_npc(null,'  ',' Кличка ','',10::smallint,10::smallint,10::smallint,10::smallint);
  npc := (draft->>'id')::uuid;
  assert draft->>'name'='' and draft->>'alias'='Кличка';
  assert (select public.alias(n) from public.npcs n where n.id=npc)='Кличка';
  assert exists(select from jsonb_array_elements(public.list_character_dossiers())
    where value->>'npc_id'=npc::text and value->>'name'='' and value->>'alias'='Кличка');
  begin
    perform public.save_scene_editor_npc(npc,'','','',10::smallint,10::smallint,10::smallint,10::smallint);
    raise exception 'Saved an NPC without a name or alias';
  exception when check_violation then null;
  end;
  insert into public.npcs(name) values ('Безымянный') returning id into npc;
  begin
    update public.npcs set name='' where id=npc;
    raise exception 'Cleared the only name of an NPC';
  exception when check_violation then null;
  end;

  -- A completed scene keeps its own copy: its NPC, location and portrait file stay editable
  if not exists(select from public.scenes where status='active') then
    insert into public.locations(title) values ('History test') returning id into location_key;
    insert into public.scenes(location_id,title) values (location_key,'History test') returning id into scene_key;
    npc := (public.save_scene_editor_npc(null,'Old name','','',10::smallint,10::smallint,10::smallint,10::smallint)->>'id')::uuid;
    update public.npcs set portrait_path='npcs/'||npc||'-old.jpg' where id=npc;
    insert into public.scene_npcs(scene_id,npc_id) values (scene_key,npc);
    perform public.start_scene(scene_key);
    perform public.complete_active_scene();
    perform public.save_scene_editor_npc(npc,'New name','Nick','',5::smallint,5::smallint,5::smallint,5::smallint);
    update public.locations set title='History renamed' where id=location_key;
    assert found;
    update public.npcs set portrait_path='npcs/'||npc||'-new.jpg' where id=npc;
    assert found;
    assert (select snapshot #>> '{npcs,0,npc,name}' from public.scene_history_snapshots where scene_id=scene_key)='Old name';
    assert (select snapshot #>> '{location,title}' from public.scene_history_snapshots where scene_id=scene_key)='History test';
    assert public.can_read_questroom_asset('portraits','npcs/'||npc||'-old.jpg');
    assert not public.can_delete_questroom_asset('portraits','npcs/'||npc||'-old.jpg');
    -- Only a ready or active scene blocks deletion; restoring the scene skips the deleted NPC
    assert not exists(select from jsonb_array_elements(public.list_character_dossiers()) x
      where x->>'npc_id'=npc::text and (x->>'in_scene')::boolean);
    delete from public.npcs where id=npc;
    assert found;
    assert (select snapshot #>> '{npcs,0,npc,name}' from public.scene_history_snapshots where scene_id=scene_key)='Old name';
    perform public.restore_scene(scene_key);
    assert not exists(select from public.scene_npcs where scene_id=scene_key);
    perform public.complete_active_scene();
    npc := (public.save_scene_editor_npc(null,'Busy','','',10::smallint,10::smallint,10::smallint,10::smallint)->>'id')::uuid;
    insert into public.scenes(location_id,title) values (location_key,'Ready') returning id into scene_key;
    insert into public.scene_npcs(scene_id,npc_id) values (scene_key,npc);
    begin
      delete from public.npcs where id=npc;
      raise exception 'Deleted an NPC of a ready scene';
    exception when foreign_key_violation then null;
    end;
    raise notice 'history checked';
  end if;
end;
$$;
rollback;
