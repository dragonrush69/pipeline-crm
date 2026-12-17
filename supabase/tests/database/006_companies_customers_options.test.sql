-- [F-020] [F-023] [F-024] [F-025] [F-070] [F-071] Companies, customers and Miscellaneous Options.
-- Seed: Acme Logistics (Riley) with customers Pat (primary) and Chris; Dana has no company.
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

set local role authenticated;

-- Options (F-070) -------------------------------------------------------------
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Riley
select results_eq($$ select label from public.option_values where list_key = 'company_size' order by position $$,
  array['1–10', '11–50', '51–200', '201–500', '501–1,000', '1,001+'],
  '[F-070] everyone sees the default company sizes in order');
select throws_ok($$ insert into public.option_values (list_key, label, position) values ('company_size', '5,000+', 9) $$,
  '42501', null, '[F-070] only admins can add options');
select is_empty($$ update public.option_values set label = 'Tiny' where label = '1–10' returning 1 $$,
  '[F-070] only admins can rename options');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select lives_ok($$ insert into public.option_values (list_key, label, position) values ('company_size', '5,000+', 7) $$,
  '[F-070] an admin can add an option');
select throws_ok($$ insert into public.option_values (list_key, label, position) values ('company_size', ' 5,000+ ', 8) $$,
  '23505', null, '[F-070] the same option can''t be added twice');
select throws_ok($$ delete from public.option_values where label = '51–200' $$, '23503', null,
  '[F-070] an option in use can''t be deleted');
select lives_ok($$ update public.option_values set is_active = false where label = '1–10' $$,
  '[F-070] an admin can retire an option');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Riley
select throws_ok($$ update public.companies set size_id = (select id from public.option_values where label = '1–10')
                    where name = 'Acme Logistics' $$, '23514', 'Pick a company size from the list',
  '[F-070] a retired option can''t be picked');
select lives_ok($$ update public.companies set name = 'Acme Logistics Inc' where name = 'Acme Logistics' $$,
  '[F-070] a company keeps its option when other details are edited');

-- Primary customer (F-024) ----------------------------------------------------
select throws_ok($$ update public.companies set primary_contact_id = '50000000-0000-0000-0000-000000000003'
                    where id = '20000000-0000-0000-0000-000000000001' $$,
  '23514', 'The primary customer must be linked to this company',
  '[F-024] only a linked customer can be primary');
select lives_ok($$ update public.companies set primary_contact_id = '50000000-0000-0000-0000-000000000002'
                   where id = '20000000-0000-0000-0000-000000000001' $$,
  '[F-024] a linked customer can be made primary');

-- Link / unlink (F-023) -------------------------------------------------------
select lives_ok($$ update public.contacts set company_id = '20000000-0000-0000-0000-000000000001'
                   where id = '50000000-0000-0000-0000-000000000003' $$,
  '[F-023] a customer can be linked to a company');
select is((select count(*)::int from public.contacts where company_id = '20000000-0000-0000-0000-000000000001'), 3,
  '[F-020] [F-023] a company can have several customers');
update public.contacts set company_id = null where id = '50000000-0000-0000-0000-000000000002';
select is((select primary_contact_id from public.companies where id = '20000000-0000-0000-0000-000000000001'), null,
  '[F-024] unlinking the primary customer clears it');
select is((select count(*)::int from public.contacts where id = '50000000-0000-0000-0000-000000000002'), 1,
  '[F-023] an unlinked customer is kept');

update public.companies set primary_contact_id = '50000000-0000-0000-0000-000000000001'
 where id = '20000000-0000-0000-0000-000000000001';
select public.soft_delete_record('contacts', '50000000-0000-0000-0000-000000000001');
select is((select primary_contact_id from public.companies where id = '20000000-0000-0000-0000-000000000001'), null,
  '[F-024] deleting the primary customer clears it');

-- A rep can't link a customer to a company they can't edit
reset role;
insert into public.companies (id, name, owner_id)
values ('20000000-0000-0000-0000-0000000000b2', 'Sam Co', '10000000-0000-0000-0000-000000000004');
set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select throws_ok($$ update public.contacts set company_id = '20000000-0000-0000-0000-0000000000b2'
                    where id = '50000000-0000-0000-0000-000000000003' $$,
  '42501', 'You can''t link customers to that company',
  '[F-023] a rep can''t link a customer to a company they can''t edit');

-- Sales people (F-025, F-071) -------------------------------------------------
select results_eq($$ select full_name from public.sales_people order by full_name $$,
  array['Morgan Manager', 'Riley Rep', 'Sam Second', 'Wes West'],
  '[F-025] the Sales Contact picker lists active reps and managers only');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
insert into public.invitations (email, full_name, role, team_id)
values ('jamie@example.test', 'Jamie Seller', 'rep', '00000000-0000-0000-0000-0000000000a1');
reset role;
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-000000000009', 'authenticated',
        'authenticated', 'jamie@example.test', '{"full_name":"J. S. (Google)"}');
select is((select full_name from public.profiles where id = '30000000-0000-0000-0000-000000000009'), 'Jamie Seller',
  '[F-071] an invited sales person gets the name the admin entered');

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}';
select throws_ok($$ insert into public.invitations (email, role) values ('sneaky@example.test', 'rep') $$,
  '42501', null, '[F-071] only admins can add sales people');

select * from finish();
rollback;
