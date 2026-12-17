-- =============================================================================
-- Deals: loss reasons from the list, sales steps (stage checklists), opening a
-- deal from a qualified lead, Won → Customer, deal timeline and Going cold.
-- Features: F-012 F-031 F-033 F-035 F-036 F-037 F-041 F-044 F-074   Decisions: D-023 D-025 D-029
-- =============================================================================

-- -----------------------------------------------------------------------------
-- F-033 / F-073: a lost deal needs a reason from the admin list; `lost_reason`
-- becomes free-text notes.
-- -----------------------------------------------------------------------------
alter table public.deals add column loss_reason_id uuid references public.option_values (id) on delete restrict;
alter table public.deals add constraint deals_text_lengths
  check (length(name) <= 200 and length(coalesce(notes, '')) <= 5000 and length(coalesce(lost_reason, '')) <= 2000);
create index on public.deals (stage_id);

-- F-037 / D-029: how sure the rep is that the deal lands by its expected close date,
-- and how many times that date has been pushed back.
create type public.close_confidence as enum ('high', 'medium', 'low');
alter table public.deals add column close_confidence public.close_confidence not null default 'medium';
alter table public.deals add column close_date_pushes integer not null default 0 check (close_date_pushes >= 0);

create function private.deal_close_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.close_date_pushes := 0;
  elsif new.expected_close_date > old.expected_close_date then
    new.close_date_pushes := old.close_date_pushes + 1;
  else
    new.close_date_pushes := old.close_date_pushes;  -- only this trigger counts pushes
  end if;
  return new;
end $$;
create trigger deals_close_rules before insert or update on public.deals
  for each row execute function private.deal_close_rules();
create index on public.deals (company_id);
create index on public.deals (contact_id);

create or replace function private.deal_stage_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_kind public.stage_kind;
begin
  select kind into v_kind from public.pipeline_stages where id = new.stage_id;
  if tg_op = 'INSERT' or new.loss_reason_id is distinct from old.loss_reason_id then
    perform private.check_option(new.loss_reason_id, 'loss_reason');
  end if;
  if v_kind = 'lost' and new.loss_reason_id is null then
    raise exception 'A loss reason is required when a deal is lost' using errcode = '23514';
  end if;
  if v_kind = 'open' then
    new.closed_at := null;
    new.lost_reason := null;
    new.loss_reason_id := null;
  elsif v_kind = 'won' then
    new.lost_reason := null;
    new.loss_reason_id := null;
    if tg_op = 'INSERT' or old.stage_id is distinct from new.stage_id then new.closed_at := now(); end if;
  elsif tg_op = 'INSERT' or old.stage_id is distinct from new.stage_id then
    new.closed_at := now();
  end if;
  return new;
end $$;

drop trigger deals_stage_rules on public.deals;
create trigger deals_stage_rules before insert or update of stage_id, lost_reason, loss_reason_id on public.deals
  for each row execute function private.deal_stage_rules();

-- F-031: the deal's contact must belong to the deal's company; a deal with a contact
-- but no company takes the contact's company. You can only attach records you can see.
create function private.deal_link_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_contact_company uuid;
begin
  if new.contact_id is not null and (tg_op = 'INSERT' or new.contact_id is distinct from old.contact_id or new.company_id is distinct from old.company_id) then
    select company_id into v_contact_company from public.contacts where id = new.contact_id and deleted_at is null;
    if not found then
      raise exception 'That contact is not available' using errcode = '23514';
    end if;
    new.company_id := coalesce(new.company_id, v_contact_company);
    if v_contact_company is distinct from new.company_id then
      raise exception 'The deal''s contact must belong to its company' using errcode = '23514';
    end if;
    if auth.uid() is not null and not exists (
      select 1 from public.contacts c where c.id = new.contact_id and private.can_read(c.owner_id, c.team_id)) then
      raise exception 'You can''t use that contact' using errcode = '42501';
    end if;
  end if;
  if new.company_id is not null and auth.uid() is not null
     and (tg_op = 'INSERT' or new.company_id is distinct from old.company_id)
     and not exists (select 1 from public.companies co where co.id = new.company_id and co.deleted_at is null and private.can_read(co.owner_id, co.team_id)) then
    raise exception 'You can''t use that company' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger deals_link_rules before insert or update of contact_id, company_id on public.deals
  for each row execute function private.deal_link_rules();

-- -----------------------------------------------------------------------------
-- Activities and tasks on a deal also show on its contact and company; activities
-- belong to the deal's Sales Contact (D-027).
-- -----------------------------------------------------------------------------
create or replace function private.inherit_record_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid;
  v_company uuid;
  v_contact uuid;
begin
  if new.deal_id is not null then
    select owner_id, company_id, contact_id into v_owner, v_company, v_contact from public.deals where id = new.deal_id;
    new.company_id := coalesce(new.company_id, v_company);
    new.contact_id := coalesce(new.contact_id, v_contact);
  end if;
  if new.contact_id is not null then
    select coalesce(v_owner, owner_id), company_id into v_owner, v_company from public.contacts where id = new.contact_id;
    new.company_id := coalesce(new.company_id, v_company);
  end if;
  if v_owner is null and new.company_id is not null then
    select owner_id into v_owner from public.companies where id = new.company_id;
  end if;
  if tg_table_name = 'activities' then
    if tg_op = 'INSERT' then
      new.logged_by := coalesce(auth.uid(), new.logged_by, new.owner_id);
    else
      new.logged_by := old.logged_by;
    end if;
    new.owner_id := coalesce(v_owner, new.owner_id);
  end if;
  return new;
end $$;

drop trigger tasks_inherit on public.tasks;
create trigger tasks_inherit before insert or update of contact_id, deal_id on public.tasks
  for each row execute function private.inherit_record_owner();
create index on public.activities (deal_id, occurred_at desc);
create index on public.tasks (deal_id, status, due_at);

-- -----------------------------------------------------------------------------
-- F-035 / F-074: sales steps — a checklist per stage, set up by admins.
-- -----------------------------------------------------------------------------
create table public.sales_steps (
  id         uuid primary key default gen_random_uuid(),
  stage_id   uuid not null references public.pipeline_stages (id) on delete cascade,
  label      text not null check (length(trim(label)) between 1 and 120),
  position   integer not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index sales_steps_label_key on public.sales_steps (stage_id, lower(trim(label)));
create index on public.sales_steps (stage_id, position);

alter table public.sales_steps enable row level security;
create policy "sales steps: active users read" on public.sales_steps for select to authenticated using (private.is_active_user());
create policy "sales steps: admins insert" on public.sales_steps for insert to authenticated with check (private.is_admin());
create policy "sales steps: admins update" on public.sales_steps for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy "sales steps: admins delete" on public.sales_steps for delete to authenticated using (private.is_admin());
create trigger sales_steps_touch before update on public.sales_steps for each row execute function private.touch_updated_at();
create trigger sales_steps_audit after insert or update or delete on public.sales_steps for each row execute function private.audit();

-- Steps only make sense on open stages.
create function private.sales_step_rules() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select kind from public.pipeline_stages where id = new.stage_id) <> 'open' then
    raise exception 'Sales steps belong to open stages' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger sales_steps_rules before insert or update of stage_id on public.sales_steps
  for each row execute function private.sales_step_rules();

insert into public.sales_steps (stage_id, label, position)
select s.id, v.label, v.pos
  from (values
    ('Qualification', 'Confirm budget', 1), ('Qualification', 'Confirm who decides', 2),
    ('Discovery', 'Arrange discovery meeting', 1), ('Discovery', 'Meeting held', 2), ('Discovery', 'Needs confirmed', 3),
    ('Proposal', 'Proposal drafted', 1), ('Proposal', 'Proposal sent', 2), ('Proposal', 'Proposal reviewed with client', 3),
    ('Negotiation', 'Pricing agreed', 1), ('Negotiation', 'Contract sent', 2), ('Negotiation', 'Contract signed', 3)
  ) as v(stage, label, pos)
  join public.pipeline_stages s on s.name = v.stage;

-- Ticked steps on a deal. The label is kept as it was when ticked, so renaming or
-- retiring a step later doesn't rewrite history.
create table public.deal_steps (
  id           uuid primary key default gen_random_uuid(),
  deal_id      uuid not null references public.deals (id) on delete cascade,
  step_id      uuid not null references public.sales_steps (id) on delete restrict,
  label        text not null,
  completed_by uuid references public.profiles (id) default auth.uid(),
  completed_at timestamptz not null default now(),
  constraint deal_steps_once unique (deal_id, step_id)
);
create index on public.deal_steps (deal_id);

alter table public.deal_steps enable row level security;
create policy "deal steps: read with the deal" on public.deal_steps for select to authenticated using (
  private.is_active_user() and exists (select 1 from public.deals d where d.id = deal_id));
create policy "deal steps: tick if you can edit the deal" on public.deal_steps for insert to authenticated with check (
  exists (select 1 from public.deals d where d.id = deal_id and private.can_write(d.owner_id, d.team_id)));
create policy "deal steps: untick if you can edit the deal" on public.deal_steps for delete to authenticated using (
  exists (select 1 from public.deals d where d.id = deal_id and private.can_write(d.owner_id, d.team_id)));
revoke update on public.deal_steps from authenticated;
create trigger deal_steps_audit after insert or update or delete on public.deal_steps for each row execute function private.audit();

create function private.deal_step_fill() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  select label into new.label from public.sales_steps where id = new.step_id;
  new.completed_by := coalesce(auth.uid(), new.completed_by);
  new.completed_at := now();
  return new;
end $$;
create trigger deal_steps_fill before insert on public.deal_steps for each row execute function private.deal_step_fill();

-- A step with a due date is a task (F-035): ticking either one completes both.
alter table public.tasks add column sales_step_id uuid references public.sales_steps (id) on delete set null;
create index on public.tasks (deal_id, sales_step_id) where sales_step_id is not null;

create function private.step_ticked() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.tasks set status = 'done'
   where deal_id = new.deal_id and sales_step_id = new.step_id and status = 'open' and deleted_at is null;
  return null;
end $$;
create trigger deal_steps_complete_tasks after insert on public.deal_steps for each row execute function private.step_ticked();

create function private.step_task_done() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' and new.sales_step_id is not null and new.deal_id is not null then
    insert into public.deal_steps (deal_id, step_id, completed_by) values (new.deal_id, new.sales_step_id, auth.uid())
    on conflict (deal_id, step_id) do nothing;
  end if;
  return null;
end $$;
create trigger tasks_tick_step after update of status on public.tasks for each row execute function private.step_task_done();

-- -----------------------------------------------------------------------------
-- F-041: deal events on the timeline (also shown on its contact and company).
-- -----------------------------------------------------------------------------
alter table public.timeline_events add column deal_id uuid references public.deals (id) on delete cascade;
create index on public.timeline_events (deal_id, created_at desc);
alter table public.timeline_events drop constraint timeline_events_kind_check;
alter table public.timeline_events add constraint timeline_events_kind_check check (kind in (
  'lead_added', 'lead_status', 'party_type', 'sales_contact', 'linked', 'unlinked', 'company_added',
  'deal_opened', 'stage', 'won', 'lost', 'step_done', 'step_undone', 'close_date', 'confidence'));
alter table public.timeline_events drop constraint timeline_events_about;
alter table public.timeline_events add constraint timeline_events_about check (num_nonnulls(contact_id, company_id, deal_id) >= 1);

drop policy "timeline: read with the record" on public.timeline_events;
create policy "timeline: read with the record" on public.timeline_events for select to authenticated using (
  private.is_active_user() and (
    (contact_id is not null and exists (select 1 from public.contacts c where c.id = contact_id))
    or (company_id is not null and exists (select 1 from public.companies co where co.id = company_id))
    or (deal_id is not null and exists (select 1 from public.deals d where d.id = deal_id))));

create function private.deal_events() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_old_stage text;
  v_new_stage text;
  v_kind public.stage_kind;
  v_reason text;
begin
  select name, kind into v_new_stage, v_kind from public.pipeline_stages where id = new.stage_id;
  if tg_op = 'INSERT' then
    insert into public.timeline_events (deal_id, contact_id, company_id, kind, summary)
    values (new.id, new.contact_id, new.company_id, 'deal_opened', 'Deal opened: ' || new.name || ' (' || v_new_stage || ')');
    return null;
  end if;
  if new.stage_id is distinct from old.stage_id then
    select name into v_old_stage from public.pipeline_stages where id = old.stage_id;
    select label into v_reason from public.option_values where id = new.loss_reason_id;
    insert into public.timeline_events (deal_id, contact_id, company_id, kind, summary)
    values (new.id, new.contact_id, new.company_id,
            case v_kind when 'won' then 'won' when 'lost' then 'lost' else 'stage' end,
            case v_kind
              when 'won' then new.name || ' won'
              when 'lost' then new.name || ' lost' || coalesce(' (' || v_reason || ')', '')
              else new.name || ': ' || v_old_stage || ' → ' || v_new_stage
            end);
  end if;
  if new.owner_id is distinct from old.owner_id then
    insert into public.timeline_events (deal_id, kind, summary)
    values (new.id, 'sales_contact', 'Sales Contact: ' || coalesce(private.person(old.owner_id), '—') || ' → ' || coalesce(private.person(new.owner_id), '—'));
  end if;
  if new.expected_close_date is distinct from old.expected_close_date then
    insert into public.timeline_events (deal_id, kind, summary)
    values (new.id, 'close_date', 'Expected close: '
            || coalesce(to_char(old.expected_close_date, 'Mon FMDD, YYYY'), 'not set') || ' → '
            || coalesce(to_char(new.expected_close_date, 'Mon FMDD, YYYY'), 'not set')
            || case when new.expected_close_date > old.expected_close_date then ' (pushed back)'
                    when new.expected_close_date < old.expected_close_date then ' (brought forward)' else '' end);
  end if;
  if new.close_confidence is distinct from old.close_confidence then
    insert into public.timeline_events (deal_id, kind, summary)
    values (new.id, 'confidence', 'Close date confidence: ' || initcap(old.close_confidence::text) || ' → ' || initcap(new.close_confidence::text));
  end if;
  return null;
end $$;
create trigger deals_timeline after insert or update on public.deals for each row execute function private.deal_events();

create function private.deal_step_events() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into public.timeline_events (deal_id, kind, summary) values (new.deal_id, 'step_done', new.label || ' ✓');
    return null;
  end if;
  insert into public.timeline_events (deal_id, kind, summary) values (old.deal_id, 'step_undone', old.label || ' unticked');
  return null;
end $$;
create trigger deal_steps_timeline after insert or delete on public.deal_steps for each row execute function private.deal_step_events();

-- -----------------------------------------------------------------------------
-- F-036 / D-023: winning a deal makes its company and all that company's contacts
-- (and the deal's own contact) Customers. Moving it back doesn't undo this.
-- -----------------------------------------------------------------------------
create function private.deal_won() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select kind from public.pipeline_stages where id = new.stage_id) <> 'won' then return null; end if;
  if tg_op = 'UPDATE' and old.stage_id = new.stage_id then return null; end if;
  perform set_config('app.party_type_change', 'on', true);
  if new.company_id is not null then
    update public.companies set type = 'customer' where id = new.company_id and type <> 'customer';
    update public.contacts set type = 'customer', lead_status = null
     where company_id = new.company_id and type <> 'customer' and deleted_at is null;
  end if;
  if new.contact_id is not null then
    update public.contacts set type = 'customer', lead_status = null where id = new.contact_id and type <> 'customer';
  end if;
  perform set_config('app.party_type_change', 'off', true);
  return null;
end $$;
create trigger deals_won after insert or update of stage_id on public.deals for each row execute function private.deal_won();

-- -----------------------------------------------------------------------------
-- F-012: open a deal from a qualified lead. Runs as the caller (RLS applies).
-- The lead leaves the Leads list but stays a Prospect until the deal is won.
-- -----------------------------------------------------------------------------
create function public.open_deal(p_contact uuid, p_name text, p_value numeric, p_company uuid default null,
                                 p_close date default null, p_owner uuid default null)
returns uuid
language plpgsql security invoker set search_path = '' as $$
declare
  v_contact public.contacts;
  v_company uuid;
  v_stage uuid;
  v_deal uuid;
begin
  select * into v_contact from public.contacts where id = p_contact and deleted_at is null;
  if not found then
    raise exception 'That lead is not available' using errcode = '42501';
  end if;
  if v_contact.lead_status is distinct from 'qualified' then
    raise exception 'Only a qualified lead can become a deal' using errcode = '23514';
  end if;
  v_company := coalesce(v_contact.company_id, p_company);
  if v_company is null then
    raise exception 'Pick or add a company for this deal' using errcode = '23514';
  end if;
  if v_contact.company_id is null then
    update public.contacts set company_id = v_company where id = p_contact;
  end if;
  select id into v_stage from public.pipeline_stages where kind = 'open' order by position limit 1;
  insert into public.deals (name, company_id, contact_id, value, expected_close_date, stage_id, owner_id)
  values (p_name, v_company, p_contact, coalesce(p_value, 0), p_close, v_stage, coalesce(p_owner, v_contact.owner_id))
  returning id into v_deal;
  update public.contacts set lead_status = null where id = p_contact;
  return v_deal;
end $$;
revoke execute on function public.open_deal(uuid, text, numeric, uuid, date, uuid) from public, anon;
grant execute on function public.open_deal(uuid, text, numeric, uuid, date, uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- F-044 / F-032: follow-up facts per deal, selectable as columns.
-- -----------------------------------------------------------------------------
create function public.last_activity_at(d public.deals) returns timestamptz
language sql stable set search_path = '' as $$
  select max(a.occurred_at) from public.activities a where a.deal_id = d.id and a.deleted_at is null
$$;

create function public.next_task(d public.deals) returns setof public.tasks
language sql stable rows 1 set search_path = '' as $$
  select t.* from public.tasks t
   where t.deal_id = d.id and t.status = 'open' and t.deleted_at is null
   order by t.due_at nulls last, t.created_at
   limit 1
$$;

create function public.going_cold(d public.deals) returns boolean
language sql stable set search_path = '' as $$
  with s as (select coalesce((select value from public.app_settings where key = 'going_cold_days'), 14) as days)
  select (select kind from public.pipeline_stages where id = d.stage_id) = 'open'
     and d.deleted_at is null
     and (
       not exists (select 1 from public.tasks t, s
                    where t.deal_id = d.id and t.status = 'open' and t.deleted_at is null
                      and t.due_at is not null and t.due_at <= now() + make_interval(days => s.days))
       or coalesce(public.last_activity_at(d), d.created_at) < now() - make_interval(days => (select days from s))
     )
$$;

revoke execute on function public.last_activity_at(public.deals), public.next_task(public.deals), public.going_cold(public.deals) from public, anon;
grant execute on function public.last_activity_at(public.deals), public.next_task(public.deals), public.going_cold(public.deals) to authenticated;
revoke execute on function private.deal_close_rules(), private.deal_link_rules(), private.sales_step_rules(), private.deal_step_fill(), private.step_ticked(),
  private.step_task_done(), private.deal_events(), private.deal_step_events(), private.deal_won() from public;
