-- The table shows only the latest 30 rolls (ROLL_LOG_LIMIT in src/lib/repositories/game-table.ts),
-- so every insert deletes the older ones. Players have no delete right on rolls: the function runs
-- as its owner.
create function public.delete_old_rolls()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  delete from public.rolls
  where id in (
    select id
    from public.rolls
    order by created_at desc, id desc
    offset 30
  );
  return null;
end;
$$;

revoke all on function public.delete_old_rolls() from public;
revoke execute on function public.delete_old_rolls() from anon, authenticated;

create trigger rolls_keep_latest
after insert on public.rolls
for each statement
execute function public.delete_old_rolls();

delete from public.rolls
where id in (
  select id
  from public.rolls
  order by created_at desc, id desc
  offset 30
);
