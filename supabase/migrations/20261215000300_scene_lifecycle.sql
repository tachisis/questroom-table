create table public.table_state (
  id integer primary key default 1 check (id = 1),
  active_scene_id uuid references public.scenes(id) on delete set null,
  active_map_id uuid,
  scene_line_text text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.table_state (id)
values (1);

create trigger table_state_set_updated_at
before update on public.table_state
for each row execute function public.set_updated_at();

create table public.scene_history_snapshots (
  scene_id uuid primary key references public.scenes(id) on delete cascade,
  snapshot jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.table_state enable row level security;
alter table public.scene_history_snapshots enable row level security;

grant select on public.table_state to authenticated;
grant select on public.scene_history_snapshots to authenticated;

create policy table_state_read_authenticated
on public.table_state for select to authenticated
using (true);

create policy scene_history_snapshots_master_read
on public.scene_history_snapshots for select to authenticated
using ((select public.is_master()));

-- Scene status changes must go through the transaction functions below.
revoke insert, update on public.scenes from authenticated;
grant insert (location_id, title, selected_map_id, scene_line_text)
  on public.scenes to authenticated;
grant update (location_id, title, selected_map_id, scene_line_text)
  on public.scenes to authenticated;

drop policy scenes_write_master on public.scenes;

create policy scenes_insert_ready
on public.scenes for insert to authenticated
with check ((select public.is_master()) and status = 'ready');

create policy scenes_update_editable
on public.scenes for update to authenticated
using ((select public.is_master()) and status in ('ready', 'active'))
with check ((select public.is_master()) and status in ('ready', 'active'));

-- The master may delete any scene except the active one: deleting it would leave the table half-filled.
create policy scenes_delete_inactive
on public.scenes for delete to authenticated
using ((select public.is_master()) and status <> 'active');

create function public.sync_active_scene_to_table_state()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
begin
  if new.status = 'active' then
    update public.table_state
    set active_map_id = new.selected_map_id,
        scene_line_text = new.scene_line_text
    where active_scene_id = new.id;
  end if;

  return new;
end;
$$;

create trigger scenes_sync_active_table_state
after update of selected_map_id, scene_line_text on public.scenes
for each row execute function public.sync_active_scene_to_table_state();

revoke all on function public.sync_active_scene_to_table_state() from public;

create function public.start_scene(p_scene_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_scene public.scenes%rowtype;
begin
  if not public.is_master() then
    raise exception 'Only the master can start a scene' using errcode = '42501';
  end if;

  perform 1
  from public.table_state
  where id = 1
  for update;

  if exists (select 1 from public.scenes where status = 'active') then
    raise exception 'Another scene is already active' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene not found' using errcode = 'P0002';
  end if;

  if v_scene.status <> 'ready' then
    raise exception 'Only a ready scene can be started' using errcode = '55000';
  end if;

  update public.scenes
  set status = 'active', completed_at = null
  where id = p_scene_id;

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_scene.selected_map_id,
      scene_line_text = v_scene.scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;

create function public.complete_active_scene()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_master_notes text;
  v_snapshot jsonb;
begin
  if not public.is_master() then
    raise exception 'Only the master can complete a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  if v_state.active_scene_id is null then
    raise exception 'There is no active scene on the table' using errcode = '55000';
  end if;

  select * into v_scene
  from public.scenes
  where id = v_state.active_scene_id
    and status = 'active'
  for update;

  if not found then
    raise exception 'Active scene state is inconsistent' using errcode = '55000';
  end if;

  select content into v_master_notes
  from public.scene_master_notes
  where scene_id = v_scene.id;

  v_snapshot := jsonb_build_object(
    'scene_id', v_scene.id,
    'location_id', v_scene.location_id,
    'title', v_scene.title,
    'selected_map_id', coalesce(v_state.active_map_id, v_scene.selected_map_id),
    'scene_line_text', v_state.scene_line_text,
    'master_notes', coalesce(v_master_notes, '')
  );

  insert into public.scene_history_snapshots (scene_id, snapshot)
  values (v_scene.id, v_snapshot)
  on conflict (scene_id) do update
  set snapshot = excluded.snapshot,
      created_at = now();

  update public.scenes
  set status = 'completed',
      completed_at = now(),
      selected_map_id = coalesce(v_state.active_map_id, v_scene.selected_map_id),
      scene_line_text = v_state.scene_line_text
  where id = v_scene.id;

  update public.table_state
  set active_scene_id = null,
      active_map_id = null,
      scene_line_text = ''
  where id = 1;

  return v_scene.id;
end;
$$;

create function public.restore_scene(p_scene_id uuid)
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
  where id = p_scene_id
    and status = 'completed'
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

  v_map_id := nullif(v_snapshot ->> 'selected_map_id', '')::uuid;
  v_scene_line_text := coalesce(v_snapshot ->> 'scene_line_text', '');

  update public.scenes
  set status = 'active',
      completed_at = null,
      selected_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = p_scene_id;

  insert into public.scene_master_notes (scene_id, content)
  values (p_scene_id, coalesce(v_snapshot ->> 'master_notes', ''))
  on conflict (scene_id) do nothing; -- keep notes the master edited after completion

  update public.table_state
  set active_scene_id = p_scene_id,
      active_map_id = v_map_id,
      scene_line_text = v_scene_line_text
  where id = 1;

  return p_scene_id;
end;
$$;

revoke all on function public.start_scene(uuid) from public;
revoke all on function public.complete_active_scene() from public;
revoke all on function public.restore_scene(uuid) from public;
-- Supabase grants execute to anon by default; "from public" does not remove it.
revoke execute on function public.start_scene(uuid) from anon;
revoke execute on function public.complete_active_scene() from anon;
revoke execute on function public.restore_scene(uuid) from anon;
grant execute on function public.start_scene(uuid) to authenticated;
grant execute on function public.complete_active_scene() to authenticated;
grant execute on function public.restore_scene(uuid) to authenticated;

alter publication supabase_realtime add table
  public.table_state,
  public.scene_history_snapshots;
