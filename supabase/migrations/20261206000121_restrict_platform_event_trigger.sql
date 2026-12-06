-- Supabase provisions this function for the ensure_rls DDL event trigger.
-- The trigger continues to execute with its configured owner privileges.
do $$
begin
  if exists (
    select 1
    from pg_proc
    where oid = to_regprocedure('public.rls_auto_enable()')
      and prorettype = 'event_trigger'::regtype
  ) then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;
