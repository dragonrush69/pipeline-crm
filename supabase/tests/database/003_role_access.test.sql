-- [F-003] [F-004] [F-022] [F-093] [S-02] [S-04] Role-based access, enforced by the database.
-- Uses the seed users: team East = admin, manager, rep (Dan), rep2 (Sam), viewer; team West = west (Wes).
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);

-- Setup as the database owner: one more deal each for Sam (East) and Wes (West).
insert into public.deals (name, value, stage_id, owner_id)
select 'Sam deal', 1000, id, '10000000-0000-0000-0000-000000000004' from public.pipeline_stages where position = 1;
insert into public.deals (name, value, stage_id, owner_id)
select 'Wes deal', 2000, id, '10000000-0000-0000-0000-000000000006' from public.pipeline_stages where position = 1;

set local role authenticated;

-- Reading ------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Dan
select results_eq($$ select name from public.deals order by name $$, array['Acme fleet tracking', 'Bluebird clinic scheduling'],
  '[F-003] a rep sees only their own deals');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002"}'; -- manager East
select results_eq($$ select name from public.deals order by name $$, array['Acme fleet tracking', 'Bluebird clinic scheduling', 'Sam deal', 'Summit seasonal staff rota'],
  '[F-003] [F-004] a manager sees every deal in their team, and none from other teams');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000005"}'; -- viewer East
select results_eq($$ select name from public.deals order by name $$, array['Acme fleet tracking', 'Bluebird clinic scheduling', 'Sam deal', 'Summit seasonal staff rota'],
  '[F-003] [F-004] a viewer sees their team''s deals');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000006"}'; -- rep West
select results_eq($$ select name from public.deals order by name $$, array['Wes deal'],
  '[F-004] a rep in another team sees none of team East''s deals');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select is((select count(*)::int from public.deals), 5, '[F-003] an admin sees every deal');

-- Writing ------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000005"}'; -- viewer
select throws_ok($$ insert into public.companies (name) values ('Viewer Co') $$, '42501', null,
  '[F-003] a viewer cannot create records');
select is_empty($$ update public.deals set value = 1 returning 1 $$,
  '[F-003] a viewer cannot edit records');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Dan
select is_empty($$ update public.deals set value = 1 where name = 'Sam deal' returning 1 $$,
  '[F-003] a rep cannot edit another rep''s deal');
select throws_ok($$ insert into public.companies (name, owner_id) values ('Sneaky', '10000000-0000-0000-0000-000000000004') $$,
  '42501', null, '[F-003] a rep cannot create a record owned by someone else');
select throws_ok($$ update public.deals set owner_id = '10000000-0000-0000-0000-000000000004' where name = 'Acme fleet tracking' $$,
  '42501', null, '[F-022] a rep cannot reassign their deal');
select lives_ok($$ insert into public.companies (name) values ('Dan Co') $$,
  '[F-003] a rep can create a record, and owns it by default');
select is((select owner_id from public.companies where name = 'Dan Co'), '10000000-0000-0000-0000-000000000003'::uuid,
  '[F-010] the creator becomes the owner');

-- S-02: nobody but an admin changes roles
select is_empty($$ update public.profiles set role = 'admin' where id = auth.uid() returning 1 $$,
  '[S-02] a rep cannot change their own role');

-- Reassigning (F-022) ------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000002"}'; -- manager East
select isnt_empty($$ update public.deals set owner_id = '10000000-0000-0000-0000-000000000004'
                       where name = 'Acme fleet tracking' returning 1 $$,
  '[F-022] a manager can reassign a deal within their team');
select throws_ok($$ update public.deals set owner_id = '10000000-0000-0000-0000-000000000006' where name = 'Sam deal' $$,
  '42501', null, '[F-022] a manager cannot reassign a deal to another team');

-- Audit log is admin-only ---------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select is((select count(*)::int from public.audit_log), 0, '[F-090] a rep cannot read the audit log');

-- Deactivation (S-04, F-093) -----------------------------------------------
reset role;
update public.profiles set is_active = false where id = '10000000-0000-0000-0000-000000000004';
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004"}'; -- Sam, now deactivated
select is((select count(*)::int from public.deals), 0, '[F-093] [S-04] a deactivated user immediately loses access to data');
select is((select count(*)::int from public.profiles), 0, '[F-002] a deactivated user cannot even see colleagues');

select * from finish();
rollback;
