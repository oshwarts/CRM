import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { QuickDates } from './QuickDates'
import { Link } from 'react-router-dom'
import { Mail, Plus, Trash2, UserPlus } from 'lucide-react'
import {
  useAgents,
  useCompetitorIntel,
  useCompetitors,
  useContacts,
  useCreateMeeting,
  useDoctors,
  useHospitals,
  useUpdateMeeting,
  type MeetingFormData,
} from '../lib/api'
import { useAuth } from '../context/AuthProvider'
import {
  MEETING_STATUS_LABELS,
  type MeetingWithRelations,
} from '../lib/types'
import { plusDaysISO } from '../lib/utils'
import { toast } from '../lib/toast'
import { normalizeHe } from '../lib/contactMatch'
import type { MentionedDoctor } from '../lib/meetingDoctors'
import { NewDoctorFromMeeting, UnknownDoctorsHint } from './NewDoctorFromMeeting'
import {
  Field,
  Modal,
  MultiSelectChips,
  Tab,
  TabList,
  TabPanel,
  Tabs,
} from './ui'

type Props = {
  open: boolean
  onClose: () => void
  meeting?: MeetingWithRelations
  defaultDoctorId?: string
  defaultHospitalId?: string
  /** a new meeting that starts from a free hour of the calendar */
  defaultDate?: string
  defaultTime?: string
}

function initial(
  meeting: MeetingWithRelations | undefined,
  agentId: string | undefined,
  defaultDoctorId: string | undefined,
  defaultHospitalId?: string,
  defaultDate?: string,
  defaultTime?: string,
): MeetingFormData {
  return {
    subject: meeting?.subject ?? '',
    meeting_date: meeting?.meeting_date ?? defaultDate ?? null,
    meeting_time: meeting?.meeting_time?.slice(0, 5) ?? defaultTime ?? null,
    location: meeting?.location ?? '',
    responsible_agent_id: meeting?.responsible_agent_id ?? agentId ?? null,
    status: meeting?.status ?? 'scheduled',
    summary: meeting?.summary ?? '',
    decisions: meeting?.decisions ?? '',
    next_followup_date: meeting?.next_followup_date ?? null,
    doctorIds: meeting
      ? meeting.meeting_doctors.map((d) => d.doctor?.id).filter((x): x is string => !!x)
      : defaultDoctorId
        ? [defaultDoctorId]
        : [],
    hospitalId: meeting ? meeting.hospital_id : (defaultHospitalId ?? null),
    agentIds: meeting
      ? meeting.meeting_agents.map((a) => a.agent?.id).filter((x): x is string => !!x)
      : [],
    extraParticipants: meeting?.extra_participants ?? '',
    competitor_notes: meeting?.competitor_notes ?? '',
    competitorId: undefined, // not touched: the record of the meeting keeps its competitor
    contactIds: meeting
      ? meeting.meeting_contacts.map((c) => c.contact?.id).filter((x): x is string => !!x)
      : [],
    tasks: meeting
      ? meeting.meeting_tasks.map((t) => ({
          id: t.id,
          description: t.description,
          is_done: t.is_done,
          due_date: t.due_date,
        }))
      : [],
  }
}

const chipBtn =
  'rounded-full border border-brand-200 bg-white px-3 py-1 text-xs font-medium text-brand-700 transition hover:bg-brand-50 max-sm:!min-h-10'

/** pick doctors: the chosen ones stay on top, the rest are found by typing (a long list of chips is not scannable on a phone) */
function DoctorPicker({
  options,
  selected,
  onToggle,
}: {
  options: { id: string; label: string }[]
  selected: string[]
  onToggle: (id: string) => void
}) {
  const { t: tr } = useTranslation('meetings')
  const [q, setQ] = useState('')
  const words = normalizeHe(q).split(' ').filter(Boolean)
  const short = options.length <= 12
  const chosen = options.filter((o) => selected.includes(o.id))
  const rest = options.filter((o) => !selected.includes(o.id))
  const found = words.length ? rest.filter((o) => words.every((w) => normalizeHe(o.label).includes(w))) : short ? rest : []
  const shown = found.slice(0, 30)
  return (
    <div className="space-y-2">
      {!short && (
        <input
          type="search"
          className="input"
          placeholder={tr('formTypeDoctorNameToAdd')}
          aria-label={tr('formSearchDoctorToAddAria')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      )}
      <MultiSelectChips options={[...chosen, ...shown]} selected={selected} onToggle={onToggle} labelOf={(o) => o.label} />
      {found.length > shown.length && <p className="text-xs text-slate-600">{tr('formMoreResultsKeepTyping', { count: found.length - shown.length })}</p>}
      {!short && !words.length && chosen.length === 0 && <p className="text-xs text-slate-600">{tr('formNoDoctorsSelected')}</p>}
      {!short && words.length > 0 && found.length === 0 && <p className="text-xs text-slate-600">{tr('formNoDoctorFoundByName')}</p>}
    </div>
  )
}

export function MeetingFormModal({
  open,
  onClose,
  meeting,
  defaultDoctorId,
  defaultHospitalId,
  defaultDate,
  defaultTime,
}: Props) {
  const { t: tr } = useTranslation('meetings')
  const isEdit = !!meeting
  const { user } = useAuth()
  const agents = useAgents()
  const doctors = useDoctors()
  const hospitals = useHospitals()
  const contacts = useContacts()
  const competitors = useCompetitors()
  const intel = useCompetitorIntel()
  // the competitor the record of this meeting is tied to now (until the person picks another)
  const linkedCompetitor = (meeting ? (intel.data ?? []).find((i) => i.meeting_id === meeting.id)?.competitor_id : null) ?? ''
  const createMeeting = useCreateMeeting()
  const updateMeeting = useUpdateMeeting(meeting?.id ?? '', meeting)
  const saving = createMeeting.isPending || updateMeeting.isPending

  const [tab, setTab] = useState('general')
  const [data, setData] = useState<MeetingFormData>(() =>
    initial(meeting, user?.id, defaultDoctorId, defaultHospitalId, defaultDate, defaultTime),
  )
  const [error, setError] = useState<string | null>(null)
  const [focusTask, setFocusTask] = useState<number | null>(null)
  // a doctor named in the text who is not in the system: offered, created only when the person fills the small form and confirms
  const [newDoctor, setNewDoctor] = useState<{ title?: string; name: string } | null>(null)
  const [dismissed, setDismissed] = useState<ReadonlySet<string>>(new Set())
  const writtenText = [data.subject, data.summary, data.decisions, data.extraParticipants, data.competitor_notes].join('\n')
  const hint = (
    <UnknownDoctorsHint
      text={writtenText}
      dismissed={dismissed}
      onDismiss={(n) => setDismissed((s) => new Set(s).add(n))}
      onCreate={(m: MentionedDoctor) => setNewDoctor(m)}
    />
  )
  // what the form held when it opened - to know whether closing it loses something
  const opened = useRef(JSON.stringify(data))
  const submitting = useRef(false)
  const subjectRef = useRef<HTMLInputElement>(null)
  const dirty = JSON.stringify(data) !== opened.current
  function close() {
    if (dirty && !window.confirm(tr('formConfirmCloseWithoutSaving'))) return
    onClose()
  }

  function patch(p: Partial<MeetingFormData>) {
    setData((d) => ({ ...d, ...p }))
  }
  function patchTask(i: number, p: Partial<MeetingFormData['tasks'][number]>) {
    setData((d) => ({ ...d, tasks: d.tasks.map((t, x) => (x === i ? { ...t, ...p } : t)) }))
  }

  const [triedSave, setTriedSave] = useState(false)
  // a task row with a date, a tick or an existing task whose text was wiped would otherwise vanish silently
  const badTask = data.tasks.findIndex((t) => !t.description.trim() && (t.id || t.due_date || t.is_done))

  async function submit() {
    if (submitting.current) return
    setError(null)
    if (!data.subject.trim()) {
      setTab('general')
      setTriedSave(true)
      setTimeout(() => subjectRef.current?.focus(), 0)
      return
    }
    if (badTask >= 0) {
      setTab('content')
      setTriedSave(true)
      return
    }
    submitting.current = true
    try {
      const clean = { ...data, subject: data.subject.trim(), location: data.location.trim() }
      if (isEdit) await updateMeeting.mutateAsync(clean)
      else await createMeeting.mutateAsync(clean)
      toast(isEdit ? tr('formMeetingUpdated') : tr('formMeetingAdded'))
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as { message: unknown }).message) : tr('formSaveFailed'))
    } finally {
      submitting.current = false
    }
  }

  const hospitalContacts = (contacts.data ?? []).filter((c) => c.hospital_id === data.hospitalId)

  return (
    <>
    <Modal
      open={open}
      onClose={close}
      title={isEdit ? tr('formEditMeeting') : tr('formAddNewMeeting')}
      size="xl"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void submit()
        }}
      >
      <Tabs value={tab} onChange={setTab}>
        <TabList>
          <Tab id="general">{tr('formGeneralDetails')}</Tab>
          <Tab id="doctors">
            {tr('formParticipants')}
            {data.doctorIds.length + data.agentIds.length + data.contactIds.length > 0 &&
              ` (${data.doctorIds.length + data.agentIds.length + data.contactIds.length})`}
          </Tab>
          <Tab id="content">{tr('formMeetingContent')}</Tab>
        </TabList>

        <TabPanel id="general">
          <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:gap-x-4">
            <Field
              label={tr('formMeetingSubject')}
              className="col-span-2"
              error={triedSave && !data.subject.trim() ? tr('formSubjectRequired') : undefined}
            >
              <input
                ref={subjectRef}
                className="input"
                value={data.subject}
                onChange={(e) => patch({ subject: e.target.value })}
                placeholder={tr('formEnterMeetingSubject')}
                enterKeyHint="done"
                autoComplete="off"
                required
                aria-invalid={triedSave && !data.subject.trim()}
              />
            </Field>
            <Field label={tr('formDate')} className="col-span-2 min-w-0 sm:col-span-1">
              <input
                type="date"
                className="input"
                value={data.meeting_date ?? ''}
                onChange={(e) => patch({ meeting_date: e.target.value || null })}
              />
              <QuickDates value={data.meeting_date} onPick={(iso) => patch({ meeting_date: iso })} />
            </Field>
            <Field label={tr('formTime')} className="col-span-2 min-w-0 sm:col-span-1">
              <input
                type="time"
                className="input"
                value={data.meeting_time ?? ''}
                onChange={(e) => patch({ meeting_time: e.target.value || null })}
              />
            </Field>
            <Field label={tr('hospital')} className="col-span-2">
              <select
                className="input"
                value={data.hospitalId ?? ''}
                onChange={(e) => {
                  const id = e.target.value || null
                  // contacts belong to a hospital — drop the ones of the previous hospital
                  const keep = data.contactIds.filter(
                    (cid) => (contacts.data ?? []).find((c) => c.id === cid)?.hospital_id === id,
                  )
                  patch({ hospitalId: id, contactIds: keep })
                }}
              >
                <option value="">{tr('formNoneOutsideHospital')}</option>
                {(hospitals.data ?? []).map((h) => (
                  <option key={h.id} value={h.id}>
                    {h.name}
                    {h.city ? ` – ${h.city}` : ''}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('formStatus')} className="col-span-2 sm:col-span-1">
              <select
                className="input"
                value={data.status}
                onChange={(e) => patch({ status: e.target.value })}
              >
                {Object.entries(MEETING_STATUS_LABELS).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('formResponsibleAgent')} className="col-span-2 sm:col-span-1">
              <select
                className="input"
                value={data.responsible_agent_id ?? ''}
                onChange={(e) =>
                  patch({ responsible_agent_id: e.target.value || null })
                }
              >
                <option value="">{tr('formNone')}</option>
                {(agents.data ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.full_name || a.email}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={tr('formLocationOptional')} className="col-span-2">
              <input
                className="input"
                value={data.location}
                onChange={(e) => patch({ location: e.target.value })}
                placeholder={tr('formMeetingLocation')}
                autoComplete="off"
              />
            </Field>

            <Field label={tr('formNextFollowupDateOptional')} className="col-span-2">
              <input
                type="date"
                className="input sm:max-w-48"
                value={data.next_followup_date ?? ''}
                onChange={(e) =>
                  patch({ next_followup_date: e.target.value || null })
                }
              />
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                <button type="button" className={chipBtn} onClick={() => patch({ next_followup_date: plusDaysISO(7) })}>
                  {tr('inAWeek')}
                </button>
                <button type="button" className={chipBtn} onClick={() => patch({ next_followup_date: plusDaysISO(14) })}>
                  {tr('inTwoWeeks')}
                </button>
                <button type="button" className={chipBtn} onClick={() => patch({ next_followup_date: plusDaysISO(30) })}>
                  {tr('formInAMonth')}
                </button>
                {data.next_followup_date && (
                  <button
                    type="button"
                    className="rounded-full px-3 py-1 text-xs text-slate-600 hover:bg-slate-100 max-sm:!min-h-10"
                    onClick={() => patch({ next_followup_date: null })}
                  >
                    {tr('formClear')}
                  </button>
                )}
              </div>
            </Field>
          </div>
        </TabPanel>

        <TabPanel id="doctors">
          <Field label={tr('formParticipatingDoctors')}>
            <DoctorPicker
              options={(doctors.data ?? []).map((d) => ({
                id: d.id,
                label: `${d.title} ${d.name}`,
              }))}
              selected={data.doctorIds}
              onToggle={(id) => {
                const adding = !data.doctorIds.includes(id)
                const next = adding ? [...data.doctorIds, id] : data.doctorIds.filter((x) => x !== id)
                // no hospital chosen yet: take the doctor's hospital when he has just one
                const links = (doctors.data ?? []).find((d) => d.id === id)?.doctor_hospitals ?? []
                const suggested = adding && !data.hospitalId && links.length === 1 ? links[0].hospital_id : null
                patch({ doctorIds: next, ...(suggested ? { hospitalId: suggested } : {}) })
              }}
            />
            <button type="button" className="btn-secondary mt-2" onClick={() => setNewDoctor({ name: '' })}>
              <UserPlus size={16} aria-hidden /> {tr('formNewDoctorNotInList')}
            </button>
          </Field>
          {hint}
          <Field label={tr('formParticipatingAgentsAndManagers')}>
            <MultiSelectChips
              options={(agents.data ?? []).map((a) => ({
                id: a.id,
                label: `${a.full_name || a.email}${a.role === 'admin' ? ` (${tr('managerParen')})` : ''}`,
              }))}
              selected={data.agentIds}
              onToggle={(id) =>
                patch({
                  agentIds: data.agentIds.includes(id)
                    ? data.agentIds.filter((x) => x !== id)
                    : [...data.agentIds, id],
                })
              }
              labelOf={(o) => o.label}
            />
          </Field>
          <Field label={tr('formParticipatingContacts')}>
            {data.hospitalId ? (
              hospitalContacts.length ? (
                <MultiSelectChips
                  options={hospitalContacts.map((c) => ({ id: c.id, label: c.role ? `${c.name} · ${c.role}` : c.name }))}
                  selected={data.contactIds}
                  onToggle={(id) =>
                    patch({
                      contactIds: data.contactIds.includes(id)
                        ? data.contactIds.filter((x) => x !== id)
                        : [...data.contactIds, id],
                    })
                  }
                  labelOf={(o) => o.label}
                />
              ) : (
                <p className="text-sm text-slate-600">
                  {tr('formNoContactsForHospital')}
                </p>
              )
            ) : (
              <p className="text-sm text-slate-600">
                {tr('formChooseHospitalIn')}
                <button type="button" className="font-medium text-brand-700 underline" onClick={() => setTab('general')}>
                  {tr('formGeneralDetails')}
                </button>{' '}
                {tr('formToChooseContacts')}
              </p>
            )}
          </Field>
          <Field label={tr('formAdditionalParticipantsFreeText')}>
            <textarea
              className="input min-h-16"
              dir="auto"
              placeholder={tr('formAdditionalParticipantsPlaceholder')}
              value={data.extraParticipants}
              onChange={(e) => patch({ extraParticipants: e.target.value })}
            />
          </Field>
        </TabPanel>

        <TabPanel id="content">
          <Field label={tr('formMeetingSummary')}>
            <textarea
              className="input min-h-28"
              dir="auto"
              value={data.summary}
              onChange={(e) => patch({ summary: e.target.value })}
            />
          </Field>
          {hint}
          <Field label={tr('decisionsAria')}>
            <textarea
              className="input min-h-20"
              dir="auto"
              value={data.decisions}
              onChange={(e) => patch({ decisions: e.target.value })}
            />
          </Field>
          <Field label={tr('formCompetitorActivityIfMentioned')}>
            <select
              className="input mb-2"
              aria-label={tr('formWhichCompetitor')}
              value={data.competitorId === undefined ? linkedCompetitor : (data.competitorId ?? '')}
              onChange={(e) => patch({ competitorId: e.target.value || null })}
            >
              <option value="">{tr('formWhichCompetitorOptional')}</option>
              {(competitors.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <textarea
              className="input min-h-16"
              dir="auto"
              placeholder={tr('formCompetitorNotesPlaceholder')}
              value={data.competitor_notes}
              onChange={(e) => patch({ competitor_notes: e.target.value })}
            />
          </Field>
          <Field label={tr('followupTasksAria')}>
            <div className="space-y-2">
              {data.tasks.map((t, i) => (
                <div key={t.id ?? `new-${i}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      className="h-7 w-7 shrink-0"
                      aria-label={tr('formTaskNDone', { n: i + 1 })}
                      checked={t.is_done}
                      onChange={(e) => patchTask(i, { is_done: e.target.checked })}
                    />
                    <input
                      className="input min-w-0 flex-1"
                      dir="auto"
                      placeholder={tr('formTaskDescription')}
                      aria-label={tr('formTaskNDescription', { n: i + 1 })}
                      aria-invalid={triedSave && i === badTask}
                      autoFocus={focusTask === i}
                      enterKeyHint="next"
                      onKeyDown={(e) => {
                        // Enter in a task adds the next one instead of saving the whole meeting
                        if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                          e.preventDefault()
                          if (!t.description.trim()) return
                          setFocusTask(data.tasks.length)
                          patch({ tasks: [...data.tasks, { description: '', is_done: false, due_date: null }] })
                        }
                      }}
                      value={t.description}
                      onChange={(e) => patchTask(i, { description: e.target.value })}
                    />
                    <button
                      type="button"
                      className="btn-ghost !min-h-10 !px-2 text-red-600"
                      aria-label={tr('formRemoveTaskN', { n: i + 1 })}
                      title={tr('formRemoveTask')}
                      onClick={() => patch({ tasks: data.tasks.filter((_, x) => x !== i) })}
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  {triedSave && i === badTask && (
                    <p role="alert" className="mt-1 ps-9 text-xs font-medium text-red-600">
                      {tr('formTaskDescriptionOrRemove')}
                    </p>
                  )}
                  <label className="mt-1.5 flex items-center gap-2 ps-9 text-xs text-slate-600">
                    <span className="shrink-0">{tr('dueDate')}</span>
                    <input
                      type="date"
                      className="input min-w-0 flex-1 sm:max-w-44"
                      value={t.due_date ?? ''}
                      onChange={(e) => patchTask(i, { due_date: e.target.value || null })}
                    />
                  </label>
                </div>
              ))}
              <button
                type="button"
                className="btn-secondary"
                onClick={() => {
                  setFocusTask(data.tasks.length)
                  patch({
                    tasks: [...data.tasks, { description: '', is_done: false, due_date: null }],
                  })
                }}
              >
                <Plus size={16} />
                {tr('formAddTask')}
              </button>
            </div>
          </Field>
        </TabPanel>
      </Tabs>

      {isEdit && meeting && (
        <p className="mt-3 flex flex-wrap items-center gap-x-2 text-sm text-slate-600">
          <Link to={`/meetings/${meeting.id}?mail=1`} className="inline-flex min-h-10 items-center gap-1 font-medium text-brand-700 hover:underline">
            <Mail size={14} />
            {tr('formSendSummaryByEmail')}
          </Link>
          {tr('formSaveChangesFirst')}
        </p>
      )}

      {error && (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
        <button type="button" className="btn-secondary max-sm:flex-1" onClick={close}>
          {tr('cancelButton')}
        </button>
        <button type="submit" className="btn-primary max-sm:flex-[2]" disabled={saving}>
          {saving ? tr('saving') : tr('saveButton')}
        </button>
      </div>
      </form>
    </Modal>
    {newDoctor && (
      <NewDoctorFromMeeting
        initial={newDoctor}
        hospitalId={data.hospitalId}
        onClose={() => setNewDoctor(null)}
        onCreated={(id) => {
          setData((d) => ({ ...d, doctorIds: d.doctorIds.includes(id) ? d.doctorIds : [...d.doctorIds, id] }))
          setNewDoctor(null)
        }}
      />
    )}
    </>
  )
}
