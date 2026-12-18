create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

create table private.crossings (
  id uuid primary key default gen_random_uuid(),
  token_hash text not null unique,
  name text not null check (char_length(name) between 1 and 22),
  metres int not null check (metres between 0 and 1338),
  held int not null check (held between 0 and 100),
  home boolean not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index crossings_rank on private.crossings (metres desc, updated_at) where not hidden;
alter table private.crossings enable row level security;

create table private.blocked_words (word text primary key);
alter table private.blocked_words enable row level security;

create table private.settings (one boolean primary key default true check (one), closes_at timestamptz not null);
insert into private.settings (closes_at) values ('2027-02-01 00:00+08');
alter table private.settings enable row level security;

-- Same integer sums as the page, so the distance is worked out here and never taken on trust.
-- errs: distance from the centre of the light every 0.25 s, in hundredths of its half-width.
create function private.score(errs int[], home_at int) returns int
language sql immutable set search_path = '' as $$
  select (sum(case when abs(e) <= 100
      then 3000 - 8 * abs(e) + case when home_at is not null and i > home_at and i <= home_at + 24 then 800 else 0 end
      else 800 end) / 400)::int
  from unnest(errs) with ordinality as t(e, i)
$$;

create function private.hash_token(t uuid) returns text
language sql immutable set search_path = '' as $$ select encode(sha256(convert_to(t::text, 'UTF8')), 'hex') $$;

create function public.board(p_token uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h text := private.hash_token(p_token); r jsonb;
begin
  if now() >= (select closes_at from private.settings) then
    delete from private.crossings;
    return jsonb_build_object('open', false, 'total', 0, 'rows', '[]'::jsonb);
  end if;
  with ranked as (
    select row_number() over (order by metres desc, updated_at) as rank, name, metres, home, token_hash = h as me
    from private.crossings where not hidden)
  select jsonb_build_object('open', true, 'total', (select count(*) from ranked),
    'home', (select round(100.0 * count(*) filter (where home) / nullif(count(*), 0)) from ranked),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('rank', rank, 'name', name, 'metres', metres, 'home', home, 'me', coalesce(me, false)) order by rank)
      from ranked where rank <= 10 or me), '[]'::jsonb)) into r;
  return r;
end $$;

create function public.log_crossing(p_token uuid, p_name text, p_errs int[], p_home_at int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare n text; m int; inlight int; moves int;
begin
  if p_token is null or now() >= (select closes_at from private.settings) then raise exception 'closed'; end if;
  n := btrim(regexp_replace(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]<>@/\\{}|]', '', 'g'), '\s+', ' ', 'g'));
  if char_length(n) not between 1 and 22 or n ~* '(https?|www\.|\.com|\.sg)' or n ~ '[0-9]([ -]?[0-9]){6,}' then raise exception 'name'; end if;
  if exists (select 1 from private.blocked_words w where regexp_replace(lower(n), '[^[:alnum:]]', '', 'g') like '%' || w.word || '%') then raise exception 'name'; end if;
  if cardinality(p_errs) is distinct from 172 or array_position(p_errs, null) is not null
     or (select max(abs(e)) from unnest(p_errs) e) > 1000 or (p_home_at is not null and p_home_at not between 0 and 171) then raise exception 'crossing'; end if;
  select sum(abs(d)) into moves from (select e - lag(e) over (order by i) as d from unnest(p_errs) with ordinality t(e, i)) q;
  if moves < 60 then raise exception 'crossing'; end if;
  if (select count(*) from private.crossings where updated_at > now() - interval '1 minute') >= 60 then raise exception 'busy'; end if;
  m := private.score(p_errs, p_home_at);
  select round(100.0 * count(*) filter (where abs(e) <= 100) / 172) into inlight from unnest(p_errs) e;
  insert into private.crossings as c (token_hash, name, metres, held, home)
  values (private.hash_token(p_token), n, m, inlight, p_home_at is not null)
  on conflict (token_hash) do update set name = excluded.name,
    home = case when excluded.metres > c.metres then excluded.home else c.home end,
    held = case when excluded.metres > c.metres then excluded.held else c.held end,
    updated_at = case when excluded.metres > c.metres then now() else c.updated_at end,
    metres = greatest(c.metres, excluded.metres);
  return public.board(p_token);
end $$;

create function public.remove_crossing(p_token uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  delete from private.crossings where token_hash = private.hash_token(p_token);
  return public.board(p_token);
end $$;

revoke execute on function public.board(uuid), public.log_crossing(uuid, text, int[], int), public.remove_crossing(uuid) from public, authenticated;
grant execute on function public.board(uuid), public.log_crossing(uuid, text, int[], int), public.remove_crossing(uuid) to anon;

create extension if not exists pg_cron;
select cron.schedule('clear-board', '0 16 31 1 *', $$delete from private.crossings$$);
