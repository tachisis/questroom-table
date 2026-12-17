-- Link the existing fixed profiles to Supabase Auth without changing their text IDs.
alter table public.profiles
  add column auth_user_id uuid references auth.users(id) on delete restrict;

update public.profiles p
set auth_user_id = u.id
from auth.users u
where lower(u.email) = lower(p.email);

do $$
begin
  if exists (select 1 from public.profiles where auth_user_id is null) then
    raise exception 'Every Questroom profile must match an existing auth.users email before applying this migration';
  end if;
end;
$$;

alter table public.profiles
  alter column auth_user_id set not null;

create unique index profiles_auth_user_id_key
  on public.profiles (auth_user_id);

-- Keep the login directory readable while withholding the Auth UUID mapping.
revoke select on public.profiles from anon, authenticated;
grant select (id, email) on public.profiles to anon, authenticated;

create function public.is_master()
returns boolean
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select exists (
    select 1
    from public.profiles
    where auth_user_id = (select auth.uid())
      and id = 'master'
  );
$$;

revoke all on function public.is_master() from public;
grant execute on function public.is_master() to authenticated;

create function public.current_profile_id()
returns text
language sql
stable
security definer
set search_path = pg_catalog, public
as $$
  select id
  from public.profiles
  where auth_user_id = (select auth.uid())
  limit 1;
$$;

revoke all on function public.current_profile_id() from public;
grant execute on function public.current_profile_id() to authenticated;

create function public.set_updated_at()
returns trigger
language plpgsql
set search_path = pg_catalog
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table public.characters (
  id uuid primary key default gen_random_uuid(),
  profile_id text not null unique references public.profiles(id) on delete cascade,
  name text not null,
  occupation text not null default '',
  portrait_path text,
  sleep smallint not null default 10 check (sleep between 1 and 10),
  hunger smallint not null default 10 check (hunger between 1 and 10),
  physical smallint not null default 10 check (physical between 1 and 10),
  mental smallint not null default 10 check (mental between 1 and 10),
  updated_at timestamptz not null default now()
);

create trigger characters_set_updated_at
before update on public.characters
for each row execute function public.set_updated_at();

create table public.character_notes (
  profile_id text primary key references public.profiles(id) on delete cascade,
  content text not null default '',
  updated_at timestamptz not null default now()
);

create trigger character_notes_set_updated_at
before update on public.character_notes
for each row execute function public.set_updated_at();

alter table public.characters enable row level security;
alter table public.character_notes enable row level security;

grant select, insert, update, delete on public.characters to authenticated;
grant select, insert, update, delete on public.character_notes to authenticated;

create policy characters_read_authenticated
on public.characters for select to authenticated
using (true);

create policy characters_write_master
on public.characters for all to authenticated
using ((select public.is_master()))
with check ((select public.is_master()));

create policy character_notes_read_owner_or_master
on public.character_notes for select to authenticated
using (
  (select public.is_master())
  or profile_id = (select public.current_profile_id())
);

create policy character_notes_insert_owner
on public.character_notes for insert to authenticated
with check (
  profile_id = (select public.current_profile_id())
  and profile_id <> 'master'
);

create policy character_notes_update_owner
on public.character_notes for update to authenticated
using (
  profile_id = (select public.current_profile_id())
  and profile_id <> 'master'
)
with check (
  profile_id = (select public.current_profile_id())
  and profile_id <> 'master'
);

create policy character_notes_delete_owner
on public.character_notes for delete to authenticated
using (
  profile_id = (select public.current_profile_id())
  and profile_id <> 'master'
);

-- Stat changes must reach every connected client.
alter publication supabase_realtime add table public.characters;
