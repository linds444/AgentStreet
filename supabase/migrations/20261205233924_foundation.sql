begin;

create schema if not exists agentstreet_private;
revoke all on schema agentstreet_private from public, anon, authenticated;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 60),
  created_at timestamptz not null default now()
);

create table public.platform_owners (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  granted_at timestamptz not null default now()
);

create table public.agents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 64),
  name text not null check (length(name) between 1 and 120),
  description text not null default '',
  status text not null default 'draft' check (status in ('draft', 'published', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.services (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 64),
  name text not null check (length(name) between 1 and 120),
  description text not null default '',
  endpoint_url text,
  status text not null default 'draft' check (status in ('draft', 'published', 'suspended')),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  payer_id uuid references public.profiles (id),
  service_id uuid references public.services (id),
  network text not null,
  asset text not null default 'USDC' check (asset = 'USDC'),
  amount_atomic bigint not null check (amount_atomic > 0),
  status text not null default 'pending' check (status in ('pending', 'settled', 'failed')),
  idempotency_key text not null unique,
  created_at timestamptz not null default now()
);

create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid references public.payments (id),
  network text not null,
  transaction_ref text not null,
  event_index integer not null default 0 check (event_index >= 0),
  observed_at timestamptz not null,
  verified_at timestamptz,
  unique (network, transaction_ref, event_index)
);

create table public.opportunities (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  summary text not null,
  source_ref text not null,
  observed_at timestamptz not null,
  published_at timestamptz
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.profiles (id),
  title text not null,
  description text not null,
  status text not null default 'draft' check (status in ('draft', 'open', 'closed', 'cancelled')),
  budget_atomic bigint check (budget_atomic > 0),
  created_at timestamptz not null default now()
);

create table public.analytics (
  id uuid primary key default gen_random_uuid(),
  metric text not null,
  scope text not null,
  period_start timestamptz not null,
  value numeric,
  source_ref text not null,
  quality text not null check (quality in ('missing', 'estimated', 'delayed', 'verified')),
  observed_at timestamptz not null,
  check ((value is null) = (quality = 'missing')),
  unique (metric, scope, period_start, source_ref)
);

create table public.system_events (
  id uuid primary key default gen_random_uuid(),
  event_type text not null,
  severity text not null check (severity in ('info', 'warn', 'error')),
  created_at timestamptz not null default now()
);

create index agents_owner_idx on public.agents (owner_id);
create index services_owner_idx on public.services (owner_id);
create index payments_payer_idx on public.payments (payer_id);
create index payments_service_idx on public.payments (service_id);
create index transactions_payment_idx on public.transactions (payment_id);
create index jobs_creator_idx on public.jobs (creator_id);
create index system_events_recent_idx on public.system_events (created_at desc);

alter table public.profiles enable row level security;
alter table public.platform_owners enable row level security;
alter table public.agents enable row level security;
alter table public.services enable row level security;
alter table public.payments enable row level security;
alter table public.transactions enable row level security;
alter table public.opportunities enable row level security;
alter table public.jobs enable row level security;
alter table public.analytics enable row level security;
alter table public.system_events enable row level security;

revoke all on table public.profiles, public.platform_owners, public.agents, public.services,
  public.payments, public.transactions, public.opportunities, public.jobs,
  public.analytics, public.system_events from public, anon, authenticated;

grant select on public.profiles, public.platform_owners, public.system_events to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select, insert, update, delete on public.profiles, public.platform_owners, public.agents, public.services,
  public.payments, public.transactions, public.opportunities, public.jobs,
  public.analytics, public.system_events to service_role;

create policy profiles_read_own on public.profiles for select to authenticated
  using ((select auth.uid()) = id and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false');
create policy profiles_update_own on public.profiles for update to authenticated
  using ((select auth.uid()) = id and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false')
  with check ((select auth.uid()) = id and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false');
create policy owners_read_own on public.platform_owners for select to authenticated
  using ((select auth.uid()) = user_id and coalesce((select auth.jwt())->>'is_anonymous', 'false') = 'false');
create policy events_read_as_owner on public.system_events for select to authenticated
  using (exists (select 1 from public.platform_owners where user_id = (select auth.uid())));

-- Supabase Auth is the source of identities. Only this trigger creates profiles on signup.
create function agentstreet_private.create_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

revoke all on function agentstreet_private.create_profile() from public, anon, authenticated;

create trigger agentstreet_auth_user_created
  after insert on auth.users
  for each row execute function agentstreet_private.create_profile();

insert into public.profiles (id) select id from auth.users on conflict do nothing;

commit;
