-- [F-012] [F-031] [F-033] [F-035] [F-036] [F-037] [F-041] [F-044] [F-074] Deals.
-- Seed: Dan (…03) owns Acme (…201: Pat …501, Chris …502) with deal "Acme fleet tracking" (Proposal, task "Proposal sent"),
-- Bluebird (…202: Morgan …504) with deal …702 (Discovery, 30 days old, nothing logged), and leads Avery (…601, new),
-- Sofia (…602, contacted), Ben (…603, qualified, Bluebird). Sam (…04) owns Summit (…203) and Leo (…605). Wes (…06) is team West.
begin;
create extension if not exists pgtap with schema extensions;
select plan(41);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Dan

-- Going cold (F-044) ----------------------------------------------------------
select is((select public.going_cold(d) from public.deals d where d.id = '70000000-0000-0000-0000-000000000002'), true,
  '[F-044] a deal with nothing logged for weeks and no next step is going cold');
select is((select public.going_cold(d) from public.deals d where d.name = 'Acme fleet tracking'), false,
  '[F-044] a deal with a step due soon is not going cold');
select is((select (public.next_task(d)).title from public.deals d where d.name = 'Acme fleet tracking'), 'Proposal sent',
  '[F-044] a deal''s next step is its earliest open task');

-- Open a deal from a lead (F-012) ---------------------------------------------
select isnt((select public.open_deal('60000000-0000-0000-0000-000000000003', 'Bluebird expansion', 9000)), null,
  '[F-012] a rep opens a deal from their qualified lead');
select results_eq($$ select s.name, d.company_id, d.contact_id, d.owner_id, d.value from public.deals d
                     join public.pipeline_stages s on s.id = d.stage_id where d.name = 'Bluebird expansion' $$,
  $$ values ('Qualification'::text, '20000000-0000-0000-0000-000000000002'::uuid, '60000000-0000-0000-0000-000000000003'::uuid,
             '10000000-0000-0000-0000-000000000003'::uuid, 9000::numeric(14,2)) $$,
  '[F-012] the deal starts in the first stage with the lead''s company, contact and Sales Contact');
select results_eq($$ select type::text, lead_status::text from public.contacts where id = '60000000-0000-0000-0000-000000000003' $$,
  $$ values ('prospect', null::text) $$,
  '[F-012] [F-036] the lead leaves the Leads list but stays a Prospect until a deal is won');
select throws_ok($$ select public.open_deal('60000000-0000-0000-0000-000000000002', 'Too early', 0) $$,
  '23514', 'Only a qualified lead can become a deal', '[F-012] only a qualified lead can become a deal');
update public.contacts set lead_status = 'qualified' where id = '60000000-0000-0000-0000-000000000001';
select throws_ok($$ select public.open_deal('60000000-0000-0000-0000-000000000001', 'No company', 0) $$,
  '23514', 'Pick or add a company for this deal', '[F-012] a deal needs a company');
select lives_ok($$ select public.open_deal('60000000-0000-0000-0000-000000000001', 'Acme depot pilot', 4000, '20000000-0000-0000-0000-000000000001') $$,
  '[F-012] picking a company when opening the deal');
select is((select company_id from public.contacts where id = '60000000-0000-0000-0000-000000000001'), '20000000-0000-0000-0000-000000000001'::uuid,
  '[F-012] the lead is linked to the company it was picked for');
select throws_ok($$ select public.open_deal('60000000-0000-0000-0000-000000000005', 'Not mine', 0) $$,
  '42501', null, '[F-012] [F-003] a rep can''t open a deal from another rep''s lead');

-- Deal links (F-031) -----------------------------------------------------------
select throws_ok($$ insert into public.deals (name, company_id, contact_id, stage_id)
                    select 'Mismatch', '20000000-0000-0000-0000-000000000002', '50000000-0000-0000-0000-000000000001', id
                      from public.pipeline_stages where position = 1 $$,
  '23514', 'The deal''s contact must belong to its company', '[F-031] the deal''s contact must work at the deal''s company');
insert into public.deals (name, contact_id, stage_id)
select 'Contact only', '50000000-0000-0000-0000-000000000004', id from public.pipeline_stages where position = 1;
select is((select company_id from public.deals where name = 'Contact only'), '20000000-0000-0000-0000-000000000002'::uuid,
  '[F-031] a deal with only a contact takes the contact''s company');
select throws_ok($$ insert into public.deals (name, company_id, stage_id)
                    select 'Sam''s company', '20000000-0000-0000-0000-000000000003', id from public.pipeline_stages where position = 1 $$,
  '42501', null, '[F-031] [F-003] a rep can''t put a deal on a company they can''t see');

-- Close date confidence (F-037) -----------------------------------------------
select results_eq($$ select close_confidence::text, close_date_pushes from public.deals where name = 'Contact only' $$,
  $$ values ('medium', 0) $$, '[F-037] a new deal starts at Medium confidence with no push-backs');
update public.deals set close_date_pushes = 99 where name = 'Contact only';
select is((select close_date_pushes from public.deals where name = 'Contact only'), 0,
  '[F-037] the push-back count can''t be set by hand');
update public.deals set expected_close_date = current_date + 10 where name = 'Contact only';
update public.deals set expected_close_date = current_date + 40, close_confidence = 'low' where name = 'Contact only';
update public.deals set expected_close_date = current_date + 20 where name = 'Contact only';
select is((select close_date_pushes from public.deals where name = 'Contact only'), 1,
  '[F-037] pushing the close date back counts; setting it or bringing it forward doesn''t');
select results_eq($$ select e.kind, count(*)::int from public.timeline_events e join public.deals d on d.id = e.deal_id
                     where d.name = 'Contact only' and e.kind in ('close_date', 'confidence') group by e.kind order by e.kind $$,
  $$ values ('close_date'::text, 3), ('confidence', 1) $$,
  '[F-037] [F-041] date and confidence changes go on the deal''s timeline');
select ok(exists (select 1 from public.timeline_events e join public.deals d on d.id = e.deal_id
                   where d.name = 'Contact only' and e.summary like '%(pushed back)'),
  '[F-037] a pushed-back date is called out on the timeline');
select throws_ok($$ update public.deals set close_confidence = 'certain' where name = 'Contact only' $$,
  '22P02', null, '[F-037] confidence is High, Medium or Low');

-- Losing (F-033) ----------------------------------------------------------------
select throws_ok($$ update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'lost')
                    where id = '70000000-0000-0000-0000-000000000002' $$,
  '23514', 'A loss reason is required when a deal is lost', '[F-033] losing a deal needs a reason');
select throws_ok($$ update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'lost'),
                    loss_reason_id = (select id from public.option_values where list_key = 'lead_source' limit 1)
                    where id = '70000000-0000-0000-0000-000000000002' $$,
  '23514', 'Pick a loss reason from the list', '[F-033] [F-073] the loss reason comes from the admin list');
update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'lost'),
       loss_reason_id = (select id from public.option_values where list_key = 'loss_reason' and label = 'No budget')
 where id = '70000000-0000-0000-0000-000000000002';
select is((select summary from public.timeline_events where deal_id = '70000000-0000-0000-0000-000000000002' and kind = 'lost'),
  'Bluebird clinic scheduling lost (No budget)', '[F-033] [F-041] a lost deal shows on the timeline with its reason');
select is((select public.going_cold(d) from public.deals d where d.id = '70000000-0000-0000-0000-000000000002'), false,
  '[F-044] a closed deal never goes cold');

-- Sales steps (F-035, F-074) ------------------------------------------------------
select throws_ok($$ insert into public.sales_steps (stage_id, label) select id, 'Rep step' from public.pipeline_stages where position = 1 $$,
  '42501', null, '[F-074] only admins set up sales steps');
select lives_ok($$ insert into public.deal_steps (deal_id, step_id)
                   select d.id, s.id from public.deals d, public.sales_steps s
                    where d.name = 'Acme fleet tracking' and s.label = 'Proposal sent' $$,
  '[F-035] a rep ticks a step on their deal');
select results_eq($$ select ds.label, ds.completed_by from public.deal_steps ds join public.deals d on d.id = ds.deal_id
                     where d.name = 'Acme fleet tracking' and ds.label = 'Proposal sent' $$,
  $$ values ('Proposal sent'::text, '10000000-0000-0000-0000-000000000003'::uuid) $$,
  '[F-035] ticking a step records who did it');
select is((select status::text from public.tasks where title = 'Proposal sent'), 'done',
  '[F-035] ticking a step completes its task');
insert into public.tasks (title, deal_id, sales_step_id, due_at)
select 'Review proposal with Pat', d.id, s.id, now() + interval '1 day' from public.deals d, public.sales_steps s
 where d.name = 'Acme fleet tracking' and s.label = 'Proposal reviewed with client';
update public.tasks set status = 'done' where title = 'Review proposal with Pat';
select ok(exists (select 1 from public.deal_steps where label = 'Proposal reviewed with client'),
  '[F-035] completing a step''s task ticks the step');
select throws_ok($$ update public.deal_steps set completed_by = '10000000-0000-0000-0000-000000000004' $$,
  '42501', null, '[F-035] a ticked step can''t be edited, only unticked');
delete from public.deal_steps where label = 'Proposal reviewed with client';
select is((select summary from public.timeline_events where kind = 'step_undone'), 'Proposal reviewed with client unticked',
  '[F-035] [F-041] unticking a step shows on the timeline');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000006"}'; -- Wes, team West
select is((select count(*)::int from public.deal_steps), 0, '[F-035] [F-004] other teams can''t see a deal''s steps');
select throws_ok($$ insert into public.deal_steps (deal_id, step_id)
                    select '70000000-0000-0000-0000-000000000002', id from public.sales_steps limit 1 $$,
  '42501', null, '[F-035] [F-004] other teams can''t tick a deal''s steps');
select is((select count(*)::int from public.timeline_events where deal_id is not null), 0,
  '[F-041] [F-004] other teams can''t see a deal''s timeline');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select throws_ok($$ insert into public.sales_steps (stage_id, label) select id, 'Celebrate' from public.pipeline_stages where kind = 'won' $$,
  '23514', 'Sales steps belong to open stages', '[F-074] steps only go on open stages');
update public.sales_steps set label = 'Proposal emailed' where label = 'Proposal sent';
select ok(exists (select 1 from public.deal_steps where label = 'Proposal sent'),
  '[F-035] [F-074] renaming a step doesn''t rewrite steps already ticked');

-- Activities on a deal (F-040) ------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002"}'; -- manager
insert into public.activities (type, subject, deal_id) values ('meeting', 'Pricing meeting', (select id from public.deals where name = 'Acme fleet tracking'));
select results_eq($$ select owner_id, company_id, contact_id from public.activities where subject = 'Pricing meeting' $$,
  $$ values ('10000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000001'::uuid, '50000000-0000-0000-0000-000000000001'::uuid) $$,
  '[F-040] [F-041] activity on a deal belongs to its Sales Contact and shows on its contact and company');

-- Won → Customer (F-036) --------------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Dan
update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'won') where name = 'Acme fleet tracking';
select is((select type::text from public.companies where id = '20000000-0000-0000-0000-000000000001'), 'customer',
  '[F-036] winning a deal makes its company a Customer');
select results_eq($$ select first_name, type::text, lead_status::text from public.contacts
                     where company_id = '20000000-0000-0000-0000-000000000001' order by first_name $$,
  $$ values ('Avery', 'customer', null::text), ('Chris', 'customer', null), ('Pat', 'customer', null) $$,
  '[F-036] and every contact at that company');
select ok(exists (select 1 from public.timeline_events where company_id = '20000000-0000-0000-0000-000000000001' and kind = 'won'),
  '[F-036] [F-041] the win shows on the company''s timeline');
update public.deals set stage_id = (select id from public.pipeline_stages where name = 'Negotiation') where name = 'Acme fleet tracking';
select is((select type::text from public.companies where id = '20000000-0000-0000-0000-000000000001'), 'customer',
  '[F-036] reopening the deal doesn''t turn the customer back into a prospect');

select * from finish();
rollback;
