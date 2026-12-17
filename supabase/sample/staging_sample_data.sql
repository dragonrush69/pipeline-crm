-- Made-up sample data for the staging project, so the screens have something to show (D-031).
-- Every company, person, email address and amount here is invented. No accounts or passwords.
--
-- Everything is owned by the first admin. Every record's id starts with "dddd", so the whole set
-- can be removed with supabase/sample/remove_staging_sample_data.sql.
--
-- Load:  supabase db query --linked -f supabase/sample/staging_sample_data.sql
-- It refuses to run twice.

begin;

-- Act as the first admin, so ownership, audit entries and timelines record a real person.
select set_config('request.jwt.claims', json_build_object('sub', id, 'role', 'authenticated')::text, true)
  from public.profiles where role = 'admin' and is_active order by created_at limit 1;

do $$ begin
  if auth.uid() is null then raise exception 'No active admin to own the sample data. Sign in once first.'; end if;
  if exists (select 1 from public.companies where id::text like 'dddd%') then
    raise exception 'Sample data is already loaded.';
  end if;
end $$;

-- Companies --------------------------------------------------------------------------------------
insert into public.companies (id, name, industry, website, address, size_id, owner_id)
select v.id::uuid, v.name, v.industry, v.website, v.address,
       (select id from public.option_values where list_key = 'company_size' and label = v.size), auth.uid()
from (values
  ('dddd0001-0000-4000-8000-000000000001', 'Harborline Freight',    'Transport',     'https://harborline.example',  '410 Dock Street, Seattle, WA 98104',        '201–500'),
  ('dddd0001-0000-4000-8000-000000000002', 'Maple Grove Dental',    'Healthcare',    'https://maplegrove.example',  '22 Maple Avenue, Columbus, OH 43215',       '11–50'),
  ('dddd0001-0000-4000-8000-000000000003', 'Copperleaf Hotels',     'Hospitality',   'https://copperleaf.example',  '1800 Ocean Drive, Miami, FL 33139',         '501–1,000'),
  ('dddd0001-0000-4000-8000-000000000004', 'Brightpath Learning',   'Education',     'https://brightpath.example',  '75 College Road, Austin, TX 78701',         '51–200'),
  ('dddd0001-0000-4000-8000-000000000005', 'Redwood Builders',      'Construction',  'https://redwood.example',     '9 Timber Lane, Sacramento, CA 95814',       '51–200'),
  ('dddd0001-0000-4000-8000-000000000006', 'Northstar Fitness',     'Leisure',       'https://northstar.example',   '300 Lake Shore Drive, Chicago, IL 60601',   '11–50'),
  ('dddd0001-0000-4000-8000-000000000007', 'Bluewater Marine',      'Manufacturing', 'https://bluewater.example',   '5 Pier Road, Charleston, SC 29401',         '201–500'),
  ('dddd0001-0000-4000-8000-000000000008', 'Cedar & Co Accountants','Professional services', 'https://cedarco.example', '60 Main Street, Boston, MA 02108',     '1–10')
) as v(id, name, industry, website, address, size);

-- Contacts at those companies ----------------------------------------------------------------------
insert into public.contacts (id, first_name, last_name, job_title, email, phone, company_id, owner_id, created_at)
select v.id::uuid, v.first_name, v.last_name, v.job_title, v.email, v.phone, v.company_id::uuid, auth.uid(),
       now() - (v.age || ' days')::interval
from (values
  ('dddd0002-0000-4000-8000-000000000001', 'Rachel', 'Kim',      'Operations Director', 'rachel.kim@harborline.example', '+1 206 555 0131', 'dddd0001-0000-4000-8000-000000000001', 60),
  ('dddd0002-0000-4000-8000-000000000002', 'Marcus', 'Hale',     'Fleet Manager',       'marcus@harborline.example',     null,              'dddd0001-0000-4000-8000-000000000001', 55),
  ('dddd0002-0000-4000-8000-000000000003', 'Ellen',  'Fischer',  'Practice Owner',      'ellen@maplegrove.example',      '+1 614 555 0178', 'dddd0001-0000-4000-8000-000000000002', 45),
  ('dddd0002-0000-4000-8000-000000000004', 'Diego',  'Alvarez',  'Head of Guest Services','diego@copperleaf.example',    '+1 305 555 0110', 'dddd0001-0000-4000-8000-000000000003', 40),
  ('dddd0002-0000-4000-8000-000000000005', 'Hannah', 'Osei',     'Finance Director',    'hannah@copperleaf.example',     null,              'dddd0001-0000-4000-8000-000000000003', 38),
  ('dddd0002-0000-4000-8000-000000000006', 'Tom',    'Becker',   'IT Manager',          'tom@brightpath.example',        '+1 512 555 0190', 'dddd0001-0000-4000-8000-000000000004', 35),
  ('dddd0002-0000-4000-8000-000000000007', 'Grace',  'Liu',      'Project Director',    'grace@redwood.example',         null,              'dddd0001-0000-4000-8000-000000000005', 90),
  ('dddd0002-0000-4000-8000-000000000008', 'Owen',   'Price',    'Procurement Lead',    'owen@bluewater.example',        '+1 843 555 0156', 'dddd0001-0000-4000-8000-000000000007', 70)
) as v(id, first_name, last_name, job_title, email, phone, company_id, age);

update public.companies c set primary_contact_id = p.contact_id::uuid
from (values
  ('dddd0001-0000-4000-8000-000000000001', 'dddd0002-0000-4000-8000-000000000001'),
  ('dddd0001-0000-4000-8000-000000000002', 'dddd0002-0000-4000-8000-000000000003'),
  ('dddd0001-0000-4000-8000-000000000003', 'dddd0002-0000-4000-8000-000000000004'),
  ('dddd0001-0000-4000-8000-000000000004', 'dddd0002-0000-4000-8000-000000000006'),
  ('dddd0001-0000-4000-8000-000000000005', 'dddd0002-0000-4000-8000-000000000007'),
  ('dddd0001-0000-4000-8000-000000000007', 'dddd0002-0000-4000-8000-000000000008')
) as p(company_id, contact_id)
where c.id = p.company_id::uuid;

-- Leads: prospect contacts at each lead stage (F-014) -------------------------------------------
insert into public.contacts (id, first_name, last_name, job_title, email, phone, company_id, lead_status, source_id, owner_id, created_at)
select v.id::uuid, v.first_name, v.last_name, v.job_title, v.email, v.phone, v.company_id::uuid, v.status::public.lead_stage,
       (select id from public.option_values where list_key = 'lead_source' and label = v.source), auth.uid(),
       now() - (v.age || ' days')::interval
from (values
  ('dddd0002-0000-4000-8000-000000000101', 'Nina',   'Patel',   'Studio Manager',  'nina@northstar.example',  '+1 312 555 0123', 'dddd0001-0000-4000-8000-000000000006', 'new',       'Website',  1),
  ('dddd0002-0000-4000-8000-000000000102', 'Sam',    'Wright',  'Partner',         'sam@cedarco.example',     null,              'dddd0001-0000-4000-8000-000000000008', 'new',       'Referral', 3),
  ('dddd0002-0000-4000-8000-000000000103', 'Laura',  'Mendes',  'Owner',           'laura@sunnyside.example', '+1 503 555 0164', null,                                   'contacted', 'Event',    8),
  ('dddd0002-0000-4000-8000-000000000104', 'Jamal',  'Reid',    'COO',             'jamal@fernway.example',   null,              null,                                   'contacted', 'Outbound', 25),
  ('dddd0002-0000-4000-8000-000000000105', 'Chloe',  'Martin',  'Office Manager',  'chloe@cedarco.example',   '+1 617 555 0147', 'dddd0001-0000-4000-8000-000000000008', 'qualified', 'Website',  14)
) as v(id, first_name, last_name, job_title, email, phone, company_id, status, source, age);

insert into public.contacts (id, first_name, last_name, email, lead_status, source_id, unqualified_reason_id, unqualified_notes, owner_id, created_at)
values ('dddd0002-0000-4000-8000-000000000106', 'Victor', 'Hughes', 'victor@hughesco.example', 'unqualified',
        (select id from public.option_values where list_key = 'lead_source' and label = 'Outbound'),
        (select id from public.option_values where list_key = 'unqualified_reason' and label = 'No budget'),
        'Budget frozen until next year.', auth.uid(), now() - interval '30 days');

-- Deals across the pipeline (F-031 – F-037) ------------------------------------------------------
insert into public.deals (id, name, company_id, contact_id, value, stage_id, expected_close_date, close_confidence, notes, owner_id, created_at)
select v.id::uuid, v.name, v.company_id::uuid, v.contact_id::uuid, v.value, (select id from public.pipeline_stages where name = v.stage),
       current_date + v.close_in, v.confidence::public.close_confidence, v.notes, auth.uid(), now() - (v.age || ' days')::interval
from (values
  ('dddd0003-0000-4000-8000-000000000001', 'Harborline route planning',   'dddd0001-0000-4000-8000-000000000001', 'dddd0002-0000-4000-8000-000000000001', 64000, 'Proposal',      21, 'high',   'Wants it live before the spring peak.', 40),
  ('dddd0003-0000-4000-8000-000000000002', 'Maple Grove booking system',  'dddd0001-0000-4000-8000-000000000002', 'dddd0002-0000-4000-8000-000000000003', 12500, 'Discovery',     35, 'medium', null, 20),
  ('dddd0003-0000-4000-8000-000000000003', 'Copperleaf staff scheduling', 'dddd0001-0000-4000-8000-000000000003', 'dddd0002-0000-4000-8000-000000000004', 98000, 'Negotiation',   10, 'medium', 'Four hotels; finance wants a phased rollout.', 35),
  ('dddd0003-0000-4000-8000-000000000004', 'Brightpath campus rollout',   'dddd0001-0000-4000-8000-000000000004', 'dddd0002-0000-4000-8000-000000000006', 27000, 'Qualification', 60, 'low',    null, 10),
  ('dddd0003-0000-4000-8000-000000000005', 'Cedar & Co practice setup',   'dddd0001-0000-4000-8000-000000000008', 'dddd0002-0000-4000-8000-000000000105',  6500, 'Qualification', 45, 'medium', null, 5),
  ('dddd0003-0000-4000-8000-000000000006', 'Bluewater plant expansion',   'dddd0001-0000-4000-8000-000000000007', 'dddd0002-0000-4000-8000-000000000008', 41000, 'Discovery',      7, 'medium', null, 50)
) as v(id, name, company_id, contact_id, value, stage, close_in, confidence, notes, age);

-- The Bluewater close date keeps slipping (F-037).
update public.deals set expected_close_date = current_date + 20 where id = 'dddd0003-0000-4000-8000-000000000006';
update public.deals set expected_close_date = current_date + 45, close_confidence = 'low' where id = 'dddd0003-0000-4000-8000-000000000006';

-- Redwood bought last month (F-036 makes them a Customer); one deal was lost (F-033).
insert into public.deals (id, name, company_id, contact_id, value, stage_id, expected_close_date, owner_id, created_at)
select 'dddd0003-0000-4000-8000-000000000007', 'Redwood site crews', 'dddd0001-0000-4000-8000-000000000005',
       'dddd0002-0000-4000-8000-000000000007', 52000, id, current_date - 25, auth.uid(), now() - interval '80 days'
  from public.pipeline_stages where name = 'Closed Won';
insert into public.deals (id, name, company_id, contact_id, value, stage_id, expected_close_date, loss_reason_id, lost_reason, owner_id, created_at)
select 'dddd0003-0000-4000-8000-000000000008', 'Copperleaf spa bookings', 'dddd0001-0000-4000-8000-000000000003',
       'dddd0002-0000-4000-8000-000000000005', 15000, s.id, current_date - 12,
       (select id from public.option_values where list_key = 'loss_reason' and label = 'Went with a competitor'),
       'Chose a spa-specific tool.', auth.uid(), now() - interval '60 days'
  from public.pipeline_stages s where s.name = 'Closed Lost';

-- Ticked sales steps (F-035).
insert into public.deal_steps (deal_id, step_id)
select d.id, s.id
  from (values
    ('dddd0003-0000-4000-8000-000000000001', 'Proposal', 'Proposal drafted'),
    ('dddd0003-0000-4000-8000-000000000001', 'Proposal', 'Proposal sent'),
    ('dddd0003-0000-4000-8000-000000000003', 'Negotiation', 'Pricing agreed'),
    ('dddd0003-0000-4000-8000-000000000002', 'Discovery', 'Arrange discovery meeting')
  ) as v(deal_id, stage, label)
  join public.deals d on d.id = v.deal_id::uuid
  join public.pipeline_stages p on p.name = v.stage
  join public.sales_steps s on s.stage_id = p.id and s.label = v.label;

-- Activities (F-040) ----------------------------------------------------------------------------
insert into public.activities (id, type, subject, details, outcome, duration_minutes, occurred_at, contact_id, deal_id)
select v.id::uuid, v.type::public.activity_type, v.subject, v.details, v.outcome, v.minutes,
       now() - (v.days_ago || ' days')::interval, v.contact_id::uuid, v.deal_id::uuid
from (values
  ('dddd0005-0000-4000-8000-000000000001', 'meeting', 'Proposal walkthrough', 'Went through pricing and timeline with Rachel and Marcus.', 'Positive', 60, 3, 'dddd0002-0000-4000-8000-000000000001', 'dddd0003-0000-4000-8000-000000000001'),
  ('dddd0005-0000-4000-8000-000000000002', 'call',    'Discovery call',       'Two locations, 18 staff, paper diary today.', 'Interested', 25, 6, 'dddd0002-0000-4000-8000-000000000003', 'dddd0003-0000-4000-8000-000000000002'),
  ('dddd0005-0000-4000-8000-000000000003', 'email',   'Sent revised pricing', null, null, null, 2, 'dddd0002-0000-4000-8000-000000000005', 'dddd0003-0000-4000-8000-000000000003'),
  ('dddd0005-0000-4000-8000-000000000004', 'call',    'Contract questions',   'Legal want a 30-day exit clause.', 'Follow up needed', 20, 1, 'dddd0002-0000-4000-8000-000000000004', 'dddd0003-0000-4000-8000-000000000003'),
  ('dddd0005-0000-4000-8000-000000000005', 'call',    'Intro call',           'Runs a small bakery chain, three shops.', 'Interested', 15, 4, 'dddd0002-0000-4000-8000-000000000103', null),
  ('dddd0005-0000-4000-8000-000000000006', 'email',   'Sent product overview', null, null, null, 24, 'dddd0002-0000-4000-8000-000000000104', null),
  ('dddd0005-0000-4000-8000-000000000007', 'meeting', 'Qualification meeting', 'Moving office in March; needs it set up before then.', 'Good fit', 30, 9, 'dddd0002-0000-4000-8000-000000000105', null),
  ('dddd0005-0000-4000-8000-000000000008', 'note',    'Prefers calls after 2pm', null, null, null, 12, 'dddd0002-0000-4000-8000-000000000006', null),
  ('dddd0005-0000-4000-8000-000000000009', 'call',    'Check-in after go-live', null, 'Happy so far', 10, 5, 'dddd0002-0000-4000-8000-000000000007', null),
  ('dddd0005-0000-4000-8000-000000000010', 'meeting', 'Plant tour',           'Expansion budget not signed off yet.', 'Delayed', 90, 21, 'dddd0002-0000-4000-8000-000000000008', 'dddd0003-0000-4000-8000-000000000006')
) as v(id, type, subject, details, outcome, minutes, days_ago, contact_id, deal_id);

-- Tasks (F-050), some overdue, some today, some coming up ---------------------------------------
insert into public.tasks (id, title, due_at, priority, contact_id, deal_id, company_id)
select v.id::uuid, v.title, now() + (v.hours || ' hours')::interval, v.priority::public.task_priority,
       v.contact_id::uuid, v.deal_id::uuid, v.company_id::uuid
from (values
  ('dddd0004-0000-4000-8000-000000000001', 'Chase signed order form',            -26, 'high',   null, 'dddd0003-0000-4000-8000-000000000003', null),
  ('dddd0004-0000-4000-8000-000000000002', 'Send Harborline the rollout plan',    3, 'high',   null, 'dddd0003-0000-4000-8000-000000000001', null),
  ('dddd0004-0000-4000-8000-000000000003', 'Book a demo with Ellen',             50, 'normal', null, 'dddd0003-0000-4000-8000-000000000002', null),
  ('dddd0004-0000-4000-8000-000000000004', 'First contact with Nina',            20, 'normal', 'dddd0002-0000-4000-8000-000000000101', null, null),
  ('dddd0004-0000-4000-8000-000000000005', 'First contact with Sam',             -4, 'normal', 'dddd0002-0000-4000-8000-000000000102', null, null),
  ('dddd0004-0000-4000-8000-000000000006', 'Send Laura pricing',                 72, 'normal', 'dddd0002-0000-4000-8000-000000000103', null, null),
  ('dddd0004-0000-4000-8000-000000000007', 'Quarterly review with Redwood',     168, 'low',    null, null, 'dddd0001-0000-4000-8000-000000000005'),
  ('dddd0004-0000-4000-8000-000000000008', 'Confirm budget with Tom',            96, 'normal', null, 'dddd0003-0000-4000-8000-000000000004', null)
) as v(id, title, hours, priority, contact_id, deal_id, company_id);

commit;
