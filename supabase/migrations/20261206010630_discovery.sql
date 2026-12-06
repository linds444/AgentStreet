begin;

create table public.discovery_listings (
  slug text primary key check(slug ~ '^[a-f0-9]{32}$'),
  identity_key text not null unique check(length(identity_key) <= 650),
  title text not null check(length(title) between 1 and 160),
  summary text check(length(summary) <= 360),
  provider text not null check(length(provider) between 1 and 180),
  endpoint text check(length(endpoint) <= 600),
  docs_url text check(length(docs_url) <= 600),
  protocol text not null check(protocol in ('x402','mcp','openapi','http')),
  method text check(method in ('GET','POST','PUT','PATCH','DELETE','HEAD','OPTIONS')),
  category text not null check(length(category) <= 50),
  networks text[] not null default '{}',
  pricing jsonb not null default '[]' check(jsonb_typeof(pricing)='array'),
  input_schema jsonb,
  output_schema jsonb,
  verification text not null default 'unverified' check(verification in ('unverified','namespace_verified')),
  source_rank integer not null default 0,
  content_hash text not null,
  reported_calls bigint check(reported_calls >= 0),
  created_at timestamptz not null default now(),
  changed_at timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  search_document tsvector generated always as (
    setweight(to_tsvector('simple',coalesce(title,'')),'A') ||
    setweight(to_tsvector('simple',coalesce(provider,'') || ' ' || coalesce(category,'')),'B') ||
    setweight(to_tsvector('simple',coalesce(summary,'') || ' ' || coalesce(endpoint,'')),'C')
  ) stored
);
create index discovery_search_idx on public.discovery_listings using gin(search_document);
create index discovery_recent_idx on public.discovery_listings(created_at desc,slug);
create index discovery_provider_idx on public.discovery_listings(provider,created_at desc);
create index discovery_filters_idx on public.discovery_listings(protocol,category,created_at desc);
create index discovery_networks_idx on public.discovery_listings using gin(networks);
create index discovery_freshness_idx on public.discovery_listings(last_seen);
create index discovery_activity_idx on public.discovery_listings(reported_calls desc nulls last) where reported_calls is not null;

create table public.discovery_provenance (
  source text not null check(source in ('bazaar','mcp-registry','apis-guru','developer')),
  record_id text not null check(length(record_id) <= 700),
  slug text not null references public.discovery_listings on delete cascade,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  upstream_updated timestamptz,
  primary key(source,record_id)
);
create index discovery_provenance_slug_idx on public.discovery_provenance(slug);

create table public.discovery_changes (
  id bigint generated always as identity primary key,
  slug text not null references public.discovery_listings on delete cascade,
  source text not null,
  event text not null check(event in ('discovered','metadata_changed')),
  observed_at timestamptz not null default now()
);
create index discovery_changes_slug_idx on public.discovery_changes(slug,observed_at desc);

create table public.discovery_bookmarks (
  user_id uuid not null references public.profiles(id) on delete cascade,
  slug text not null references public.discovery_listings on delete cascade,
  created_at timestamptz not null default now(),
  primary key(user_id,slug)
);
create index discovery_bookmarks_slug_idx on public.discovery_bookmarks(slug);

create table public.discovery_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check(length(title) between 1 and 160),
  endpoint text not null check(length(endpoint) <= 600),
  protocol text not null check(protocol in ('http','openapi','mcp','x402')),
  status text not null default 'pending' check(status in ('pending','accepted','declined')),
  created_at timestamptz not null default now()
);
create index discovery_submissions_user_idx on public.discovery_submissions(user_id,created_at desc);
create index discovery_submissions_review_idx on public.discovery_submissions(status,created_at desc);

create table public.discovery_sync_health (
  source text primary key,
  state text not null default 'pending' check(state in ('pending','running','ok','backlog','error')),
  last_attempt timestamptz,
  last_success timestamptz,
  last_error text
);
insert into public.discovery_sync_health(source) values ('bazaar'),('mcp-registry'),('apis-guru');
create table agentstreet_private.discovery_sync (
  source text primary key references public.discovery_sync_health(source),
  cursor jsonb not null default '{}',
  lease uuid,
  leased_until timestamptz
);
insert into agentstreet_private.discovery_sync(source) select source from public.discovery_sync_health;
create table agentstreet_private.discovery_scheduler (
  singleton boolean primary key default true check(singleton),
  token_hash text not null check(token_hash ~ '^[0-9a-f]{64}$')
);

alter table public.discovery_listings enable row level security;
alter table public.discovery_provenance enable row level security;
alter table public.discovery_changes enable row level security;
alter table public.discovery_bookmarks enable row level security;
alter table public.discovery_submissions enable row level security;
alter table public.discovery_sync_health enable row level security;
alter table agentstreet_private.discovery_sync enable row level security;
alter table agentstreet_private.discovery_scheduler enable row level security;

revoke all on public.discovery_listings,public.discovery_provenance,public.discovery_changes,
  public.discovery_bookmarks,public.discovery_submissions,public.discovery_sync_health from public,anon,authenticated;
grant select on public.discovery_listings,public.discovery_provenance,public.discovery_changes,public.discovery_sync_health to anon,authenticated;
grant select,delete on public.discovery_bookmarks to authenticated;
grant insert(user_id,slug) on public.discovery_bookmarks to authenticated;
grant select on public.discovery_submissions to authenticated;
grant select,insert,update,delete on public.discovery_listings,public.discovery_provenance,
  public.discovery_changes,public.discovery_sync_health,public.discovery_submissions to service_role;

create policy discovery_listings_read on public.discovery_listings for select to anon,authenticated using(true);
create policy discovery_provenance_read on public.discovery_provenance for select to anon,authenticated using(true);
create policy discovery_changes_read on public.discovery_changes for select to anon,authenticated using(true);
create policy discovery_health_read on public.discovery_sync_health for select to anon,authenticated using(true);
create policy discovery_bookmarks_read on public.discovery_bookmarks for select to authenticated
  using(user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy discovery_bookmarks_insert on public.discovery_bookmarks for insert to authenticated
  with check(user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy discovery_bookmarks_delete on public.discovery_bookmarks for delete to authenticated
  using(user_id=(select auth.uid()) and coalesce((select auth.jwt())->>'is_anonymous','false')='false');
create policy discovery_submissions_read on public.discovery_submissions for select to authenticated
  using(coalesce((select auth.jwt())->>'is_anonymous','false')='false' and
    (user_id=(select auth.uid()) or exists(select 1 from public.platform_owners where user_id=(select auth.uid()))));

create function public.discovery_authorize(p_hash text) returns boolean
language sql stable security definer set search_path=''
as $$ select exists(select 1 from agentstreet_private.discovery_scheduler where token_hash=p_hash) $$;

create function public.discovery_claim(p_source text) returns jsonb
language plpgsql security definer set search_path=''
as $$
declare claimed jsonb;
begin
  update agentstreet_private.discovery_sync
  set lease=gen_random_uuid(),leased_until=now()+interval '3 minutes'
  where source=p_source and (leased_until is null or leased_until<now())
  returning jsonb_build_object('lease',lease,'cursor',cursor) into claimed;
  if claimed is not null then
    update public.discovery_sync_health set last_attempt=now(),state='running' where source=p_source;
  end if;
  return claimed;
end;
$$;

create function agentstreet_private.discovery_write(p_source text,p_rows jsonb) returns integer
language plpgsql security definer set search_path=''
as $$
declare item record;
declare old_hash text;
declare actual_slug text;
declare was_existing boolean;
declare seen_count integer:=0;
begin
  if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>100 then raise exception 'Invalid discovery batch'; end if;
  for item in select * from jsonb_to_recordset(p_rows) as row(
    slug text,identity_key text,title text,summary text,provider text,endpoint text,docs_url text,
    protocol text,method text,category text,networks text[],pricing jsonb,input_schema jsonb,output_schema jsonb,
    verification text,source_rank integer,content_hash text,reported_calls bigint,record_id text,upstream_updated timestamptz)
    order by identity_key
  loop
    perform pg_advisory_xact_lock(hashtextextended(item.identity_key,47));
    select l.slug,l.content_hash into actual_slug,old_hash from public.discovery_listings l where l.identity_key=item.identity_key;
    was_existing:=found;
    if was_existing then
      update public.discovery_listings
      set last_seen=now(),
        title=case when item.source_rank>=source_rank then item.title else title end,
        summary=case when item.source_rank>=source_rank then item.summary else summary end,
        provider=case when item.source_rank>=source_rank then item.provider else provider end,
        docs_url=case when item.source_rank>=source_rank then coalesce(item.docs_url,docs_url) else docs_url end,
        protocol=case when item.source_rank>=source_rank then item.protocol else protocol end,
        method=case when item.source_rank>=source_rank then item.method else method end,
        category=case when item.source_rank>=source_rank then item.category else category end,
        networks=case when item.source_rank>=source_rank then item.networks else networks end,
        pricing=case when item.source_rank>=source_rank then item.pricing else pricing end,
        input_schema=case when item.source_rank>=source_rank then coalesce(item.input_schema,input_schema) else input_schema end,
        output_schema=case when item.source_rank>=source_rank then coalesce(item.output_schema,output_schema) else output_schema end,
        verification=case when item.source_rank>=source_rank then item.verification else verification end,
        reported_calls=case when item.source_rank>=source_rank then item.reported_calls else reported_calls end,
        changed_at=case when item.source_rank>=source_rank and content_hash<>item.content_hash then now() else changed_at end,
        content_hash=case when item.source_rank>=source_rank then item.content_hash else content_hash end,
        source_rank=greatest(source_rank,item.source_rank)
      where slug=actual_slug;
    else
      actual_slug:=item.slug;
      insert into public.discovery_listings(slug,identity_key,title,summary,provider,endpoint,docs_url,protocol,method,
        category,networks,pricing,input_schema,output_schema,verification,source_rank,content_hash,reported_calls)
      values(actual_slug,item.identity_key,item.title,item.summary,item.provider,item.endpoint,item.docs_url,item.protocol,item.method,
        item.category,item.networks,item.pricing,item.input_schema,item.output_schema,item.verification,item.source_rank,item.content_hash,item.reported_calls);
    end if;
    insert into public.discovery_provenance(source,record_id,slug,upstream_updated)
      values(p_source,item.record_id,actual_slug,item.upstream_updated)
      on conflict(source,record_id) do update set slug=excluded.slug,last_seen=now(),upstream_updated=excluded.upstream_updated;
    if not was_existing or exists(select 1 from public.discovery_listings where slug=actual_slug and content_hash=item.content_hash and content_hash<>old_hash) then
      insert into public.discovery_changes(slug,source,event)
        values(actual_slug,p_source,case when was_existing then 'metadata_changed' else 'discovered' end);
    end if;
    seen_count:=seen_count+1;
  end loop;
  return seen_count;
end;
$$;

create function public.discovery_finish(p_source text,p_lease uuid,p_rows jsonb,p_cursor jsonb,p_more boolean,p_error text default null)
returns integer language plpgsql security definer set search_path=''
as $$
declare seen_count integer:=0;
begin
  perform 1 from agentstreet_private.discovery_sync where source=p_source and lease=p_lease and leased_until>=now() for update;
  if not found then raise exception 'Discovery lease expired'; end if;
  if p_error is null then seen_count:=agentstreet_private.discovery_write(p_source,p_rows); end if;
  update agentstreet_private.discovery_sync set
    cursor=case when p_error is null then p_cursor else cursor end,lease=null,leased_until=null where source=p_source;
  update public.discovery_sync_health set
    state=case when p_error is not null then 'error' when p_more then 'backlog' else 'ok' end,
    last_success=case when p_error is null then now() else last_success end,last_error=left(p_error,100)
  where source=p_source;
  return seen_count;
end;
$$;

create function public.discovery_submit(p_title text,p_endpoint text,p_protocol text) returns uuid
language plpgsql security definer set search_path=''
as $$
declare actor uuid:=auth.uid();
declare new_id uuid;
begin
  if actor is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise exception 'Sign in required'; end if;
  if p_title is null or length(btrim(p_title)) not between 1 and 160 or p_endpoint is null or
    p_endpoint !~ '^https://([a-z0-9][a-z0-9-]*[.])+[a-z]{2,63}(/[A-Za-z0-9._~/%:+-]*)?$' or
    split_part(split_part(p_endpoint,'/',3),'.',array_length(string_to_array(split_part(p_endpoint,'/',3),'.'),1))
      in ('localhost','local','internal','test','invalid','home','onion','arpa') or
    length(p_endpoint)>600 or p_protocol not in ('http','openapi','mcp','x402') then
    raise exception 'Invalid submission';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(actor::text,83));
  if (select count(*) from public.discovery_submissions where user_id=actor and created_at>now()-interval '1 day')>=5 then
    raise exception 'Daily submission limit reached';
  end if;
  insert into public.discovery_submissions(user_id,title,endpoint,protocol)
    values(actor,btrim(p_title),p_endpoint,p_protocol) returning id into new_id;
  return new_id;
end;
$$;

create function public.discovery_review(p_id uuid,p_accept boolean) returns boolean
language plpgsql security definer set search_path=''
as $$
declare listing public.discovery_submissions;
declare identity text;
begin
  if auth.uid() is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' or not exists(
    select 1 from public.platform_owners where user_id=auth.uid()
  ) then raise exception 'Owner access required'; end if;
  select * into listing from public.discovery_submissions where id=p_id and status='pending' for update;
  if not found then return false; end if;
  if p_accept then
    identity:=case when listing.protocol='mcp' then 'MCP' else 'HTTP' end||' '||listing.endpoint;
    perform agentstreet_private.discovery_write('developer',jsonb_build_array(jsonb_build_object(
      'slug',left(encode(sha256(convert_to(identity,'UTF8')),'hex'),32),'identity_key',identity,
      'title',listing.title,'provider',split_part(listing.endpoint,'/',3),'endpoint',listing.endpoint,
      'protocol',listing.protocol,
      'category','Uncategorized','networks','[]'::jsonb,'pricing','[]'::jsonb,
      'verification','unverified','source_rank',1,'content_hash',encode(sha256(convert_to(listing.title,'UTF8')),'hex'),
      'record_id',listing.id::text
    )));
  end if;
  update public.discovery_submissions set status=case when p_accept then 'accepted' else 'declined' end where id=p_id;
  return true;
end;
$$;

create function public.discovery_search(
  p_query text default null,p_protocol text default null,p_category text default null,p_network text default null,
  p_verified boolean default false,p_sort text default 'recent',p_provider text default null,
  p_offset integer default 0,p_limit integer default 21,p_price text default null
) returns jsonb language sql stable set search_path=''
as $$
  select coalesce(jsonb_agg(to_jsonb(results)-'rank_score'-'price_sort'),'[]'::jsonb)
  from (
    select slug,title,summary,provider,endpoint,protocol,method,category,networks,pricing,verification,
      reported_calls,created_at,changed_at,last_seen,
      case when nullif(trim(left(p_query,80)),'') is null then 0
        else ts_rank(search_document,plainto_tsquery('simple',left(p_query,80))) end as rank_score,
      (select min((x->>'amount')::numeric) from jsonb_array_elements(pricing) x
        where x->>'unit'='USDC' and x->>'scheme'='exact' and x->>'amount' ~ '^[0-9]{1,30}$') as price_sort
    from public.discovery_listings
    where (p_query is null or trim(p_query)='' or search_document @@ plainto_tsquery('simple',left(p_query,80)))
      and (p_protocol is null or protocol=p_protocol) and (p_category is null or category=p_category)
      and (p_network is null or networks @> array[p_network]) and (not p_verified or verification='namespace_verified')
      and (p_provider is null or provider=p_provider)
      and (p_price is null or (p_price='listed' and jsonb_array_length(pricing)>0) or
        (p_price='unknown' and jsonb_array_length(pricing)=0) or
        (p_price='usdc' and pricing @> '[{"unit":"USDC","scheme":"exact"}]'::jsonb))
      and (p_sort<>'trending' or (reported_calls is not null and last_seen>=now()-interval '7 days'))
    order by case when p_sort='trending' then reported_calls end desc nulls last,
      case when p_sort='price' then (select min((x->>'amount')::numeric) from jsonb_array_elements(pricing) x
        where x->>'unit'='USDC' and x->>'scheme'='exact' and x->>'amount' ~ '^[0-9]{1,30}$') end asc nulls last,
      rank_score desc,created_at desc,slug
    offset least(greatest(coalesce(p_offset,0),0),2000)
    limit least(greatest(coalesce(p_limit,21),1),51)
  ) results
$$;

revoke execute on function agentstreet_private.discovery_write(text,jsonb) from public,anon,authenticated;
revoke execute on function public.discovery_authorize(text),public.discovery_claim(text),
  public.discovery_finish(text,uuid,jsonb,jsonb,boolean,text) from public,anon,authenticated;
grant execute on function public.discovery_authorize(text),public.discovery_claim(text),
  public.discovery_finish(text,uuid,jsonb,jsonb,boolean,text) to service_role;
revoke execute on function public.discovery_submit(text,text,text),public.discovery_review(uuid,boolean) from public,anon;
grant execute on function public.discovery_submit(text,text,text),public.discovery_review(uuid,boolean) to authenticated;
revoke execute on function public.discovery_search(text,text,text,text,boolean,text,text,integer,integer,text) from public;
grant execute on function public.discovery_search(text,text,text,text,boolean,text,text,integer,integer,text) to anon,authenticated,service_role;

commit;
