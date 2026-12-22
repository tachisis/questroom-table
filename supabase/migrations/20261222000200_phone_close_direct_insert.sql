-- Apply only after the site with the phone is deployed: the previous master form inserts into phone_messages directly.
-- From now on messages are written by send_phone_message alone.
drop policy phone_messages_insert_master on public.phone_messages;
revoke insert on public.phone_messages from authenticated;
revoke insert (recipient_profile_id, body) on public.phone_messages from authenticated;
