begin;

create table public.x402_settlements (
  id bigint generated always as identity primary key,
  network text not null check (network in ('base','solana')),
  tx_ref text not null check (length(tx_ref) between 32 and 100),
  event_index integer not null check (event_index >= 0),
  settled_at timestamptz not null,
  payer text not null check (length(payer) between 32 and 44),
  receiver text not null check (length(receiver) between 32 and 44),
  amount_atomic numeric(30,0) not null check (amount_atomic > 0),
  evidence text not null check (evidence in ('protocol_contract','protocol_program','attested_settlement')),
  source text not null check (length(source) between 1 and 64),
  submitter text,
  facilitator text,
  service_id text check (service_id ~ '^[a-z0-9][a-z0-9-]{0,79}$'),
  service_name text check (length(service_name) <= 160),
  category text check (length(category) <= 80),
  unique (network, tx_ref, event_index),
  check ((service_id is null) = (service_name is null)),
  check (service_id is null or evidence = 'attested_settlement')
);
create index x402_settlements_time_idx on public.x402_settlements(settled_at desc, id desc);
create index x402_settlements_payer_idx on public.x402_settlements(network, payer, settled_at desc);
create index x402_settlements_receiver_idx on public.x402_settlements(network, receiver, settled_at desc);
create index x402_settlements_service_idx on public.x402_settlements(service_id, settled_at desc) where service_id is not null;
create index x402_settlements_network_ref_idx on public.x402_settlements(tx_ref);
alter table public.x402_settlements enable row level security;
revoke all on public.x402_settlements from public, anon, authenticated;
grant select on public.x402_settlements to anon, authenticated;
grant select, insert, update, delete on public.x402_settlements to service_role;
grant usage, select on sequence public.x402_settlements_id_seq to service_role;
create policy x402_public_settlements on public.x402_settlements for select to anon, authenticated using (true);

create table agentstreet_private.x402_sources (
  source text primary key,
  network text not null check(network in ('base','solana')),
  checkpoint jsonb not null default '{}',
  lease uuid,
  leased_until timestamptz,
  state text not null default 'pending' check(state in ('pending','running','ok','backlog','error')),
  last_attempt timestamptz,
  last_success timestamptz,
  coverage_from timestamptz,
  covered_through timestamptz,
  last_error text,
  inserted bigint not null default 0
);
alter table agentstreet_private.x402_sources enable row level security;
insert into agentstreet_private.x402_sources (source,network)
values ('base-permit2','base'), ('solana-channels','solana');

create function public.x402_claim(p_source text) returns jsonb
language sql security definer set search_path = ''
as $$
  update agentstreet_private.x402_sources
    set lease = gen_random_uuid(), leased_until = now() + interval '3 minutes',
      state = 'running', last_attempt = now()
    where source = p_source and (leased_until is null or leased_until < now())
    returning jsonb_build_object('lease',lease,'checkpoint',checkpoint)
$$;

create function public.x402_finish(
  p_source text, p_lease uuid, p_rows jsonb, p_checkpoint jsonb,
  p_coverage_from timestamptz, p_covered_through timestamptz,
  p_backlog boolean, p_error text default null
) returns integer
language plpgsql security definer set search_path = ''
as $$
declare source_network text;
declare inserted_rows integer;
begin
  select network into source_network from agentstreet_private.x402_sources
  where source = p_source and lease = p_lease and leased_until >= now() for update;
  if not found then raise exception 'Ingestion lease expired'; end if;
  if p_error is not null then
    update agentstreet_private.x402_sources set lease=null, leased_until=null, state='error',
      last_error=left(p_error,160) where source=p_source;
    return 0;
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 1000 then
    raise exception 'Invalid ingestion batch';
  end if;
  insert into public.x402_settlements (network,tx_ref,event_index,settled_at,payer,receiver,
    amount_atomic,evidence,source,submitter,facilitator,service_id,service_name,category)
  select source_network,r.tx_ref,r.event_index,r.settled_at,r.payer,r.receiver,r.amount_atomic,
    r.evidence,p_source,r.submitter,r.facilitator,r.service_id,r.service_name,r.category
  from jsonb_to_recordset(p_rows) as r(tx_ref text,event_index integer,settled_at timestamptz,
    payer text,receiver text,amount_atomic numeric,evidence text,submitter text,facilitator text,
    service_id text,service_name text,category text)
  where r.settled_at >= now() - interval '90 days'
  on conflict(network,tx_ref,event_index) do update
    set facilitator=coalesce(excluded.facilitator,x402_settlements.facilitator),
        service_id=excluded.service_id, service_name=excluded.service_name, category=excluded.category,
        evidence=excluded.evidence, source=excluded.source
    where excluded.evidence='attested_settlement' and x402_settlements.service_id is null
      and x402_settlements.amount_atomic=excluded.amount_atomic
      and x402_settlements.payer=excluded.payer and x402_settlements.receiver=excluded.receiver;
  get diagnostics inserted_rows = row_count;
  update agentstreet_private.x402_sources
    set checkpoint=p_checkpoint, lease=null, leased_until=null,
      state=case when p_backlog then 'backlog' else 'ok' end, last_success=now(), last_error=null,
      coverage_from=coalesce(coverage_from,p_coverage_from),
      covered_through=greatest(covered_through,p_covered_through), inserted=inserted+inserted_rows
    where source=p_source;
  return inserted_rows;
end;
$$;

create function public.x402_health() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'source',source,'network',network,
    'state', case when state='running' and leased_until<now() then 'error' else state end,
    'last_attempt',last_attempt,'last_success',last_success,
    'coverage_from',case when coverage_from is not null then greatest(coverage_from,now()-interval '90 days') end,
    'covered_through',covered_through,
    'last_error',case when state='running' and leased_until<now() then 'Lease expired' else last_error end
  ) order by source),'[]'::jsonb)
  from agentstreet_private.x402_sources
$$;

create function public.x402_report(p_hours integer, p_network text default null, p_wallet text default null, p_service text default null)
returns jsonb language sql stable security invoker set search_path = ''
as $$
with bounds as (
  select now() - make_interval(hours=>least(greatest(coalesce(p_hours,24),1),2160)) as starts,
    least(greatest(coalesce(p_hours,24),1),2160) as hours
), scoped as materialized (
  select network,tx_ref,settled_at,payer,receiver,amount_atomic,facilitator,service_id,service_name,category
  from public.x402_settlements, bounds
  where settled_at >= starts and settled_at <= now()
    and (p_network is null or network=p_network)
    and (p_wallet is null or payer=p_wallet or receiver=p_wallet)
    and (p_service is null or service_id=p_service)
), ordered_sizes as (
  select amount_atomic,row_number() over(order by amount_atomic) as position,count(*) over() as n from scoped
), grouped as (
  select network, count(distinct tx_ref) as transactions, count(*) as payments, sum(amount_atomic)::text as volume_atomic
  from scoped group by network
), history as (
  select case when (select hours from bounds) <= 24 then date_trunc('hour',settled_at,'UTC')
    else date_trunc('day',settled_at,'UTC') end as period,
    network, count(*) as payments, sum(amount_atomic)::text as volume_atomic
  from scoped group by 1,2
), services as (
  select service_id, min(service_name) as name, count(*) as payments, sum(amount_atomic)::text as volume_atomic
  from scoped where service_id is not null group by service_id order by sum(amount_atomic) desc,service_id limit 10
), category_counts as (
  select category,count(*) as payments,sum(amount_atomic)::text as volume_atomic
  from scoped where category is not null group by category order by count(*) desc,category limit 10
), previous_categories as (
  select x.category, count(*) as previous_payments from public.x402_settlements x,bounds
  where x.category is not null and x.settled_at < starts and x.settled_at >= starts - make_interval(hours=>hours)
    and (p_network is null or x.network=p_network)
    and (p_wallet is null or x.payer=p_wallet or x.receiver=p_wallet)
    and (p_service is null or x.service_id=p_service)
  group by x.category
), facilitators as (
  select facilitator, count(*) as payments, sum(amount_atomic)::text as volume_atomic
  from scoped where facilitator is not null group by facilitator order by sum(amount_atomic) desc,facilitator limit 10
)
select jsonb_build_object(
  'window_start',(select starts from bounds),'as_of',now(),
  'totals',(select jsonb_build_object('transactions',count(distinct (network,tx_ref)),'payments',count(*),
    'payers',count(distinct (network,payer)),'receivers',count(distinct (network,receiver)),
    'volume_atomic',coalesce(sum(amount_atomic),0)::text,'average_atomic',round(avg(amount_atomic),2)::text,
    'median_atomic',(select round(avg(amount_atomic),2)::text from ordered_sizes where position in ((n+1)/2,(n+2)/2)))
    from scoped),
  'networks',coalesce((select jsonb_agg(to_jsonb(grouped) order by network) from grouped),'[]'),
  'series',coalesce((select jsonb_agg(to_jsonb(history) order by period,network) from history),'[]'),
  'services',coalesce((select jsonb_agg(to_jsonb(services) order by volume_atomic::numeric desc,service_id) from services),'[]'),
  'categories',coalesce((select jsonb_agg(to_jsonb(category_counts)||jsonb_build_object('previous_payments',coalesce(previous_payments,0))
    order by payments desc,category) from category_counts left join previous_categories using(category)),'[]'),
  'facilitators',coalesce((select jsonb_agg(to_jsonb(facilitators) order by volume_atomic::numeric desc,facilitator) from facilitators),'[]')
)
$$;

revoke execute on function public.x402_claim(text), public.x402_finish(text,uuid,jsonb,jsonb,timestamptz,timestamptz,boolean,text)
  from public, anon, authenticated;
grant execute on function public.x402_claim(text), public.x402_finish(text,uuid,jsonb,jsonb,timestamptz,timestamptz,boolean,text)
  to service_role;
revoke execute on function public.x402_health(), public.x402_report(integer,text,text,text) from public;
grant execute on function public.x402_health(), public.x402_report(integer,text,text,text) to anon, authenticated, service_role;

create function public.x402_activity(
  p_hours integer, p_network text default null, p_query text default null, p_service text default null,
  p_before_time timestamptz default null, p_before_id bigint default null, p_limit integer default 25
) returns jsonb language sql stable security invoker set search_path = ''
as $$
  select coalesce(jsonb_agg(to_jsonb(rows) order by settled_at desc, id::bigint desc),'[]'::jsonb)
  from (
    select id::text,network,tx_ref,event_index,settled_at,payer,receiver,amount_atomic::text,
      evidence,source,submitter,facilitator,service_id,service_name,category
    from public.x402_settlements x
    where x.settled_at >= now() - make_interval(hours=>least(greatest(coalesce(p_hours,24),1),2160))
      and x.settled_at <= now()
      and (p_network is null or network=p_network)
      and (p_query is null or tx_ref=p_query or payer=p_query or receiver=p_query)
      and (p_service is null or service_id=p_service)
      and (p_before_time is null or (x.settled_at,x.id)<(p_before_time,p_before_id))
    order by x.settled_at desc,x.id desc
    limit least(greatest(coalesce(p_limit,25),1),51)
  ) rows
$$;
revoke execute on function public.x402_activity(integer,text,text,text,timestamptz,bigint,integer) from public;
grant execute on function public.x402_activity(integer,text,text,text,timestamptz,bigint,integer) to anon, authenticated, service_role;

create table agentstreet_private.x402_scheduler (
  singleton boolean primary key default true check (singleton),
  token_hash text not null check (token_hash ~ '^[0-9a-f]{64}$')
);
alter table agentstreet_private.x402_scheduler enable row level security;

create function public.x402_authorize(p_hash text) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from agentstreet_private.x402_scheduler where token_hash=p_hash)
$$;
revoke execute on function public.x402_authorize(text) from public, anon, authenticated;
grant execute on function public.x402_authorize(text) to service_role;

commit;
