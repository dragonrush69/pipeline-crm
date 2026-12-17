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
    ('10000000-0000-0000-0000-000000000003'::uuid, 'rep@example.test',     'Riley Rep'),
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

-- A little sample data owned by Riley Rep so the screens aren't empty.
set local request.jwt.claims = '{"sub":"10000000-0000-0000-0000-000000000003","role":"authenticated"}';

insert into public.companies (id, name, industry, owner_id) values
  ('20000000-0000-0000-0000-000000000001', 'Acme Logistics', 'Transport', '10000000-0000-0000-0000-000000000003');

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
