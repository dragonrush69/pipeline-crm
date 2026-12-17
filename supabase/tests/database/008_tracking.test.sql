-- [F-040] [F-041] [F-043] [F-044] [F-050] [F-075] Tracking.
-- Seed: Riley (…03) owns Avery (…601, new, no task), Sofia (…602, contacted, task due in 3 days), Ben (…603, at Bluebird, last activity 20 days ago).
-- Sam (…04) owns Leo (…605). Manager (…02) is on Riley's team.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Riley

-- Logging (F-040)
select lives_ok($$ insert into public.activities (type, subject, contact_id) values ('call', 'Rep call', '60000000-0000-0000-0000-000000000003') $$,
  '[F-040] a rep logs a call on their lead');
select results_eq($$ select owner_id, logged_by, company_id from public.activities where subject = 'Rep call' $$,
  $$ values ('10000000-0000-0000-0000-000000000003'::uuid, '10000000-0000-0000-0000-000000000003'::uuid, '20000000-0000-0000-0000-000000000002'::uuid) $$,
  '[F-040] [F-041] the activity belongs to the lead''s Sales Contact and shows on its company too');
select throws_ok($$ insert into public.activities (type, subject, contact_id) values ('note', 'Sneaky', '60000000-0000-0000-0000-000000000005') $$,
  '42501', null, '[F-040] [F-003] a rep can''t log activity on another rep''s lead');
select throws_ok($$ insert into public.activities (type, subject, contact_id, duration_minutes) values ('note', 'Long note', '60000000-0000-0000-0000-000000000001', 10) $$,
  '23514', null, '[F-040] only calls and meetings have a duration');
select throws_ok($$ insert into public.activities (type, subject) values ('note', 'About nothing') $$,
  '23514', null, '[F-040] an activity is always about a record');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002"}'; -- manager
select lives_ok($$ insert into public.activities (type, subject, contact_id) values ('meeting', 'Manager meeting', '60000000-0000-0000-0000-000000000001') $$,
  '[F-040] a manager logs a meeting on a rep''s lead');
select lives_ok($$ update public.activities set logged_by = '10000000-0000-0000-0000-000000000003' where subject = 'Manager meeting' $$,
  '[F-040] updating who logged it is allowed but ignored');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Riley
select results_eq($$ select owner_id, logged_by from public.activities where subject = 'Manager meeting' $$,
  $$ values ('10000000-0000-0000-0000-000000000003'::uuid, '10000000-0000-0000-0000-000000000002'::uuid) $$,
  '[F-040] [F-041] the rep sees the manager''s meeting on their lead, credited to the manager');

-- Next step (F-043)
select is((select t.title from public.contacts c, public.next_task(c) t where c.id = '60000000-0000-0000-0000-000000000002'),
  'Send pricing to Sofia', '[F-043] the next step is the earliest open task');
insert into public.tasks (title, due_at, contact_id) values ('Earlier step', now() + interval '1 day', '60000000-0000-0000-0000-000000000002');
select is((select t.title from public.contacts c, public.next_task(c) t where c.id = '60000000-0000-0000-0000-000000000002'),
  'Earlier step', '[F-043] an earlier task becomes the next step');
select is((select company_id from public.tasks where title = 'Earlier step'), null, '[F-050] a task on a contact with no company has no company');
insert into public.tasks (title, due_at, contact_id) values ('Bluebird step', now() + interval '1 day', '60000000-0000-0000-0000-000000000003');
select is((select company_id from public.tasks where title = 'Bluebird step'), '20000000-0000-0000-0000-000000000002'::uuid,
  '[F-050] a task on a contact also shows on their company');

-- Going cold (F-044)
select results_eq($$ select first_name, public.going_cold(c) from public.contacts c
                     where id in ('60000000-0000-0000-0000-000000000001', '60000000-0000-0000-0000-000000000002', '60000000-0000-0000-0000-000000000004') order by first_name $$,
  $$ values ('Avery', true), ('Priya', false), ('Sofia', false) $$,
  '[F-044] a lead with no next step is going cold; an unqualified one never is');
insert into public.tasks (title, due_at, contact_id) values ('Call Avery', now() + interval '2 days', '60000000-0000-0000-0000-000000000001');
select is((select public.going_cold(c) from public.contacts c where id = '60000000-0000-0000-0000-000000000001'), false,
  '[F-044] a next step within the window warms a lead up');
insert into public.tasks (title, due_at, contact_id) values ('Far off', now() + interval '60 days', '60000000-0000-0000-0000-000000000004');
update public.contacts set lead_status = 'contacted' where id = '60000000-0000-0000-0000-000000000004';
select is((select public.going_cold(c) from public.contacts c where id = '60000000-0000-0000-0000-000000000004'), true,
  '[F-044] a next step beyond the window doesn''t count');
insert into public.contacts (id, first_name, email, lead_status, created_at)
values ('60000000-0000-0000-0000-0000000000f1', 'Old', 'old@lead.example', 'contacted', now() - interval '20 days');
insert into public.tasks (title, due_at, contact_id) values ('Chase Old', now() + interval '1 day', '60000000-0000-0000-0000-0000000000f1');
select is((select public.going_cold(c) from public.contacts c where id = '60000000-0000-0000-0000-0000000000f1'), true,
  '[F-044] nothing logged for longer than the window makes a lead go cold, even with a next step');

-- Settings (F-075)
select is_empty($$ update public.app_settings set value = 30 where key = 'going_cold_days' returning 1 $$,
  '[F-075] a rep can''t change the Going cold setting');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select throws_ok($$ update public.app_settings set value = 0 where key = 'going_cold_days' $$, '23514', null,
  '[F-075] the Going cold setting must be between 1 and 90 days');
update public.app_settings set value = 30 where key = 'going_cold_days';
select is((select public.going_cold(c) from public.contacts c where id = '60000000-0000-0000-0000-0000000000f1'), false,
  '[F-044] [F-075] a longer window changes who is going cold');

-- Timeline (F-041)
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Riley
update public.contacts set lead_status = 'unqualified',
  unqualified_reason_id = (select id from public.option_values where list_key = 'unqualified_reason' and label = 'No need')
 where id = '60000000-0000-0000-0000-000000000001';
select results_eq($$ select summary, actor_id from public.timeline_events where contact_id = '60000000-0000-0000-0000-000000000001' and kind = 'lead_status' $$,
  $$ values ('Lead status: New → Unqualified (No need)', '10000000-0000-0000-0000-000000000003'::uuid) $$,
  '[F-041] a status change is on the timeline with the reason and who did it');
update public.contacts set company_id = '20000000-0000-0000-0000-000000000001' where id = '60000000-0000-0000-0000-000000000002';
select is((select count(*)::int from public.timeline_events where kind = 'linked' and contact_id = '60000000-0000-0000-0000-000000000002'
            and company_id = '20000000-0000-0000-0000-000000000001'), 1,
  '[F-041] [F-023] linking a contact shows on the contact''s and the company''s timeline');
select throws_ok($$ insert into public.timeline_events (contact_id, kind, summary) values ('60000000-0000-0000-0000-000000000001', 'lead_added', 'Fake') $$,
  '42501', null, '[F-041] nobody writes timeline events directly');
select is((select count(*)::int from public.timeline_events where contact_id = '60000000-0000-0000-0000-000000000005'), 0,
  '[F-041] [F-003] a rep doesn''t see the timeline of another rep''s lead');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000005"}'; -- viewer
select throws_ok($$ insert into public.tasks (title, contact_id) values ('Viewer task', '60000000-0000-0000-0000-000000000002') $$,
  '42501', null, '[F-050] [F-003] a viewer can''t add tasks');

select * from finish();
rollback;
