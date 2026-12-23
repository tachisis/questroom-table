-- What changed in a player's stats and why (docs/game-table.md, «Показатели»). Goes before the deploy.
create table public.stat_changes (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null references public.profiles(id) on delete cascade,
  stat text not null check (stat in ('sleep', 'hunger', 'physical', 'mental')),
  delta smallint not null check (delta <> 0),
  -- The master's words; empty when there are none
  reason text not null default '' check (char_length(reason) <= 120),
  created_at timestamptz not null default clock_timestamp()
);
create index stat_changes_profile_created_idx on public.stat_changes (profile_id, created_at desc);

alter table public.stat_changes enable row level security;
revoke all on public.stat_changes from public, anon, authenticated;
grant select on public.stat_changes to authenticated;
-- The reason may be personal: other players do not see it
create policy stat_changes_read_own_or_master on public.stat_changes for select to authenticated
using ((select public.is_master()) or profile_id = (select public.current_profile_id()));
alter publication supabase_realtime add table public.stat_changes;

-- Every way to change a stat is logged. The functions below pass the reason in questroom.stat_reason.
create function public.log_stat_change() returns trigger language plpgsql security definer
set search_path = pg_catalog, public as $$
begin
  -- The table only shows fresh changes
  delete from public.stat_changes where profile_id = new.profile_id and created_at < now() - interval '1 day';
  insert into public.stat_changes (profile_id, stat, delta, reason)
  select new.profile_id, change.stat, change.delta, coalesce(current_setting('questroom.stat_reason', true), '')
  from (values
    ('sleep', new.sleep - old.sleep), ('hunger', new.hunger - old.hunger),
    ('physical', new.physical - old.physical), ('mental', new.mental - old.mental)
  ) change(stat, delta)
  where change.delta <> 0;
  return null;
end;
$$;
revoke all on function public.log_stat_change() from public, anon, authenticated;
create trigger characters_log_stats after update of sleep, hunger, physical, mental on public.characters
for each row when ((old.sleep, old.hunger, old.physical, old.mental)
  is distinct from (new.sleep, new.hunger, new.physical, new.mental))
execute function public.log_stat_change();

create function public.use_stat_reason(p_reason text) returns void language sql
set search_path = pg_catalog as $$
  select set_config('questroom.stat_reason',
    left(btrim(regexp_replace(coalesce(p_reason, ''), '[[:space:]]+', ' ', 'g')), 120), true);
$$;

-- Runs with the caller's rights: RLS on characters lets only the master change a row
create function public.set_player_stat(p_profile_id text, p_stat text, p_value integer, p_reason text default '')
returns void language plpgsql
set search_path = pg_catalog, public as $$
begin
  if p_stat is null or p_stat not in ('sleep', 'hunger', 'physical', 'mental') then
    raise exception 'Unknown stat %', p_stat using errcode = '22023';
  end if;
  if p_value is null or p_value not between 1 and 10 then
    raise exception 'Stat value must be between 1 and 10' using errcode = '22023';
  end if;
  perform public.use_stat_reason(p_reason);
  update public.characters
  set sleep = case when p_stat = 'sleep' then p_value else sleep end,
      hunger = case when p_stat = 'hunger' then p_value else hunger end,
      physical = case when p_stat = 'physical' then p_value else physical end,
      mental = case when p_stat = 'mental' then p_value else mental end
  where profile_id = p_profile_id;
  if not found then
    raise exception 'The character is missing or not yours to change' using errcode = '42501';
  end if;
end;
$$;

-- As before plus the reason. Dropped first: with a default, two versions would make the old call ambiguous.
drop function public.adjust_player_stat(text[], text, integer);
create function public.adjust_player_stat(p_profile_ids text[], p_stat text, p_delta integer, p_reason text default '')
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
  where profile_id = any (p_profile_ids)
    and profile_id <> 'master';
end;
$$;

revoke all on function public.use_stat_reason(text), public.set_player_stat(text, text, integer, text),
  public.adjust_player_stat(text[], text, integer, text) from public, anon, authenticated;
grant execute on function public.use_stat_reason(text), public.set_player_stat(text, text, integer, text),
  public.adjust_player_stat(text[], text, integer, text) to authenticated;
