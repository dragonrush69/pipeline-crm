-- [S-03] [F-003] Security baseline: RLS everywhere, nothing for signed-out visitors.
begin;
create extension if not exists pgtap with schema extensions;
select plan(5);

select is(
  (select count(*)::int from pg_tables where schemaname = 'public' and not rowsecurity), 0,
  '[S-03] every table in the public schema has Row Level Security enabled');

select is(
  (select count(*)::int from information_schema.role_table_grants
    where grantee = 'anon' and table_schema = 'public'), 0,
  '[S-03] signed-out visitors (anon) have no table privileges');

select is(
  (select count(*)::int from information_schema.routine_privileges
    where grantee in ('anon', 'PUBLIC') and routine_schema = 'public'), 0,
  '[S-03] signed-out visitors cannot call any API function');

select is(
  (select count(*)::int from information_schema.table_privileges
    where grantee = 'authenticated' and table_name = 'audit_log'
      and privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE')), 0,
  '[F-090] nobody can write to the audit log through the API');

set local role anon;
select throws_ok($$ select * from public.deals $$, '42501', null,
  '[F-003] a signed-out visitor cannot read deals');
reset role;

select * from finish();
rollback;
