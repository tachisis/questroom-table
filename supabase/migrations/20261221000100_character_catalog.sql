create table public.character_dossiers (
  id uuid primary key default gen_random_uuid(),
  npc_id uuid unique references public.npcs on delete cascade,
  profile_id text unique references public.profiles on delete cascade,
  alias text not null default '',
  role_description text not null default '',
  age text not null default '' check (age ~ '^([0-9]+|неизвестен)?$'),
  status text not null default 'unknown' check (status in ('alive','dead','unknown')),
  biography text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(npc_id, profile_id) = 1)
);
create table public.character_relations (
  first_id uuid references public.character_dossiers on delete cascade,
  second_id uuid references public.character_dossiers on delete cascade,
  primary key(first_id,second_id), check(first_id < second_id)
);
create index character_relations_reverse on public.character_relations(second_id);
create table public.character_secrets (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.character_dossiers on delete cascade,
  body text not null check (btrim(body) <> ''),
  visibility text not null default 'master' check(visibility in ('master','selected','all')),
  position integer not null
);
create index character_secrets_dossier on public.character_secrets(dossier_id);
create table public.character_secret_readers (
  secret_id uuid references public.character_secrets on delete cascade,
  profile_id text references public.profiles on delete cascade,
  primary key(secret_id,profile_id)
);
create index character_secret_readers_profile on public.character_secret_readers(profile_id);
-- Only the recipient sees their refresh signal. No secret identifiers are published.
create table public.character_refresh (
  recipient text primary key references public.profiles on delete cascade,
  revision uuid not null default gen_random_uuid()
);
insert into public.character_refresh(recipient) select id from public.profiles;
alter table public.character_dossiers enable row level security;
alter table public.character_relations enable row level security;
alter table public.character_secrets enable row level security;
alter table public.character_secret_readers enable row level security;
alter table public.character_refresh enable row level security;
revoke all on public.character_dossiers, public.character_relations, public.character_secrets,
  public.character_secret_readers, public.character_refresh from public, anon, authenticated;
grant select on public.character_refresh to authenticated;
-- Public dossier fields: the biography and alias are open to every participant.
grant select on public.character_dossiers to authenticated;
create policy character_dossiers_read_participants on public.character_dossiers for select to authenticated
using ((select public.current_profile_id()) is not null);
-- The RPCs stay the only client path; the policies repeat their rule for direct reads.
-- position is not granted: gaps in it would reveal hidden secrets.
grant select (id, dossier_id, body, visibility) on public.character_secrets to authenticated;
grant select on public.character_secret_readers to authenticated;
-- Security definer: a player may not read character_secret_readers, even their own rows
create function public.is_character_secret_reader(p_secret_id uuid) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select exists (
    select 1 from public.character_secret_readers r
    where r.secret_id = p_secret_id and r.profile_id = public.current_profile_id()
  );
$$;
revoke all on function public.is_character_secret_reader(uuid) from public, anon;
grant execute on function public.is_character_secret_reader(uuid) to authenticated;
create policy character_secrets_read_allowed on public.character_secrets for select to authenticated
using (
  (select public.is_master())
  or visibility = 'all'
  or (visibility = 'selected' and public.is_character_secret_reader(id))
);
create policy character_secret_readers_read_master on public.character_secret_readers for select to authenticated
using ((select public.is_master()));

-- Player cards come from profiles and the table state: the catalog cannot delete them, nor can the API.
drop policy characters_write_master on public.characters;
revoke delete on public.characters from authenticated;
create policy characters_insert_master on public.characters for insert to authenticated
with check ((select public.is_master()));
create policy characters_update_master on public.characters for update to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));
create policy own_character_refresh on public.character_refresh for select to authenticated
  using (recipient = (select public.current_profile_id()));
alter publication supabase_realtime add table public.character_refresh;

insert into public.character_dossiers(npc_id) select id from public.npcs on conflict do nothing;
insert into public.character_dossiers(profile_id) select profile_id from public.characters on conflict do nothing;

-- PostgREST computed fields (select=*,alias): the scene editor and the table show the alias
-- when the full name is empty.
create function public.alias(public.npcs) returns text language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce((select d.alias from public.character_dossiers d where d.npc_id = $1.id), '');
$$;
create function public.alias(public.characters) returns text language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce((select d.alias from public.character_dossiers d where d.profile_id = $1.profile_id), '');
$$;

-- An NPC needs a full name or an alias. The save RPCs check the pair themselves and put the id
-- of the NPC whose alias they are about to store in questroom.npc_with_alias: on insert the
-- dossier row does not exist yet. They clear it before returning.
create function public.check_npc_name() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if btrim(new.name) = '' and coalesce(current_setting('questroom.npc_with_alias', true), '') <> new.id::text
    and not exists (select from public.character_dossiers d where d.npc_id = new.id and btrim(d.alias) <> '') then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger npcs_check_name before insert or update of name on public.npcs
for each row execute function public.check_npc_name();

-- Signal updates of every row say "where true": Supabase's safeupdate rejects UPDATE without WHERE.
create function public.sync_character_dossier() returns trigger language plpgsql security definer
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
    if (old.name, old.occupation, old.portrait_path) is not distinct from
       (new.name, new.occupation, new.portrait_path) then return null; end if;
  end if;
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;
create trigger refresh_scene_membership after insert or delete on public.scene_npcs
for each statement execute function public.sync_character_dossier();
create trigger sync_npc_dossier after insert or update or delete on public.npcs
for each row execute function public.sync_character_dossier();
create trigger sync_player_dossier after insert or update or delete on public.characters
for each row execute function public.sync_character_dossier();

create function public.list_character_dossiers() returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',d.id,'npc_id',d.npc_id,'profile_id',d.profile_id,
    'name',coalesce(n.name,c.name),
    'alias',d.alias,'occupation',coalesce(n.occupation,c.occupation),'portrait_path',coalesce(n.portrait_path,c.portrait_path),
    'age',d.age,'status',d.status,'role_description',d.role_description,'biography',d.biography,
    'in_scene',public.is_master() and exists(select from public.scene_npcs sn where sn.npc_id=d.npc_id),
    'relations',array(select case when r.first_id=d.id then r.second_id else r.first_id end
      from public.character_relations r where d.id in (r.first_id,r.second_id))
  )), '[]'::jsonb)
  from public.character_dossiers d left join public.npcs n on n.id=d.npc_id
  left join public.characters c on c.profile_id=d.profile_id
  where public.current_profile_id() is not null;
$$;

create function public.read_character_secrets(target uuid) returns jsonb language sql stable security definer
set search_path = pg_catalog, public as $$
  select coalesce(jsonb_agg(case when public.is_master() then
    jsonb_build_object('body',s.body,'visibility',s.visibility,'readers',
      array(select profile_id from public.character_secret_readers where secret_id=s.id order by profile_id))
    else jsonb_build_object('body',s.body) end order by s.position), '[]'::jsonb)
  from public.character_secrets s where s.dossier_id=target and public.current_profile_id() is not null
    and (public.is_master() or s.visibility='all' or (s.visibility='selected' and exists(
      select from public.character_secret_readers where secret_id=s.id and profile_id=public.current_profile_id())));
$$;

create function public.save_character_dossier(payload jsonb) returns uuid language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  d public.character_dossiers;
  full_name text := regexp_replace(payload->>'name','^[[:space:]]+|[[:space:]]+$','','g');
  nickname text := regexp_replace(payload->>'alias','^[[:space:]]+|[[:space:]]+$','','g');
  photo text := payload->>'portrait_path';
  job text := payload->>'occupation';
  item jsonb;
  secret_id_new uuid;
  sequence_number integer := 0;
  old_secrets jsonb;

  linked uuid[];
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if coalesce(full_name,'')='' and coalesce(nickname,'')='' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  full_name := coalesce(full_name,'');
  nickname := coalesce(nickname,'');
  if payload->>'id' is null then
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then payload->>'npc_id' else '' end, true);
    insert into public.npcs(id,name,occupation,portrait_path)
      values((payload->>'npc_id')::uuid,full_name,job,photo);
    select * into strict d from public.character_dossiers where npc_id=(payload->>'npc_id')::uuid;
  else
    select * into strict d from public.character_dossiers where id=(payload->>'id')::uuid for update;
    perform set_config('questroom.npc_with_alias', case when nickname <> '' then d.npc_id::text else '' end, true);
    if d.npc_id is not null then
      if exists(select from public.scene_npcs sn join public.scenes sc on sc.id=sn.scene_id
        join public.npcs n on n.id=sn.npc_id where n.id=d.npc_id and sc.status='completed'
        and (n.name,n.occupation,n.portrait_path) is distinct from (full_name,job,photo)) then
        raise exception 'NPC in history';
      end if;
      update public.npcs set name=full_name,occupation=job,portrait_path=photo
        where id=d.npc_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    else
      update public.characters set name=full_name,occupation=job,portrait_path=photo
        where profile_id=d.profile_id and (name,occupation,portrait_path) is distinct from (full_name,job,photo);
    end if;
  end if;
  update public.character_dossiers set alias=nickname,role_description=payload->>'role_description',
    age=payload->>'age',status=payload->>'status',biography=payload->>'biography',updated_at=now()
    where id=d.id and (alias,role_description,age,status,biography) is distinct from
      (nickname,payload->>'role_description',payload->>'age',payload->>'status',payload->>'biography');
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  if d.alias is distinct from nickname then
    -- The scene editor and the table listen to their own tables: touch the row so they reread the alias.
    update public.npcs set updated_at=now() where id=d.npc_id;
    update public.characters set updated_at=now() where profile_id=d.profile_id;
  end if;

  perform set_config('questroom.npc_with_alias', '', true);
  linked := array(select value::uuid from jsonb_array_elements_text(payload->'relations') order by 1);
  if linked <> array(select case when first_id=d.id then second_id else first_id end
    from public.character_relations where d.id in(first_id,second_id) order by 1) then
    delete from public.character_relations where d.id in(first_id,second_id);
    insert into public.character_relations select least(d.id,x),greatest(d.id,x) from unnest(linked) x;
    update public.character_refresh set revision = gen_random_uuid() where true;
  end if;

  old_secrets := public.read_character_secrets(d.id);
  if payload ? 'original_secrets' and old_secrets is distinct from payload->'original_secrets' then
    raise exception 'Secret access changed';
  end if;
  if old_secrets is distinct from payload->'secrets' then
    if jsonb_typeof(payload->'secrets') is distinct from 'array' then raise exception 'Missing secrets'; end if;

    delete from public.character_secrets where dossier_id=d.id;
    for item in select value from jsonb_array_elements(payload->'secrets') loop
      sequence_number := sequence_number+1;
      insert into public.character_secrets(dossier_id,body,visibility,position)
        values(d.id,item->>'body',item->>'visibility',sequence_number) returning id into secret_id_new;
      if item->>'visibility'='selected' then
        insert into public.character_secret_readers
          select distinct secret_id_new, c.profile_id
          from jsonb_array_elements_text(item->'readers') r join public.characters c on c.profile_id = r.value
          where c.profile_id <> 'master';
        if not found then raise exception 'Missing secret recipients'; end if;
        if exists (select from jsonb_array_elements_text(item->'readers') r
          where r.value = 'master' or not exists (select from public.characters c where c.profile_id = r.value)) then
          raise exception 'Unknown secret recipient';
        end if;
      end if;
    end loop;
    update public.character_refresh set revision=gen_random_uuid()
      where recipient='master' or
        array(select value->>'body' from jsonb_array_elements(old_secrets)
          where value->>'visibility'='all' or (value->'readers') ? recipient)
        is distinct from
        array(select value->>'body' from jsonb_array_elements(public.read_character_secrets(d.id))
          where value->>'visibility'='all' or (value->'readers') ? recipient);
  end if;
  return d.id;
end;
$$;

-- The scene editor saves the NPC and its dossier alias together, so "full name or alias" holds
-- in one transaction. Same history rule as npcs_update_without_history.
create function public.save_scene_editor_npc(
  p_id uuid, p_name text, p_alias text, p_occupation text,
  p_sleep smallint, p_hunger smallint, p_physical smallint, p_mental smallint
) returns jsonb language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  full_name text := btrim(coalesce(p_name, ''));
  nickname text := btrim(coalesce(p_alias, ''));
  npc_key uuid := coalesce(p_id, gen_random_uuid());
  saved public.npcs;
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if full_name = '' and nickname = '' then
    raise exception 'Missing character name' using errcode = '23514';
  end if;
  perform set_config('questroom.npc_with_alias', case when nickname <> '' then npc_key::text else '' end, true);
  if p_id is null then
    insert into public.npcs(id, name, occupation, sleep, hunger, physical, mental)
      values (npc_key, full_name, btrim(coalesce(p_occupation, '')), p_sleep, p_hunger, p_physical, p_mental)
      returning * into saved;
  else
    if exists (select from public.scene_npcs sn join public.scenes s on s.id = sn.scene_id
      where sn.npc_id = p_id and s.status = 'completed') then
      raise exception 'NPC in history' using errcode = '42501';
    end if;
    update public.npcs set name = full_name, occupation = btrim(coalesce(p_occupation, '')),
      sleep = p_sleep, hunger = p_hunger, physical = p_physical, mental = p_mental
      where id = p_id returning * into saved;
    if not found then raise exception 'NPC not found' using errcode = 'P0002'; end if;
  end if;
  perform set_config('questroom.npc_with_alias', '', true);
  update public.character_dossiers set alias = nickname, updated_at = now()
    where npc_id = saved.id and alias is distinct from nickname;
  if found then update public.character_refresh set revision = gen_random_uuid() where true; end if;
  return to_jsonb(saved) || jsonb_build_object('alias', nickname);
end;
$$;

revoke all on function public.sync_character_dossier(),public.list_character_dossiers(),
  public.read_character_secrets(uuid),public.save_character_dossier(jsonb),
  public.save_scene_editor_npc(uuid,text,text,text,smallint,smallint,smallint,smallint),
  public.check_npc_name(),public.alias(public.npcs),public.alias(public.characters) from public,anon,authenticated;
grant execute on function public.list_character_dossiers(),public.read_character_secrets(uuid),
  public.save_character_dossier(jsonb),
  public.save_scene_editor_npc(uuid,text,text,text,smallint,smallint,smallint,smallint),
  public.alias(public.npcs),public.alias(public.characters) to authenticated;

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
      );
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
      exists (select 1 from public.characters c where c.portrait_path = p_name) or
      exists (select 1 from public.npcs n where n.portrait_path = p_name)
    );
  end if;
  return false;
end;
$$;
