-- Rolls: a label and the value of the stat behind it, roll requests from the master and the master's hidden rolls.
-- Behaviour: docs/rolls.md. Nothing is removed, so the site version before this one keeps working.

alter table public.rolls
  add column label text check (char_length(label) between 1 and 40 and label = btrim(label)),
  add column stat_value smallint check (stat_value between 1 and 10);

-- One open request per player: a new one replaces the old one
create table public.roll_requests (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null unique references public.profiles(id) on delete cascade check (profile_id <> 'master'),
  label text not null check (char_length(label) between 1 and 40 and label = btrim(label)),
  stat text check (stat in ('sleep', 'hunger', 'physical', 'mental')),
  created_at timestamptz not null default now()
);

alter table public.roll_requests enable row level security;
grant select, delete on public.roll_requests to authenticated;

create policy roll_requests_read_master_or_own on public.roll_requests for select to authenticated
  using ((select public.is_master()) or profile_id = (select public.current_profile_id()));
create policy roll_requests_delete_master on public.roll_requests for delete to authenticated
  using ((select public.is_master()));

-- A separate table, not a flag on rolls: a hidden roll must not push a public one out of the last 30, and Realtime
-- sends DELETE events of a published table to everyone. For the same reason this table is not published.
create table public.hidden_rolls (
  id uuid primary key default gen_random_uuid(),
  value smallint not null check (value between 1 and 20),
  label text check (char_length(label) between 1 and 40 and label = btrim(label)),
  created_at timestamptz not null default now()
);

create index hidden_rolls_created_idx on public.hidden_rolls (created_at desc);

alter table public.hidden_rolls enable row level security;
grant select on public.hidden_rolls to authenticated;
grant insert (value, label) on public.hidden_rolls to authenticated;

create policy hidden_rolls_read_master on public.hidden_rolls for select to authenticated
  using ((select public.is_master()));
create policy hidden_rolls_insert_master on public.hidden_rolls for insert to authenticated
  with check ((select public.is_master()));

-- The same limit as for public rolls (20261220000200_rolls_keep_latest.sql)
create function public.delete_old_hidden_rolls()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  delete from public.hidden_rolls
  where id in (select id from public.hidden_rolls order by created_at desc, id desc offset 30);
  return null;
end;
$$;

create trigger hidden_rolls_keep_latest
after insert on public.hidden_rolls
for each statement
execute function public.delete_old_hidden_rolls();

-- Writes the caller's own roll. An open request gives the label and disappears; if the master has cancelled it while
-- the die was falling, the roll keeps the label it was thrown with.
create function public.record_roll(p_value integer, p_label text default null, p_stat text default null, p_request_id uuid default null)
returns public.rolls
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_profile text := public.current_profile_id();
  v_label text := nullif(btrim(p_label), '');
  v_stat text := p_stat;
  v_stat_value smallint;
  v_request public.roll_requests;
  v_roll public.rolls;
begin
  if v_profile is null then
    raise exception 'Only a participant can roll' using errcode = '42501';
  end if;

  if p_request_id is not null then
    delete from public.roll_requests where id = p_request_id and profile_id = v_profile returning * into v_request;
    if v_request.id is not null then
      v_label := v_request.label;
      v_stat := v_request.stat;
    end if;
  end if;

  if v_stat is not null then
    if v_stat not in ('sleep', 'hunger', 'physical', 'mental') then
      raise exception 'Unknown stat' using errcode = '22023';
    end if;
    -- The master has no character: the value stays empty
    select case v_stat when 'sleep' then sleep when 'hunger' then hunger when 'physical' then physical else mental end
      into v_stat_value
      from public.characters where profile_id = v_profile;
  end if;

  insert into public.rolls (profile_id, value, label, stat_value)
    values (v_profile, p_value, v_label, v_stat_value) returning * into v_roll;
  return v_roll;
end;
$$;

create function public.request_rolls(p_profile_ids text[], p_label text, p_stat text default null)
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
    select id, btrim(p_label), p_stat from public.profiles where id = any (p_profile_ids) and id <> 'master';
end;
$$;

-- Moves a hidden roll to the shared log as the latest one. The id stays, so the master's own page knows it already.
create function public.reveal_hidden_roll(p_id uuid)
returns public.rolls
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_hidden public.hidden_rolls;
  v_roll public.rolls;
begin
  if not public.is_master() then
    raise exception 'Only the master can reveal a roll' using errcode = '42501';
  end if;
  delete from public.hidden_rolls where id = p_id returning * into v_hidden;
  if v_hidden.id is null then
    raise exception 'Hidden roll not found' using errcode = 'P0002';
  end if;
  insert into public.rolls (id, profile_id, value, label)
    values (v_hidden.id, 'master', v_hidden.value, v_hidden.label) returning * into v_roll;
  return v_roll;
end;
$$;

revoke all on function public.delete_old_hidden_rolls() from public, anon, authenticated;
revoke all on function public.record_roll(integer, text, text, uuid) from public, anon;
revoke all on function public.request_rolls(text[], text, text) from public, anon;
revoke all on function public.reveal_hidden_roll(uuid) from public, anon;
grant execute on function public.record_roll(integer, text, text, uuid) to authenticated;
grant execute on function public.request_rolls(text[], text, text) to authenticated;
grant execute on function public.reveal_hidden_roll(uuid) to authenticated;

alter publication supabase_realtime add table public.roll_requests;
