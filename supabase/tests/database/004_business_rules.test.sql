-- [F-010] [F-011] [F-030] [F-031] [F-033] [F-040] [F-050] Data rules enforced by the database.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Dan

-- Leads
select throws_ok($$ insert into public.leads (name) values ('No Contact') $$, '23514', null,
  '[F-010] a lead needs an email or a phone number');
select throws_ok($$ insert into public.leads (name, email) values ('Bad Email', 'not-an-email') $$, '23514', null,
  '[F-010] a lead email must be valid');
select throws_ok($$ update public.leads set status = 'unqualified' where email = 'jordan@northwind.example' $$, '23514', null,
  '[F-011] marking a lead unqualified needs a reason');
select lives_ok($$ update public.leads set status = 'unqualified', unqualified_reason = 'No budget'
                    where email = 'jordan@northwind.example' $$,
  '[F-011] a lead can be marked unqualified with a reason');

-- Deals
select throws_ok($$ insert into public.deals (name, value, stage_id)
                    select 'Negative', -1, id from public.pipeline_stages where position = 1 $$, '23514', null,
  '[F-031] a deal value cannot be negative');
select throws_ok($$ update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'lost')
                    where name = 'Acme fleet tracking' $$, '23514', 'A loss reason is required when a deal is lost',
  '[F-033] moving a deal to Closed Lost needs a loss reason');
update public.deals set stage_id = (select id from public.pipeline_stages where kind = 'lost'), lost_reason = 'Went with a cheaper quote',
       loss_reason_id = (select v.id from public.option_values v where v.list_key = 'loss_reason' order by v.position limit 1)
 where name = 'Acme fleet tracking';
select isnt((select closed_at from public.deals where name = 'Acme fleet tracking'), null,
  '[F-033] a closed deal records the date it closed');
update public.deals set stage_id = (select id from public.pipeline_stages where position = 1)
 where name = 'Acme fleet tracking';
select results_eq($$ select closed_at, lost_reason, loss_reason_id from public.deals where name = 'Acme fleet tracking' $$,
  $$ values (null::timestamptz, null::text, null::uuid) $$,
  '[F-033] reopening a deal clears its close date and loss reason');

-- Stages are admin-only, and a stage in use cannot be deleted
select throws_ok($$ insert into public.pipeline_stages (name, position, probability) values ('Rep stage', 99, 5) $$,
  '42501', null, '[F-030] only admins can change pipeline stages');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select throws_ok($$ delete from public.pipeline_stages where position = 1 $$, '23503', null,
  '[F-030] a stage that still has deals cannot be deleted');
select lives_ok($$ update public.pipeline_stages set name = 'Qualify', probability = 15 where position = 1 $$,
  '[F-030] an admin can rename a stage and change its probability');

-- Activities and tasks
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select throws_ok($$ insert into public.activities (type, subject) values ('note', 'Floating note') $$, '23514', null,
  '[F-040] an activity must be linked to a lead, contact, company or deal');
select throws_ok($$ insert into public.activities (type, subject, duration_minutes, company_id)
                    values ('email', 'Email with duration', 10, '20000000-0000-0000-0000-000000000001') $$, '23514', null,
  '[F-040] only calls and meetings have a duration');

update public.tasks set status = 'done' where title = 'Chase signed NDA';
select isnt((select completed_at from public.tasks where title = 'Chase signed NDA'), null,
  '[F-050] completing a task records when it was done');

select * from finish();
rollback;
