create table public.profiles (
  id text primary key check (id in ('master', 'den', 'kolya', 'kostya', 'vadim')),
  email text not null unique
);

alter table public.profiles enable row level security;

-- RLS policies only filter rows; the role still needs the table privilege itself.
grant select on public.profiles to anon, authenticated;

create policy "profiles are readable by anyone"
  on public.profiles for select
  to anon, authenticated
  using (true);

insert into public.profiles (id, email) values
  ('master', 'master@questroom.local'),
  ('den',    'den@questroom.local'),
  ('kolya',  'kolya@questroom.local'),
  ('kostya', 'kostya@questroom.local'),
  ('vadim',  'vadim@questroom.local');