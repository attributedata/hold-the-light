-- What players think of the game. Write-only from the page, like the contact details.
create table private.feedback (
  id uuid primary key default gen_random_uuid(),
  rating text check (rating in ('Loved it', 'It was alright', 'Not for me')),
  comment text check (char_length(comment) <= 600),
  quotable boolean not null default false,
  quote_name text check (char_length(quote_name) <= 60),
  created_at timestamptz not null default now(),
  check (rating is not null or comment is not null)
);
alter table private.feedback enable row level security;

create function public.share_thoughts(p_rating text, p_comment text, p_quotable boolean, p_name text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r text := nullif(btrim(coalesce(p_rating, '')), '');
  k text := nullif(btrim(regexp_replace(coalesce(p_comment, ''), '[<>]', '', 'g')), '');
  q boolean := coalesce(p_quotable, false);
  n text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), '');
begin
  if r is null and k is null then raise exception 'empty'; end if;
  if r is not null and r not in ('Loved it', 'It was alright', 'Not for me') then raise exception 'rating'; end if;
  if char_length(k) > 600 then raise exception 'comment'; end if;
  if char_length(n) > 60 then raise exception 'name'; end if;
  if (select count(*) from private.feedback where created_at > now() - interval '1 minute') >= 30 then raise exception 'busy'; end if;
  -- A name is only kept when the player said the comment may be quoted.
  insert into private.feedback (rating, comment, quotable, quote_name) values (r, k, q and k is not null, case when q and k is not null then n end);
  return true;
end $$;
revoke execute on function public.share_thoughts(text, text, boolean, text) from public, authenticated;
grant execute on function public.share_thoughts(text, text, boolean, text) to anon;
