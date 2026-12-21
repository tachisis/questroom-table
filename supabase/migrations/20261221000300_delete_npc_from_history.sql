-- An NPC that only took part in completed scenes can be deleted: the history snapshot keeps its
-- copy. Ready and active scenes still hold their NPCs (scene_npcs FK on delete restrict).

create function public.release_npc_from_history() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  delete from public.scene_npcs sn
  using public.scenes s
  where sn.npc_id = old.id and s.id = sn.scene_id and s.status = 'completed';
  return old;
end;
$$;
revoke all on function public.release_npc_from_history() from public, anon, authenticated;
create trigger npcs_release_from_history before delete on public.npcs
for each row execute function public.release_npc_from_history();

-- in_scene now means "blocks deletion": a ready or active scene
create or replace function public.list_character_dossiers() returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'npc_id',d.npc_id,'profile_id',d.profile_id,
    'name',coalesce(n.name,c.name),
    'alias',d.alias,'occupation',coalesce(n.occupation,c.occupation),'portrait_path',coalesce(n.portrait_path,c.portrait_path),
    'age',d.age,'status',d.status,'role_description',d.role_description,'biography',d.biography,
    'in_scene',public.is_master() and exists(select from public.scene_npcs sn join public.scenes s on s.id=sn.scene_id
      where sn.npc_id=d.npc_id and s.status in ('ready','active')),
    'relations',array(select case when r.first_id=d.id then r.second_id else r.first_id end
      from public.character_relations r where d.id in (r.first_id,r.second_id))
  )), '[]'::jsonb)
  from public.character_dossiers d left join public.npcs n on n.id=d.npc_id
  left join public.characters c on c.profile_id=d.profile_id
  where public.current_profile_id() is not null;
$$;

-- Restoring a scene skips NPCs deleted since it was completed
create or replace function public.restore_scene(p_scene_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_snapshot jsonb;
  v_map_id uuid;
  v_scene_line_text text;
  v_photo jsonb;
  v_npc jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can restore a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if exists (select 1 from public.scenes where status = 'active') then
    raise exception 'Another scene is already active' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = p_scene_id and status = 'completed'
  for update;

  if not found then
    raise exception 'Only a completed scene can be restored' using errcode = '55000';
  end if;

  select snapshot into v_snapshot
  from public.scene_history_snapshots
  where scene_id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene history snapshot is missing' using errcode = '55000';
  end if;

  v_map_id := nullif(v_snapshot #>> '{selected_map,id}', '')::uuid;
  v_scene_line_text := coalesce(v_snapshot ->> 'scene_line_text', '');

  delete from public.scene_photos where scene_id = p_scene_id;
  delete from public.scene_npcs where scene_id = p_scene_id;

  update public.scenes
  set status = 'active',
      completed_at = null,
      selected_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = p_scene_id;

  for v_photo in select value from jsonb_array_elements(v_snapshot -> 'photos')
  loop
    insert into public.scene_photos (
      id, scene_id, storage_path, caption, hidden, sort_order, created_at
    ) values (
      (v_photo ->> 'id')::uuid,
      p_scene_id,
      v_photo ->> 'storage_path',
      coalesce(v_photo ->> 'caption', ''),
      coalesce((v_photo ->> 'hidden')::boolean, false),
      coalesce((v_photo ->> 'sort_order')::integer, 0),
      coalesce((v_photo ->> 'created_at')::timestamptz, now())
    );
  end loop;

  for v_npc in select value from jsonb_array_elements(v_snapshot -> 'npcs')
  loop
    insert into public.scene_npcs (scene_id, npc_id)
    select p_scene_id, n.id from public.npcs n where n.id = (v_npc ->> 'npc_id')::uuid;
  end loop;

  insert into public.scene_master_notes (scene_id, content)
  values (p_scene_id, coalesce(v_snapshot ->> 'master_notes', ''))
  on conflict (scene_id) do update
  set content = excluded.content;

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;
