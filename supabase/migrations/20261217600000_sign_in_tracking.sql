-- F-094: sign-in tracking.
-- Sign-ins are already written to the audit log by log_event('sign_in'). This adds a daily
-- "opened the app" record and a per-person summary for the admin-only Sign-ins page.
-- No new tables: everything lives in the audit log, which only admins can read and nobody can
-- change (F-090, S-03).

create index if not exists audit_log_people_idx on public.audit_log (action, actor_id, occurred_at desc);

-- Records that the signed-in user opened the app, at most once per day in their own time zone.
-- p_tz is what their browser reports; anything unknown falls back to US Eastern (D-028).
create function public.log_app_open(p_tz text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_tz text := coalesce((select name from pg_catalog.pg_timezone_names where name = p_tz), 'America/New_York');
  v_day_start timestamptz := (date_trunc('day', now() at time zone v_tz)) at time zone v_tz;
begin
  if not private.is_active_user() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- Serialise per person so two tabs opening at once still make one record.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtext('app_open:' || auth.uid()::text));
  if exists (select 1 from public.audit_log
              where action = 'app_open' and actor_id = auth.uid() and occurred_at >= v_day_start) then
    return;
  end if;
  insert into public.audit_log (actor_id, action, new_data)
  values (auth.uid(), 'app_open', pg_catalog.jsonb_build_object('tz', v_tz));
end $$;

-- Each person's last sign-in and last activity (a sign-in or an app open).
-- Security invoker: it reads the audit log as the caller, so only admins get any rows.
create function public.sign_in_summary()
returns table (user_id uuid, last_sign_in timestamptz, last_active timestamptz, sign_ins_30d integer)
language sql stable security invoker set search_path = '' as $$
  select actor_id,
         max(occurred_at) filter (where action = 'sign_in'),
         max(occurred_at),
         (count(*) filter (where action = 'sign_in' and occurred_at > now() - interval '30 days'))::integer
    from public.audit_log
   where action in ('sign_in', 'app_open') and actor_id is not null
   group by actor_id
$$;

revoke execute on function public.log_app_open(text), public.sign_in_summary() from public, anon;
grant execute on function public.log_app_open(text), public.sign_in_summary() to authenticated;
