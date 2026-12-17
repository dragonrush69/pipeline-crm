-- =============================================================================
-- Prospects, customers and leads as contacts.
-- Features: F-010 F-011 F-013 F-015 F-021 F-072 F-073   Decisions: D-022 D-023 D-024 D-026
-- The old `leads` table stays until it is retired in a later migration (D-024).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- New admin-managed lists (F-072, F-073)
-- -----------------------------------------------------------------------------
alter table public.option_values drop constraint option_values_list_key_check;
alter table public.option_values add constraint option_values_list_key_check
  check (list_key in ('company_size', 'lead_source', 'unqualified_reason', 'loss_reason'));

insert into public.option_values (list_key, label, position) values
  ('lead_source', 'Website', 1), ('lead_source', 'Referral', 2), ('lead_source', 'Event', 3),
  ('lead_source', 'Outbound', 4), ('lead_source', 'Other', 5),
  ('unqualified_reason', 'No budget', 1), ('unqualified_reason', 'No need', 2),
  ('unqualified_reason', 'Wrong contact', 3), ('unqualified_reason', 'Went with a competitor', 4),
  ('unqualified_reason', 'No response', 5), ('unqualified_reason', 'Other', 6),
  ('loss_reason', 'No budget', 1), ('loss_reason', 'No need', 2), ('loss_reason', 'Wrong contact', 3),
  ('loss_reason', 'Went with a competitor', 4), ('loss_reason', 'No response', 5), ('loss_reason', 'Other', 6);

-- -----------------------------------------------------------------------------
-- Prospect / Customer (F-015) and lead status (F-011)
-- -----------------------------------------------------------------------------
create type public.party_type as enum ('prospect', 'customer');
create type public.lead_stage as enum ('new', 'contacted', 'qualified', 'unqualified');

alter table public.companies add column type public.party_type not null default 'prospect';

alter table public.contacts
  add column type                  public.party_type not null default 'prospect',
  add column lead_status           public.lead_stage,          -- null = not (or no longer) a lead
  add column source_id             uuid references public.option_values (id) on delete restrict,
  add column unqualified_reason_id uuid references public.option_values (id) on delete restrict,
  add column unqualified_notes     text check (length(unqualified_notes) <= 2000),
  add column lead_status_changed_at timestamptz,
  -- F-010: a lead needs a way to reach them
  add constraint contacts_lead_contact_method check (lead_status is null or email is not null or phone is not null),
  -- F-011: unqualified needs a reason
  add constraint contacts_unqualified_reason check (lead_status is distinct from 'unqualified' or unqualified_reason_id is not null),
  -- Only prospects are leads
  add constraint contacts_lead_is_prospect check (lead_status is null or type = 'prospect');

create index on public.contacts (lead_status) where lead_status is not null;
create index on public.contacts (type);
create index on public.contacts (source_id);
create index on public.companies (type);

-- Option fields must use the right list; retired options can't be newly picked (F-070).
create function private.check_option(p_id uuid, p_list text) returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if p_id is not null and not exists (
    select 1 from public.option_values where id = p_id and list_key = p_list and is_active) then
    raise exception 'Pick a % from the list', replace(p_list, '_', ' ') using errcode = '23514';
  end if;
end $$;

-- Contact rules: option lists, reason cleared when no longer unqualified, status timestamp,
-- and only admins change Prospect/Customer by hand (F-015). Automatic changes (F-036) set
-- app.party_type_change = 'on' inside a trusted function.
create function private.contact_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.source_id is distinct from old.source_id then
    perform private.check_option(new.source_id, 'lead_source');
  end if;
  if tg_op = 'INSERT' or new.unqualified_reason_id is distinct from old.unqualified_reason_id then
    perform private.check_option(new.unqualified_reason_id, 'unqualified_reason');
  end if;

  if new.lead_status is distinct from 'unqualified' then
    new.unqualified_reason_id := null;
    new.unqualified_notes := null;
  end if;
  if tg_op = 'INSERT' or new.lead_status is distinct from old.lead_status then
    new.lead_status_changed_at := case when new.lead_status is null then null else now() end;
  end if;

  if tg_op = 'UPDATE' and new.type is distinct from old.type
     and auth.uid() is not null and not private.is_admin()
     and coalesce(current_setting('app.party_type_change', true), '') <> 'on' then
    raise exception 'Only admins can change Prospect or Customer' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and new.type = 'customer' and auth.uid() is not null and not private.is_admin() then
    new.type := 'prospect';
  end if;
  return new;
end $$;

create trigger contacts_rules before insert or update on public.contacts
  for each row execute function private.contact_rules();

create function private.company_type_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and new.type is distinct from old.type
     and auth.uid() is not null and not private.is_admin()
     and coalesce(current_setting('app.party_type_change', true), '') <> 'on' then
    raise exception 'Only admins can change Prospect or Customer' using errcode = '42501';
  end if;
  if tg_op = 'INSERT' and new.type = 'customer' and auth.uid() is not null and not private.is_admin() then
    new.type := 'prospect';
  end if;
  return new;
end $$;

create trigger companies_type_rules before insert or update of type on public.companies
  for each row execute function private.company_type_rules();

-- -----------------------------------------------------------------------------
-- F-013: duplicate warning. Checks every contact (not just the ones the caller can see),
-- so two reps don't chase the same person, but reveals only name, owner and whether
-- the caller can open the record.
-- -----------------------------------------------------------------------------
create function public.find_duplicate_contacts(p_email text, p_exclude uuid default null)
returns table (id uuid, full_name text, owner_name text, can_open boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_active_user() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  return query
    select c.id,
           trim(c.first_name || ' ' || c.last_name),
           coalesce(p.full_name, p.email::text),
           private.can_read(c.owner_id, c.team_id)
      from public.contacts c
      join public.profiles p on p.id = c.owner_id
     where c.deleted_at is null
       and nullif(trim(p_email), '') is not null
       and lower(c.email::text) = lower(trim(p_email))
       and c.id is distinct from p_exclude
     limit 5;
end $$;

revoke execute on function public.find_duplicate_contacts(text, uuid) from public, anon;
grant execute on function public.find_duplicate_contacts(text, uuid) to authenticated;
revoke execute on function private.check_option(uuid, text) from public;
grant execute on function private.check_option(uuid, text) to authenticated;
