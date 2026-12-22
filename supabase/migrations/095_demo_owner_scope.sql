-- Phase 1/2 assumed a single demo account; there are now two (an MBA-lecturer agent-level demo
-- and a management-facing admin-level demo), and is_demo alone can't tell their sandboxes apart -
-- every demo row was visible to every demo account. Add demo_owner_id (defaults to the inserting
-- demo session's own id) so each demo account only ever sees the rows it created itself. The real
-- developer keeps seeing everything, same as before.

alter table public.doctors          add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.hospitals        add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.meetings         add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.meeting_tasks    add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.projects         add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.patient_scans    add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.competitor_intel add column demo_owner_id uuid references public.profiles(id) on delete set null;
alter table public.processes        add column demo_owner_id uuid references public.profiles(id) on delete set null;

alter table public.doctors          alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.hospitals        alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.meetings         alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.meeting_tasks    alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.projects         alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.patient_scans    alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.competitor_intel alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);
alter table public.processes        alter column demo_owner_id set default (case when public.is_demo() then auth.uid() end);

-- the rows already seeded for the MBA demo account belong to it
update public.doctors       set demo_owner_id = '5a2988c7-7502-4807-a414-e91260089186' where is_demo and demo_owner_id is null;
update public.hospitals     set demo_owner_id = '5a2988c7-7502-4807-a414-e91260089186' where is_demo and demo_owner_id is null;
update public.meetings      set demo_owner_id = '5a2988c7-7502-4807-a414-e91260089186' where is_demo and demo_owner_id is null;
update public.meeting_tasks set demo_owner_id = '5a2988c7-7502-4807-a414-e91260089186' where is_demo and demo_owner_id is null;
update public.projects      set demo_owner_id = '5a2988c7-7502-4807-a414-e91260089186' where is_demo and demo_owner_id is null;

drop policy demo_scope_doctors on public.doctors;
drop policy demo_scope_hospitals on public.hospitals;
drop policy demo_scope_meetings on public.meetings;
drop policy demo_scope_meeting_tasks on public.meeting_tasks;
drop policy demo_scope_projects on public.projects;
drop policy demo_scope_patient_scans on public.patient_scans;
drop policy demo_scope_competitor_intel on public.competitor_intel;
drop policy demo_scope_processes on public.processes;

create policy demo_scope_doctors on public.doctors
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_hospitals on public.hospitals
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_meetings on public.meetings
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_meeting_tasks on public.meeting_tasks
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_projects on public.projects
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_patient_scans on public.patient_scans
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_competitor_intel on public.competitor_intel
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
create policy demo_scope_processes on public.processes
  as restrictive for all to authenticated
  using (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end))
  with check (public.is_real_developer() or (case when public.is_demo() then demo_owner_id = auth.uid() else not is_demo end));
