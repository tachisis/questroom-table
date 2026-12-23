-- Creates the profile of the master in a new project (README, «Новый проект для другой игры»). Runs once, in SQL Editor.
-- First add the user in Authentication → Users, with any email: it must be the only user of the project.
do $$
declare
  v_users integer;
  v_user uuid;
  v_email text;
begin
  if exists (select 1 from public.profiles) then
    raise exception 'The project already has a master';
  end if;
  select count(*) into v_users from auth.users;
  if v_users <> 1 then
    raise exception 'Authentication, Users must hold exactly one user, the master, but holds %', v_users;
  end if;
  select id, email into v_user, v_email from auth.users;

  insert into public.profiles (id, name, email, auth_user_id, icon, position)
    values ('master', 'Мастер', v_email, v_user, 'skull', 0);
  insert into public.character_refresh (recipient) values ('master');
  insert into public.phone_refresh (recipient) values ('master');
end;
$$;
