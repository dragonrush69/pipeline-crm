-- [S-03] Signed-in users get exactly the table permissions the app needs, granted explicitly,
-- so local and hosted Supabase behave the same. Signed-out visitors get none.
begin;
create extension if not exists pgtap with schema extensions;
select plan(19);

select table_privs_are('public', t, 'authenticated', array['SELECT', 'INSERT', 'UPDATE', 'DELETE'],
  format('[S-03] signed-in users can read and write %s (rows limited by RLS)', t))
from unnest(array['activities', 'companies', 'contacts', 'deals', 'invitations', 'leads', 'option_values',
                  'pipeline_stages', 'profiles', 'sales_steps', 'tasks', 'teams']) as t;

select table_privs_are('public', 'deal_steps', 'authenticated', array['SELECT', 'INSERT', 'DELETE'],
  '[S-03] ticked sales steps can be added and removed but not edited');
select table_privs_are('public', 'app_settings', 'authenticated', array['SELECT', 'UPDATE'],
  '[S-03] the settings row can be read and changed but not added or removed');
select table_privs_are('public', 'audit_log', 'authenticated', array['SELECT'],
  '[S-03] the audit log is read-only');
select table_privs_are('public', 'timeline_events', 'authenticated', array['SELECT'],
  '[S-03] timeline events are read-only');
select table_privs_are('public', 'sales_people', 'authenticated', array['SELECT'],
  '[S-03] the sales people list is read-only');

select is(
  (select count(*)::int from information_schema.role_table_grants where table_schema = 'public' and grantee = 'anon'), 0,
  '[S-03] signed-out visitors have no table permissions');

select is(
  (select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'v')
      and not exists (select 1 from information_schema.role_table_grants g
                      where g.table_schema = 'public' and g.table_name = c.relname and g.grantee = 'authenticated')), 0,
  '[S-03] every table and view has its permissions granted explicitly');

select * from finish();
rollback;
