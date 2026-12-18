-- [F-094] [F-090] Sign-in tracking: daily app opens, and a summary only admins can see.
begin;
create extension if not exists pgtap with schema extensions;
select plan(12);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Dan

select lives_ok($$ select public.log_event('sign_in', '{"method":"google"}') $$,
  '[F-094] a sign-in can be recorded');
select lives_ok($$ select public.log_app_open('America/Los_Angeles') $$,
  '[F-094] opening the app can be recorded');
select lives_ok($$ select public.log_app_open('America/Los_Angeles') $$,
  '[F-094] opening the app again the same day is accepted');
select lives_ok($$ select public.log_app_open('Not/AZone') $$,
  '[F-094] an unknown time zone falls back instead of failing');

select is_empty($$ select * from public.sign_in_summary() $$,
  '[F-094] [F-090] a rep sees nobody''s sign-in summary, not even their own');
select throws_ok($$ insert into public.audit_log (actor_id, action) values (auth.uid(), 'sign_in') $$,
  '42501', null, '[F-094] [F-090] a sign-in can''t be written directly');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select is(
  (select count(*)::int from public.audit_log where action = 'app_open' and actor_id = '10000000-0000-0000-0000-000000000003'), 1,
  '[F-094] opening the app is recorded at most once a day');
select is(
  (select new_data ->> 'tz' from public.audit_log where action = 'app_open' and actor_id = '10000000-0000-0000-0000-000000000003'),
  'America/Los_Angeles', '[F-094] the day is counted in the user''s own time zone');
select results_eq(
  $$ select last_sign_in is not null, last_active >= last_sign_in, sign_ins_30d
       from public.sign_in_summary() where user_id = '10000000-0000-0000-0000-000000000003' $$,
  $$ values (true, true, 1) $$,
  '[F-094] an admin sees each person''s last sign-in, last activity and recent sign-ins');

-- A deactivated user can't record anything (S-04).
reset role;
update public.profiles set is_active = false where id = '10000000-0000-0000-0000-000000000004';
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004"}'; -- rep2 Sam, now deactivated
select throws_ok($$ select public.log_app_open('America/New_York') $$, '42501', null,
  '[F-094] [F-093] a deactivated user''s app opens aren''t recorded');

set local role anon;
set local request.jwt.claims = '{}';
select throws_ok($$ select public.log_app_open('America/New_York') $$, '42501', null,
  '[F-094] signed-out visitors can''t record app opens');
select throws_ok($$ select * from public.sign_in_summary() $$, '42501', null,
  '[F-094] signed-out visitors can''t read the summary');

select * from finish();
rollback;
