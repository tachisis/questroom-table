-- Game table: player characters, d20 rolls, phone messages and stat changes from the table.

-- The character card needs a row for every player; texts come from the table mockups.
-- Existing rows are kept, so the master's own edits in Supabase survive a re-run.
insert into public.characters (profile_id, name, occupation)
values
  ('kolya', 'Николай Ярцев', 'Журналист в «Золотом ключике»'),
  ('kostya', 'Константин Ярцев', 'Интерн в хирургическом отделении'),
  ('vadim', 'Вадим Ярцев', 'Актёр'),
  ('den', 'Денис Ярцев', 'Музыкант')
on conflict (profile_id) do nothing;

-- d20 rolls. The value comes from the client: the 3D die decides where it lands.
create table public.rolls (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references public.profiles(id) on delete cascade,
  value smallint not null check (value between 1 and 20),
  created_at timestamptz not null default now()
);

create index rolls_created_idx
  on public.rolls (created_at desc);

alter table public.rolls enable row level security;

grant select on public.rolls to authenticated;
grant insert (profile_id, value) on public.rolls to authenticated;

create policy rolls_read_authenticated
on public.rolls for select to authenticated
using (true);

create policy rolls_insert_own
on public.rolls for insert to authenticated
with check (profile_id = (select public.current_profile_id()));

-- Messages to a character's phone. Only the master sends; a player reads their own.
create table public.phone_messages (
  id uuid primary key default gen_random_uuid(),
  recipient_profile_id text not null references public.profiles(id) on delete cascade
    check (recipient_profile_id <> 'master'),
  body text not null check (length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now()
);

create index phone_messages_recipient_created_idx
  on public.phone_messages (recipient_profile_id, created_at desc);

alter table public.phone_messages enable row level security;

grant select on public.phone_messages to authenticated;
grant insert (recipient_profile_id, body) on public.phone_messages to authenticated;

create policy phone_messages_read_master_or_recipient
on public.phone_messages for select to authenticated
using (
  (select public.is_master())
  or recipient_profile_id = (select public.current_profile_id())
);

create policy phone_messages_insert_master
on public.phone_messages for insert to authenticated
with check ((select public.is_master()));

-- Bulk ±1 for the selected players from the master panel, in one statement so that
-- concurrent clicks do not overwrite each other. Runs with the caller's rights: RLS on
-- characters lets only the master change a row.
create function public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer)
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

  update public.characters
  set sleep = case when p_stat = 'sleep' then least(10, greatest(1, sleep + p_delta)) else sleep end,
      hunger = case when p_stat = 'hunger' then least(10, greatest(1, hunger + p_delta)) else hunger end,
      physical = case when p_stat = 'physical' then least(10, greatest(1, physical + p_delta)) else physical end,
      mental = case when p_stat = 'mental' then least(10, greatest(1, mental + p_delta)) else mental end
  where profile_id = any (p_profile_ids)
    and profile_id <> 'master';
end;
$$;

-- NPC stats change during play. The npcs update policy freezes an NPC that already took part
-- in a completed scene (the editor keeps history intact); the history snapshot holds its own
-- copy, so stats may still change on the table.
create function public.set_npc_stat(p_npc_id uuid, p_stat text, p_value integer)
returns void
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if not public.is_master() then
    raise exception 'Only the master can change NPC stats' using errcode = '42501';
  end if;

  if p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;

  if p_value not between 1 and 10 then
    raise exception 'Stat value must be between 1 and 10' using errcode = '22023';
  end if;

  update public.npcs
  set sleep = case when p_stat = 'sleep' then p_value else sleep end,
      hunger = case when p_stat = 'hunger' then p_value else hunger end,
      physical = case when p_stat = 'physical' then p_value else physical end,
      mental = case when p_stat = 'mental' then p_value else mental end
  where id = p_npc_id;

  if not found then
    raise exception 'NPC not found' using errcode = 'P0002';
  end if;
end;
$$;

revoke all on function public.adjust_player_stat(text[], text, integer) from public;
revoke all on function public.set_npc_stat(uuid, text, integer) from public;
-- Supabase grants execute to anon by default; "from public" does not remove it.
revoke execute on function public.adjust_player_stat(text[], text, integer) from anon;
revoke execute on function public.set_npc_stat(uuid, text, integer) from anon;
grant execute on function public.adjust_player_stat(text[], text, integer) to authenticated;
grant execute on function public.set_npc_stat(uuid, text, integer) to authenticated;

alter publication supabase_realtime add table
  public.rolls,
  public.phone_messages,
  public.character_notes;

-- Character portraits live in the portraits bucket too (uploaded by hand in Supabase, path in
-- characters.portrait_path); every participant may read them. Same function as in
-- 20261215000500_private_storage.sql plus the characters checks.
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
    );
  elsif p_bucket_id = 'portraits' then
    -- Player character portraits are visible to everyone at the table, like the characters rows.
    if exists (select 1 from public.characters c where c.portrait_path = p_name) then
      return true;
    end if;
    return exists (
      select 1
      from public.npcs n
      join public.scene_npcs sn on sn.npc_id = n.id
      join public.scenes s on s.id = sn.scene_id
      where n.portrait_path = p_name
        and s.status = 'active'
    );
  end if;

  return false;
end;
$$;
