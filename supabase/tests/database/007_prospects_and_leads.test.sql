-- [F-010] [F-011] [F-013] [F-015] [F-072] [F-073] Leads as prospect contacts.
-- Seed: Riley's leads Avery (new), Sofia (contacted), Ben (qualified), Priya (unqualified); Sam's lead Leo (new).
begin;
create extension if not exists pgtap with schema extensions;
select plan(20);

set local role authenticated;
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- rep Riley

-- Lists (F-072, F-073)
select results_eq($$ select label from public.option_values where list_key = 'lead_source' order by position $$,
  array['Website', 'Referral', 'Event', 'Outbound', 'Other'], '[F-072] default lead sources');
select is((select count(*)::int from public.option_values where list_key = 'unqualified_reason'), 6,
  '[F-073] default unqualified reasons');
select is((select count(*)::int from public.option_values where list_key = 'loss_reason'), 6,
  '[F-073] default loss reasons');

-- Adding a lead (F-010)
select lives_ok($$ insert into public.contacts (first_name, last_name, email, lead_status, source_id)
                   values ('Nina', 'Lopez', 'nina@lopez.example', 'new',
                           (select id from public.option_values where list_key = 'lead_source' and label = 'Event')) $$,
  '[F-010] a rep adds a lead');
select results_eq($$ select type::text, lead_status::text, owner_id from public.contacts where email = 'nina@lopez.example' $$,
  $$ values ('prospect', 'new', '10000000-0000-0000-0000-000000000003'::uuid) $$,
  '[F-010] [F-015] a new lead is a Prospect at New, owned by whoever added it');
select isnt((select lead_status_changed_at from public.contacts where email = 'nina@lopez.example'), null,
  '[F-011] the time of the status change is recorded');
select throws_ok($$ insert into public.contacts (first_name, lead_status) values ('Nobody', 'new') $$, '23514', null,
  '[F-010] a lead needs an email or a phone number');
select throws_ok($$ insert into public.contacts (first_name, email, lead_status, source_id)
                    values ('Wrong', 'w@x.example', 'new', (select id from public.option_values where label = '1–10')) $$,
  '23514', 'Pick a lead source from the list', '[F-072] the source must come from the lead source list');
select lives_ok($$ insert into public.contacts (first_name, last_name) values ('Plain', 'Contact') $$,
  '[F-021] an ordinary contact (not a lead) needs no email or phone');

-- Lead status (F-011)
select throws_ok($$ update public.contacts set lead_status = 'unqualified' where email = 'avery@northwind.example' $$,
  '23514', null, '[F-011] marking a lead unqualified needs a reason');
select lives_ok($$ update public.contacts set lead_status = 'unqualified', unqualified_notes = 'Too small',
                     unqualified_reason_id = (select id from public.option_values where list_key = 'unqualified_reason' and label = 'No need')
                   where email = 'avery@northwind.example' $$,
  '[F-011] [F-073] a lead can be unqualified with a reason from the list');
select throws_ok($$ update public.contacts set unqualified_reason_id = (select id from public.option_values where list_key = 'loss_reason' limit 1)
                    where email = 'avery@northwind.example' $$,
  '23514', 'Pick a unqualified reason from the list', '[F-073] the reason must come from the unqualified list');
update public.contacts set lead_status = 'contacted' where email = 'avery@northwind.example';
select results_eq($$ select unqualified_reason_id, unqualified_notes from public.contacts where email = 'avery@northwind.example' $$,
  $$ values (null::uuid, null::text) $$, '[F-011] reopening an unqualified lead clears the reason');

-- Prospect / Customer (F-015)
select throws_ok($$ update public.contacts set type = 'customer' where email = 'sofia@lakeside.example' $$,
  '42501', 'Only admins can change Prospect or Customer', '[F-015] a rep can''t mark a contact as a customer by hand');
select throws_ok($$ update public.companies set type = 'customer' where id = '20000000-0000-0000-0000-000000000001' $$,
  '42501', 'Only admins can change Prospect or Customer', '[F-015] a rep can''t mark a company as a customer by hand');

set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000001"}'; -- admin
select lives_ok($$ update public.companies set type = 'customer' where id = '20000000-0000-0000-0000-000000000001' $$,
  '[F-015] an admin can correct the label by hand');
select throws_ok($$ update public.contacts set lead_status = 'new' where id = '50000000-0000-0000-0000-000000000005' $$,
  '23514', null, '[F-015] a customer can''t be put back into the leads list');

-- Duplicates (F-013)
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003"}'; -- Riley
select results_eq($$ select full_name, owner_name, can_open from public.find_duplicate_contacts('LEO@park.example') $$,
  $$ values ('Leo Park', 'Sam Second', false) $$,
  '[F-013] duplicates are found across the team, ignoring case, without opening others'' records');
select is_empty($$ select * from public.find_duplicate_contacts('sofia@lakeside.example',
                                                                 '60000000-0000-0000-0000-000000000002') $$,
  '[F-013] a record isn''t a duplicate of itself');

-- Visibility still follows ownership (F-003)
select is((select count(*)::int from public.contacts where lead_status is not null and owner_id = '10000000-0000-0000-0000-000000000004'), 0,
  '[F-003] [F-014] a rep doesn''t see another rep''s leads');

select * from finish();
rollback;
