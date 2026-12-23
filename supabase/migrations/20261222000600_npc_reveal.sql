-- A new NPC is hidden from players until the master opens it (docs/characters.md, docs/game-table.md).
-- Goes before the deploy: the site before it keeps working, but has no button to open an NPC.

-- NPCs that already exist become hidden too: the master opens the ones the players have met
alter table public.npcs add column revealed boolean not null default false;

-- ---------- what a player may read ----------

-- Security definer: players read neither npcs nor hidden dossiers, and the policies below need the flag
create function public.can_read_dossier(p_dossier_id uuid) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select public.is_master() or (public.current_profile_id() is not null and exists (
    select from public.character_dossiers d left join public.npcs n on n.id = d.npc_id
    where d.id = p_dossier_id and (d.npc_id is null or n.revealed)
  ));
$$;
revoke all on function public.can_read_dossier(uuid) from public, anon, authenticated;
grant execute on function public.can_read_dossier(uuid) to authenticated;

alter policy character_dossiers_read_participants on public.character_dossiers
  using (public.can_read_dossier(id));
alter policy character_secrets_read_allowed on public.character_secrets
  using (
    (select public.is_master())
    or (public.can_read_dossier(dossier_id)
      and (visibility = 'all' or (visibility = 'selected' and public.is_character_secret_reader(id))))
  );

-- RLS cannot hide single columns, and a row would give away the name of an unknown NPC (and its stats).
-- Players get the NPCs of the scene from list_scene_npcs().
drop policy npcs_read_master_or_active_scene on public.npcs;
create policy npcs_read_master on public.npcs for select to authenticated
using ((select public.is_master()));

-- The NPCs on the table. A hidden one shows its portrait, but not the name: the client writes «Неизвестный».
create function public.list_scene_npcs() returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', n.id,
    'name', case when n.revealed then coalesce(nullif(btrim(n.name), ''), public.alias(n)) else '' end,
    'portrait_path', n.portrait_path,
    'revealed', n.revealed
  )), '[]'::jsonb)
  from public.scenes s
  join public.scene_npcs sn on sn.scene_id = s.id
  join public.npcs n on n.id = sn.npc_id
  where s.status = 'active' and public.current_profile_id() is not null;
$$;
revoke all on function public.list_scene_npcs() from public, anon, authenticated;
grant execute on function public.list_scene_npcs() to authenticated;

-- As before, but a player gets no hidden NPCs, not even as an id among the relations
create or replace function public.list_character_dossiers() returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'npc_id',d.npc_id,'profile_id',d.profile_id,
    'name',coalesce(n.name,c.name),
    'alias',d.alias,'occupation',coalesce(n.occupation,c.occupation),'portrait_path',coalesce(n.portrait_path,c.portrait_path),
    'age',d.age,'status',d.status,'role_description',d.role_description,'biography',d.biography,
    'revealed',coalesce(n.revealed,true),
    'in_scene',public.is_master() and exists(select from public.scene_npcs sn join public.scenes s on s.id=sn.scene_id
      where sn.npc_id=d.npc_id and s.status in ('ready','active')),
    'relations',array(select x.other from (
      select case when r.first_id=d.id then r.second_id else r.first_id end as other
      from public.character_relations r where d.id in (r.first_id,r.second_id)) x
      where public.can_read_dossier(x.other))
  )), '[]'::jsonb)
  from public.character_dossiers d left join public.npcs n on n.id=d.npc_id
  left join public.characters c on c.profile_id=d.profile_id
  where public.can_read_dossier(d.id);
$$;

-- As before, plus the check of the dossier itself
create or replace function public.read_character_secrets(target uuid) returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(case when public.is_master() then
    jsonb_build_object('body',s.body,'visibility',s.visibility,'readers',
      array(select profile_id from public.character_secret_readers where secret_id=s.id order by profile_id))
    else jsonb_build_object('body',s.body) end order by s.position), '[]'::jsonb)
  from public.character_secrets s where s.dossier_id=target and public.can_read_dossier(target)
    and (public.is_master() or s.visibility='all' or (s.visibility='selected' and exists(
      select from public.character_secret_readers where secret_id=s.id and profile_id=public.current_profile_id())));
$$;

-- As before, but a player reads an NPC portrait only where the site shows it: an open dossier, the active scene
-- or the player's own phone book
create or replace function public.can_read_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
begin
  if auth.role() is distinct from 'authenticated' then
    return false;
  end if;

  if public.is_master() then
    -- Upload is INSERT ... RETURNING, which needs SELECT before the DB row exists.
    if public.can_insert_questroom_asset(p_bucket_id, p_name) then
      return true;
    end if;

    if p_bucket_id = 'scene-photos' then
      return exists (
        select 1 from public.scene_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'location-maps' then
      return exists (
        select 1 from public.location_maps m where m.storage_path = p_name
      );
    elsif p_bucket_id = 'portraits' then
      return exists (
        select 1 from public.npcs n where n.portrait_path = p_name
      ) or exists (
        select 1 from public.characters c where c.portrait_path = p_name
      ) or public.is_history_portrait(p_name);
    end if;
    return false;
  end if;

  if p_bucket_id = 'scene-photos' then
    return exists (
      select 1
      from public.scene_photos p
      join public.scenes s on s.id = p.scene_id
      where p.storage_path = p_name
        and p.hidden = false
        and s.status = 'active'
    );
  elsif p_bucket_id = 'location-maps' then
    return exists (
      select 1
      from public.location_maps m
      join public.scenes s on s.selected_map_id = m.id
      where m.storage_path = p_name
        and s.status = 'active'
        and not s.map_hidden
    );
  elsif p_bucket_id = 'portraits' then
    return public.current_profile_id() is not null and (
      exists (select 1 from public.characters c where c.portrait_path = p_name)
      or exists (
        select 1 from public.npcs n
        where n.portrait_path = p_name and (
          n.revealed
          or exists (
            select 1 from public.scene_npcs sn join public.scenes s on s.id = sn.scene_id
            where sn.npc_id = n.id and s.status = 'active'
          )
          or exists (
            select 1 from public.phone_contacts pc
            where pc.npc_id = n.id and pc.in_book and pc.profile_id = public.current_profile_id()
          )
        )
      )
    );
  end if;
  return false;
end;
$$;

-- ---------- signals ----------

-- As before, but opening and hiding an NPC refreshes the catalog too
create or replace function public.sync_character_dossier() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if tg_table_name='scene_npcs' then
    update public.character_refresh set revision=gen_random_uuid() where recipient='master';
    return null;
  end if;
  if tg_op = 'INSERT' then
    if tg_table_name = 'npcs' then
      insert into public.character_dossiers(npc_id) values(new.id);
    else
      insert into public.character_dossiers(profile_id) values(new.profile_id);
    end if;
  elsif tg_op = 'UPDATE' then
    if (to_jsonb(old) -> 'revealed') is not distinct from (to_jsonb(new) -> 'revealed')
      and (old.name, old.occupation, old.portrait_path) is not distinct from
        (new.name, new.occupation, new.portrait_path) then return null; end if;
  end if;
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;

-- Players get no events of npcs. Touching the active scene gives them one they can see, as for hidden photos.
create function public.touch_scene_on_npc_change() returns trigger language plpgsql security definer
set search_path = '' as $$
declare
  v_row jsonb := to_jsonb(new);
begin
  update public.scenes s set updated_at = now()
  where s.status = 'active' and exists (
    select from public.scene_npcs sn
    where sn.scene_id = s.id and sn.npc_id = coalesce(v_row ->> 'npc_id', v_row ->> 'id')::uuid
  );
  return null;
end;
$$;
revoke all on function public.touch_scene_on_npc_change() from public, anon, authenticated;
create trigger npcs_touch_active_scene after update of name, portrait_path, revealed on public.npcs
for each row when ((old.name, old.portrait_path, old.revealed) is distinct from (new.name, new.portrait_path, new.revealed))
execute function public.touch_scene_on_npc_change();
create trigger character_dossiers_touch_active_scene after update of alias on public.character_dossiers
for each row when (new.npc_id is not null and old.alias is distinct from new.alias)
execute function public.touch_scene_on_npc_change();
