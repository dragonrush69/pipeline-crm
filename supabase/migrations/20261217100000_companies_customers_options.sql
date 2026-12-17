-- =============================================================================
-- Companies, customers and Miscellaneous Options.
-- Features: F-020 F-021 F-023 F-024 F-025 F-070 F-071   Decisions: D-019 D-020 D-021
-- =============================================================================

-- -----------------------------------------------------------------------------
-- F-070: admin-managed dropdown options (one table for every list, D-021)
-- -----------------------------------------------------------------------------
create table public.option_values (
  id         uuid primary key default gen_random_uuid(),
  list_key   text not null check (list_key in ('company_size')), -- add new lists here
  label      text not null check (length(trim(label)) between 1 and 80),
  position   integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index option_values_list_label_key on public.option_values (list_key, lower(trim(label)));
create index on public.option_values (list_key, position);

insert into public.option_values (list_key, label, position) values
  ('company_size', '1–10',      1),
  ('company_size', '11–50',     2),
  ('company_size', '51–200',    3),
  ('company_size', '201–500',   4),
  ('company_size', '501–1,000', 5),
  ('company_size', '1,001+',    6);

alter table public.option_values enable row level security;
create policy "options: active users read" on public.option_values for select to authenticated
  using (private.is_active_user());
create policy "options: admins add" on public.option_values for insert to authenticated
  with check (private.is_admin());
create policy "options: admins edit" on public.option_values for update to authenticated
  using (private.is_admin()) with check (private.is_admin());
create policy "options: admins delete unused" on public.option_values for delete to authenticated
  using (private.is_admin());
revoke all on public.option_values from anon;

create trigger option_values_touch before update on public.option_values
  for each row execute function private.touch_updated_at();
create trigger option_values_audit after insert or update or delete on public.option_values
  for each row execute function private.audit();

-- -----------------------------------------------------------------------------
-- Companies: size from the dropdown (F-020), primary customer (F-024)
-- -----------------------------------------------------------------------------
alter table public.companies drop column size;
alter table public.companies
  add column size_id uuid references public.option_values (id) on delete restrict,
  add column primary_contact_id uuid references public.contacts (id) on delete set null;
create index on public.companies (size_id);
create index on public.companies (primary_contact_id);

-- Size must come from the company_size list, and a retired option can't be newly picked.
-- Primary customer must be one of the company's own customers.
create function private.company_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.size_id is not null
     and (tg_op = 'INSERT' or new.size_id is distinct from old.size_id)
     and not exists (select 1 from public.option_values
                      where id = new.size_id and list_key = 'company_size' and is_active) then
    raise exception 'Pick a company size from the list' using errcode = '23514';
  end if;

  if new.primary_contact_id is not null
     and (tg_op = 'INSERT' or new.primary_contact_id is distinct from old.primary_contact_id)
     and not exists (select 1 from public.contacts
                      where id = new.primary_contact_id and company_id = new.id and deleted_at is null) then
    raise exception 'The primary customer must be linked to this company' using errcode = '23514';
  end if;
  return new;
end $$;

create trigger companies_rules before insert or update of size_id, primary_contact_id on public.companies
  for each row execute function private.company_rules();

-- -----------------------------------------------------------------------------
-- Customers (contacts): linking rules (F-023)
-- -----------------------------------------------------------------------------

-- You can only link a customer to a company you're allowed to edit.
-- (Skipped when there is no signed-in user, i.e. maintenance by the database owner.)
create function private.contact_link_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_team  uuid;
begin
  if new.company_id is not null
     and (tg_op = 'INSERT' or new.company_id is distinct from old.company_id)
     and auth.uid() is not null then
    select owner_id, team_id into v_owner, v_team
      from public.companies where id = new.company_id and deleted_at is null;
    if v_owner is null or not private.can_write(v_owner, v_team) then
      raise exception 'You can''t link customers to that company' using errcode = '42501';
    end if;
  end if;
  return new;
end $$;

create trigger contacts_link_rules before insert or update of company_id on public.contacts
  for each row execute function private.contact_link_rules();

-- Unlinking, moving or deleting the primary customer clears it on the old company (F-024).
create function private.clear_primary_customer() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.company_id is not null
     and (new.company_id is distinct from old.company_id or new.deleted_at is not null) then
    update public.companies set primary_contact_id = null
     where id = old.company_id and primary_contact_id = old.id;
  end if;
  return null;
end $$;

create trigger contacts_clear_primary after update of company_id, deleted_at on public.contacts
  for each row execute function private.clear_primary_customer();

-- -----------------------------------------------------------------------------
-- F-071: sales people are invited with a name
-- -----------------------------------------------------------------------------
alter table public.invitations add column full_name text check (length(trim(full_name)) <= 120);

create or replace function private.handle_new_user() returns trigger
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
          coalesce(nullif(trim(v_inv.full_name), ''),
                   new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name'),
          v_inv.role, v_inv.team_id);

  update public.invitations set accepted_at = now() where id = v_inv.id;
  return new;
end $$;

-- Pick list for the Sales Contact field (F-025): active sales reps and managers.
create view public.sales_people with (security_invoker = true) as
  select p.id, p.full_name, p.email, p.role, p.team_id
    from public.profiles p
   where p.is_active and p.role in ('rep', 'manager');
revoke all on public.sales_people from anon;
grant select on public.sales_people to authenticated;
