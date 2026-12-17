-- =============================================================================
-- Core schema for the Sales Pipeline & CRM.
-- Features: F-001 F-002 F-003 F-004 F-010 F-011 F-012 F-020 F-021 F-022
--           F-030 F-031 F-033 F-040 F-050 F-090 F-092
-- Security: S-02 S-03 S-04 S-22 (see docs/SECURITY.md)
--
-- Rule of the house: every table has Row Level Security turned on and denies by
-- default. Access is granted only through the policies below.
-- =============================================================================

create extension if not exists citext with schema extensions;

-- Helper functions live in a schema the API does not expose.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Types
-- -----------------------------------------------------------------------------
create type public.app_role      as enum ('admin', 'manager', 'rep', 'viewer');
create type public.lead_status   as enum ('new', 'contacted', 'qualified', 'unqualified', 'converted');
create type public.lead_source   as enum ('web', 'referral', 'event', 'outbound', 'other');
create type public.activity_type as enum ('call', 'email', 'meeting', 'note');
create type public.task_status   as enum ('open', 'done');
create type public.task_priority as enum ('low', 'normal', 'high');
create type public.stage_kind    as enum ('open', 'won', 'lost');

-- -----------------------------------------------------------------------------
-- Users, teams, invitations (F-001, F-002, F-004)
-- -----------------------------------------------------------------------------
create table public.teams (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (length(trim(name)) > 0),
  created_at timestamptz not null default now()
);

-- S-02: the role lives here, editable only by admins, never in user_metadata.
create table public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  email      extensions.citext not null unique,
  full_name  text,
  role       public.app_role not null default 'rep',
  team_id    uuid references public.teams (id) on delete set null,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.invitations (
  id          uuid primary key default gen_random_uuid(),
  email       extensions.citext not null unique
              check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.app_role not null default 'rep',
  team_id     uuid references public.teams (id) on delete set null,
  invited_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  accepted_at timestamptz
);

-- -----------------------------------------------------------------------------
-- Pipeline stages (F-030)
-- -----------------------------------------------------------------------------
create table public.pipeline_stages (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (length(trim(name)) > 0),
  position    integer not null,
  probability integer not null check (probability between 0 and 100),
  kind        public.stage_kind not null default 'open',
  created_at  timestamptz not null default now(),
  constraint pipeline_stages_position_key unique (position) deferrable initially deferred
);

insert into public.pipeline_stages (name, position, probability, kind) values
  ('Qualification', 1, 10,  'open'),
  ('Discovery',     2, 25,  'open'),
  ('Proposal',      3, 50,  'open'),
  ('Negotiation',   4, 75,  'open'),
  ('Closed Won',    5, 100, 'won'),
  ('Closed Lost',   6, 0,   'lost');

-- -----------------------------------------------------------------------------
-- Business records. Every one has an owner, a team (derived from the owner by
-- trigger, never set by the client) and a soft-delete marker (F-092).
-- -----------------------------------------------------------------------------
create table public.companies (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (length(trim(name)) > 0),
  website    text,
  industry   text,
  size       text,
  address    text,
  notes      text,
  owner_id   uuid not null default auth.uid() references public.profiles (id),
  team_id    uuid references public.teams (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.contacts (
  id         uuid primary key default gen_random_uuid(),
  first_name text not null check (length(trim(first_name)) > 0),
  last_name  text not null default '',
  job_title  text,
  email      extensions.citext check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone      text check (phone ~ '^[0-9+()\-.\s]{7,20}$'),
  company_id uuid references public.companies (id) on delete set null,
  notes      text,
  owner_id   uuid not null default auth.uid() references public.profiles (id),
  team_id    uuid references public.teams (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.deals (
  id                  uuid primary key default gen_random_uuid(),
  name                text not null check (length(trim(name)) > 0),
  company_id          uuid references public.companies (id) on delete set null,
  contact_id          uuid references public.contacts (id) on delete set null,
  value               numeric(14, 2) not null default 0 check (value >= 0),
  expected_close_date date,
  stage_id            uuid not null references public.pipeline_stages (id) on delete restrict,
  lost_reason         text,
  closed_at           timestamptz,
  notes               text,
  owner_id            uuid not null default auth.uid() references public.profiles (id),
  team_id             uuid references public.teams (id),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz
);

create table public.leads (
  id                   uuid primary key default gen_random_uuid(),
  name                 text not null check (length(trim(name)) > 0),
  company_name         text,
  email                extensions.citext check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone                text check (phone ~ '^[0-9+()\-.\s]{7,20}$'),
  source               public.lead_source not null default 'other',
  status               public.lead_status not null default 'new',
  unqualified_reason   text,
  notes                text,
  converted_at         timestamptz,
  converted_contact_id uuid references public.contacts (id) on delete set null,
  converted_company_id uuid references public.companies (id) on delete set null,
  converted_deal_id    uuid references public.deals (id) on delete set null,
  owner_id             uuid not null default auth.uid() references public.profiles (id),
  team_id              uuid references public.teams (id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz,
  -- F-010: email or phone is required
  constraint leads_contact_method check (email is not null or phone is not null),
  -- F-011: unqualified needs a reason
  constraint leads_unqualified_reason check (
    status <> 'unqualified' or nullif(trim(unqualified_reason), '') is not null),
  -- F-012: "converted" only ever set together with a conversion date
  constraint leads_converted_consistent check ((status = 'converted') = (converted_at is not null))
);

create table public.activities (
  id               uuid primary key default gen_random_uuid(),
  type             public.activity_type not null,
  subject          text not null check (length(trim(subject)) > 0),
  details          text,
  occurred_at      timestamptz not null default now(),
  duration_minutes integer check (
    duration_minutes is null or (duration_minutes >= 0 and type in ('call', 'meeting'))),
  outcome          text,
  lead_id          uuid references public.leads (id) on delete cascade,
  contact_id       uuid references public.contacts (id) on delete cascade,
  company_id       uuid references public.companies (id) on delete cascade,
  deal_id          uuid references public.deals (id) on delete cascade,
  owner_id         uuid not null default auth.uid() references public.profiles (id),
  team_id          uuid references public.teams (id),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  deleted_at       timestamptz,
  -- F-040: an activity always belongs to something
  constraint activities_linked check (num_nonnulls(lead_id, contact_id, company_id, deal_id) >= 1)
);

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (length(trim(title)) > 0),
  due_at       timestamptz,
  priority     public.task_priority not null default 'normal',
  status       public.task_status not null default 'open',
  completed_at timestamptz,
  lead_id      uuid references public.leads (id) on delete cascade,
  contact_id   uuid references public.contacts (id) on delete cascade,
  company_id   uuid references public.companies (id) on delete cascade,
  deal_id      uuid references public.deals (id) on delete cascade,
  owner_id     uuid not null default auth.uid() references public.profiles (id), -- the assignee
  team_id      uuid references public.teams (id),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  deleted_at   timestamptz
);

-- F-090: append-only audit log
create table public.audit_log (
  id          bigint generated always as identity primary key,
  occurred_at timestamptz not null default now(),
  actor_id    uuid,
  action      text not null,
  table_name  text,
  record_id   uuid,
  old_data    jsonb,
  new_data    jsonb
);

-- Indexes for ownership checks and foreign keys
create index on public.companies  (owner_id);  create index on public.companies  (team_id);
create index on public.contacts   (owner_id);  create index on public.contacts   (team_id);  create index on public.contacts (company_id);
create index on public.deals      (owner_id);  create index on public.deals      (team_id);  create index on public.deals (stage_id);
create index on public.deals      (company_id); create index on public.deals     (contact_id);
create index on public.leads      (owner_id);  create index on public.leads      (team_id);  create index on public.leads (status);
create index on public.activities (owner_id);  create index on public.activities (team_id);
create index on public.activities (lead_id);   create index on public.activities (contact_id);
create index on public.activities (company_id); create index on public.activities (deal_id);
create index on public.tasks      (owner_id, status, due_at); create index on public.tasks (team_id);
create index on public.audit_log  (table_name, record_id);
create index on public.contacts   (email);     create index on public.leads (email);

-- -----------------------------------------------------------------------------
-- Who is asking? (F-003). Inactive users get NULL, which every policy treats
-- as "no access" (S-04).
-- -----------------------------------------------------------------------------
create function private.current_user_role() returns public.app_role
language sql stable security definer set search_path = '' as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

create function private.current_user_team() returns uuid
language sql stable security definer set search_path = '' as $$
  select team_id from public.profiles where id = auth.uid() and is_active
$$;

-- Read: admin all; manager and viewer their team (plus own); rep own.
create function private.can_read(p_owner uuid, p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    case private.current_user_role()
      when 'admin'   then true
      when 'manager' then p_owner = auth.uid() or p_team = private.current_user_team()
      when 'viewer'  then p_owner = auth.uid() or p_team = private.current_user_team()
      when 'rep'     then p_owner = auth.uid()
    end, false)
$$;

-- Write: admin all; manager their team; rep own; viewer nothing.
create function private.can_write(p_owner uuid, p_team uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    case private.current_user_role()
      when 'admin'   then true
      when 'manager' then p_owner = auth.uid() or p_team = private.current_user_team()
      when 'rep'     then p_owner = auth.uid()
    end, false)
$$;

create function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.current_user_role() = 'admin', false)
$$;

create function private.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.current_user_role() is not null
$$;

revoke all on all functions in schema private from public;
grant execute on all functions in schema private to authenticated;

-- -----------------------------------------------------------------------------
-- Triggers
-- -----------------------------------------------------------------------------

-- Owner defaults to the current user; team always follows the owner; keep updated_at.
create function private.set_owner_team() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.owner_id is null then
    new.owner_id := auth.uid();
  end if;
  new.team_id := (select team_id from public.profiles where id = new.owner_id);
  if tg_op = 'UPDATE' then
    new.updated_at := now();
  end if;
  return new;
end $$;

-- F-001: only invited people get an account. Raising here makes sign-up fail,
-- so no user record is created for an uninvited Google account.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_inv public.invitations;
begin
  select * into v_inv from public.invitations
   where lower(email::text) = lower(new.email) and accepted_at is null;
  if not found then
    raise exception 'access not granted' using errcode = '42501';
  end if;

  insert into public.profiles (id, email, full_name, role, team_id)
  values (new.id, new.email,
          coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
          v_inv.role, v_inv.team_id);

  update public.invitations set accepted_at = now() where id = v_inv.id;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- F-031 / F-033: closed deals record when they closed; lost deals need a reason.
create function private.deal_stage_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.stage_kind;
begin
  select kind into v_kind from public.pipeline_stages where id = new.stage_id;
  if v_kind = 'lost' and nullif(trim(new.lost_reason), '') is null then
    raise exception 'A loss reason is required when a deal is lost' using errcode = '23514';
  end if;
  if v_kind = 'open' then
    new.closed_at := null;
    new.lost_reason := null;
  elsif tg_op = 'INSERT' or old.stage_id is distinct from new.stage_id then
    new.closed_at := now();
  end if;
  return new;
end $$;

-- F-012: a converted lead is read-only (only soft delete / restore allowed).
create function private.lead_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.converted_at is not null
     and (to_jsonb(new) - 'deleted_at' - 'updated_at') <> (to_jsonb(old) - 'deleted_at' - 'updated_at') then
    raise exception 'Converted leads are read-only' using errcode = '42501';
  end if;
  return new;
end $$;

-- F-050: keep completed_at in step with status.
create function private.task_rules() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'done' and new.completed_at is null then
    new.completed_at := now();
  elsif new.status = 'open' then
    new.completed_at := null;
  end if;
  return new;
end $$;

-- F-090: who changed what, with before and after values.
create function private.audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  v_new jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  insert into public.audit_log (actor_id, action, table_name, record_id, old_data, new_data)
  values (auth.uid(), lower(tg_op), tg_table_name,
          coalesce((v_new ->> 'id'), (v_old ->> 'id'))::uuid, v_old, v_new);
  return null;
end $$;

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();

-- Attach ownership + audit triggers to every business table
do $$
declare
  t text;
begin
  foreach t in array array['companies', 'contacts', 'deals', 'leads', 'activities', 'tasks'] loop
    execute format('create trigger %I_owner_team before insert or update on public.%I
                    for each row execute function private.set_owner_team()', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function private.audit()', t, t);
  end loop;
  foreach t in array array['profiles', 'teams', 'invitations', 'pipeline_stages'] loop
    execute format('create trigger %I_audit after insert or update or delete on public.%I
                    for each row execute function private.audit()', t, t);
  end loop;
end $$;

create trigger deals_stage_rules before insert or update of stage_id, lost_reason on public.deals
  for each row execute function private.deal_stage_rules();
create trigger leads_rules before update on public.leads
  for each row execute function private.lead_rules();
create trigger tasks_rules before insert or update of status on public.tasks
  for each row execute function private.task_rules();

-- -----------------------------------------------------------------------------
-- Row Level Security (S-03): on for every table, deny by default.
-- -----------------------------------------------------------------------------
alter table public.teams           enable row level security;
alter table public.profiles        enable row level security;
alter table public.invitations     enable row level security;
alter table public.pipeline_stages enable row level security;
alter table public.companies       enable row level security;
alter table public.contacts        enable row level security;
alter table public.deals           enable row level security;
alter table public.leads           enable row level security;
alter table public.activities      enable row level security;
alter table public.tasks           enable row level security;
alter table public.audit_log       enable row level security;

-- Nothing is available to signed-out visitors.
revoke all on all tables    in schema public from anon;
revoke all on all sequences in schema public from anon;
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Reference data: any active user reads, only admins change.
create policy "teams: active users read"  on public.teams for select to authenticated using (private.is_active_user());
create policy "teams: admins manage"      on public.teams for all    to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "stages: active users read" on public.pipeline_stages for select to authenticated using (private.is_active_user());
create policy "stages: admins manage"     on public.pipeline_stages for all    to authenticated using (private.is_admin()) with check (private.is_admin());

-- Profiles: colleagues' names are visible to active users; only admins change
-- roles, teams or status (S-02). Profiles are created by the sign-up trigger only.
create policy "profiles: active users read" on public.profiles for select to authenticated using (private.is_active_user());
create policy "profiles: admins update"     on public.profiles for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy "invitations: admins manage" on public.invitations for all to authenticated using (private.is_admin()) with check (private.is_admin());

-- Audit log: admins read; nobody writes through the API (the trigger does).
create policy "audit: admins read" on public.audit_log for select to authenticated using (private.is_admin());
revoke insert, update, delete, truncate on public.audit_log from authenticated;

-- Business records (F-003 role table)
do $$
declare
  t text;
begin
  foreach t in array array['companies', 'contacts', 'deals', 'leads', 'activities', 'tasks'] loop
    execute format($p$create policy "%1$s: read by role" on public.%1$I for select to authenticated
      using (private.can_read(owner_id, team_id) and (deleted_at is null or private.is_admin()))$p$, t);
    execute format($p$create policy "%1$s: create by role" on public.%1$I for insert to authenticated
      with check (private.can_write(owner_id, team_id) and deleted_at is null)$p$, t);
    execute format($p$create policy "%1$s: edit by role" on public.%1$I for update to authenticated
      using (private.can_write(owner_id, team_id) and (deleted_at is null or private.is_admin()))
      with check (private.can_write(owner_id, team_id) and (deleted_at is null or private.is_admin()))$p$, t);
    execute format($p$create policy "%1$s: admins hard delete" on public.%1$I for delete to authenticated
      using (private.is_admin())$p$, t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- API functions
-- -----------------------------------------------------------------------------
revoke execute on all functions in schema public from public, anon;
alter default privileges in schema public revoke execute on functions from public, anon;

-- F-092: soft delete. Runs as definer so the row can leave the user's view, but
-- checks the caller's write permission first.
create function public.soft_delete_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_team  uuid;
begin
  if p_table not in ('companies', 'contacts', 'deals', 'leads', 'activities', 'tasks') then
    raise exception 'Unknown record type' using errcode = '22023';
  end if;
  execute format('select owner_id, team_id from public.%I where id = $1 and deleted_at is null', p_table)
    into v_owner, v_team using p_id;
  if v_owner is null or not private.can_write(v_owner, v_team) then
    raise exception 'Record not found or not allowed' using errcode = '42501';
  end if;
  execute format('update public.%I set deleted_at = now() where id = $1', p_table) using p_id;
end $$;

create function public.restore_record(p_table text, p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then
    raise exception 'Only admins can restore records' using errcode = '42501';
  end if;
  if p_table not in ('companies', 'contacts', 'deals', 'leads', 'activities', 'tasks') then
    raise exception 'Unknown record type' using errcode = '22023';
  end if;
  execute format('update public.%I set deleted_at = null where id = $1', p_table) using p_id;
end $$;

-- F-012: convert a qualified lead. Runs as the caller, so RLS applies throughout.
create function public.convert_lead(
  p_lead_id     uuid,
  p_company_id  uuid    default null,
  p_create_deal boolean default false,
  p_deal_name   text    default null,
  p_deal_value  numeric default 0
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  v_lead    public.leads;
  v_company uuid := p_company_id;
  v_contact uuid;
  v_deal    uuid;
  v_stage   uuid;
begin
  select * into v_lead from public.leads where id = p_lead_id and deleted_at is null for update;
  if not found then
    raise exception 'Lead not found' using errcode = 'P0002';
  end if;
  if v_lead.status <> 'qualified' then
    raise exception 'Only qualified leads can be converted' using errcode = '23514';
  end if;

  if v_company is null then
    insert into public.companies (name, owner_id)
    values (coalesce(nullif(trim(v_lead.company_name), ''), v_lead.name), v_lead.owner_id)
    returning id into v_company;
  end if;

  insert into public.contacts (first_name, last_name, email, phone, company_id, owner_id)
  values (split_part(trim(v_lead.name), ' ', 1),
          trim(substr(trim(v_lead.name), length(split_part(trim(v_lead.name), ' ', 1)) + 1)),
          v_lead.email, v_lead.phone, v_company, v_lead.owner_id)
  returning id into v_contact;

  if p_create_deal then
    select id into v_stage from public.pipeline_stages where kind = 'open' order by position limit 1;
    insert into public.deals (name, company_id, contact_id, value, stage_id, owner_id)
    values (coalesce(nullif(trim(p_deal_name), ''), v_lead.name), v_company, v_contact,
            coalesce(p_deal_value, 0), v_stage, v_lead.owner_id)
    returning id into v_deal;
  end if;

  update public.activities
     set contact_id = v_contact, company_id = coalesce(company_id, v_company), deal_id = coalesce(deal_id, v_deal)
   where lead_id = p_lead_id;
  update public.tasks
     set contact_id = v_contact, company_id = coalesce(company_id, v_company), deal_id = coalesce(deal_id, v_deal)
   where lead_id = p_lead_id;

  update public.leads
     set status = 'converted', converted_at = now(),
         converted_contact_id = v_contact, converted_company_id = v_company, converted_deal_id = v_deal
   where id = p_lead_id;

  return jsonb_build_object('contact_id', v_contact, 'company_id', v_company, 'deal_id', v_deal);
end $$;

-- F-062 / F-090: the app records exports and sign-ins here.
create function public.log_event(p_action text, p_details jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_action not in ('export', 'sign_in') then
    raise exception 'Unknown event' using errcode = '22023';
  end if;
  if not private.is_active_user() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  insert into public.audit_log (actor_id, action, new_data) values (auth.uid(), p_action, p_details);
end $$;

-- Supabase's default privileges grant EXECUTE to anon on new functions; take it back (S-03).
revoke execute on all functions in schema public from public, anon;
grant execute on function public.soft_delete_record(text, uuid) to authenticated;
grant execute on function public.restore_record(text, uuid)     to authenticated;
grant execute on function public.convert_lead(uuid, uuid, boolean, text, numeric) to authenticated;
grant execute on function public.log_event(text, jsonb)          to authenticated;
