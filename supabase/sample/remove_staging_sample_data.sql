-- Removes the made-up sample data loaded by staging_sample_data.sql (every record whose id starts with
-- "dddd"), plus anything added to it later: tasks, activities, timeline entries and ticked steps.
-- Real records are never touched. The audit log keeps its history.
--
-- Run:  supabase db query --linked -f supabase/sample/remove_staging_sample_data.sql

begin;

create temp table sample_companies on commit drop as select id from public.companies where id::text like 'dddd%';
create temp table sample_contacts  on commit drop as
  select id from public.contacts where id::text like 'dddd%' or company_id in (select id from sample_companies);
create temp table sample_deals     on commit drop as
  select id from public.deals where id::text like 'dddd%' or company_id in (select id from sample_companies)
                                 or contact_id in (select id from sample_contacts);

delete from public.deal_steps      where deal_id in (select id from sample_deals);
delete from public.tasks           where deal_id in (select id from sample_deals) or contact_id in (select id from sample_contacts)
                                      or company_id in (select id from sample_companies);
delete from public.activities      where deal_id in (select id from sample_deals) or contact_id in (select id from sample_contacts)
                                      or company_id in (select id from sample_companies);
delete from public.timeline_events where deal_id in (select id from sample_deals) or contact_id in (select id from sample_contacts)
                                      or company_id in (select id from sample_companies);
delete from public.deals           where id in (select id from sample_deals);
update public.companies set primary_contact_id = null where id in (select id from sample_companies);
delete from public.contacts        where id in (select id from sample_contacts);
delete from public.companies       where id in (select id from sample_companies);

commit;
