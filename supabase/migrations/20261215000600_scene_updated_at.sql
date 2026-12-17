-- The editor sorts scenes by recent activity, so scenes need a last-edited timestamp.
alter table public.scenes
  add column updated_at timestamptz not null default now();

update public.scenes
set updated_at = coalesce(completed_at, created_at);

create trigger scenes_set_updated_at
before update on public.scenes
for each row execute function public.set_updated_at();

create index scenes_updated_at_idx
  on public.scenes (updated_at desc);
