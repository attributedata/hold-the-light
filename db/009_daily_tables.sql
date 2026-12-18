-- Emails Jo the tables as CSV at 23:55 Singapore time every day. Sending happens in supabase/functions/daily-tables.
create table private.exports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  tries int not null default 0,
  error text
);
alter table private.exports enable row level security;

-- Hands over the tables once for each export id. The id can't be guessed, so calling the function from outside gets nothing.
create function public.claim_export(p_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare day date; z text := 'Asia/Singapore'; f text := 'YYYY-MM-DD HH24:MI';
begin
  update private.exports set sent_at = now(), tries = tries + 1, error = null
    where id = p_id and sent_at is null and tries < 5 and created_at > now() - interval '6 hours'
    returning (created_at at time zone z)::date into day;
  if not found then return null; end if;
  return jsonb_build_object('day', day,
    'contacts', (select coalesce(jsonb_agg(jsonb_build_array(to_char(consented_at at time zone z, f), name, company, phone, email, array_to_string(topics, '; '), note) order by consented_at desc), '[]') from private.contacts),
    'feedback', (select coalesce(jsonb_agg(jsonb_build_array(to_char(created_at at time zone z, f), rating, comment, build_next, case when quotable then 'Yes' else 'No' end, quote_name) order by created_at desc), '[]') from private.feedback),
    'tally', (select coalesce(jsonb_agg(jsonb_build_array(name, metres, held, case when home then 'Yes' else 'No' end, case when hidden then 'Yes' else 'No' end, left(token_hash, 8), to_char(created_at at time zone z, f), to_char(updated_at at time zone z, f)) order by metres desc, updated_at), '[]') from private.crossings),
    'fresh', jsonb_build_object(
      'contacts', (select count(*) from private.contacts where (consented_at at time zone z)::date = day),
      'feedback', (select count(*) from private.feedback where (created_at at time zone z)::date = day),
      'tally', (select count(*) from private.crossings where (created_at at time zone z)::date = day)));
end $$;
create function public.release_export(p_id uuid, p_error text) returns void
language sql security definer set search_path = '' as $$
  update private.exports set sent_at = null, error = left(p_error, 300) where id = p_id
$$;
revoke execute on function public.claim_export(uuid), public.release_export(uuid, text) from public, anon, authenticated;
grant execute on function public.claim_export(uuid), public.release_export(uuid, text) to service_role;

create function private.ask_export(p_id uuid) returns void
language sql security definer set search_path = '' as $$
  select net.http_post(url := 'https://qjfxvgbdyhhyfgcblmfe.supabase.co/functions/v1/daily-tables',
    body := jsonb_build_object('id', p_id), headers := '{"Content-Type":"application/json"}'::jsonb, timeout_milliseconds := 20000)
$$;
create function private.start_export() returns void
language plpgsql security definer set search_path = '' as $$
declare x uuid;
begin
  insert into private.exports default values returning id into x;
  perform private.ask_export(x);
end $$;

-- 15:55 UTC is 23:55 in Singapore. Anything that fails is tried again over the next two hours.
select cron.schedule('daily-tables', '55 15 * * *', $$select private.start_export()$$);
select cron.schedule('daily-tables-retry', '10,25,40 16,17 * * *', $$select private.ask_export(id) from private.exports where sent_at is null and tries < 5 and created_at > now() - interval '6 hours'$$);
