import { useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useCanDelete } from '../lib/permissions'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  Building2,
  ChevronDown,
  CalendarDays,
  CheckSquare,
  Heart,
  Package,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react'
import {
  useDeleteDoctor,
  useDeletePreopPlan,
  useDoctor,
  useDoctorMeetings,
  useFavorites,
  useProcedures,
  useSavePreopPlan,
  useToggleFavorite,
} from '../lib/api'
import { formatDays } from '../lib/clinics'
import { PrivateClinics } from '../components/PrivateClinics'
import { DoctorFormModal } from '../components/DoctorFormModal'
import { MeetingFormModal } from '../components/MeetingFormModal'
import { TaskFormModal } from '../components/TaskFormModal'
import { DoctorTimeline } from '../components/DoctorTimeline'
import { QuickContact } from '../components/QuickContact'
import { DoctorPipeline } from '../components/DoctorPipeline'
import { SurgicalCourseSection } from '../components/SurgicalCourse'
import { LinkedTasks, useLinkedTasks } from '../components/LinkedTasks'
import { cadenceLabelFn, contactState } from '../lib/cadence'
import { CompetitorSection } from '../components/CompetitorSection'
import { InvestigationsSection } from '../components/InvestigationsSection'
import { DoctorDigest } from '../components/DoctorDigest'
import { DoctorExtras } from '../components/DoctorExtras'
import { openCount, useInvestigations } from '../lib/investigations'
import { ContactsSection } from '../components/ContactsSection'
import { CaseVolumesEditor } from '../components/CaseVolumesEditor'
import { EquipmentPlanEditor } from '../components/EquipmentPlanEditor'
import { PickingListModal } from '../components/PickingListModal'
import { PreopPlanForm, PreopPlanSummary } from '../components/PreopPlanForm'
import { StickyActions } from '../components/StickyActions'
import { PREOP_SCHEMAS, schemaFor, type PreopSchema } from '../lib/preopForm'
import {
  ConfirmButton,
  EmptyState,
  ErrorState,
  Field,
  Spinner,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from '../components/ui'
import {
  doctorStatusLabelsOf,
  meetingStatusLabelsOf,
  sectorLabelsOf,
  type PreopPlanWithProcedure,
} from '../lib/types'
import { classNames, daysUntil, formatDate } from '../lib/utils'

/** one labelled fact in the header: the labels line up, long values wrap */
function HeaderFact({ label, tone, children }: { label: string; tone?: 'warn' | 'bad'; children: ReactNode }) {
  return (
    <>
      <dt className="text-slate-500">{label}</dt>
      <dd className={classNames('min-w-0 break-words', tone === 'warn' ? 'text-amber-700' : tone === 'bad' ? 'font-medium text-red-600' : 'text-slate-700')}>{children}</dd>
    </>
  )
}

/** "today" / "yesterday" / "N days ago" */
const daysAgo = (n: number, t: TFunction) => (n <= 0 ? t('today') : n === 1 ? t('yesterday') : t('daysAgoCount', { count: n }))

const PRIMARY_TABS = [
  { id: 'timeline', labelKey: 'timelineTab' },
  { id: 'meetings', labelKey: 'meetingsTab' },
  { id: 'tasks', labelKey: 'tasksTab' },
]
const MORE_TABS = [
  { id: 'details', labelKey: 'detailsTab' },
  { id: 'contacts', labelKey: 'contactsTab' },
  { id: 'hospitals', labelKey: 'hospitalsAndClinicsTab' },
  { id: 'procedures', labelKey: 'procedures' },
  { id: 'volumes', labelKey: 'volumesTab' },
  { id: 'equipment', labelKey: 'equipmentTab' },
  { id: 'preop', labelKey: 'preopPlanningTab' },
  { id: 'course', labelKey: 'surgicalCourseTab' },
  { id: 'competitors', labelKey: 'competitorsTab' },
  { id: 'investigations', labelKey: 'investigations' },
]

export default function DoctorProfile() {
  const { t } = useTranslation('doctors')
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const doctor = useDoctor(id)
  const meetings = useDoctorMeetings(id)
  const favorites = useFavorites()
  const toggleFav = useToggleFavorite()
  const deleteDoctor = useDeleteDoctor()
  const canDelete = useCanDelete()
  const linkedTasks = useLinkedTasks({ doctorId: id })
  const investigations = useInvestigations(id)
  const openInvestigations = openCount(investigations.data)
  const allProcedures = useProcedures()
  const procedureName = (p: { id: string; name: string }) => allProcedures.data?.find((x) => x.id === p.id)?.name ?? p.name

  const [tab, setTab] = useState('timeline')
  const [moreOpen, setMoreOpen] = useState(false) // phone: the rarely used tabs behind "עוד"
  const [editing, setEditing] = useState(false)
  const [addMeeting, setAddMeeting] = useState(false)
  const [addTask, setAddTask] = useState(false)
  const [picking, setPicking] = useState(false)

  if (doctor.isLoading) return <Spinner />
  // an id that is not a valid uuid is answered by the database with an error: for the person it is the same "not found"
  const badId = (doctor.error as { code?: string } | null)?.code === '22P02'
  if (doctor.error && !doctor.data && !badId) return <ErrorState error={doctor.error} /> // cached data stays visible when only a background refresh failed
  if (!doctor.data)
    return (
      <EmptyState
        title={t('doctorNotFound')}
        hint={t('maybeDeletedOrWrongLink')}
        action={
          <Link to="/doctors" className="btn-primary">
            {t('toDoctorsList')}
          </Link>
        }
      />
    )

  const d = doctor.data
  const isFav = (favorites.data ?? []).includes(d.id)
  const contact = contactState(d, meetings.data ?? [])
  const moreInTab = MORE_TABS.some((t) => t.id === tab)
  const firstHospital = d.doctor_hospitals[0]?.hospital
  // the last meeting that already took place (not a booked one, not a cancelled one)
  const lastMeetingDate = contact.lastDate
  const daysSince = lastMeetingDate != null ? -(daysUntil(lastMeetingDate) ?? 0) : null

  return (
    <div className="space-y-4 sm:space-y-5">
      <div className="card overflow-hidden">
        <div aria-hidden className="h-1.5 bg-gradient-to-l from-[#00326d] via-[#1863dc] to-[#cc3366]" />
        <div className="space-y-3 p-4 sm:space-y-4 sm:p-5">
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <span aria-hidden className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-[#00326d] text-xl font-semibold text-white sm:h-16 sm:w-16 sm:text-2xl">
              {(d.name.trim()[0] ?? '?').toUpperCase()}
            </span>
            <div className="min-w-0 flex-1">
              <h1 className="no-accent break-words text-2xl font-semibold leading-tight sm:text-3xl">
                {d.title} {d.name}
              </h1>
              <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
                <span
                  className={classNames(
                    'chip',
                    d.status === 'potential' ? 'border-amber-200 bg-amber-50 text-amber-700' : d.status === 'lost' ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-green-200 bg-green-50 text-green-700',
                  )}
                >
                  {doctorStatusLabelsOf(t)[d.status] ?? d.status}
                </span>
                {d.position && <span className="min-w-0 break-words text-sm text-slate-500">{d.position}</span>}
              </div>
            </div>
            <button
              className={classNames('btn-secondary shrink-0 !px-3', isFav && 'border-red-200 text-red-500')}
              title={isFav ? t('removeFromFavoritesPlain') : t('addToFavoritesPlain')}
              aria-label={isFav ? t('removeFromFavoritesPlain') : t('addToFavoritesPlain')}
              aria-pressed={isFav}
              disabled={toggleFav.isPending}
              onClick={() => toggleFav.mutate({ doctorId: d.id, isFavorite: isFav })}
            >
              <Heart size={18} fill={isFav ? 'currentColor' : 'none'} />
            </button>
          </div>

          {firstHospital && (
            <p className="flex items-start gap-1.5 text-sm text-slate-500">
              <Building2 size={14} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">
                {firstHospital.name}
                {d.doctor_hospitals.length > 1 ? ` +${d.doctor_hospitals.length - 1}` : ''}
              </span>
            </p>
          )}

          <QuickContact phone={d.phone} email={d.email} place={firstHospital ? [firstHospital.name, firstHospital.city].filter(Boolean).join(' ') : null} />

          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5 text-sm">
            {d.doctor_companies.length > 0 && <HeaderFact label={t('companiesField')}>{d.doctor_companies.map((c) => c.company?.name).filter(Boolean).join(' · ')}</HeaderFact>}
            {d.doctor_robotic_systems.length > 0 && (
              <HeaderFact label={t('robotics')}>
                {d.doctor_robotic_systems
                  .map((r) => r.system?.name)
                  .filter(Boolean)
                  .join(' · ')}
              </HeaderFact>
            )}
            <HeaderFact label={t('lastActivity')} tone={daysSince != null && daysSince > 90 ? 'warn' : undefined}>
              {lastMeetingDate ? `${formatDate(lastMeetingDate)} (${daysAgo(daysSince ?? 0, t)})` : t('noMeetingYet')}
            </HeaderFact>
            {d.contact_cadence_days && (
              <HeaderFact label={t('contactCadenceTitle')} tone={contact.status === 'due' ? 'bad' : contact.status === 'soon' ? 'warn' : undefined}>
                {cadenceLabelFn(t)(d.contact_cadence_days)}
                {contact.nextMeeting
                  ? ` · ${t('nextMeetingOnDate', { date: formatDate(contact.nextMeeting) })}`
                  : contact.dueDate
                    ? ` · ${t('dueOnDate', { date: formatDate(contact.dueDate) })}${contact.status === 'due' ? ` ${t('overdueSuffix')}` : ''}`
                    : ''}
              </HeaderFact>
            )}
          </dl>

          <div className="space-y-2 border-t border-slate-100 pt-3 sm:flex sm:flex-wrap sm:items-center sm:gap-2 sm:space-y-0 sm:pt-4">
            <div className="grid grid-cols-2 gap-2 sm:flex">
              <button className="btn-primary" onClick={() => setAddMeeting(true)}>
                <CalendarDays size={16} />
                {t('newMeeting')}
              </button>
              <button className="btn-secondary" onClick={() => setAddTask(true)}>
                <CheckSquare size={16} />
                {t('task')}
              </button>
            </div>
            <span className="hidden flex-1 sm:block" />
            <div className={classNames('grid gap-2 sm:flex sm:items-center', canDelete(d.created_by) ? 'grid-cols-3' : 'grid-cols-2')}>
              <button className="btn-secondary" onClick={() => setPicking(true)}>
                <Package size={16} />
                {t('picking')}
              </button>
              <button className="btn-secondary" onClick={() => setEditing(true)}>
                <Pencil size={16} />
                {t('edit')}
              </button>
              {canDelete(d.created_by) && (
                <ConfirmButton
                  className="btn-ghost !text-red-600"
                  message={t('confirmDeleteDoctor', { name: d.name })}
                  label={t('deleteDoctorLabel', { name: d.name })}
                  onConfirm={() => deleteDoctor.mutate(d.id, { onSuccess: () => navigate('/doctors') })}
                >
                  <Trash2 size={16} />
                  {t('deleteAction')}
                </ConfirmButton>
              )}
            </div>
          </div>
        </div>
      </div>

      {(d.status === 'potential' || d.status === 'lost') && <DoctorPipeline doctor={d} />}

      <DoctorDigest doctorId={d.id} />

      <Tabs value={tab} onChange={(v) => (setTab(v), setMoreOpen(false))}>
        {/* a phone: the four everyday tabs and "עוד" (a grid of the rest) instead of twelve tabs that scroll sideways; a wide screen: all of them */}
        <div className="sm:hidden [&_[role=tab]]:!px-2">
          <TabList>
            {PRIMARY_TABS.map((tb) => (
              <Tab key={tb.id} id={tb.id}>
                {tb.id === 'meetings' ? `${t(tb.labelKey)} (${meetings.data?.length ?? 0})` : tb.id === 'tasks' ? `${t(tb.labelKey)} (${linkedTasks.open.length})` : tb.id === 'investigations' && openInvestigations > 0 ? `${t(tb.labelKey)} (${openInvestigations})` : t(tb.labelKey)}
              </Tab>
            ))}
            <button
              type="button"
              aria-haspopup="true"
              aria-expanded={moreOpen}
              onClick={() => setMoreOpen((v) => !v)}
              className={classNames(
                'inline-flex min-h-[40px] flex-1 shrink-0 items-center justify-center gap-0.5 whitespace-nowrap rounded-lg px-2 py-2 text-sm font-medium transition',
                moreInTab ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-500 hover:text-slate-700',
              )}
            >
              {moreInTab ? t(MORE_TABS.find((tb) => tb.id === tab)?.labelKey ?? '') : t('more')}
              <ChevronDown size={14} aria-hidden className={classNames('transition', moreOpen && 'rotate-180')} />
            </button>
          </TabList>
          {moreOpen && (
            <div role="group" aria-label={t('moreTabs')} className="-mt-2 mb-4 grid grid-cols-2 gap-2" onKeyDown={(e) => e.key === 'Escape' && setMoreOpen(false)}>
              {MORE_TABS.map((tb) => (
                <button
                  key={tb.id}
                  type="button"
                  aria-current={tab === tb.id ? 'true' : undefined}
                  onClick={() => (setTab(tb.id), setMoreOpen(false))}
                  className={classNames(
                    'min-h-[44px] rounded-xl border px-3 py-2 text-sm font-medium',
                    tab === tb.id ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-700',
                  )}
                >
                  {t(tb.labelKey)}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="hidden sm:block">
          <TabList>
            {[...PRIMARY_TABS, ...MORE_TABS].map((tb) => (
              <Tab key={tb.id} id={tb.id}>
                {tb.id === 'meetings' ? `${t(tb.labelKey)} (${meetings.data?.length ?? 0})` : tb.id === 'tasks' ? `${t(tb.labelKey)} (${linkedTasks.open.length})` : tb.id === 'investigations' && openInvestigations > 0 ? `${t(tb.labelKey)} (${openInvestigations})` : t(tb.labelKey)}
              </Tab>
            ))}
          </TabList>
        </div>

        <TabPanel id="timeline">
          <DoctorTimeline doctorId={d.id} />
        </TabPanel>

        <TabPanel id="details">
          <div className="mb-4">
            <DoctorExtras doctorId={d.id} privateHospital={d.doctor_hospitals.some((h) => h.sector === 'private')} />
          </div>
          <div className="card space-y-4 p-4 sm:p-5">
            <section>
              <h2 className="mb-1 text-sm font-semibold text-slate-600">{t('trackingNotesWithProcessParen')}</h2>
              <p dir="auto" className={classNames('whitespace-pre-wrap break-words text-sm', d.tracking_notes ? 'text-slate-700' : 'text-slate-500')}>
                {d.tracking_notes || t('noTrackingNotes')}
              </p>
            </section>
            <section className="border-t border-slate-100 pt-4">
              <h2 className="mb-1 text-sm font-semibold text-slate-600">{t('generalNotesField')}</h2>
              <p dir="auto" className={classNames('whitespace-pre-wrap break-words text-sm', d.notes ? 'text-slate-700' : 'text-slate-500')}>
                {d.notes || t('noNotes')}
              </p>
            </section>
          </div>
        </TabPanel>

        <TabPanel id="hospitals">
          {d.doctor_hospitals.length === 0 ? (
            <EmptyState title={t('noHospitalsLinked')} hint={t('linkInEditDoctorHint')} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {d.doctor_hospitals.map((h) => (
                <Link key={h.hospital_id} to={`/hospitals/${h.hospital_id}`} className="card block p-4 hover:border-brand-200">
                  <p className="flex items-start gap-2 font-medium text-slate-800">
                    <Building2 size={16} className="mt-1 shrink-0 text-brand-500" />
                    <span className="min-w-0 break-words">{h.hospital?.name ?? '—'}</span>
                  </p>
                  <p className="mt-1 break-words text-sm text-slate-500">
                    {[h.hospital?.city, h.role_at_hospital, sectorLabelsOf(t)[h.sector] ?? h.sector].filter(Boolean).join(' · ')}
                  </p>
                  {(h.clinic_days ?? []).length > 0 && (
                    <p className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-brand-700">
                      <CalendarDays size={14} className="shrink-0" aria-hidden />
                      <span>{t('clinicColonDays', { days: formatDays(h.clinic_days ?? []) })}</span>
                      {h.clinic_hours && <span dir="ltr">{h.clinic_hours}</span>}
                      {h.clinic_note && <span dir="auto" className="text-slate-500">{h.clinic_note}</span>}
                    </p>
                  )}
                </Link>
              ))}
            </div>
          )}
          <PrivateClinics doctorId={d.id} />
        </TabPanel>

        <TabPanel id="procedures">
          {d.doctor_procedures.length === 0 ? (
            <EmptyState title={t('noProceduresChosen')} hint={t('chooseProceduresInEditHint')} />
          ) : (
            <div className="flex flex-wrap gap-2">
              {d.doctor_procedures.map((p) => (
                <span
                  key={p.procedure?.id}
                  className="chip border-brand-200 bg-brand-50 text-brand-700"
                >
                  {p.procedure ? procedureName(p.procedure) : ''}
                </span>
              ))}
            </div>
          )}
        </TabPanel>

        <TabPanel id="volumes">
          {d.doctor_hospitals.length === 0 ? (
            <EmptyState
              title={t('linkHospitalsFirst')}
              hint={t('caseVolumesByHospitalHint')}
            />
          ) : (
            <CaseVolumesEditor
              doctorId={d.id}
              entityOptions={d.doctor_hospitals.map((h) => ({
                id: h.hospital_id,
                label: h.hospital?.name ?? '—',
              }))}
            />
          )}
        </TabPanel>

        <TabPanel id="equipment">
          <EquipmentPlanEditor
            doctorId={d.id}
            procedures={d.doctor_procedures
              .map((p) => p.procedure)
              .filter((p): p is NonNullable<typeof p> => !!p)
              .map((p) => ({ id: p.id, name: p.name }))}
          />
        </TabPanel>

        <TabPanel id="preop">
          <PreopSection doctorId={d.id} plans={d.doctor_preop_plans} />
        </TabPanel>

        <TabPanel id="contacts">
          <ContactsSection doctorId={d.id} />
        </TabPanel>

        <TabPanel id="investigations">
          <InvestigationsSection doctorId={d.id} />
        </TabPanel>

        <TabPanel id="competitors">
          <CompetitorSection doctorId={d.id} />
        </TabPanel>

        <TabPanel id="tasks">
          <LinkedTasks doctorId={d.id} />
        </TabPanel>

        <TabPanel id="course">
          <SurgicalCourseSection doctorId={d.id} />
        </TabPanel>

        <TabPanel id="meetings">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-600">{t('meetingsCountPlain', { count: meetings.data?.length ?? 0 })}</h2>
            <button className="btn-secondary" onClick={() => setAddMeeting(true)}>
              <Plus size={16} />
              {t('newMeeting')}
            </button>
          </div>
          {meetings.isLoading && <Spinner />}
          {meetings.data && meetings.data.length === 0 && (
            <EmptyState title={t('noMeetingsRecorded')} />
          )}
          <div className="space-y-2">
            {(meetings.data ?? []).map((m) => (
              <Link
                key={m.id}
                to={`/meetings/${m.id}?doctor=${d.id}`}
                className="card block p-4 hover:border-brand-200"
              >
                <div className="flex items-start justify-between gap-3">
                  <p className="min-w-0 break-words font-medium text-slate-800">
                    {m.subject || t('meeting')}
                  </p>
                  <span className="shrink-0 text-sm text-slate-500">
                    {formatDate(m.meeting_date)}
                  </span>
                </div>
                <p className="text-sm text-slate-500">
                  {meetingStatusLabelsOf(t)[m.status]}
                  {m.next_followup_date
                    ? ` · ${t('followupColon', { date: formatDate(m.next_followup_date) })}`
                    : ''}
                </p>
              </Link>
            ))}
          </div>
        </TabPanel>
      </Tabs>

      {editing && (
        <DoctorFormModal
          open={editing}
          onClose={() => setEditing(false)}
          doctor={d}
        />
      )}
      {addMeeting && (
        <MeetingFormModal
          open={addMeeting}
          onClose={() => setAddMeeting(false)}
          defaultDoctorId={d.id}
        />
      )}
      {addTask && <TaskFormModal defaults={{ doctor_id: d.id }} onClose={() => setAddTask(false)} />}
      {picking && (
        <PickingListModal
          doctorId={d.id}
          doctorName={`${d.title} ${d.name}`}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  )
}

type PlanDraft = {
  id?: string
  procedure_id: string | null
  surgeon_preferences: string
  surgical_approach: string
  required_equipment: string
  plan_data: Record<string, unknown>
}

function PreopSection({
  doctorId,
  plans,
}: {
  doctorId: string
  plans: PreopPlanWithProcedure[]
}) {
  const { t } = useTranslation('doctors')
  const procedures = useProcedures()
  const savePlan = useSavePreopPlan(doctorId)
  const deletePlan = useDeletePreopPlan(doctorId)
  const [draft, setDraft] = useState<PlanDraft | null>(null)
  const busy = useRef(false) // a second tap before the screen re-renders must not save twice

  const procList = procedures.data ?? []

  // the three planning types, each tied to the procedure that carries its template
  const choices = PREOP_SCHEMAS.map((schema) => ({
    schema,
    procedureId: procList.find((p) => p.planning_template === schema.id)?.id ?? null,
  }))
  // one plan per kind of surgery: a kind that already has a plan cannot be chosen for a new one (edit that plan instead)
  const usedProcedureIds = new Set(plans.map((pl) => pl.procedure_id))
  const freeChoices = choices.filter((c) => c.procedureId && !usedProcedureIds.has(c.procedureId))

  const schemaOfProc = (procId: string | null) =>
    schemaFor(procList.find((p) => p.id === procId)?.planning_template)

  function startNew() {
    const first = freeChoices[0]
    setDraft({
      procedure_id: first?.procedureId ?? null,
      surgeon_preferences: '',
      surgical_approach: '',
      required_equipment: '',
      plan_data: {},
    })
  }

  async function persist(d: PlanDraft) {
    if (busy.current) return
    busy.current = true
    try {
      // only what was filled in: a field set back to "not set" is dropped, the notes are trimmed
      const plan_data: Record<string, unknown> = {}
      for (const [k, v] of Object.entries(d.plan_data)) {
        const val = typeof v === 'string' ? v.trim() : v
        if (val !== '' && val !== null && val !== undefined) plan_data[k] = val
      }
      await savePlan.mutateAsync({ ...d, plan_data, surgeon_preferences: d.surgeon_preferences.trim(), surgical_approach: d.surgical_approach.trim(), required_equipment: d.required_equipment.trim() })
      setDraft(null)
    } catch {
      // the failure is shown by the global toast; the draft stays so that nothing typed is lost
    } finally {
      busy.current = false
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1 basis-48 text-sm text-slate-500">
          {t('separatePlanPerSurgeryHint')}
        </p>
        <button className="btn-secondary" onClick={startNew} disabled={(!!draft && !draft.id) || freeChoices.length === 0} title={freeChoices.length === 0 && !draft ? t('allSurgeryTypesHavePlan') : undefined}>
          <Plus size={16} />
          {t('newPlan')}
        </button>
      </div>

      {plans.length === 0 && !draft && (
        <EmptyState title={t('noPreopPlans')} />
      )}

      {plans.map((plan) =>
        draft?.id === plan.id ? (
          <PreopForm
            key={plan.id}
            value={draft}
            choices={choices}
            usedProcedureIds={usedProcedureIds}
            schema={schemaOfProc(draft.procedure_id)}
            onChange={setDraft}
            onCancel={() => setDraft(null)}
            onSave={() => persist(draft)}
            saving={savePlan.isPending}
          />
        ) : (
          <PlanCard
            key={plan.id}
            plan={plan}
            onEdit={() =>
              setDraft({
                id: plan.id,
                procedure_id: plan.procedure_id,
                surgeon_preferences: plan.surgeon_preferences,
                surgical_approach: plan.surgical_approach,
                required_equipment: plan.required_equipment,
                plan_data: (plan.plan_data ?? {}) as Record<string, unknown>,
              })
            }
            onDelete={() => deletePlan.mutate(plan.id)}
          />
        ),
      )}

      {draft && !draft.id && (
        <PreopForm
          value={draft}
          choices={choices}
          usedProcedureIds={usedProcedureIds}
          schema={schemaOfProc(draft.procedure_id)}
          onChange={setDraft}
          onCancel={() => setDraft(null)}
          onSave={() => persist(draft)}
          saving={savePlan.isPending}
        />
      )}
    </div>
  )
}

function PlanCard({
  plan,
  onEdit,
  onDelete,
}: {
  plan: PreopPlanWithProcedure
  onEdit: () => void
  onDelete: () => void
}) {
  const { t } = useTranslation('doctors')
  const schema = schemaFor(plan.procedure?.planning_template)
  const pd = (plan.plan_data ?? {}) as Record<string, unknown>
  const hasStructured = !!schema
  const procName = plan.procedure?.name ?? t('generalProcedure')

  return (
    <div className="card space-y-3 p-3 sm:p-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 break-words font-semibold text-slate-800">
          {procName}
        </h2>
        <div className="flex shrink-0 gap-1">
          <button className="btn-ghost !px-2.5" aria-label={t('editPlanLabel', { name: procName })} onClick={onEdit}>
            <Pencil size={16} />
          </button>
          <ConfirmButton
            className="btn-ghost !px-2.5 text-red-600"
            label={t('deletePlanLabel', { name: procName })}
            message={t('confirmDeletePreopPlan', { name: procName })}
            onConfirm={onDelete}
          >
            <Trash2 size={16} />
          </ConfirmButton>
        </div>
      </div>

      {schema ? (
        <PreopPlanSummary schema={schema} values={pd} />
      ) : (
        <dl className="space-y-2 text-sm">
          <PreopRow label={t('surgeonPreferences')} value={plan.surgeon_preferences} />
          <PreopRow label={t('surgicalApproach')} value={plan.surgical_approach} />
          <PreopRow label={t('requiredEquipment')} value={plan.required_equipment} />
        </dl>
      )}

      {hasStructured && plan.required_equipment && (
        <dl className="space-y-2 text-sm">
          <PreopRow label={t('requiredEquipment')} value={plan.required_equipment} />
        </dl>
      )}
    </div>
  )
}

function PreopRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="sm:grid sm:grid-cols-[130px_1fr] sm:gap-2">
      <dt className="text-xs text-slate-500 sm:text-sm">{label}</dt>
      <dd dir="auto" className="whitespace-pre-wrap break-words text-slate-700">{value || '—'}</dd>
    </div>
  )
}

function PreopForm({
  value,
  choices,
  usedProcedureIds,
  schema,
  onChange,
  onCancel,
  onSave,
  saving,
}: {
  value: PlanDraft
  choices: { schema: PreopSchema; procedureId: string | null }[]
  usedProcedureIds: Set<string | null>
  schema: PreopSchema | null
  onChange: (v: PlanDraft) => void
  onCancel: () => void
  onSave: () => void
  saving?: boolean
}) {
  const { t } = useTranslation('doctors')
  const isNew = !value.id

  function pick(procedureId: string | null) {
    if (!procedureId || procedureId === value.procedure_id) return
    onChange({ ...value, procedure_id: procedureId, plan_data: {} })
  }

  return (
    <div className="card space-y-4 border-brand-200 p-3 sm:p-4">
      {schema || isNew ? (
        <div role="group" aria-labelledby="preop-kind">
          <p id="preop-kind" className="label">{t('surgery')}</p>
          <div className="grid grid-cols-3 gap-2">
            {choices.map(({ schema: s, procedureId }) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={schema?.id === s.id}
                disabled={!procedureId || (isNew && usedProcedureIds.has(procedureId))}
                onClick={() => pick(procedureId)}
                className={
                  'min-h-[44px] rounded-xl border px-2 py-2.5 text-sm font-semibold transition disabled:opacity-40 ' +
                  (schema?.id === s.id
                    ? 'border-brand-500 bg-brand-50 text-brand-700'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')
                }
              >
                {s.short}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-700">
          {t('oldGeneralProcedurePlanHint')}
        </p>
      )}

      {schema ? (
        <>
          <PreopPlanForm
            schema={schema}
            values={value.plan_data}
            onChange={(pd) => onChange({ ...value, plan_data: pd })}
          />
          <Field label={t('requiredEquipmentFreeText')}>
            <textarea
              className="input min-h-16"
              value={value.required_equipment}
              onChange={(e) => onChange({ ...value, required_equipment: e.target.value })}
            />
          </Field>
        </>
      ) : (
        <>
          <Field label={t('surgeonPreferences')}>
            <textarea
              className="input min-h-20"
              value={value.surgeon_preferences}
              onChange={(e) =>
                onChange({ ...value, surgeon_preferences: e.target.value })
              }
            />
          </Field>
          <Field label={t('surgicalApproach')}>
            <textarea
              className="input min-h-20"
              value={value.surgical_approach}
              onChange={(e) =>
                onChange({ ...value, surgical_approach: e.target.value })
              }
            />
          </Field>
          <Field label={t('requiredEquipmentFreeText')}>
            <textarea
              className="input min-h-16"
              value={value.required_equipment}
              onChange={(e) =>
                onChange({ ...value, required_equipment: e.target.value })
              }
            />
          </Field>
        </>
      )}

      <StickyActions>
        <button type="button" className="btn-secondary flex-1 sm:flex-none" onClick={onCancel}>
          {t('cancel')}
        </button>
        <button type="button" className="btn-primary flex-1 sm:flex-none" onClick={onSave} disabled={saving || (isNew && !value.procedure_id)}>
          {saving ? t('saving') : t('save')}
        </button>
      </StickyActions>
    </div>
  )
}
