-- [F-012] [F-090] [F-092] [F-062] Audit log, lead conversion and soft delete.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Riley

-- Audit (F-090)
insert into public.companies (id, name) values ('40000000-0000-0000-0000-000000000001', 'Audited Co');
update public.companies set name = 'Audited Co Ltd' where id = '40000000-0000-0000-0000-000000000001';
select lives_ok($$ select public.log_event('export', '{"list":"deals","rows":3}') $$,
  '[F-062] [F-090] an export can be recorded');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select results_eq(
  $$ select action, actor_id from public.audit_log
      where record_id = '40000000-0000-0000-0000-000000000001' order by id $$,
  $$ values ('insert', '10000000-0000-0000-0000-000000000003'::uuid),
            ('update', '10000000-0000-0000-0000-000000000003'::uuid) $$,
  '[F-090] creating and editing a record are logged with who did it');
select results_eq(
  $$ select old_data ->> 'name', new_data ->> 'name' from public.audit_log
      where record_id = '40000000-0000-0000-0000-000000000001' and action = 'update' $$,
  $$ values ('Audited Co', 'Audited Co Ltd') $$,
  '[F-090] the audit log keeps before and after values');
select is((select count(*)::int from public.audit_log where action = 'export'), 1,
  '[F-090] exports appear in the audit log');
select throws_ok($$ delete from public.audit_log $$, '42501', null,
  '[F-090] not even an admin can delete audit entries through the app');

-- Lead conversion (F-012)
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select throws_ok($$ select public.convert_lead((select id from public.leads where email = 'jordan@northwind.example')) $$,
  '23514', 'Only qualified leads can be converted', '[F-012] only qualified leads can be converted');

update public.leads set status = 'qualified' where email = 'jordan@northwind.example';
insert into public.activities (type, subject, lead_id)
select 'call', 'Intro call', id from public.leads where email = 'jordan@northwind.example';

select lives_ok($$ select public.convert_lead((select id from public.leads where email = 'jordan@northwind.example'),
                                               null, true, 'Northwind pilot', 12000) $$,
  '[F-012] a qualified lead converts into a contact, company and deal');
select results_eq(
  $$ select c.first_name, c.last_name, co.name, d.name, d.value
       from public.leads l
       join public.contacts c   on c.id = l.converted_contact_id
       join public.companies co on co.id = l.converted_company_id
       join public.deals d      on d.id = l.converted_deal_id
      where l.email = 'jordan@northwind.example' and l.status = 'converted' $$,
  $$ values ('Jordan', 'Blake', 'Northwind Foods', 'Northwind pilot', 12000.00::numeric) $$,
  '[F-012] the new records carry the lead''s details and link back to it');
select is((select count(*)::int from public.activities a join public.leads l on l.converted_contact_id = a.contact_id
            where l.email = 'jordan@northwind.example'), 1,
  '[F-012] the lead''s activities move to the new contact');
select throws_ok($$ update public.leads set name = 'Changed' where email = 'jordan@northwind.example' $$,
  '42501', 'Converted leads are read-only', '[F-012] a converted lead is read-only');

-- Soft delete and restore (F-092)
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000004"}'; -- rep2 Sam
select throws_ok($$ select public.soft_delete_record('companies', '40000000-0000-0000-0000-000000000001') $$,
  '42501', null, '[F-092] a rep cannot delete someone else''s record');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- owner Riley
select public.soft_delete_record('companies', '40000000-0000-0000-0000-000000000001');
select is((select count(*)::int from public.companies where id = '40000000-0000-0000-0000-000000000001'), 0,
  '[F-092] a deleted record disappears from view');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select is((select count(*)::int from public.companies where id = '40000000-0000-0000-0000-000000000001'), 1,
  '[F-092] an admin can still see a deleted record');
select public.restore_record('companies', '40000000-0000-0000-0000-000000000001');
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select is((select count(*)::int from public.companies where id = '40000000-0000-0000-0000-000000000001'), 1,
  '[F-092] an admin can restore a deleted record');

select * from finish();
rollback;
