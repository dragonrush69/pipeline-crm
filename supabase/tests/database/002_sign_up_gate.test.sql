-- [F-001] [F-002] Only invited people get an account, with the invited role and team.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select throws_ok($$
  insert into auth.users (instance_id, id, aud, role, email)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
          'stranger@example.test') $$,
  '42501', 'access not granted',
  '[F-001] an uninvited account is refused');

select is((select count(*)::int from public.profiles where email = 'stranger@example.test'), 0,
  '[F-001] no profile is created for an uninvited account');

insert into public.invitations (email, role, team_id)
values ('NewHire@Example.test', 'manager', '00000000-0000-0000-0000-0000000000b1');

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
values ('00000000-0000-0000-0000-000000000000', '30000000-0000-0000-0000-000000000001',
        'authenticated', 'authenticated', 'newhire@example.test', '{"full_name":"New Hire"}');

select results_eq(
  $$ select role::text, team_id, full_name from public.profiles where id = '30000000-0000-0000-0000-000000000001' $$,
  $$ values ('manager', '00000000-0000-0000-0000-0000000000b1'::uuid, 'New Hire') $$,
  '[F-001] [F-002] an invited user gets the invited role, team and name (email match ignores case)');

select isnt((select accepted_at from public.invitations where email = 'newhire@example.test'), null,
  '[F-002] the invitation is marked as accepted');

select throws_ok($$
  insert into auth.users (instance_id, id, aud, role, email)
  values ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated',
          'newhire@example.test') $$,
  null, null,
  '[F-001] an invitation can only be used once');

select * from finish();
rollback;
