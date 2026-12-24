import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { usePatchPatientScan } from '../lib/api'
import type { PatientScanRow } from '../lib/types'
import { toast } from '../lib/toast'
import { classNames, formatDate } from '../lib/utils'
import { Field, Modal } from './ui'

type Choice = 'postponed' | 'cancelled' | 'done' | 'planned'

const CHOICES: Choice[] = ['postponed', 'cancelled', 'done', 'planned']

/** the quick answer to "what happened to this surgery": postponed (with a new date if there is one), cancelled, done, or planned again */
export function ScanStatusModal({ scan, onClose }: { scan: PatientScanRow; onClose: () => void }) {
  const { t } = useTranslation('scans')
  const patch = usePatchPatientScan()
  const [choice, setChoice] = useState<Choice>(scan.status === 'planned' ? 'postponed' : (scan.status as Choice))
  const [newDate, setNewDate] = useState('')
  const [reason, setReason] = useState('')

  // a surgery that was done has a surgeon (the counts of done surgeries are per surgeon) — as in the edit form
  const needsSurgeon = choice === 'done' && !scan.surgeon_id

  function save() {
    if (needsSurgeon || patch.isPending) return
    const was = scan.surgery_date ? ` ${t('statusModal.fromDate', { date: formatDate(scan.surgery_date) })}` : ''
    const stamp = (what: string) => [`${what}${was}`, reason.trim()].filter(Boolean).join(': ')
    // the reason is kept in the notes of the patient, with what happened
    const note = choice === 'postponed' ? stamp(t('status.postponed')) : choice === 'cancelled' ? stamp(t('status.cancelled')) : ''
    const notes = note ? [note, scan.notes].filter(Boolean).join('\n') : scan.notes
    const p =
      choice === 'postponed'
        ? newDate
          ? { status: 'planned', surgery_date: newDate, notes }
          : { status: 'postponed', surgery_date: null, notes }
        : choice === 'cancelled'
          ? { status: 'cancelled', notes }
          : { status: choice }
    patch.mutate(
      { id: scan.id, patch: p as never },
      {
        onSuccess: () => {
          toast(choice === 'postponed' ? (newDate ? t('statusModal.postponedToToast', { date: formatDate(newDate) }) : t('statusModal.postponedToast')) : t('statusModal.statusUpdatedToast', { status: t(`status.${choice}`) }))
          onClose()
        },
        onError: (e) => toast(/status_check|violates/i.test(e instanceof Error ? e.message : String((e as { message?: string })?.message ?? '')) ? t('statusModal.postponedNotActiveYet') : t('statusModal.updateFailed'), { kind: 'error' }),
      },
    )
  }

  return (
    <Modal open onClose={onClose} title={t('statusModal.title', { patientName: scan.patient_name })} size="md">
      <div className="space-y-3">
        <div role="radiogroup" aria-label={t('statusModal.radioGroupLabel')} className="grid grid-cols-2 gap-2">
          {CHOICES.map((c) => (
            <button
              key={c}
              type="button"
              role="radio"
              aria-checked={choice === c}
              onClick={() => setChoice(c)}
              className={classNames('min-h-[44px] rounded-xl border px-3 text-sm font-medium transition', choice === c ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}
            >
              {t(`statusModal.choice.${c}.label`)}
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-500">{t(`statusModal.choice.${choice}.hint`)}</p>
        {needsSurgeon && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{t('statusModal.needsSurgeon')}</p>
        )}
        {choice === 'postponed' && (
          <Field label={t('statusModal.newDateLabel')}>
            <input type="date" className="input" value={newDate} min={scan.surgery_date ?? undefined} onChange={(e) => setNewDate(e.target.value)} />
          </Field>
        )}
        {(choice === 'postponed' || choice === 'cancelled') && (
          <Field label={t('statusModal.reasonLabel')}>
            <input className="input" dir="auto" placeholder={choice === 'postponed' ? t('statusModal.reasonPlaceholderPostponed') : t('statusModal.reasonPlaceholderCancelled')} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button type="button" className="btn-primary max-sm:flex-1" disabled={patch.isPending || needsSurgeon} onClick={save}>
            {t('common.save')}
          </button>
        </div>
      </div>
    </Modal>
  )
}
