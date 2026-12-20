create table public.character_dossiers (
  id uuid primary key default gen_random_uuid(),
  npc_id uuid unique references public.npcs on delete cascade,
  profile_id text unique references public.characters(profile_id) on delete cascade,
  alias text not null default '',
  alias_only boolean not null default false,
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
  profile_id text references public.characters(profile_id) on delete cascade,
  primary key(secret_id,profile_id)
);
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
create policy own_character_refresh on public.character_refresh for select to authenticated
  using (recipient = (select public.current_profile_id()));
alter publication supabase_realtime add table public.character_refresh;

insert into public.character_dossiers(npc_id) select id from public.npcs on conflict do nothing;
insert into public.character_dossiers(profile_id) select profile_id from public.characters on conflict do nothing;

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
  update public.character_refresh set revision = gen_random_uuid();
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
    'name',case when d.alias_only and coalesce(n.name,c.name)=d.alias then '' else coalesce(n.name,c.name) end,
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
  display_name text := coalesce(nullif(full_name,''),nickname);
  photo text := payload->>'portrait_path';
  job text := payload->>'occupation';
  item jsonb;
  secret_id_new uuid;
  sequence_number integer := 0;
  old_secrets jsonb;

  linked uuid[];
begin
  if not public.is_master() then raise insufficient_privilege; end if;
  if coalesce(display_name,'')='' then raise exception 'Missing character name'; end if;
  if payload->>'id' is null then
    insert into public.npcs(id,name,occupation,portrait_path)
      values((payload->>'npc_id')::uuid,display_name,job,photo);
    select * into strict d from public.character_dossiers where npc_id=(payload->>'npc_id')::uuid;
  else
    select * into strict d from public.character_dossiers where id=(payload->>'id')::uuid for update;
    if d.npc_id is not null then
      if exists(select from public.scene_npcs sn join public.scenes sc on sc.id=sn.scene_id
        join public.npcs n on n.id=sn.npc_id where n.id=d.npc_id and sc.status='completed'
        and (n.name,n.occupation,n.portrait_path) is distinct from (display_name,job,photo)) then
        raise exception 'NPC in history';
      end if;
      update public.npcs set name=display_name,occupation=job,portrait_path=photo
        where id=d.npc_id and (name,occupation,portrait_path) is distinct from (display_name,job,photo);
    else
      update public.characters set name=display_name,occupation=job,portrait_path=photo
        where profile_id=d.profile_id and (name,occupation,portrait_path) is distinct from (display_name,job,photo);
    end if;
  end if;
  update public.character_dossiers set alias=nickname,alias_only=full_name='',role_description=payload->>'role_description',
    age=payload->>'age',status=payload->>'status',biography=payload->>'biography',updated_at=now()
    where id=d.id and (alias,alias_only,role_description,age,status,biography) is distinct from
      (nickname,full_name='',payload->>'role_description',payload->>'age',payload->>'status',payload->>'biography');
  if found then update public.character_refresh set revision=gen_random_uuid(); end if;

  linked := array(select value::uuid from jsonb_array_elements_text(payload->'relations') order by 1);
  if linked <> array(select case when first_id=d.id then second_id else first_id end
    from public.character_relations where d.id in(first_id,second_id) order by 1) then
    delete from public.character_relations where d.id in(first_id,second_id);
    insert into public.character_relations select least(d.id,x),greatest(d.id,x) from unnest(linked) x;
    update public.character_refresh set revision=gen_random_uuid();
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
        insert into public.character_secret_readers select secret_id_new,value from jsonb_array_elements_text(item->'readers');
        if not found then raise exception 'Missing secret recipients'; end if;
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

revoke all on function public.sync_character_dossier(),public.list_character_dossiers(),
  public.read_character_secrets(uuid),public.save_character_dossier(jsonb) from public,anon,authenticated;
grant execute on function public.list_character_dossiers(),public.read_character_secrets(uuid),
  public.save_character_dossier(jsonb) to authenticated;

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
