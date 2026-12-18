-- One confirmation email per form entry. Sending happens in supabase/functions/contact-receipt.
create extension if not exists pg_net;

alter table private.contacts
  add column receipt_at timestamptz,
  add column receipt_tries int not null default 0,
  add column receipt_error text;

-- Hands an entry over for sending exactly once. At most one email per address a day and 80 a day in all,
-- so the form can't be used to flood anyone.
create function public.claim_receipt(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c private.contacts;
begin
  perform pg_advisory_xact_lock(hashtext('receipts'));
  select * into c from private.contacts where id = p_id and email is not null and receipt_at is null and receipt_tries < 3 and consented_at > now() - interval '7 days';
  if not found then return null; end if;
  if exists (select 1 from private.contacts where email = c.email and receipt_at > now() - interval '1 day')
     or (select count(*) from private.contacts where receipt_at > now() - interval '1 day') >= 80 then return null; end if;
  update private.contacts set receipt_at = now(), receipt_tries = receipt_tries + 1, receipt_error = null where id = p_id;
  return jsonb_build_object('name', c.name, 'company', c.company, 'phone', c.phone, 'email', c.email, 'topics', c.topics, 'note', c.note);
end $$;

-- Puts an entry back in the queue when sending failed.
create function public.release_receipt(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update private.contacts set receipt_at = null, receipt_error = left(p_error, 300) where id = p_id
$$;
revoke execute on function public.claim_receipt(uuid), public.release_receipt(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_receipt(uuid), public.release_receipt(uuid, text) to service_role;

create function private.ask_receipt(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://qjfxvgbdyhhyfgcblmfe.supabase.co/functions/v1/contact-receipt',
    body := jsonb_build_object('id', p_id), headers := '{"Content-Type":"application/json"}'::jsonb)
$$;
create function private.on_contact() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email is not null then perform private.ask_receipt(new.id); end if;
  return new;
end $$;
create trigger contact_receipt after insert on private.contacts for each row execute function private.on_contact();

-- Tries again every 15 minutes for anything not sent yet.
select cron.schedule('receipts', '*/15 * * * *', $$select private.ask_receipt(id) from private.contacts where email is not null and receipt_at is null and receipt_tries < 3 and consented_at between now() - interval '7 days' and now() - interval '2 minutes' limit 20$$);
