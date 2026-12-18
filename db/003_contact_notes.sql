alter table private.contacts
  add column topics text[] not null default '{}' check (cardinality(topics) <= 6),
  add column note text check (char_length(note) <= 500);

-- Replaces leave_contact, which the page no longer uses.
create function public.get_in_touch(p_name text, p_company text, p_phone text, p_email text, p_topics text[], p_note text, p_consent text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare n text := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g'));
  c text := nullif(btrim(regexp_replace(coalesce(p_company, ''), '[[:cntrl:]<>]', '', 'g')), '');
  t text := nullif(regexp_replace(coalesce(p_phone, ''), '[^0-9+]', '', 'g'), '');
  e text := nullif(lower(btrim(coalesce(p_email, ''))), '');
  k text := nullif(btrim(regexp_replace(coalesce(p_note, ''), '[<>]', '', 'g')), '');
  s text[] := coalesce(p_topics, '{}');
begin
  if char_length(n) not between 1 and 60 or char_length(c) > 80 then raise exception 'name'; end if;
  if t is null and e is null then raise exception 'contact'; end if;
  if t is not null and t !~ '^\+?[0-9]{8,15}$' then raise exception 'phone'; end if;
  if e is not null and (e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' or char_length(e) > 120) then raise exception 'email'; end if;
  if char_length(k) > 500 then raise exception 'note'; end if;
  if cardinality(s) > 6 or exists (select 1 from unnest(s) x where x is null or char_length(x) > 60) then raise exception 'topics'; end if;
  if char_length(coalesce(p_consent, '')) not between 10 and 300 then raise exception 'consent'; end if;
  if (select count(*) from private.contacts where consented_at > now() - interval '1 minute') >= 20 then raise exception 'busy'; end if;
  insert into private.contacts (name, company, phone, email, topics, note, consent_text) values (n, c, t, e, s, k, p_consent);
  return true;
end $$;
revoke execute on function public.get_in_touch(text, text, text, text, text[], text, text) from public, authenticated;
grant execute on function public.get_in_touch(text, text, text, text, text[], text, text) to anon;
revoke execute on function public.leave_contact(text, text, text, text, text) from anon;
