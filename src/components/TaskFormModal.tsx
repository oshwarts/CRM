import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useDraft } from '../lib/useDraft'
import { QuickDates } from './QuickDates'
import { SearchSelect } from './SearchSelect'
import { Bell, BellOff, BellRing, Briefcase, ChevronDown, ChevronUp, GraduationCap, Plus, User, X } from 'lucide-react'
import { useAgents, useDeleteTask, useDoctors, useHospitals, useSaveTask, type TaskFormData } from '../lib/api'
import { useProjects } from '../lib/projectsApi'
import { useAuth } from '../context/AuthProvider'
import type { TaskRow } from '../lib/types'
import { ConfirmButton, Field, Modal } from './ui'
import { TaskSuggestions, useTaskGuess } from './TaskSuggestions'
import { CoordinatorField } from './CoordinatorField'
import { taskError, TASK_CATEGORIES, TASK_CATEGORY_LABELS, type TaskCategory } from '../lib/taskLogic'
import { classNames, isoToLocalInput, localInputToIso } from '../lib/utils'
import { enablePush, pushStatus } from '../lib/push'

const CATEGORY_ICON: Record<TaskCategory, typeof Briefcase> = { work: Briefcase, personal: User, study: GraduationCap }

const emptyForm = (assignee: string | null): TaskFormData => ({
  description: '',
  notes: '',
  due_date: null,
  priority: 'normal',
  doctor_id: null,
  hospital_id: null,
  recurrence: 'none',
  assignee_id: assignee,
  reminder_at: null,
  category: 'work',
  project_id: null,
  area_id: null,
  subtasks: [],
})

/** create / edit a task. `defaults` pre-fills a new task (e.g. the doctor to follow up with). */
export function TaskFormModal({
  task,
  defaults,
  onClose,
}: {
  task?: TaskRow | null
  defaults?: Partial<TaskFormData>
  onClose: () => void
}) {
  const { t } = useTranslation('tasks')
  const { user, isAdmin } = useAuth()
  const agents = useAgents()
  const doctors = useDoctors()
  const hospitals = useHospitals()
  const projects = useProjects()
  const save = useSaveTask()
  const del = useDeleteTask()

  const initialData: TaskFormData =
    task
      ? {
          id: task.id,
          description: task.description,
          notes: task.notes,
          due_date: task.due_date,
          priority: task.priority === 'urgent' ? 'urgent' : 'normal',
          doctor_id: task.doctor_id,
          hospital_id: task.hospital_id,
          recurrence: (task.recurrence as TaskFormData['recurrence']) ?? 'none',
          assignee_id: task.assignee_id,
          coordinator_contact_id: task.coordinator_contact_id,
          coordinator_text: task.coordinator_text,
          reminder_at: task.reminder_at,
          category: (task.category as TaskFormData['category']) ?? 'work',
          project_id: task.project_id,
          area_id: task.area_id,
          subtasks: task.subtasks.map((s) => ({ id: s.id, text: s.text, is_done: s.is_done, due_date: s.due_date })),
        }
      : { ...emptyForm(user?.id ?? null), ...defaults }
  // a new task is kept as a draft on the device while it is written (not when it starts from a doctor's card)
  const draft = useDraft<TaskFormData>('task', initialData, !task && !defaults)
  const d = draft.value
  const setD = draft.setValue
  const [more, setMore] = useState(!!task || !!defaults)
  const [error, setError] = useState('')
  const [triedSave, setTriedSave] = useState(false)
  const guess = useTaskGuess(task ? '' : d.description) // suggestions only for a new task
  const set = (p: Partial<TaskFormData>) => setD((x) => ({ ...x, ...p }))

  const [notif, setNotif] = useState<'unsupported' | 'denied' | 'subscribed' | 'off' | 'loading' | 'error'>('loading')
  useEffect(() => {
    pushStatus().then(setNotif)
  }, [])
  async function turnOnNotifications() {
    setNotif(await enablePush())
  }

  // focus the text field after the dialog has noted which button opened it (React's autoFocus runs earlier and would hide the opener,
  // so that closing the dialog could not give the focus back to it)
  const descRef = useRef<HTMLTextAreaElement>(null)
  useEffect(() => descRef.current?.focus({ preventScroll: true }), [])
  const sending = useRef(false) // a second tap before the screen has re-rendered must not create a second task
  async function submit() {
    if (sending.current) return
    setError('')
    if (!d.description.trim()) return setTriedSave(true)
    sending.current = true
    try {
      await save.mutateAsync(d)
      draft.clear()
      onClose()
    } catch (e) {
      setError(taskError(e, t('saveFailed')))
    } finally {
      sending.current = false
    }
  }

  const setSub = (i: number, p: Partial<TaskFormData['subtasks'][number]>) =>
    set({ subtasks: d.subtasks.map((s, k) => (k === i ? { ...s, ...p } : s)) })

  return (
    <Modal open onClose={onClose} title={task ? t('editTask') : t('newTask')} size="lg">
      <div className="space-y-4">
        <Field label={t('theTask')} error={triedSave && !d.description.trim() ? t('writeWhatTheTaskIs') : undefined}>
          <textarea
            className="input min-h-20"
            dir="auto"
            ref={descRef}
            placeholder={t('whatNeedsToBeDone')}
            value={d.description}
            onChange={(e) => set({ description: e.target.value })}
          />
          <p className="mt-1 text-xs text-slate-500">
            {t('dictateHint')}
          </p>
        </Field>
        {draft.restored && (
          <p className="flex items-center justify-between gap-2 rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-800">
            {t('draftRestored')}
            <button type="button" className="font-medium underline" onClick={() => { setD(initialData); draft.clear() }}>
              {t('startOver')}
            </button>
          </p>
        )}
        <TaskSuggestions
          guess={guess}
          onApply={(g) =>
            set({
              description: g.description,
              due_date: g.due_date ?? d.due_date,
              priority: g.priority ?? d.priority,
              recurrence: g.recurrence ?? d.recurrence,
              doctor_id: g.doctor_id ?? d.doctor_id,
              hospital_id: g.hospital_id ?? d.hospital_id,
            })
          }
        />

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('dueDate')}>
            <input type="date" className="input" value={d.due_date ?? ''} onChange={(e) => set({ due_date: e.target.value || null })} />
            <QuickDates value={d.due_date} onPick={(iso) => set({ due_date: iso })} />
          </Field>
          <Field label={t('priority')}>
            <select className="input" value={d.priority} onChange={(e) => set({ priority: e.target.value as TaskFormData['priority'] })}>
              <option value="normal">{t('normal')}</option>
              <option value="urgent">{t('urgent')}</option>
            </select>
          </Field>
        </div>

        <Field label={t('category')}>
          <div role="radiogroup" aria-label={t('categoryAria')} className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {TASK_CATEGORIES.map((c) => {
              const Icon = CATEGORY_ICON[c]
              return (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={d.category === c}
                  onClick={() => set({ category: c })}
                  className={classNames(
                    'flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium transition',
                    d.category === c ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-800',
                  )}
                >
                  <Icon size={15} aria-hidden />
                  {TASK_CATEGORY_LABELS[c]}
                </button>
              )
            })}
          </div>
        </Field>

        <Field label={t('phoneReminderOptional')}>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="datetime-local"
              className="input !w-auto"
              min={isoToLocalInput(new Date().toISOString())}
              value={isoToLocalInput(d.reminder_at)}
              onChange={(e) => set({ reminder_at: localInputToIso(e.target.value) })}
            />
            {d.reminder_at && (
              <button type="button" className="btn-ghost !px-2 text-slate-500" onClick={() => set({ reminder_at: null })} aria-label={t('removeReminder')}>
                <X size={16} />
              </button>
            )}
          </div>
          {d.reminder_at && notif !== 'loading' && notif !== 'subscribed' && (
            <p className="mt-1.5 flex flex-wrap items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs text-amber-800">
              {notif === 'unsupported' ? (
                <>
                  <BellOff size={13} aria-hidden /> {t('pushUnsupported')}
                </>
              ) : notif === 'denied' ? (
                <>
                  <BellOff size={13} aria-hidden /> {t('pushDenied')}
                </>
              ) : notif === 'error' ? (
                <>
                  <BellOff size={13} aria-hidden /> {t('pushEnableFailed')}
                  <button type="button" className="font-medium underline" onClick={turnOnNotifications}>
                    {t('tryAgain')}
                  </button>
                </>
              ) : (
                <>
                  <Bell size={13} aria-hidden /> {t('pushNeedsEnabling')}
                  <button type="button" className="font-medium underline" onClick={turnOnNotifications}>
                    {t('enableNotifications')}
                  </button>
                </>
              )}
            </p>
          )}
          {d.reminder_at && notif === 'subscribed' && (
            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-emerald-700">
              <BellRing size={13} aria-hidden /> {t('pushActive')}
            </p>
          )}
        </Field>

        <button type="button" className="flex min-h-[40px] w-full items-center justify-between gap-2 rounded-xl border border-brand-200 bg-white px-3 text-start text-sm font-medium text-brand-700 hover:bg-brand-50" onClick={() => setMore((m) => !m)} aria-expanded={more}>
          <span>{more ? t('lessDetails') : t('moreDetails')}</span>
          {!more && <span className="text-xs font-normal text-slate-500">{t('moreDetailsHint')}</span>}
          {more ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {more && (
          <div className="space-y-4 rounded-2xl border border-brand-100 bg-brand-50/30 p-3">
        <div className="grid gap-3 sm:grid-cols-1">
          <Field label={t('recurring')}>
            <select className="input" value={d.recurrence} onChange={(e) => set({ recurrence: e.target.value as TaskFormData['recurrence'] })}>
              <option value="none">{t('no')}</option>
              <option value="weekly">{t('everyWeek')}</option>
              <option value="monthly">{t('everyMonth')}</option>
            </select>
          </Field>
        </div>
        {d.recurrence !== 'none' && (
          <p className="-mt-2 text-xs text-slate-500">{t('recurrenceHint')}</p>
        )}

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('doctorOptional')}>
            <SearchSelect
              options={(doctors.data ?? []).map((x) => ({ id: x.id, label: `${x.title} ${x.name}`.trim(), hint: x.position }))}
              value={d.doctor_id}
              onChange={(id) => set({ doctor_id: id })}
              placeholder={t('chooseDoctor')}
            />
          </Field>
          <Field label={t('hospitalOptional')}>
            <SearchSelect options={(hospitals.data ?? []).map((x) => ({ id: x.id, label: x.name }))} value={d.hospital_id} onChange={(id) => set({ hospital_id: id })} placeholder={t('chooseHospital')} />
          </Field>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('projectOptional')}>
            <SearchSelect
              options={(projects.data ?? []).map((p) => ({ id: p.id, label: p.name }))}
              value={d.project_id}
              onChange={(id) => set({ project_id: id, area_id: id === d.project_id ? d.area_id : null })}
              placeholder={t('attachToProject')}
            />
            <p className="mt-1 text-xs text-slate-500">{t('taskShowsInProjectToo')}</p>
          </Field>
          {d.project_id && (
            <Field label={t('areaInProject')}>
              <select className="input" value={d.area_id ?? ''} onChange={(e) => set({ area_id: e.target.value || null })}>
                <option value="">{t('noArea')}</option>
                {(projects.data?.find((p) => p.id === d.project_id)?.areas ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>

        {isAdmin && (
          <Field label={t('responsibleAgent')}>
            <select className="input" value={d.assignee_id ?? ''} onChange={(e) => set({ assignee_id: e.target.value || null })}>
              {(agents.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.full_name || a.email}
                  {a.id === user?.id ? ` (${t('me')})` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}

        <CoordinatorField contactId={d.coordinator_contact_id ?? null} text={d.coordinator_text ?? ''} onChange={set} />

        <Field label={t('detailsAndNotesOptional')}>
          <textarea className="input min-h-16" dir="auto" value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>

        <div>
          <span className="label">{t('stepsSubtasks')}</span>
          <ul className="space-y-2">
            {d.subtasks.map((s, i) => (
              <li key={s.id ?? i} className="flex flex-wrap items-center gap-2">
                <input type="checkbox" className="h-6 w-6 shrink-0 accent-emerald-600" aria-label={t('stepNDone', { n: i + 1 })} checked={s.is_done} onChange={(e) => setSub(i, { is_done: e.target.checked })} />
                <input
                  className="input min-w-0 flex-1 !py-1.5"
                  dir="auto"
                  value={s.text}
                  aria-label={t('stepN', { n: i + 1 })}
                  enterKeyHint="next"
                  placeholder={t('step')}
                  onChange={(e) => setSub(i, { text: e.target.value })}
                />
                <input type="date" className="input !w-auto !py-1.5 text-sm" aria-label={t('stepNDueDate', { n: i + 1 })} value={s.due_date ?? ''} onChange={(e) => setSub(i, { due_date: e.target.value || null })} />
                <button type="button" className="btn-ghost !px-2 text-slate-500" onClick={() => set({ subtasks: d.subtasks.filter((_, k) => k !== i) })} aria-label={t('removeStep')}>
                  <X size={16} />
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn-ghost mt-2" onClick={() => set({ subtasks: [...d.subtasks, { text: '', is_done: false }] })}>
            <Plus size={16} />
            {t('addStepButton')}
          </button>
        </div>

          </div>
        )}

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
          <div className="me-auto">
            {task && (
              <ConfirmButton
                message={t('confirmDeleteTask', {
                  description: task.description.length > 40 ? `${task.description.slice(0, 40)}…` : task.description,
                  subtasksNote: task.subtasks.length ? t('andItsSteps', { count: task.subtasks.length }) : '',
                })}
                onConfirm={() => del.mutate(task.id, { onSuccess: onClose, onError: (e) => setError(taskError(e, t('deleteFailed'))) })}
              >
                {t('deleteButton')}
              </ConfirmButton>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" className="btn-secondary" onClick={onClose}>
              {t('cancelButton')}
            </button>
            <button type="button" className="btn-primary" onClick={submit} disabled={save.isPending}>
              {save.isPending ? t('saving') : t('saveButton')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}
