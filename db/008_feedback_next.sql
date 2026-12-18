-- "What should we build next?", kept beside the comment.
alter table private.feedback add column build_next text check (char_length(build_next) <= 600);
alter table private.feedback drop constraint feedback_check;
alter table private.feedback add constraint feedback_check check (rating is not null or comment is not null or build_next is not null);

-- p_next has a default, so pages opened before this change keep working.
drop function public.share_thoughts(text, text, boolean, text);
create function public.share_thoughts(p_rating text, p_comment text, p_quotable boolean, p_name text, p_next text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
declare r text := nullif(btrim(coalesce(p_rating, '')), '');
  k text := nullif(btrim(regexp_replace(coalesce(p_comment, ''), '[<>]', '', 'g')), '');
  x text := nullif(btrim(regexp_replace(coalesce(p_next, ''), '[<>]', '', 'g')), '');
  q boolean := coalesce(p_quotable, false);
  n text := nullif(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>]', '', 'g')), '');
begin
  if r is null and k is null and x is null then raise exception 'empty'; end if;
  if r is not null and r not in ('Loved it', 'It was alright', 'Not for me') then raise exception 'rating'; end if;
  if char_length(k) > 600 or char_length(x) > 600 then raise exception 'comment'; end if;
  if char_length(n) > 60 then raise exception 'name'; end if;
  if (select count(*) from private.feedback where created_at > now() - interval '1 minute') >= 30 then raise exception 'busy'; end if;
  -- A name is only kept when the player said their words may be quoted.
  q := q and (k is not null or x is not null);
  insert into private.feedback (rating, comment, build_next, quotable, quote_name) values (r, k, x, q, case when q then n end);
  return true;
end $$;
revoke execute on function public.share_thoughts(text, text, boolean, text, text) from public, authenticated;
grant execute on function public.share_thoughts(text, text, boolean, text, text) to anon;
