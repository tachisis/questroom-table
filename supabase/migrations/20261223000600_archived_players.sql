-- A player removed from the game (docs/players.md, «Закрытие доступа»): archived_at is set, all the data stays.
-- Almost every policy and function asks current_profile_id(), so one change there closes the data at once,
-- also for a token issued before the removal. The rest of the file covers what does not follow from it.

alter table public.profiles add column archived_at timestamptz,
  add constraint profiles_master_is_active check (id <> 'master' or archived_at is null);

create or replace function public.current_profile_id()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select id
  from public.profiles
  where auth_user_id = (select auth.uid()) and archived_at is null
  limit 1;
$$;

-- For the functions below; null (an NPC, the anonym) is not archived
create function public.is_archived_profile(p_profile_id text) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select exists (select from public.profiles where id = p_profile_id and archived_at is not null);
$$;
revoke all on function public.is_archived_profile(text) from public, anon, authenticated;

-- ---------- who reads the profiles ----------

-- Participants see the removed players too: the roll log and old conversations need their names.
-- Everyone else, the removed player included, sees only those who can sign in, and for them archived_at is always null.
drop policy "profiles are readable by anyone" on public.profiles;
create policy profiles_read_active on public.profiles for select to anon, authenticated
using (archived_at is null);
create policy profiles_read_archived_participants on public.profiles for select to authenticated
using ((select public.current_profile_id()) is not null);
grant select (archived_at) on public.profiles to anon, authenticated;

-- ---------- «the list of players has changed» ----------

-- One row without any data. Any account may read it: the policy is checked after the change, and with a check of
-- the profile the removed player would never hear about the removal.
create table public.profile_list_refresh (
  id smallint primary key default 1 check (id = 1),
  revision uuid not null default gen_random_uuid()
);
insert into public.profile_list_refresh default values;
alter table public.profile_list_refresh enable row level security;
revoke all on public.profile_list_refresh from anon, authenticated;
grant select on public.profile_list_refresh to authenticated;
create policy profile_list_refresh_read_any_account on public.profile_list_refresh for select to authenticated
using (true);
alter publication supabase_realtime add table public.profile_list_refresh;

create function public.refresh_profile_list() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  update public.profile_list_refresh set revision = gen_random_uuid() where id = 1;
  return null;
end;
$$;
create trigger profiles_refresh_list
after insert or delete or update of name, icon, position, archived_at on public.profiles
for each statement execute function public.refresh_profile_list();

-- Contacts and the catalog are put together by the server, so their screens have to read them again.
-- A request to roll is not kept: weeks later it would only confuse the returned player.
create function public.apply_profile_archiving() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  if new.archived_at is not null then
    delete from public.roll_requests where profile_id = new.id;
  end if;
  perform public.signal_phone(array(select recipient from public.phone_refresh));
  update public.character_refresh set revision = gen_random_uuid() where true;
  return null;
end;
$$;
create trigger profiles_apply_archiving after update of archived_at on public.profiles
for each row when ((old.archived_at is null) <> (new.archived_at is null))
execute function public.apply_profile_archiving();

revoke all on function public.refresh_profile_list() from public, anon, authenticated;
revoke all on function public.apply_profile_archiving() from public, anon, authenticated;

-- ---------- files ----------

-- As before, but an account without an active profile is refused at once, whatever the bucket
create or replace function public.can_read_questroom_asset(p_bucket_id text, p_name text)
returns boolean
language plpgsql
stable
security definer
set search_path = pg_catalog, public, storage
as $$
begin
  if auth.role() is distinct from 'authenticated' or public.current_profile_id() is null then
    return false;
  end if;

  if public.is_master() then
    -- Upload is INSERT ... RETURNING, which needs SELECT before the DB row exists. Deleting needs SELECT too,
    -- after the row and the location or scene of the file are gone.
    if public.can_insert_questroom_asset(p_bucket_id, p_name) or public.can_delete_questroom_asset(p_bucket_id, p_name) then
      return true;
    end if;

    if p_bucket_id = 'scene-photos' then
      return exists (
        select 1 from public.scene_photos p where p.storage_path = p_name
      );
    elsif p_bucket_id = 'location-maps' then
      return exists (
        select 1 from public.location_maps m where m.storage_path = p_name
      ) or public.is_history_map(p_name);
    elsif p_bucket_id = 'location-backgrounds' then
      return exists (
        select 1 from public.location_materials m where m.background_path = p_name
      );
    elsif p_bucket_id = 'world-images' then
      return exists (
        select 1 from public.world_articles a where a.image_path = p_name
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
      select 1 from public.location_maps m
      where m.storage_path = p_name and public.can_see_location_map(m.id)
    );
  elsif p_bucket_id = 'location-backgrounds' then
    return exists (
      select 1 from public.location_materials m
      where m.background_path = p_name and public.is_location_open(m.location_id)
    );
  elsif p_bucket_id = 'world-images' then
    return public.current_profile_id() is not null and exists (
      select 1 from public.world_articles a where a.image_path = p_name and a.is_open_to_players
    );
  elsif p_bucket_id = 'portraits' then
    return public.current_profile_id() is not null and (
      exists (select 1 from public.characters c where c.portrait_path = p_name)
      or exists (
        select 1 from public.npcs n
        where n.portrait_path = p_name and (
          n.revealed
          or exists (
            select 1 from public.scene_npcs sn
            where sn.npc_id = n.id and public.can_see_scene_npc(sn.scene_id, sn.npc_id)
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

-- ---------- the catalog of characters ----------

-- As before, but a player does not see the dossier of a removed one
create or replace function public.can_read_dossier(p_dossier_id uuid) returns boolean language sql stable security definer
set search_path = pg_catalog, public as $$
  select public.is_master() or (public.current_profile_id() is not null and exists (
    select from public.character_dossiers d left join public.npcs n on n.id = d.npc_id
    where d.id = p_dossier_id and (d.npc_id is null or n.revealed) and not public.is_archived_profile(d.profile_id)
  ));
$$;

-- As before, but without removed players, also among the relations, and for the master too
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
      where public.can_read_dossier(x.other) and not exists (
        select from public.character_dossiers o where o.id=x.other and public.is_archived_profile(o.profile_id)))
  )), '[]'::jsonb)
  from public.character_dossiers d left join public.npcs n on n.id=d.npc_id
  left join public.characters c on c.profile_id=d.profile_id
  where public.can_read_dossier(d.id) and not public.is_archived_profile(d.profile_id);
$$;

-- As before, but relations with removed players stay: the form does not know about them.
-- The form does get removed readers of a secret (read_character_secrets) and sends them back.
create or replace function public.save_character_dossier(payload jsonb) returns uuid language plpgsql security definer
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
  linked := array(
    select value::uuid from jsonb_array_elements_text(payload->'relations')
    union
    select o.id from public.character_relations r
      join public.character_dossiers o on o.id=case when r.first_id=d.id then r.second_id else r.first_id end
      where d.id in(r.first_id,r.second_id) and public.is_archived_profile(o.profile_id)
    order by 1);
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

-- ---------- the phone ----------

-- As before, but without removed players
create or replace function public.list_phone_contacts(p_self text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_self record;
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  return (
    select coalesce(jsonb_agg(party), '[]'::jsonb) from (
      select public.describe_phone_party(p.id, null, null) as party
      from public.profiles p where p.id <> 'master' and p.archived_at is null and p.id is distinct from v_self.profile_id
      union all
      select public.describe_phone_party(null, null, null) where v_self.profile_id is not null
      union all
      select public.describe_phone_party(null, c.npc_id, c.profile_id)
      from public.phone_contacts c where c.profile_id = v_self.profile_id and (c.in_book or c.label <> '')
    ) parties
  );
end;
$$;

-- As before, but nobody writes to a removed player
create or replace function public.phone_lock_reason(p_player text, p_peer_profile text, p_peer_npc uuid) returns text
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_contact public.phone_contacts;
begin
  if p_peer_profile is not null then
    return case
      when p_peer_profile = p_player then 'self'
      when public.is_archived_profile(p_peer_profile) then 'archived'
    end;
  end if;
  if p_peer_npc is null then return null; end if;
  select * into v_contact from public.phone_contacts c where c.profile_id = p_player and c.npc_id = p_peer_npc;
  if v_contact.in_book or v_contact.label <> '' then return null; end if;
  if exists (
    select from public.phone_messages m where m.recipient_profile_id = p_player and m.sender_npc_id = p_peer_npc
  ) then
    return null;
  end if;
  return case when v_contact.has_written then 'no-messages' else 'not-in-book' end;
end;
$$;

-- As before, but a conversation of the anonym or an NPC with a removed player is closed for the master too
create or replace function public.list_phone_messages(p_self text, p_peer text, p_limit integer default 50) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_self record;
  v_peer record;
  v_limit integer := greatest(coalesce(p_limit, 50), 1);
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  select * into v_peer from public.resolve_phone_party(p_peer);
  if v_self.profile_id is null and v_peer.profile_id is null then
    raise exception 'One side must be a player' using errcode = '22023';
  end if;
  return (
    with latest as (
      select m.*, row_number() over (order by m.created_at desc, m.id desc) as place
      from public.phone_conversation(v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id) m
      order by m.created_at desc, m.id desc
      limit v_limit + 1
    )
    select jsonb_build_object(
      'self', public.describe_phone_party(v_self.profile_id, v_self.npc_id, null),
      'peer', public.describe_phone_party(v_peer.profile_id, v_peer.npc_id, v_self.profile_id),
      'locked', case
        when v_self.profile_id is null then public.phone_lock_reason(null, v_peer.profile_id, null)
        when public.is_master() then 'view'
        else public.phone_lock_reason(v_self.profile_id, v_peer.profile_id, v_peer.npc_id)
      end,
      'has_more', count(*) > v_limit,
      'messages', coalesce(jsonb_agg(jsonb_build_object(
        'id', l.id, 'body', l.body, 'created_at', l.created_at,
        'outgoing', l.sender_profile_id is not distinct from v_self.profile_id
          and l.sender_npc_id is not distinct from v_self.npc_id
      ) order by l.created_at, l.id) filter (where l.place <= v_limit), '[]'::jsonb)
    ) from latest l
  );
end;
$$;

-- As before, but a message of the master to a removed player is refused
create or replace function public.send_phone_message(p_self text, p_recipients jsonb, p_body text) returns jsonb
language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_self record;
  v_peer record;
  v_item jsonb;
  v_id uuid;
  v_saved public.phone_messages;
  v_body text := regexp_replace(coalesce(p_body, ''), '^[[:space:]]+|[[:space:]]+$', '', 'g');
  v_result jsonb := '[]'::jsonb;
begin
  select * into v_self from public.resolve_phone_self(p_self, true);
  if jsonb_typeof(p_recipients) is distinct from 'array' or jsonb_array_length(p_recipients) = 0 then
    raise exception 'No recipients' using errcode = '22023';
  end if;
  if v_self.profile_id is not null and jsonb_array_length(p_recipients) > 1 then
    raise exception 'Only the master writes to several players at once' using errcode = '42501';
  end if;

  for v_item in select value from jsonb_array_elements(p_recipients) loop
    v_id := (v_item ->> 'id')::uuid;
    if v_id is null then raise exception 'Missing message id' using errcode = '22023'; end if;
    select * into v_peer from public.resolve_phone_party(v_item ->> 'to');

    select * into v_saved from public.phone_messages where id = v_id;
    if not found then
      if v_self.profile_id is null then
        if v_peer.profile_id is null then
          raise exception 'The master writes to players only' using errcode = '42501';
        end if;
        if public.phone_lock_reason(null, v_peer.profile_id, null) is not null then
          raise exception 'PHONE_REPLY_CLOSED' using errcode = '42501';
        end if;
        if v_self.npc_id is not null then
          perform public.touch_phone_contact(v_peer.profile_id, v_self.npc_id, null, true);
        end if;
      else
        -- The master may take the NPC out of the book at this very moment
        perform 1 from public.phone_contacts c
        where c.profile_id = v_self.profile_id and c.npc_id = v_peer.npc_id for share;
        if public.phone_lock_reason(v_self.profile_id, v_peer.profile_id, v_peer.npc_id) is not null then
          raise exception 'PHONE_REPLY_CLOSED' using errcode = '42501';
        end if;
      end if;

      insert into public.phone_messages (
        id, sender_profile_id, sender_npc_id, recipient_profile_id, recipient_npc_id, body, created_at
      ) values (
        v_id, v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id, v_body, clock_timestamp()
      )
      on conflict (id) do nothing;
      select * into strict v_saved from public.phone_messages where id = v_id;
    end if;

    if (v_saved.sender_profile_id, v_saved.sender_npc_id, v_saved.recipient_profile_id, v_saved.recipient_npc_id, v_saved.body)
      is distinct from (v_self.profile_id, v_self.npc_id, v_peer.profile_id, v_peer.npc_id, v_body) then
      raise exception 'This message id is taken' using errcode = '23505';
    end if;
    v_result := v_result || jsonb_build_object('id', v_saved.id, 'created_at', v_saved.created_at);
  end loop;
  return v_result;
end;
$$;

-- ---------- the table ----------

-- As before, but removed players are left out
create or replace function public.request_rolls(p_profile_ids text[], p_label text, p_stat text default null)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_master() then
    raise exception 'Only the master can request a roll' using errcode = '42501';
  end if;
  -- A new row and a new id: a die thrown for the old request must not close the new one
  delete from public.roll_requests where profile_id = any (p_profile_ids);
  insert into public.roll_requests (profile_id, label, stat)
    select id, btrim(p_label), p_stat from public.profiles where id = any (p_profile_ids) and id <> 'master' and archived_at is null;
end;
$$;

-- As before, but removed players are left out
create or replace function public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer, p_reason text default '')
returns void
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;

  if p_delta not in (-1, 1) then
    raise exception 'Stat step must be -1 or 1' using errcode = '22023';
  end if;

  perform public.use_stat_reason(p_reason);
  update public.characters
  set sleep = case when p_stat = 'sleep' then least(10, greatest(1, sleep + p_delta)) else sleep end,
      hunger = case when p_stat = 'hunger' then least(10, greatest(1, hunger + p_delta)) else hunger end,
      physical = case when p_stat = 'physical' then least(10, greatest(1, physical + p_delta)) else physical end,
      mental = case when p_stat = 'mental' then least(10, greatest(1, mental + p_delta)) else mental end
  where profile_id in (
    select id from public.profiles where id = any (p_profile_ids) and id <> 'master' and archived_at is null
  );
end;
$$;
