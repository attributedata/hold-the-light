-- People who ask to be contacted. Write-only from the page: nothing public can read this table.
create table private.contacts (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  company text check (char_length(company) <= 80),
  phone text check (phone ~ '^\+?[0-9]{8,15}$'),
  email text check (email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' and char_length(email) <= 120),
  consent_text text not null,
  consented_at timestamptz not null default now(),
  check (phone is not null or email is not null)
);
alter table private.contacts enable row level security;

create function public.leave_contact(p_name text, p_company text, p_phone text, p_email text, p_consent text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  c text := nullif(btrim(regexp_replace(coalesce(p_company, ''), '[[:cntrl:]<>]', '', 'g')), '');
  t text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
  e text := nullif(lower(btrim(coalesce(p_email, ''))), '');
begin
  if char_length(n) not between 1 and 60 or char_length(c) > 80 then raise exception 'name'; end if;
  if t is null and e is null then raise exception 'contact'; end if;
  if t is not null and t !~ '^\+?[0-9]{8,15}$' then raise exception 'phone'; end if;
  if e is not null and (e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(e) > 120) then raise exception 'email'; end if;
  if char_length(coalesce(p_consent, '')) not between 10 and 300 then raise exception 'consent'; end if;
  if (select count(*) from private.contacts where consented_at > now() - interval '1 minute') >= 20 then raise exception 'busy'; end if;
  insert into private.contacts (name, company, phone, email, consent_text) values (n, c, t, e, p_consent);
  return true;
end $$;
revoke execute on function public.leave_contact(text, text, text, text, text) from public, authenticated;
grant execute on function public.leave_contact(text, text, text, text, text) to anon;
