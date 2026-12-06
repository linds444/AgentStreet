-- Set discovery_sync_url and discovery_sync_token in Vault before applying.
begin;
create extension if not exists pg_cron;
create extension if not exists http with schema extensions;

do $$
declare token text;
declare endpoint text;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name='discovery_sync_token';
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='discovery_sync_url';
  if token is null or token !~ '^[a-f0-9]{64}$' or endpoint is null or
    endpoint !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/discovery-sync$' then
    raise exception 'Configure discovery scheduler secrets in Vault';
  end if;
  insert into agentstreet_private.discovery_scheduler(singleton,token_hash)
  values(true,encode(sha256(convert_to(token,'UTF8')),'hex'))
  on conflict(singleton) do update set token_hash=excluded.token_hash;
end $$;

select cron.schedule('agentstreet-discovery-sync','12,42 * * * *',$job$
  set local http.curlopt_timeout_msec='60000';
  select (extensions.http((
    'POST',
    (select decrypted_secret from vault.decrypted_secrets where name='discovery_sync_url'),
    array[extensions.http_header('x-agentstreet-discovery',
      (select decrypted_secret from vault.decrypted_secrets where name='discovery_sync_token'))],
    'application/json','{}'
  )::extensions.http_request)).status;
$job$);

select cron.schedule('agentstreet-discovery-retention','33 4 * * *',$job$
  delete from public.discovery_changes where observed_at<now()-interval '90 days';
  delete from public.discovery_listings l where l.last_seen<now()-interval '90 days'
    and not exists(select 1 from public.discovery_bookmarks b where b.slug=l.slug)
    and not exists(select 1 from public.discovery_provenance p where p.slug=l.slug and p.source in ('developer','mcp-registry'));
  delete from cron.job_run_details where start_time<now()-interval '14 days'
    and jobid in(select jobid from cron.job where jobname in ('agentstreet-discovery-sync','agentstreet-discovery-retention'));
$job$);
commit;
