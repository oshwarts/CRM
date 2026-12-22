-- Demo mode, phase 2: a management-facing "demo admin" account that can tour the system's full
-- breadth live - including screens the first (MBA/agent-level) demo account never touched -
-- while still never exposing real customer data.
--
-- 1. profiles.demo_admin_view: a frontend-only flag (never read by RLS or any edge function).
--    It lets a specific role='demo' account open the admin-only *screens* (Settings/Users/Agents)
--    in the UI, purely for structure - the real admin DB power (is_admin()) stays false for it,
--    so it still can't write real settings, see real users, or call the admin edge functions.
--
-- 2. Tables that hold shared reference/catalog content with no customer identity (procedures,
--    implant options, equipment/robotic-system catalogs, the learn curriculum, process template
--    library, pipeline stage names, the info library, vendor/organization names) are opened back
--    up to the demo role exactly like they already are to every real agent - there is nothing
--    customer-identifying in them, so there is nothing to isolate.
--
-- 3. Tables that DO hold real customer/business data get the same is_demo treatment as phase 1:
--    patient_scans, competitor_intel and processes become root tables with their own is_demo
--    flag; consumable_minimums/consumable_counts/consumable_count_lines and case_volumes are
--    scoped by a join to their hospital's is_demo flag (same pattern as doctor_hospitals before).
--
-- Left out on purpose (stays blocked, same as phase 1): roster/shift scheduling tables
-- (agent_availability, schedule_assignments, roster_weeks, roster_notifications) - their read
-- policies are open company-wide, so isolating them would mean either showing the demo account
-- real colleagues' shifts or polluting the real roster with fake rows, neither acceptable; the
-- audit log (already admin-only, and a real admin screen that must never show fabricated
-- history); app_settings (already contains a real contact email and backup timestamp); and the
-- smaller per-doctor links (doctor_roles, doctor_robotic_systems, hospital_robotic_systems,
-- doctor_procedure_equipment) which are minor and still reference real doctors/hospitals.

alter table public.profiles add column demo_admin_view boolean not null default false;

-- 1) open the shared reference/catalog tables back up to the demo role
do $$
declare
  r record;
  reference_tables text[] := array[
    'procedures','implant_options','implant_fields',
    'consumable_items','consumable_usage',
    'robotic_systems','company_robotic_systems','competitor_robotic_systems',
    'equipment_items','equipment_item_parts',
    'process_templates','process_template_steps','training_stages',
    'learn_topics','learn_cards','learn_lessons','learn_cases','learn_tracks','learn_track_items','learn_sequences',
    'learn_progress','learn_attempts','learn_daily',
    'pipeline_stages','procedure_template_stages',
    'info_categories','info_documents','info_document_procedures',
    'organizations','companies'
  ];
begin
  for r in select tablename from pg_tables where schemaname = 'public' and tablename = any (reference_tables) loop
    execute format('drop policy if exists demo_block on public.%I', r.tablename);
  end loop;
end $$;

-- 2) root tables for real customer/business data the demo-admin tour needs to show, fabricated
alter table public.patient_scans   add column is_demo boolean not null default public.is_demo();
alter table public.competitor_intel add column is_demo boolean not null default public.is_demo();
alter table public.processes       add column is_demo boolean not null default public.is_demo();

drop policy if exists demo_block on public.patient_scans;
drop policy if exists demo_block on public.competitor_intel;
drop policy if exists demo_block on public.processes;

create policy demo_scope_patient_scans on public.patient_scans
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_competitor_intel on public.competitor_intel
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_processes on public.processes
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());

-- 3) child tables scoped by a join to their hospital's is_demo flag (no column of their own)
drop policy if exists demo_block on public.consumable_minimums;
drop policy if exists demo_block on public.consumable_counts;
drop policy if exists demo_block on public.consumable_count_lines;
drop policy if exists demo_block on public.case_volumes;

create policy demo_scope_consumable_minimums on public.consumable_minimums
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = consumable_minimums.hospital_id and h.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = consumable_minimums.hospital_id and h.is_demo = public.is_demo()));

create policy demo_scope_consumable_counts on public.consumable_counts
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = consumable_counts.hospital_id and h.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = consumable_counts.hospital_id and h.is_demo = public.is_demo()));

create policy demo_scope_consumable_count_lines on public.consumable_count_lines
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (
    select 1 from public.consumable_counts c join public.hospitals h on h.id = c.hospital_id
    where c.id = consumable_count_lines.count_id and h.is_demo = public.is_demo()
  ))
  with check (public.is_real_developer() or exists (
    select 1 from public.consumable_counts c join public.hospitals h on h.id = c.hospital_id
    where c.id = consumable_count_lines.count_id and h.is_demo = public.is_demo()
  ));

create policy demo_scope_case_volumes on public.case_volumes
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = case_volumes.hospital_id and h.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.hospitals h where h.id = case_volumes.hospital_id and h.is_demo = public.is_demo()));
