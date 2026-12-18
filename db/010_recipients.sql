-- Who gets the team emails. Kept here so no one's address sits in the public code.
create table private.recipients (
  kind text not null check (kind in ('enquiry', 'tables')),
  email text not null check (email ~ '^[^@[:space:],]+@[^@[:space:],]+\.[^@[:space:],]+$'),
  primary key (kind, email)
);
alter table private.recipients enable row level security;
-- Add people by hand: insert into private.recipients values ('enquiry', 'name@example.com');

create function public.team_for(p_kind text) returns jsonb
language sql security definer set search_path = '' as $$
  select coalesce(jsonb_agg(email order by email), '[]') from private.recipients where kind = p_kind
$$;
revoke execute on function public.team_for(text) from public, anon, authenticated;
grant execute on function public.team_for(text) to service_role;
