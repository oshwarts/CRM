-- Demo mode: a dedicated 'demo' role for a sandboxed account used for outside presentations
-- (an MBA lecturer demo, etc). Demo rows are tagged is_demo on a handful of "root" tables -
-- doctors, hospitals, meetings, meeting_tasks (the real tasks table) and projects - plus their
-- direct junction/child tables, scoped by the parent row's flag. Everyone else never sees
-- is_demo rows there, and the demo role sees nothing at all outside this sandbox: every other
-- table in the schema (patient scans, consumables, settings, admin screens, audit log, learn,
-- roster, reports, competitors, …) gets a blanket restrictive deny for role = 'demo', on top of
-- the existing app-level is_admin()/isAdmin gates that already block the admin-only screens.
-- The real developer account can still see and edit demo rows directly (to curate the demo
-- ahead of time); everyone else is fully blind to them, same as the existing test-user pattern.

alter table public.profiles drop constraint profiles_role_check;
alter table public.profiles add constraint profiles_role_check check (role in ('agent','admin','demo'));

create or replace function public.is_demo()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'demo' from public.profiles where id = auth.uid()), false)
$$;
revoke all on function public.is_demo() from public, anon;
grant execute on function public.is_demo() to authenticated;

-- hide the demo account's own profile row from everyone except the real developer and itself
create policy profiles_hide_demo on public.profiles
  as restrictive for select to authenticated
  using (role <> 'demo' or id = auth.uid() or public.is_real_developer());

-- root tables: a dedicated is_demo flag, defaulting to whether the inserting session is the demo role
alter table public.doctors       add column is_demo boolean not null default public.is_demo();
alter table public.hospitals     add column is_demo boolean not null default public.is_demo();
alter table public.meetings      add column is_demo boolean not null default public.is_demo();
alter table public.meeting_tasks add column is_demo boolean not null default public.is_demo();
alter table public.projects      add column is_demo boolean not null default public.is_demo();

create policy demo_scope_doctors on public.doctors
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_hospitals on public.hospitals
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_meetings on public.meetings
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_meeting_tasks on public.meeting_tasks
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());
create policy demo_scope_projects on public.projects
  as restrictive for all to authenticated
  using (is_demo = public.is_demo() or public.is_real_developer())
  with check (is_demo = public.is_demo() or public.is_real_developer());

-- child/junction tables: no column of their own, scoped by their parent row's is_demo
create policy demo_scope_meeting_doctors on public.meeting_doctors
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_doctors.meeting_id and m.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_doctors.meeting_id and m.is_demo = public.is_demo()));

create policy demo_scope_meeting_contacts on public.meeting_contacts
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_contacts.meeting_id and m.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_contacts.meeting_id and m.is_demo = public.is_demo()));

create policy demo_scope_meeting_agents on public.meeting_agents
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_agents.meeting_id and m.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.meetings m where m.id = meeting_agents.meeting_id and m.is_demo = public.is_demo()));

create policy demo_scope_task_subtasks on public.task_subtasks
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.meeting_tasks t where t.id = task_subtasks.task_id and t.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.meeting_tasks t where t.id = task_subtasks.task_id and t.is_demo = public.is_demo()));

create policy demo_scope_project_areas on public.project_areas
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.projects p where p.id = project_areas.project_id and p.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.projects p where p.id = project_areas.project_id and p.is_demo = public.is_demo()));

create policy demo_scope_project_updates on public.project_updates
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.projects p where p.id = project_updates.project_id and p.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.projects p where p.id = project_updates.project_id and p.is_demo = public.is_demo()));

create policy demo_scope_doctor_hospitals on public.doctor_hospitals
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_hospitals.doctor_id and d.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_hospitals.doctor_id and d.is_demo = public.is_demo()));

create policy demo_scope_doctor_companies on public.doctor_companies
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_companies.doctor_id and d.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_companies.doctor_id and d.is_demo = public.is_demo()));

create policy demo_scope_doctor_procedures on public.doctor_procedures
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_procedures.doctor_id and d.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_procedures.doctor_id and d.is_demo = public.is_demo()));

create policy demo_scope_doctor_preop_plans on public.doctor_preop_plans
  as restrictive for all to authenticated
  using (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_preop_plans.doctor_id and d.is_demo = public.is_demo()))
  with check (public.is_real_developer() or exists (select 1 from public.doctors d where d.id = doctor_preop_plans.doctor_id and d.is_demo = public.is_demo()));

-- every other table in the schema (patient_scans, consumables, learn, roster, settings, audit
-- log, competitors, reports, project_files, companies, …): the demo role gets nothing there,
-- full stop. Only this session's own table list is skipped, since it is already scoped above.
do $$
declare
  r record;
  allowed text[] := array[
    'profiles','doctors','hospitals','meetings','meeting_tasks','projects',
    'meeting_doctors','meeting_contacts','meeting_agents','task_subtasks',
    'project_areas','project_updates',
    'doctor_hospitals','doctor_companies','doctor_procedures','doctor_preop_plans'
  ];
begin
  for r in select tablename from pg_tables where schemaname = 'public' and tablename <> all (allowed) loop
    execute format('drop policy if exists demo_block on public.%I', r.tablename);
    execute format(
      'create policy demo_block on public.%I as restrictive for all to authenticated using (not public.is_demo()) with check (not public.is_demo())',
      r.tablename
    );
  end loop;
end $$;
