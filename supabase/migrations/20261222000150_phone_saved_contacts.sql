-- Contacts a player saves, and the anonym in every phone book (docs/phone.md).
-- Goes before the deploy together with 20261222000100_phone.sql.

-- The name a player gave to an unknown number; empty: not saved. It hides behind the NPC's own name while in_book
-- is true and comes back when the master takes the NPC out of the book.
alter table public.phone_contacts
  add column label text not null default '' check (label = btrim(label) and char_length(label) <= 60);

-- As before, but an NPC outside the book keeps the player's own name for it, and the master looking into a player's
-- phone gets what the player sees plus real_name. p_book is set for the master only there.
create or replace function public.describe_phone_party(p_profile_id text, p_npc_id uuid, p_book text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_contact public.phone_contacts;
  v_master boolean := public.is_master();
  v_result jsonb;
begin
  if p_profile_id is not null then
    select jsonb_build_object(
      'key', 'player:' || p_profile_id, 'kind', 'player',
      'name', coalesce(nullif(btrim(c.name), ''), nullif(btrim(d.alias), ''), ''),
      'occupation', coalesce(c.occupation, ''), 'portrait_path', c.portrait_path)
    into v_result
    from (select 1) one
    left join public.characters c on c.profile_id = p_profile_id
    left join public.character_dossiers d on d.profile_id = p_profile_id;
    return v_result;
  end if;
  if p_npc_id is null then
    return jsonb_build_object('key', 'anon', 'kind', 'anon', 'name', '', 'occupation', '', 'portrait_path', null);
  end if;

  select * into v_contact from public.phone_contacts c where c.profile_id = p_book and c.npc_id = p_npc_id;
  if not v_master and not coalesce(v_contact.in_book, false) then
    return jsonb_build_object('key', 'contact:' || v_contact.id, 'kind', 'unknown',
      'name', v_contact.label, 'occupation', '', 'portrait_path', null, 'number', v_contact.number);
  end if;
  select jsonb_build_object(
    'key', case when v_master then 'npc:' || n.id else 'contact:' || v_contact.id end, 'kind', 'npc',
    'name', coalesce(nullif(btrim(n.name), ''), nullif(btrim(d.alias), ''), ''),
    'occupation', n.occupation, 'portrait_path', n.portrait_path)
  into v_result
  from public.npcs n left join public.character_dossiers d on d.npc_id = n.id
  where n.id = p_npc_id;
  if v_master and p_book is not null and not coalesce(v_contact.in_book, false) then
    return jsonb_build_object('key', v_result -> 'key', 'kind', 'unknown', 'name', coalesce(v_contact.label, ''),
      'occupation', '', 'portrait_path', null, 'number', v_contact.number, 'real_name', v_result -> 'name');
  end if;
  return v_result;
end;
$$;

-- As before, but everyone in the phone book can be written to: the anonym always, a saved number too
create or replace function public.phone_lock_reason(p_player text, p_peer_profile text, p_peer_npc uuid) returns text
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_contact public.phone_contacts;
begin
  if p_peer_profile is not null then
    return case when p_peer_profile = p_player then 'self' end;
  end if;
  if p_peer_npc is null then return null; end if;
  select * into v_contact from public.phone_contacts c where c.profile_id = p_player and c.npc_id = p_peer_npc;
  if v_contact.in_book or v_contact.label <> '' then return null; end if;
  if exists (
    select from public.phone_messages m where m.recipient_profile_id = p_player and m.sender_npc_id = p_peer_npc
  ) then
    return null;
  end if;
  return case when v_contact.has_written then 'no-messages' else 'not-in-book' end;
end;
$$;

-- The phone book of a player: the other players, the anonym, the master's NPCs and the numbers the player saved.
-- For the anonym and the NPCs: the four players.
create or replace function public.list_phone_contacts(p_self text) returns jsonb
language plpgsql stable security definer
set search_path = pg_catalog, public as $$
declare
  v_self record;
begin
  select * into v_self from public.resolve_phone_self(p_self, false);
  return (
    select coalesce(jsonb_agg(party), '[]'::jsonb) from (
      select public.describe_phone_party(p.id, null, null) as party
      from public.profiles p where p.id <> 'master' and p.id is distinct from v_self.profile_id
      union all
      select public.describe_phone_party(null, null, null) where v_self.profile_id is not null
      union all
      select public.describe_phone_party(null, c.npc_id, c.profile_id)
      from public.phone_contacts c where c.profile_id = v_self.profile_id and (c.in_book or c.label <> '')
    ) parties
  );
end;
$$;

-- A player names an unknown number in the own phone; an empty label takes it out of the contacts.
-- Only somebody the player can write to now: an old contact id must not bring back a closed conversation.
create function public.save_phone_contact(p_contact text, p_label text) returns void
language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_player text := public.current_profile_id();
  v_label text := btrim(regexp_replace(coalesce(p_label, ''), '[[:space:]]+', ' ', 'g'));
  v_contact public.phone_contacts;
begin
  if v_player is null or v_player = 'master' then
    raise exception 'Only a player saves contacts' using errcode = '42501';
  end if;
  if p_contact like 'contact:%' then
    select * into v_contact from public.phone_contacts c
    where c.id = substr(p_contact, 9)::uuid and c.profile_id = v_player for update;
  end if;
  if v_contact.id is null then raise exception 'PHONE_PARTY_NOT_FOUND' using errcode = '22023'; end if;
  if v_label <> '' and (v_contact.in_book or public.phone_lock_reason(v_player, null, v_contact.npc_id) is not null) then
    raise exception 'This number cannot be saved' using errcode = '42501';
  end if;
  update public.phone_contacts set label = v_label where id = v_contact.id and label <> v_label;
end;
$$;

revoke all on function public.save_phone_contact(text, text) from public, anon, authenticated;
grant execute on function public.save_phone_contact(text, text) to authenticated;
