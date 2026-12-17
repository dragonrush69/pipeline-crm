-- LOCAL / CI ONLY. Made-up test data (S-33). Never run against staging or production.
-- Test users sign in with email + password, which is enabled only in local Supabase.
-- Their shared password is in .env.example as E2E_TEST_PASSWORD.

insert into public.teams (id, name) values
  ('00000000-0000-0000-0000-0000000000a1', 'East'),
  ('00000000-0000-0000-0000-0000000000b1', 'West');

insert into public.invitations (email, role, team_id) values
  ('admin@example.test',   'admin',   '00000000-0000-0000-0000-0000000000a1'),
  ('manager@example.test', 'manager', '00000000-0000-0000-0000-0000000000a1'),
  ('rep@example.test',     'rep',     '00000000-0000-0000-0000-0000000000a1'),
  ('rep2@example.test',    'rep',     '00000000-0000-0000-0000-0000000000a1'),
  ('viewer@example.test',  'viewer',  '00000000-0000-0000-0000-0000000000a1'),
  ('west@example.test',    'rep',     '00000000-0000-0000-0000-0000000000b1');

do $$
declare
  u record;
begin
  for u in select * from (values
    ('10000000-0000-0000-0000-000000000001'::uuid, 'admin@example.test',   'Alex Admin'),
    ('10000000-0000-0000-0000-000000000002'::uuid, 'manager@example.test', 'Morgan Manager'),
    ('10000000-0000-0000-0000-000000000003'::uuid, 'rep@example.test',     'Dan Rep'),
    ('10000000-0000-0000-0000-000000000004'::uuid, 'rep2@example.test',    'Sam Second'),
    ('10000000-0000-0000-0000-000000000005'::uuid, 'viewer@example.test',  'Vic Viewer'),
    ('10000000-0000-0000-0000-000000000006'::uuid, 'west@example.test',    'Wes West')
  ) as t(id, email, full_name) loop
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
            extensions.crypt('LocalTest-Only-2026!', extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}', jsonb_build_object('full_name', u.full_name),
            now(), now(), '', '', '', '');
    insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (gen_random_uuid(), u.id, u.id::text,
            jsonb_build_object('sub', u.id::text, 'email', u.email), 'email', now(), now(), now());
  end loop;
end $$;

-- A little sample data owned by Dan Rep so the screens aren't empty.
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';

insert into public.companies (id, name, industry, owner_id) values
  ('20000000-0000-0000-0000-000000000001', 'Acme Logistics', 'Transport', '10000000-0000-0000-0000-000000000003');

update public.companies
   set size_id = (select id from public.option_values where list_key = 'company_size' and label = '51–200'),
       address = '120 Harbor Way, Oakland, CA 94607', website = 'https://acme.example'
 where id = '20000000-0000-0000-0000-000000000001';

insert into public.contacts (id, first_name, last_name, job_title, email, phone, company_id, owner_id) values
  ('50000000-0000-0000-0000-000000000001', 'Pat', 'Lee', 'Head of Operations', 'pat.lee@acme.example',
   '+1 510 555 0100', '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003'),
  ('50000000-0000-0000-0000-000000000002', 'Chris', 'Moreno', 'Fleet Manager', 'chris@acme.example',
   null, '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003'),
  ('50000000-0000-0000-0000-000000000003', 'Dana', 'Whitfield', 'Consultant', 'dana@whitfield.example',
   null, null, '10000000-0000-0000-0000-000000000003');

update public.companies set primary_contact_id = '50000000-0000-0000-0000-000000000001'
 where id = '20000000-0000-0000-0000-000000000001';

insert into public.companies (id, name, industry, address, size_id, owner_id) values
  ('20000000-0000-0000-0000-000000000002', 'Bluebird Clinics', 'Healthcare', '48 Elm Street, Portland, OR 97205',
   (select id from public.option_values where label = '11–50'), '10000000-0000-0000-0000-000000000003'),
  ('20000000-0000-0000-0000-000000000003', 'Summit Outdoor Co', 'Retail', '900 Ridge Road, Denver, CO 80202',
   (select id from public.option_values where label = '201–500'), '10000000-0000-0000-0000-000000000004');

insert into public.contacts (id, first_name, last_name, job_title, email, company_id, owner_id) values
  ('50000000-0000-0000-0000-000000000004', 'Morgan', 'Price', 'Practice Manager', 'morgan@bluebird.example',
   '20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000003');

-- Sam's customer is added as Sam: you can only link customers to companies you can edit (F-023).
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}';
insert into public.contacts (id, first_name, last_name, job_title, email, company_id, owner_id) values
  ('50000000-0000-0000-0000-000000000005', 'Taylor', 'Brooks', 'Buyer', 'taylor@summit.example',
   '20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000004');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';

update public.companies set primary_contact_id = '50000000-0000-0000-0000-000000000004'
 where id = '20000000-0000-0000-0000-000000000002';

insert into public.leads (name, company_name, email, source, owner_id) values
  ('Jordan Blake', 'Northwind Foods', 'jordan@northwind.example', 'web', '10000000-0000-0000-0000-000000000003');

insert into public.deals (name, company_id, value, stage_id, expected_close_date, owner_id)
select 'Acme fleet tracking', '20000000-0000-0000-0000-000000000001', 48000, id, current_date + 30,
       '10000000-0000-0000-0000-000000000003'
from public.pipeline_stages where name = 'Proposal';

insert into public.tasks (title, due_at, priority, company_id, owner_id) values
  ('Send revised proposal to Acme', now() + interval '2 hours', 'high',
   '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003'),
  ('Chase signed NDA', now() - interval '1 day', 'normal',
   '20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000003');

-- Leads are Prospect contacts at a lead stage (D-024). Dan's:
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';
insert into public.contacts (id, first_name, last_name, job_title, email, phone, company_id, lead_status, source_id, owner_id, created_at)
select v.id::uuid, v.first_name, v.last_name, v.job_title, v.email, v.phone, v.company_id::uuid, v.status::public.lead_stage,
       (select id from public.option_values where list_key = 'lead_source' and label = v.source),
       '10000000-0000-0000-0000-000000000003', now() - (v.age || ' days')::interval
from (values
  ('60000000-0000-0000-0000-000000000001', 'Avery', 'Chen', 'Operations Director', 'avery@northwind.example', null, null, 'new', 'Website', 1),
  ('60000000-0000-0000-0000-000000000002', 'Sofia', 'Ramos', 'Owner', 'sofia@lakeside.example', '+1 503 555 0142', null, 'contacted', 'Referral', 6),
  ('60000000-0000-0000-0000-000000000003', 'Ben', 'Ortiz', 'IT Lead', 'ben@bluebird.example', null, '20000000-0000-0000-0000-000000000002', 'qualified', 'Event', 12)
) as v(id, first_name, last_name, job_title, email, phone, company_id, status, source, age);

insert into public.contacts (id, first_name, last_name, email, lead_status, source_id, unqualified_reason_id, unqualified_notes, owner_id)
values ('60000000-0000-0000-0000-000000000004', 'Priya', 'Shah', 'priya@shah.example', 'unqualified',
        (select id from public.option_values where list_key = 'lead_source' and label = 'Outbound'),
        (select id from public.option_values where list_key = 'unqualified_reason' and label = 'No budget'),
        'Revisit next financial year.', '10000000-0000-0000-0000-000000000003');

-- Sam's lead
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}';
insert into public.contacts (id, first_name, last_name, email, lead_status, source_id, owner_id)
values ('60000000-0000-0000-0000-000000000005', 'Leo', 'Park', 'leo@park.example', 'new',
        (select id from public.option_values where list_key = 'lead_source' and label = 'Website'),
        '10000000-0000-0000-0000-000000000004');

-- Summit Outdoor Co already buys from us (set as admin, F-015).
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001","role":"authenticated"}';
update public.companies set type = 'customer' where id = '20000000-0000-0000-0000-000000000003';
update public.contacts  set type = 'customer' where id = '50000000-0000-0000-0000-000000000005';

-- Activity and next steps (F-040, F-043, F-044), logged by Dan.
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';
insert into public.activities (type, subject, details, outcome, duration_minutes, occurred_at, contact_id) values
  ('call', 'Intro call', 'Runs two shops, interested in a pilot for spring.', 'Interested', 20, now() - interval '2 days', '60000000-0000-0000-0000-000000000002'),
  ('email', 'Sent product overview', null, null, null, now() - interval '3 days', '60000000-0000-0000-0000-000000000002'),
  ('meeting', 'Discovery meeting', 'Needs scheduling for 40 staff across 3 clinics.', 'Good fit', 45, now() - interval '20 days', '60000000-0000-0000-0000-000000000003'),
  ('call', 'Quarterly check-in', null, 'Happy so far', 15, now() - interval '5 days', '50000000-0000-0000-0000-000000000001'),
  ('note', 'Prefers email over phone', null, null, null, now() - interval '9 days', '50000000-0000-0000-0000-000000000001');
insert into public.tasks (title, due_at, priority, contact_id) values
  ('Send pricing to Sofia', now() + interval '3 days', 'high', '60000000-0000-0000-0000-000000000002'),
  ('Book a demo with Ben', now() + interval '5 days', 'normal', '60000000-0000-0000-0000-000000000003'),
  ('Renewal reminder for Pat', now() + interval '7 days', 'normal', '50000000-0000-0000-0000-000000000001');

-- Deals (F-031, F-035): Dan's Acme deal gets its contact and a ticked step; a quiet Bluebird deal.
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';
update public.deals set contact_id = '50000000-0000-0000-0000-000000000001', notes = 'Fleet of 120 vans across the Bay Area.',
       close_confidence = 'high'
 where name = 'Acme fleet tracking';
insert into public.deal_steps (deal_id, step_id)
select d.id, s.id from public.deals d, public.sales_steps s join public.pipeline_stages p on p.id = s.stage_id
 where d.name = 'Acme fleet tracking' and p.name = 'Proposal' and s.label = 'Proposal drafted';
insert into public.tasks (title, due_at, deal_id, sales_step_id)
select 'Proposal sent', now() + interval '2 days', d.id, s.id
  from public.deals d, public.sales_steps s join public.pipeline_stages p on p.id = s.stage_id
 where d.name = 'Acme fleet tracking' and p.name = 'Proposal' and s.label = 'Proposal sent';
insert into public.deals (id, name, company_id, contact_id, value, stage_id, expected_close_date, created_at)
select '70000000-0000-0000-0000-000000000002', 'Bluebird clinic scheduling', '20000000-0000-0000-0000-000000000002',
       '50000000-0000-0000-0000-000000000004', 18500, id, current_date + 5, now() - interval '30 days'
  from public.pipeline_stages where name = 'Discovery';

-- Sam won Summit last month.
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004","role":"authenticated"}';
insert into public.deals (name, company_id, contact_id, value, stage_id, expected_close_date)
select 'Summit seasonal staff rota', '20000000-0000-0000-0000-000000000003', '50000000-0000-0000-0000-000000000005', 26000, id, current_date - 20
  from public.pipeline_stages where name = 'Closed Won';

-- Bluebird's close date has slipped twice and confidence dropped (F-037).
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';
update public.deals set expected_close_date = current_date + 10 where id = '70000000-0000-0000-0000-000000000002';
update public.deals set expected_close_date = current_date + 30 where id = '70000000-0000-0000-0000-000000000002';
update public.deals set expected_close_date = current_date + 60, close_confidence = 'low' where id = '70000000-0000-0000-0000-000000000002';

