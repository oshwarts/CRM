import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Trash2 } from 'lucide-react'
import { ConfirmButton, Field, Modal } from './ui'
import { QuickDates } from './QuickDates'
import { SearchSelect } from './SearchSelect'
import { useAgents, useCompanies, useDoctors, useHospitals, useProcedures } from '../lib/api'
import { useAuth } from '../context/AuthProvider'
import { useCanDelete } from '../lib/permissions'
import { useDeletePlannedSurgery, useSavePlannedSurgery, type PlannedSurgery } from '../lib/plannedSurgeries'
import { toast } from '../lib/toast'
import { classNames, formatDate, todayISO } from '../lib/utils'

type Form = {
  surgery_date: string
  surgery_time: string
  doctor_id: string | null
  hospital_id: string | null
  procedure: string
  company: string
  notes: string
  cases: number
  agent_id: string
}

/**
 * Quick entry of a planned surgery that is not a MAKO surgery (no CT scan, no patient file): date, surgeon, hospital,
 * type. "Save and add another" keeps the date, surgeon and hospital so that a whole operating list goes in quickly.
 */
export function PlannedSurgeryModal({ surgery, date, time, hospitalId, onClose }: { surgery?: PlannedSurgery; date?: string; time?: string; hospitalId?: string; onClose: () => void }) {
  const { t } = useTranslation('scans')
  const { isAdmin, user } = useAuth()
  const canDelete = useCanDelete()
  const doctors = useDoctors()
  const hospitals = useHospitals()
  const procedures = useProcedures()
  const companies = useCompanies()
  const agents = useAgents()
  const save = useSavePlannedSurgery()
  const del = useDeletePlannedSurgery()

  const [f, setF] = useState<Form>({
    surgery_date: surgery?.surgery_date ?? date ?? todayISO(),
    surgery_time: surgery?.surgery_time?.slice(0, 5) ?? time ?? '',
    doctor_id: surgery?.doctor_id ?? null,
    hospital_id: surgery?.hospital_id ?? hospitalId ?? null,
    procedure: surgery?.procedure ?? '',
    company: surgery?.company ?? '',
    notes: surgery?.notes ?? '',
    cases: surgery?.cases ?? 1,
    agent_id: surgery ? (surgery.agent_id ?? '') : (user?.id ?? ''),
  })
  // the number of surgeries is typed as text so that the field can be emptied and retyped (an empty field counts as 1)
  const [casesText, setCasesText] = useState(String(surgery?.cases ?? 1))
  const busy = useRef(false)
  const [tried, setTried] = useState(false)
  const [error, setError] = useState('')
  const set = (p: Partial<Form>) => {
    setF((x) => ({ ...x, ...p }))
    if (p.cases !== undefined) setCasesText(String(p.cases))
  }

  const doctorOptions = useMemo(
    () =>
      (doctors.data ?? []).map((d) => ({
        id: d.id,
        label: `${d.title} ${d.name}`.trim(),
        hint: d.doctor_hospitals.map((h) => h.hospital?.name).filter(Boolean).join(' '),
      })),
    [doctors.data],
  )
  const hospitalOptions = useMemo(() => (hospitals.data ?? []).map((h) => ({ id: h.id, label: h.name, hint: h.city })), [hospitals.data])
  // the usual non-MAKO surgeries first
  const procedureChips = useMemo(() => [...(procedures.data ?? [])].sort((a, b) => Number(a.is_mako) - Number(b.is_mako)).slice(0, 14), [procedures.data])

  function pickDoctor(id: string | null) {
    const d = (doctors.data ?? []).find((x) => x.id === id)
    // the surgeon's hospital is filled in when there is just one and none was chosen yet
    const own = d?.doctor_hospitals.filter((h) => h.hospital) ?? []
    set({ doctor_id: id, ...(!f.hospital_id && own.length === 1 ? { hospital_id: own[0].hospital_id } : {}) })
  }

  async function submit(another: boolean) {
    if (busy.current) return // a second press before the screen has re-drawn must not send a second copy
    setError('')
    if (!f.surgery_date) {
      setTried(true)
      return
    }
    if (!f.procedure.trim() && !f.doctor_id && !f.hospital_id) {
      setTried(true)
      setError(t('planned.fillAtLeastOneError'))
      return
    }
    busy.current = true
    try {
      await save.mutateAsync({
        id: surgery?.id,
        surgery_date: f.surgery_date,
        surgery_time: f.surgery_time || null,
        doctor_id: f.doctor_id,
        hospital_id: f.hospital_id,
        procedure: f.procedure,
        company: f.company,
        notes: f.notes,
        cases: f.cases,
        // only a manager who picked somebody else: otherwise the database fills in the acting user (and an edit keeps the agent it had)
        ...(isAdmin && f.agent_id && f.agent_id !== (surgery ? surgery.agent_id : user?.id) ? { agent_id: f.agent_id } : {}),
      })
      if (another) {
        toast(t('planned.addedCanContinue'))
        set({ surgery_time: '', procedure: '', company: '', notes: '', cases: 1 })
        setTried(false)
      } else onClose()
    } catch (e) {
      const msg = e instanceof Error ? e.message : typeof e === 'object' && e && 'message' in e ? String((e as { message: unknown }).message) : ''
      setError(/permission denied|row-level security/i.test(msg) ? t('planned.noPermissionError') : msg || t('form.saveFailed'))
    } finally {
      busy.current = false
    }
  }

  const dateMissing = tried && !f.surgery_date

  return (
    <Modal open onClose={onClose} title={surgery ? t('planned.editTitle') : t('planned.title')} size="lg">
      <div
        className="space-y-4"
        // Enter in a field saves, as in a form (the search lists handle their own Enter)
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.defaultPrevented && e.target instanceof HTMLInputElement && ['text', 'number', 'date', 'time'].includes(e.target.type)) {
            e.preventDefault()
            void submit(false)
          }
        }}
      >
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-sm text-brand-800">{t('planned.description')}</p>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('planned.surgeryDate')} error={dateMissing ? t('planned.chooseDateError') : undefined}>
            <input type="date" className="input" value={f.surgery_date} onChange={(e) => set({ surgery_date: e.target.value })} />
            <QuickDates value={f.surgery_date} onPick={(d) => set({ surgery_date: d ?? '' })} clearable={false} />
          </Field>
          <Field label={t('planned.timeOptional')}>
            <input type="time" className="input" dir="ltr" value={f.surgery_time} onChange={(e) => set({ surgery_time: e.target.value })} />
          </Field>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('planned.theSurgeon')}>
            <SearchSelect options={doctorOptions} value={f.doctor_id} onChange={pickDoctor} placeholder={t('planned.searchDoctor')} clearLabel={t('planned.noDoctor')} />
          </Field>
          <Field label={t('consumables.hospital')}>
            <SearchSelect options={hospitalOptions} value={f.hospital_id} onChange={(id) => set({ hospital_id: id })} placeholder={t('planned.searchHospital')} clearLabel={t('planned.noHospital')} />
          </Field>
        </div>

        <Field label={t('planned.surgeryType')}>
          <input className="input" dir="auto" autoComplete="off" enterKeyHint="next" placeholder={t('planned.surgeryTypePlaceholder')} value={f.procedure} onChange={(e) => set({ procedure: e.target.value })} />
          {procedureChips.length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {procedureChips.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => set({ procedure: p.name })}
                  className={classNames(
                    'rounded-full border px-2.5 py-0.5 text-xs font-medium transition',
                    f.procedure === p.name ? 'border-brand-500 bg-brand-500 text-white' : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50',
                  )}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
        </Field>

        <Field label={t('planned.howManyOfThisType')}>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="btn-secondary !px-3" aria-label={t('planned.less')} disabled={f.cases <= 1} onClick={() => set({ cases: f.cases - 1 })}>
              −
            </button>
            <input
              type="number"
              min={1}
              max={99}
              inputMode="numeric"
              className="input !w-20 text-center"
              value={casesText}
              aria-label={t('planned.numberOfSurgeries')}
              onChange={(e) => {
                setCasesText(e.target.value)
                setF((x) => ({ ...x, cases: Math.min(99, Math.max(1, Math.floor(Number(e.target.value)) || 1)) }))
              }}
              onBlur={() => setCasesText(String(f.cases))}
            />
            <button type="button" className="btn-secondary !px-3" aria-label={t('planned.more')} disabled={f.cases >= 99} onClick={() => set({ cases: f.cases + 1 })}>
              +
            </button>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => set({ cases: n })}
                className={classNames('h-9 w-9 rounded-full border text-sm font-medium transition', f.cases === n ? 'border-brand-500 bg-brand-500 text-white' : 'border-brand-200 bg-white text-brand-700 hover:bg-brand-50')}
              >
                {n}
              </button>
            ))}
          </div>
        </Field>

        <Field label={t('planned.companyOptional')}>
          <input className="input" dir="auto" autoComplete="off" enterKeyHint="next" placeholder={t('planned.companyPlaceholder')} value={f.company} onChange={(e) => set({ company: e.target.value })} />
          {(companies.data ?? []).length > 0 && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {(companies.data ?? []).slice(0, 10).map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => set({ company: c.name })}
                  className={classNames(
                    'rounded-full border px-2.5 py-0.5 text-xs font-medium transition',
                    f.company === c.name ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                  )}
                >
                  {c.name}
                </button>
              ))}
            </div>
          )}
        </Field>

        <Field label={t('planned.notesOptional')}>
          <input className="input" dir="auto" autoComplete="off" value={f.notes} onChange={(e) => set({ notes: e.target.value })} />
        </Field>

        {isAdmin && (
          <Field label={t('planned.supportingAgent')}>
            <select className="input" value={f.agent_id} onChange={(e) => set({ agent_id: e.target.value })}>
              {!f.agent_id && <option value="">{t('planned.noAgent')}</option>}
              {(agents.data ?? []).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.full_name || a.email}
                </option>
              ))}
            </select>
          </Field>
        )}

        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-200 pt-4">
          {surgery && canDelete(surgery.created_by) && (
            <ConfirmButton className="btn-ghost text-red-500" message={t('planned.deleteConfirm', { procedure: surgery.procedure.trim() || t('planned.surgeryFallback'), date: formatDate(surgery.surgery_date), casesSuffix: surgery.cases > 1 ? t('planned.casesSuffix', { count: surgery.cases }) : '' })} onConfirm={() => del.mutate(surgery.id, { onSuccess: onClose })}>
              <Trash2 size={16} /> {t('planned.delete')}
            </ConfirmButton>
          )}
          <span className="flex-1" />
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          {!surgery && (
            <button type="button" className="btn-secondary" disabled={save.isPending} onClick={() => void submit(true)}>
              {t('planned.saveAndAddAnother')}
            </button>
          )}
          <button type="button" className="btn-primary" disabled={save.isPending} onClick={() => void submit(false)}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
