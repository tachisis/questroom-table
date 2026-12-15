create table public.location_maps (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete cascade,
  label text not null,
  storage_path text not null,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  unique (id, location_id)
);

alter table public.scenes
  add constraint scenes_selected_map_location_fk
  foreign key (selected_map_id, location_id)
  references public.location_maps (id, location_id)
  on delete restrict;

alter table public.table_state
  add constraint table_state_active_map_fk
  foreign key (active_map_id)
  references public.location_maps (id)
  on delete restrict;

create table public.npcs (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  occupation text not null default '',
  portrait_path text,
  sleep smallint not null default 10 check (sleep between 1 and 10),
  hunger smallint not null default 10 check (hunger between 1 and 10),
  physical smallint not null default 10 check (physical between 1 and 10),
  mental smallint not null default 10 check (mental between 1 and 10),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger npcs_set_updated_at
before update on public.npcs
for each row execute function public.set_updated_at();

create table public.npc_notes (
  npc_id uuid primary key references public.npcs(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create trigger npc_notes_set_updated_at
before update on public.npc_notes
for each row execute function public.set_updated_at();

create table public.scene_photos (
  id uuid primary key default gen_random_uuid(),
  scene_id uuid not null references public.scenes(id) on delete cascade,
  storage_path text not null,
  caption text not null default '',
  hidden boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table public.scene_npcs (
  scene_id uuid not null references public.scenes(id) on delete cascade,
  npc_id uuid not null references public.npcs(id) on delete restrict,
  primary key (scene_id, npc_id)
);

create index location_maps_location_order_idx
  on public.location_maps (location_id, sort_order);
create index scenes_status_created_idx
  on public.scenes (status, created_at desc);
create index scene_photos_scene_order_idx
  on public.scene_photos (scene_id, sort_order);
create index scene_npcs_npc_idx
  on public.scene_npcs (npc_id);

alter table public.location_maps enable row level security;
alter table public.npcs enable row level security;
alter table public.npc_notes enable row level security;
alter table public.scene_photos enable row level security;
alter table public.scene_npcs enable row level security;

grant select, insert, update, delete on public.location_maps to authenticated;
grant select, insert, update, delete on public.npcs to authenticated;
grant select, insert, update, delete on public.npc_notes to authenticated;
grant select, insert, update, delete on public.scene_photos to authenticated;
grant select, insert, update, delete on public.scene_npcs to authenticated;

drop policy locations_write_master on public.locations;
create policy locations_insert_master
on public.locations for insert to authenticated
with check ((select public.is_master()));
create policy locations_update_without_history
on public.locations for update to authenticated
using (
  (select public.is_master())
  and not exists (
    select 1 from public.scenes s
    where s.location_id = locations.id and s.status = 'completed'
  )
)
with check ((select public.is_master()));
create policy locations_delete_master
on public.locations for delete to authenticated
using ((select public.is_master()));

create policy location_maps_read_authenticated
on public.location_maps for select to authenticated
using (
  (select public.is_master())
  or exists (
    select 1 from public.scenes s
    where s.status = 'active'
      and s.selected_map_id = location_maps.id
  )
);
create policy location_maps_insert_master
on public.location_maps for insert to authenticated
with check ((select public.is_master()));
create policy location_maps_update_without_history
on public.location_maps for update to authenticated
using (
  (select public.is_master())
  and not exists (
    select 1 from public.scenes s
    where s.selected_map_id = location_maps.id and s.status = 'completed'
  )
  and not exists (
    select 1 from public.scenes s
    where s.location_id = location_maps.location_id and s.status = 'active'
  )
)
with check (
  (select public.is_master())
  and not exists (
    select 1 from public.scenes s
    where s.location_id = location_maps.location_id and s.status = 'active'
  )
);
create policy location_maps_delete_master
on public.location_maps for delete to authenticated
using ((select public.is_master()));

create policy npcs_read_master_or_active_scene
on public.npcs for select to authenticated
using (
  (select public.is_master())
  or exists (
    select 1 from public.scene_npcs sn
    join public.scenes s on s.id = sn.scene_id
    where sn.npc_id = npcs.id and s.status = 'active'
  )
);
create policy npcs_insert_master
on public.npcs for insert to authenticated
with check ((select public.is_master()));
create policy npcs_update_without_history
on public.npcs for update to authenticated
using (
  (select public.is_master())
  and not exists (
    select 1 from public.scene_npcs sn
    join public.scenes s on s.id = sn.scene_id
    where sn.npc_id = npcs.id and s.status = 'completed'
  )
)
with check ((select public.is_master()));
create policy npcs_delete_master
on public.npcs for delete to authenticated
using ((select public.is_master()));

create policy npc_notes_master_only
on public.npc_notes for all to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

create policy scene_photos_read_master_or_visible_active
on public.scene_photos for select to authenticated
using (
  (select public.is_master())
  or (
    not hidden
    and exists (
      select 1 from public.scenes s
      where s.id = scene_id and s.status = 'active'
    )
  )
);
create policy scene_photos_insert_master
on public.scene_photos for insert to authenticated
with check (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);
create policy scene_photos_update_master
on public.scene_photos for update to authenticated
using (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
)
with check (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);
create policy scene_photos_delete_master
on public.scene_photos for delete to authenticated
using (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status = 'ready'
  )
);

create policy scene_npcs_read_master_or_active_scene
on public.scene_npcs for select to authenticated
using (
  (select public.is_master())
  or exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status = 'active'
  )
);
create policy scene_npcs_insert_master
on public.scene_npcs for insert to authenticated
with check (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);
create policy scene_npcs_update_master
on public.scene_npcs for update to authenticated
using (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
)
with check (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);
create policy scene_npcs_delete_master
on public.scene_npcs for delete to authenticated
using (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);

drop policy scenes_read_authenticated on public.scenes;
create policy scenes_read_master_or_active
on public.scenes for select to authenticated
using ((select public.is_master()) or status = 'active');

create function public.prevent_delete_active_map()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if exists (
    select 1 from public.scenes s
    where s.location_id = old.location_id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Map belongs to the active scene location'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger location_maps_prevent_active_delete
before delete on public.location_maps
for each row execute function public.prevent_delete_active_map();

create function public.prevent_delete_active_photo()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if exists (
    select 1 from public.scenes s
    where s.id = old.scene_id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: Photo belongs to an active scene'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger scene_photos_prevent_active_delete
before delete on public.scene_photos
for each row execute function public.prevent_delete_active_photo();

create function public.prevent_delete_active_npc()
returns trigger
language plpgsql
set search_path = pg_catalog, public
as $$
begin
  if exists (
    select 1 from public.scene_npcs sn
    join public.scenes s on s.id = sn.scene_id
    where sn.npc_id = old.id and s.status = 'active'
  ) then
    raise exception 'ACTIVE_SCENE_DEPENDENCY: NPC belongs to an active scene'
      using errcode = 'P0001';
  end if;
  return old;
end;
$$;

create trigger npcs_prevent_active_delete
before delete on public.npcs
for each row execute function public.prevent_delete_active_npc();

drop policy scene_master_notes_master_only on public.scene_master_notes;
create policy scene_master_notes_read_master
on public.scene_master_notes for select to authenticated
using ((select public.is_master()));
create policy scene_master_notes_write_before_completion
on public.scene_master_notes for all to authenticated
using (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
)
with check (
  (select public.is_master())
  and exists (
    select 1 from public.scenes s
    where s.id = scene_id and s.status in ('ready', 'active')
  )
);

create or replace function public.complete_active_scene()
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
  v_master_notes text;
  v_location jsonb;
  v_map jsonb;
  v_photos jsonb;
  v_npcs jsonb;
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
  where id = v_state.active_scene_id and status = 'active'
  for update;

  if not found then
    raise exception 'Active scene state is inconsistent' using errcode = '55000';
  end if;

  select to_jsonb(l) into v_location
  from public.locations l where l.id = v_scene.location_id;

  select to_jsonb(m) into v_map
  from public.location_maps m
  where m.id = coalesce(v_state.active_map_id, v_scene.selected_map_id);

  select coalesce(jsonb_agg(to_jsonb(p) order by p.sort_order, p.id), '[]'::jsonb)
  into v_photos
  from public.scene_photos p
  where p.scene_id = v_scene.id;

  select coalesce(
    jsonb_agg(
      jsonb_build_object('npc_id', n.id, 'npc', to_jsonb(n))
      order by n.name, n.id
    ),
    '[]'::jsonb
  )
  into v_npcs
  from public.scene_npcs sn
  join public.npcs n on n.id = sn.npc_id
  where sn.scene_id = v_scene.id;

  select content into v_master_notes
  from public.scene_master_notes
  where scene_id = v_scene.id;

  v_snapshot := jsonb_build_object(
    'scene', to_jsonb(v_scene) || jsonb_build_object(
      'status', 'completed',
      'completed_at', now(),
      'selected_map_id', coalesce(v_state.active_map_id, v_scene.selected_map_id),
      'scene_line_text', v_state.scene_line_text
    ),
    'location', v_location,
    'selected_map', v_map,
    'scene_line_text', v_state.scene_line_text,
    'photos', v_photos,
    'npcs', v_npcs,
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
    values (p_scene_id, (v_npc ->> 'npc_id')::uuid);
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

create function public.delete_scene(p_scene_id uuid)
returns uuid
language plpgsql
security definer
set search_path = pg_catalog, public
as $$
declare
  v_state public.table_state%rowtype;
  v_scene public.scenes%rowtype;
begin
  if not public.is_master() then
    raise exception 'Only the master can delete a scene' using errcode = '42501';
  end if;

  select * into v_state
  from public.table_state
  where id = 1
  for update;

  select * into v_scene
  from public.scenes
  where id = p_scene_id
  for update;

  if not found then
    raise exception 'Scene not found' using errcode = 'P0002';
  end if;

  if v_scene.status = 'active' or v_state.active_scene_id = p_scene_id then
    raise exception 'An active scene cannot be deleted' using errcode = '55000';
  end if;

  delete from public.scenes where id = p_scene_id;
  return p_scene_id;
end;
$$;

revoke all on function public.delete_scene(uuid) from public;
-- Supabase grants execute to anon by default; "from public" does not remove it.
revoke execute on function public.delete_scene(uuid) from anon;
grant execute on function public.delete_scene(uuid) to authenticated;

alter publication supabase_realtime add table
  public.location_maps,
  public.npcs,
  public.npc_notes,
  public.scene_photos,
  public.scene_npcs;
