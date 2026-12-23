-- Creates the profile of the master in a new project (README, «Новый проект для другой игры»). Runs once, in SQL Editor.
-- First add the user in Authentication → Users, then write the same email below.
do $$
declare
  v_email constant text := 'master@questroom.local';
  v_user uuid;
begin
  if exists (select 1 from public.profiles where id = 'master') then
    raise exception 'The project already has a master';
  end if;
  select id into v_user from auth.users where email = v_email;
  if v_user is null then
    raise exception 'No user with the email %: add it in Authentication, Users', v_email;
  end if;

  insert into public.profiles (id, name, email, auth_user_id, icon, position)
    values ('master', 'Мастер', v_email, v_user, 'skull', 0);
  insert into public.character_refresh (recipient) values ('master');
  insert into public.phone_refresh (recipient) values ('master');
end;
$$;
