-- Run in a test database after all migrations. All fixture writes are rolled back.
begin;
select set_config('request.jwt.claim.sub', auth_user_id::text, true)
from public.profiles where id = 'master';
select set_config('request.jwt.claim.role','authenticated',true);
select set_config('test.den', auth_user_id::text, true) from public.profiles where id='den';
select set_config('test.kolya', auth_user_id::text, true) from public.profiles where id='kolya';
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
    where value->>'profile_id'='den';
  draft := player || jsonb_build_object('id',null,'npc_id',npc,'name','','alias','Test',
    'portrait_path','npcs/'||npc||'-test.jpg','relations',jsonb_build_array(player->>'id'),
    'secrets','[{"body":"private","visibility":"master","readers":[]},
                {"body":"shared","visibility":"selected","readers":["den"]},
                {"body":"public","visibility":"all","readers":[]}]'::jsonb);
  target := public.save_character_dossier(draft);
  draft := draft || jsonb_build_object('id',target);
  assert exists(select from jsonb_array_elements(public.list_character_dossiers())
    where value->>'id'=player->>'id' and (value->'relations') ? target::text);
  assert jsonb_array_length(public.read_character_secrets(target))=3;

  perform set_config('request.jwt.claim.sub',current_setting('test.den'),true);
  assert public.can_read_questroom_asset('portraits',draft->>'portrait_path');
  assert not public.can_read_questroom_asset('portraits','npcs/'||npc||'-unused.jpg');
  assert public.read_character_secrets(target)='[{"body":"shared"},{"body":"public"}]'::jsonb;
  select revision into strict before_revision from public.character_refresh;
  begin
    perform public.save_character_dossier(draft);
    raise exception 'Player could write a dossier';
  exception when insufficient_privilege then null;
  end;
  begin
    perform 1 from public.character_secrets;
    raise exception 'Direct secret access';
  exception when insufficient_privilege then null;
  end;

  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  draft := jsonb_set(draft,'{secrets,0,body}','"changed"');
  perform public.save_character_dossier(draft);
  perform set_config('request.jwt.claim.sub',current_setting('test.den'),true);
  assert before_revision=(select revision from public.character_refresh);
  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
  perform public.save_character_dossier(jsonb_set(draft,'{secrets,1,readers}','["kolya"]'));
  perform set_config('request.jwt.claim.sub',current_setting('test.den'),true);
  assert before_revision<>(select revision from public.character_refresh);
  assert public.read_character_secrets(target)='[{"body":"public"}]'::jsonb;
  perform set_config('request.jwt.claim.sub',current_setting('test.kolya'),true);
  assert public.read_character_secrets(target)='[{"body":"shared"},{"body":"public"}]'::jsonb;

  perform set_config('request.jwt.claim.sub',current_setting('test.master'),true);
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
end;
$$;
rollback;
