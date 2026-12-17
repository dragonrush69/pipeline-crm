-- S-03 / D-029: table permissions are granted explicitly.
--
-- Newer hosted Supabase projects no longer give the `authenticated` role access to new tables by
-- default, so on staging signed-in users couldn't even read their own profile (and were signed out).
-- Local Supabase still grants everything by default. To make both behave the same, take every
-- table permission away from signed-in users, then grant exactly what the app needs.
-- Row Level Security still decides which rows each person can see and change.

revoke all on all tables in schema public from authenticated;
alter default privileges in schema public revoke all on tables from authenticated;

-- Records people work on: read and write, limited row by row by RLS.
grant select, insert, update, delete on
  public.activities,
  public.companies,
  public.contacts,
  public.deals,
  public.invitations,
  public.leads,
  public.option_values,
  public.pipeline_stages,
  public.profiles,
  public.sales_steps,
  public.tasks,
  public.teams
to authenticated;

-- Ticked sales steps are added or removed, never edited (F-035).
grant select, insert, delete on public.deal_steps to authenticated;

-- One settings row: admins change it, nobody adds or removes rows (F-075).
grant select, update on public.app_settings to authenticated;

-- Written only by database triggers (F-090, S-27).
grant select on public.audit_log, public.timeline_events to authenticated;

-- Picker of sales people (F-025).
grant select on public.sales_people to authenticated;
