-- Tells the team about every form entry, including those with only a mobile number.
alter table private.contacts
  add column alerted_at timestamptz,
  add column alert_tries int not null default 0,
  add column alert_error text;

-- The first entry was an early test. The second stays in the queue as the first alert.
update private.contacts set alerted_at = now() where consented_at < '2026-12-18 12:00+00';

-- Hands an entry over for the team exactly once. At most 100 alerts a day.
create function public.claim_alert(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.contacts;
begin
  perform pg_advisory_xact_lock(hashtext('alerts'));
  select * into c from private.contacts where id = p_id and alerted_at is null and alert_tries < 5 and consented_at > now() - interval '7 days';
  if not found then return null; end if;
  if (select count(*) from private.contacts where alerted_at > now() - interval '1 day') >= 100 then return null; end if;
  update private.contacts set alerted_at = now(), alert_tries = alert_tries + 1, alert_error = null where id = p_id;
  return jsonb_build_object('name', c.name, 'company', c.company, 'phone', c.phone, 'email', c.email, 'topics', c.topics, 'note', c.note);
end $$;

create function public.release_alert(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update private.contacts set alerted_at = null, alert_error = left(p_error, 300) where id = p_id
$$;
revoke execute on function public.claim_alert(uuid), public.release_alert(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_alert(uuid), public.release_alert(uuid, text) to service_role;

-- Every entry now goes to the sender, not only those with an email address.
create or replace function private.on_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.ask_receipt(new.id);
  return new;
end $$;

select cron.schedule('receipts', '*/15 * * * *', $$select private.ask_receipt(id) from private.contacts
  where ((email is not null and receipt_at is null and receipt_tries < 3) or (alerted_at is null and alert_tries < 5))
  and consented_at between now() - interval '7 days' and now() - interval '2 minutes' limit 20$$);
