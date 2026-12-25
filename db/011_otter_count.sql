-- The otter count is part of the score (Jo, 25 Dec 2026).
-- The page reports which groups of otters it sent past (a bit for each of the five swims, the third always on)
-- and how many groups the player counted. A right count adds 100 metres.
-- The page decides which groups swim, so like the home message this is checked for shape, not proof.
alter table private.crossings add column if not exists otters boolean;

create function public.log_crossing(p_token uuid, p_name text, p_errs int[], p_home_at int, p_swims int, p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text; m int; inlight int; moves int; groups int; ok boolean := false;
begin
  if p_token is null or now() >= (select closes_at from private.settings) then raise exception 'closed'; end if;
  n := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>@/\\{}|]', '', 'g'), '\s+', ' ', 'g'));
  if char_length(n) not between 1 and 22 or n ~* '(https?|www\.|\.com|\.sg)' or n ~ '[0-9]([ -]?[0-9]){6,}' then raise exception 'name'; end if;
  if exists (select 1 from private.blocked_words w where regexp_replace(lower(n), '[^[:alnum:]]', '', 'g') like '%' || w.word || '%') then raise exception 'name'; end if;
  if cardinality(p_errs) is distinct from 172 or array_position(p_errs, null) is not null
     or (select max(abs(e)) from unnest(p_errs) e) > 1000 or (p_home_at is not null and p_home_at not between 0 and 171) then raise exception 'crossing'; end if;
  if p_swims is not null or p_count is not null then
    if p_swims is null or p_count is null or p_swims not between 0 and 31 or p_swims & 4 = 0 or p_count not between 0 and 5 then raise exception 'crossing'; end if;
    select count(*) into groups from generate_series(0, 4) i where p_swims & (1 << i) <> 0;
    if groups < 2 then raise exception 'crossing'; end if;
    ok := p_count = groups;
  end if;
  select sum(abs(d)) into moves from (select e - lag(e) over (order by i) as d from unnest(p_errs) with ordinality t(e, i)) q;
  if moves < 60 then raise exception 'crossing'; end if;
  if (select count(*) from private.crossings where updated_at > now() - interval '1 minute') >= 60 then raise exception 'busy'; end if;
  m := private.score(p_errs, p_home_at) + case when ok then 100 else 0 end;
  select round(100.0 * count(*) filter (where abs(e) <= 100) / 172) into inlight from unnest(p_errs) e;
  insert into private.crossings as c (token_hash, name, metres, held, home, otters)
  values (private.hash_token(p_token), n, m, inlight, p_home_at is not null, ok)
  on conflict (token_hash) do update set name = excluded.name,
    home = case when excluded.metres > c.metres then excluded.home else c.home end,
    held = case when excluded.metres > c.metres then excluded.held else c.held end,
    otters = case when excluded.metres > c.metres then excluded.otters else c.otters end,
    updated_at = case when excluded.metres > c.metres then now() else c.updated_at end,
    metres = greatest(c.metres, excluded.metres);
  return public.board(p_token);
end $$;

-- Pages opened before this change still log, without the otter count.
create or replace function public.log_crossing(p_token uuid, p_name text, p_errs int[], p_home_at int) returns jsonb
language sql security definer set search_path = '' as $$
  select public.log_crossing(p_token, p_name, p_errs, p_home_at, null::int, null::int)
$$;

revoke execute on function public.log_crossing(uuid, text, int[], int, int, int) from public, authenticated;
grant execute on function public.log_crossing(uuid, text, int[], int, int, int) to anon;
