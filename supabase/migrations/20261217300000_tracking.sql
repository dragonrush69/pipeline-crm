-- =============================================================================
-- Tracking: activities follow their record, timeline events, next step,
-- Going cold. Features: F-040 F-041 F-043 F-044 F-050 F-075   Decision: D-027
-- =============================================================================

-- -----------------------------------------------------------------------------
-- F-040 / D-027: an activity belongs to the record it's about, so everyone who
-- can see the record sees its history. `logged_by` keeps who logged it.
-- -----------------------------------------------------------------------------
alter table public.activities add column logged_by uuid references public.profiles (id) default auth.uid();
update public.activities set logged_by = owner_id where logged_by is null;
create index on public.activities (contact_id, occurred_at desc);
create index on public.activities (company_id, occurred_at desc);
create index on public.tasks (contact_id, status, due_at);
create index on public.tasks (company_id, status, due_at);

-- Runs before *_owner_team (triggers fire in name order), which then sets the team from the owner.
create function private.inherit_record_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_company uuid;
begin
  if new.contact_id is not null then
    select owner_id, company_id into v_owner, v_company from public.contacts where id = new.contact_id;
    -- A contact's activity also shows on its company's timeline.
    new.company_id := coalesce(new.company_id, v_company);
  end if;
  if v_owner is null and new.company_id is not null then
    select owner_id into v_owner from public.companies where id = new.company_id;
  end if;
  if tg_table_name = 'activities' then
    if tg_op = 'INSERT' then
      new.logged_by := coalesce(auth.uid(), new.logged_by, new.owner_id);
    else
      new.logged_by := old.logged_by;  -- can't be rewritten
    end if;
    new.owner_id := coalesce(v_owner, new.owner_id);
  end if;
  return new;
end $$;

create trigger activities_inherit before insert or update on public.activities
  for each row execute function private.inherit_record_owner();
-- Tasks keep their assignee as owner; they only pick up the contact's company.
create trigger tasks_inherit before insert or update of contact_id on public.tasks
  for each row execute function private.inherit_record_owner();

-- F-040: activities are about contacts and companies now (leads are contacts, D-024).
alter table public.activities add constraint activities_duration_range check (duration_minutes is null or duration_minutes <= 1440);
alter table public.activities add constraint activities_text_lengths
  check (length(subject) <= 200 and length(coalesce(details, '')) <= 5000 and length(coalesce(outcome, '')) <= 200);
alter table public.tasks add constraint tasks_title_length check (length(title) <= 200);

-- -----------------------------------------------------------------------------
-- F-041: key changes on the timeline. Written only by triggers; visible to
-- anyone who can see the contact or company it's about.
-- -----------------------------------------------------------------------------
create table public.timeline_events (
  id         uuid primary key default gen_random_uuid(),
  contact_id uuid references public.contacts (id) on delete cascade,
  company_id uuid references public.companies (id) on delete cascade,
  kind       text not null check (kind in ('lead_added', 'lead_status', 'party_type', 'sales_contact', 'linked', 'unlinked', 'company_added')),
  summary    text not null,
  actor_id   uuid references public.profiles (id) default auth.uid(),
  created_at timestamptz not null default now(),
  constraint timeline_events_about check (num_nonnulls(contact_id, company_id) >= 1)
);
create index on public.timeline_events (contact_id, created_at desc);
create index on public.timeline_events (company_id, created_at desc);

alter table public.timeline_events enable row level security;
create policy "timeline: read with the record" on public.timeline_events for select to authenticated using (
  private.is_active_user() and (
    (contact_id is not null and exists (select 1 from public.contacts c where c.id = contact_id))
    or (company_id is not null and exists (select 1 from public.companies co where co.id = company_id))));
revoke insert, update, delete, truncate on public.timeline_events from authenticated;
create trigger timeline_events_audit after insert or update or delete on public.timeline_events
  for each row execute function private.audit();

create function private.person(p_id uuid) returns text
language sql stable security definer set search_path = '' as $$
  select coalesce(nullif(full_name, ''), email::text) from public.profiles where id = p_id
$$;

create function private.lead_label(s public.lead_stage) returns text
language sql immutable set search_path = '' as $$
  select initcap(s::text)
$$;

create function private.contact_events() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_name text := trim(new.first_name || ' ' || new.last_name);
  v_reason text;
begin
  if tg_op = 'INSERT' then
    if new.lead_status is not null then
      insert into public.timeline_events (contact_id, company_id, kind, summary)
      values (new.id, new.company_id, 'lead_added', 'Added as a lead');
    end if;
    return null;
  end if;

  if new.lead_status is distinct from old.lead_status and new.lead_status is not null then
    if new.lead_status = 'unqualified' then
      select label into v_reason from public.option_values where id = new.unqualified_reason_id;
    end if;
    insert into public.timeline_events (contact_id, kind, summary)
    values (new.id, 'lead_status',
            'Lead status: ' || coalesce(private.lead_label(old.lead_status), 'None') || ' → ' || private.lead_label(new.lead_status)
            || coalesce(' (' || v_reason || ')', ''));
  end if;
  if new.type is distinct from old.type then
    insert into public.timeline_events (contact_id, kind, summary)
    values (new.id, 'party_type', 'Now a ' || initcap(new.type::text));
  end if;
  if new.owner_id is distinct from old.owner_id then
    insert into public.timeline_events (contact_id, kind, summary)
    values (new.id, 'sales_contact', 'Sales Contact: ' || coalesce(private.person(old.owner_id), '—') || ' → ' || coalesce(private.person(new.owner_id), '—'));
  end if;
  if new.company_id is distinct from old.company_id then
    if old.company_id is not null then
      insert into public.timeline_events (contact_id, company_id, kind, summary)
      values (new.id, old.company_id, 'unlinked',
              v_name || ' unlinked from ' || (select name from public.companies where id = old.company_id));
    end if;
    if new.company_id is not null then
      insert into public.timeline_events (contact_id, company_id, kind, summary)
      values (new.id, new.company_id, 'linked',
              v_name || ' linked to ' || (select name from public.companies where id = new.company_id));
    end if;
  end if;
  return null;
end $$;

create trigger contacts_timeline after insert or update on public.contacts
  for each row execute function private.contact_events();

create function private.company_events() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.timeline_events (company_id, kind, summary) values (new.id, 'company_added', 'Company added');
    return null;
  end if;
  if new.type is distinct from old.type then
    insert into public.timeline_events (company_id, kind, summary) values (new.id, 'party_type', 'Now a ' || initcap(new.type::text));
  end if;
  if new.owner_id is distinct from old.owner_id then
    insert into public.timeline_events (company_id, kind, summary)
    values (new.id, 'sales_contact', 'Sales Contact: ' || coalesce(private.person(old.owner_id), '—') || ' → ' || coalesce(private.person(new.owner_id), '—'));
  end if;
  return null;
end $$;

create trigger companies_timeline after insert or update on public.companies
  for each row execute function private.company_events();

-- -----------------------------------------------------------------------------
-- F-075: settings admins can change. Only known keys, each with its own rule.
-- -----------------------------------------------------------------------------
create table public.app_settings (
  key        text primary key check (key in ('going_cold_days')),
  value      integer not null,
  updated_at timestamptz not null default now(),
  constraint app_settings_going_cold check (key <> 'going_cold_days' or value between 1 and 90)
);
insert into public.app_settings (key, value) values ('going_cold_days', 14);

alter table public.app_settings enable row level security;
create policy "settings: active users read" on public.app_settings for select to authenticated using (private.is_active_user());
create policy "settings: admins update" on public.app_settings for update to authenticated using (private.is_admin()) with check (private.is_admin());
revoke insert, delete, truncate on public.app_settings from authenticated;
create trigger app_settings_touch before update on public.app_settings
  for each row execute function private.touch_updated_at();
create trigger app_settings_audit after insert or update or delete on public.app_settings
  for each row execute function private.audit();

-- -----------------------------------------------------------------------------
-- F-043 / F-044 / F-014: follow-up facts per contact, selectable as columns
-- (PostgREST computed fields). Security invoker: they only count activities and
-- tasks the caller may see.
-- -----------------------------------------------------------------------------
create function public.last_activity_at(c public.contacts) returns timestamptz
language sql stable set search_path = '' as $$
  select max(a.occurred_at) from public.activities a where a.contact_id = c.id and a.deleted_at is null
$$;

create function public.next_task(c public.contacts) returns setof public.tasks
language sql stable rows 1 set search_path = '' as $$
  select t.* from public.tasks t
   where t.contact_id = c.id and t.status = 'open' and t.deleted_at is null
   order by t.due_at nulls last, t.created_at
   limit 1
$$;

-- Going cold: an open lead with no open task due within N days, or nothing
-- logged for N days (counting from when it was added).
create function public.going_cold(c public.contacts) returns boolean
language sql stable set search_path = '' as $$
  with s as (select coalesce((select value from public.app_settings where key = 'going_cold_days'), 14) as days)
  select c.lead_status in ('new', 'contacted', 'qualified')
     and c.deleted_at is null
     and (
       not exists (select 1 from public.tasks t, s
                    where t.contact_id = c.id and t.status = 'open' and t.deleted_at is null
                      and t.due_at is not null and t.due_at <= now() + make_interval(days => s.days))
       or coalesce(public.last_activity_at(c), c.created_at) < now() - make_interval(days => (select days from s))
     )
$$;

revoke execute on function public.last_activity_at(public.contacts) from public, anon;
revoke execute on function public.next_task(public.contacts) from public, anon;
revoke execute on function public.going_cold(public.contacts) from public, anon;
grant execute on function public.last_activity_at(public.contacts) to authenticated;
grant execute on function public.next_task(public.contacts) to authenticated;
grant execute on function public.going_cold(public.contacts) to authenticated;
revoke execute on function private.inherit_record_owner(), private.contact_events(), private.company_events() from public;
