-- Opening the message from home is worth 100 metres (Jo, 25 Dec 2026), on top of its six seconds of extra speed.
-- Pages from 25 Dec always send p_swims; that marks them, so pages opened before keep the old sum.
-- p_count may now be null: the player hasn't answered the otter question yet.
create or replace function public.log_crossing(p_token uuid, p_name text, p_errs int[], p_home_at int, p_swims int, p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text; m int; inlight int; moves int; groups int; ok boolean := false;
begin
  if p_token is null or now() >= (select closes_at from private.settings) then raise exception 'closed'; end if;
  n := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>@/\\{}|]', '', 'g'), '\s+', ' ', 'g'));
  if char_length(n) not between 1 and 22 or n ~* '(https?|www\.|\.com|\.sg)' or n ~ '[0-9]([ -]?[0-9]){6,}' then raise exception 'name'; end if;
  if exists (select 1 from private.blocked_words w where regexp_replace(lower(n), '[^[:alnum:]]', '', 'g') like '%' || w.word || '%') then raise exception 'name'; end if;
  if cardinality(p_errs) is distinct from 172 or array_position(p_errs, null) is not null
     or (select max(abs(e)) from unnest(p_errs) e) > 1000 or (p_home_at is not null and p_home_at not between 0 and 171) then raise exception 'crossing'; end if;
  if p_count is not null and p_swims is null then raise exception 'crossing'; end if;
  if p_swims is not null then
    if p_swims not between 0 and 31 or p_swims & 4 = 0 or (p_count is not null and p_count not between 0 and 5) then raise exception 'crossing'; end if;
    select count(*) into groups from generate_series(0, 4) i where p_swims & (1 << i) <> 0;
    if groups < 2 then raise exception 'crossing'; end if;
    ok := p_count is not null and p_count = groups;
  end if;
  select sum(abs(d)) into moves from (select e - lag(e) over (order by i) as d from unnest(p_errs) with ordinality t(e, i)) q;
  if moves < 60 then raise exception 'crossing'; end if;
  if (select count(*) from private.crossings where updated_at > now() - interval '1 minute') >= 60 then raise exception 'busy'; end if;
  m := private.score(p_errs, p_home_at) + case when ok then 100 else 0 end
       + case when p_swims is not null and p_home_at is not null then 100 else 0 end;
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

-- The board's cap moves with the new longest crossing: 1,338 + 100 for home + 100 for the otters.
alter table private.crossings drop constraint crossings_metres_check;
alter table private.crossings add constraint crossings_metres_check check (metres between 0 and 1538);
