-- Run once as the project database owner after deploying x402-ingest.
-- Supply x402_ingest_url and x402_ingest_token in Vault using the project dashboard.
-- The URL must be the project's own HTTPS URL for /functions/v1/x402-ingest.
-- The token must be a randomly generated 32-byte value encoded as lowercase hex.
begin;

create extension if not exists pg_cron;
create extension if not exists http with schema extensions;

do $$
declare
  token text;
  endpoint text;
begin
  select decrypted_secret into token from vault.decrypted_secrets where name='x402_ingest_token';
  select decrypted_secret into endpoint from vault.decrypted_secrets where name='x402_ingest_url';
  if token is null or token !~ '^[0-9a-f]{64}$' or endpoint is null
    or endpoint !~ '^https://[a-z0-9]+[.]supabase[.]co/functions/v1/x402-ingest$' then
    raise exception 'Configure the x402 ingestion URL and token in Vault before scheduling';
  end if;
  insert into agentstreet_private.x402_scheduler(singleton,token_hash)
    values(true,encode(sha256(convert_to(token,'UTF8')),'hex'))
    on conflict (singleton) do update set token_hash=excluded.token_hash;
end;
$$;

select cron.schedule('agentstreet-x402-ingest', '*/15 * * * *', $job$
  set local http.curlopt_timeout_msec = '60000';
  select (extensions.http((
    'POST',
    (select decrypted_secret from vault.decrypted_secrets where name='x402_ingest_url'),
    array[extensions.http_header('x-agentstreet-ingest',
      (select decrypted_secret from vault.decrypted_secrets where name='x402_ingest_token'))],
    'application/json',
    '{}'
  )::extensions.http_request)).status;
$job$);

select cron.schedule('agentstreet-x402-retention', '47 3 * * *', $job$
  delete from public.x402_settlements where settled_at < now()-interval '90 days';
  delete from cron.job_run_details where start_time < now()-interval '14 days'
    and jobid in (select jobid from cron.job where jobname in ('agentstreet-x402-ingest','agentstreet-x402-retention'));
$job$);

commit;
