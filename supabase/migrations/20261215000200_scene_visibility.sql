-- Keep player-visible scene data separate from notes that only the master may read.
create table public.locations (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  created_at timestamptz not null default now()
);

create table public.scenes (
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.locations(id) on delete restrict,
  selected_map_id uuid,
  title text not null,
  status text not null default 'ready' check (status in ('ready', 'active', 'completed')),
  scene_line_text text not null default '',
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  check ((status = 'completed') = (completed_at is not null))
);

create unique index scenes_single_active
  on public.scenes (status)
  where status = 'active';

create table public.scene_master_notes (
  scene_id uuid primary key references public.scenes(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create trigger scene_master_notes_set_updated_at
before update on public.scene_master_notes
for each row execute function public.set_updated_at();

alter table public.locations enable row level security;
alter table public.scenes enable row level security;
alter table public.scene_master_notes enable row level security;

grant select, insert, update, delete on public.locations to authenticated;
grant select, insert, update, delete on public.scenes to authenticated;
grant select, insert, update, delete on public.scene_master_notes to authenticated;

create policy locations_read_authenticated
on public.locations for select to authenticated
using (true);

create policy locations_write_master
on public.locations for all to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

create policy scenes_read_authenticated
on public.scenes for select to authenticated
using (true);

create policy scenes_write_master
on public.scenes for all to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

create policy scene_master_notes_master_only
on public.scene_master_notes for all to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

alter publication supabase_realtime add table
  public.locations,
  public.scenes,
  public.scene_master_notes;
