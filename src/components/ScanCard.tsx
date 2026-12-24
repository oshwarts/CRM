import { memo } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { ScanContactLine } from './ScanCoordination'
import { CalendarClock, CalendarPlus, Check, Pencil, Phone, Trash2 } from 'lucide-react'
import { PendingMark } from './PendingMark'
import { ConfirmButton } from './ui'
import { rowFlags } from '../lib/scanAlerts'
import { implantSummary } from '../lib/scanExport'
import {
  type ImplantField,
  type PatientScanRow,
} from '../lib/types'
import { classNames, daysUntil, formatDate, formatTime } from '../lib/utils'

type Patch = Partial<
  Pick<PatientScanRow, 'scanned' | 'disk_collected' | 'plan_ready'>
>

/** "today", "in 3 days", "2 days ago" — only while the scan is still open */
function relDays(d: number | null, t: TFunction): string {
  if (d === null) return ''
  if (d === 0) return t('card.today')
  if (d === 1) return t('card.tomorrow')
  if (d === -1) return t('card.yesterday')
  return d > 0 ? t('card.inDays', { count: d }) : t('card.daysAgo', { count: -d })
}

const ICON_BTN =
  'inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 disabled:cursor-not-allowed disabled:opacity-40'

/** what a row / card can ask for; one stable object for the whole list, so a row that did not change is not drawn again */
export type ScanActions = {
  toggle: (id: string) => void
  edit: (s: PatientScanRow) => void
  /** postponed / cancelled / done: what happened to the surgery */
  status: (s: PatientScanRow) => void
  invite: (s: PatientScanRow) => void
  remove: (s: PatientScanRow) => void
  patch: (id: string, p: Patch) => void
}

export const deleteMessage = (name: string, t: TFunction) => t('card.deleteConfirm', { name })

/** `today` is only here so that a card is drawn again when the day changes (the alerts count days from the clock) */
export const ScanCard = memo(function ScanCard({
  s,
  selected,
  highlighted,
  implantRows,
  actions,
}: {
  s: PatientScanRow
  selected: boolean
  highlighted: boolean
  implantRows: ImplantField[] | null | undefined
  today: string
  actions: ScanActions
}) {
  const { t } = useTranslation('scans')
  const TOGGLES: { key: keyof Patch; label: string }[] = [
    { key: 'scanned', label: t('card.toggleScanned') },
    { key: 'disk_collected', label: t('card.toggleDisk') },
    { key: 'plan_ready', label: t('card.togglePlan') },
  ]
  const { overdueRow, soon, noCtSoon, noDiskSoon, missing, rescanKind, hasEvents } = rowFlags(s)
  const implants = implantSummary(s, implantRows)
  const tone = noCtSoon
    ? 'border-fuchsia-300 bg-fuchsia-50/60'
    : noDiskSoon
      ? 'border-orange-300 bg-orange-50/60'
      : overdueRow
        ? 'border-red-300 bg-red-50/60'
        : rescanKind === 'today' || rescanKind === 'overdue'
          ? 'border-rose-300 bg-rose-50/70'
          : missing.length > 0
            ? 'border-sky-300 bg-sky-50/60'
            : soon
              ? 'border-amber-300 bg-amber-50/60'
              : 'border-slate-200 bg-white'

  const ctDays = s.ct_date ? daysUntil(s.ct_date) : null
  const ctRel = !s.scanned && s.status !== 'cancelled' ? relDays(ctDays, t) : ''
  const ctUrgent = ctDays !== null && !s.scanned && s.status !== 'cancelled' && ctDays <= 0
  const what = [t(`procedureType.${s.procedure_type}`), s.side].filter(Boolean).join(' ')
  const surgeon = s.surgeon ? `${s.surgeon.title} ${s.surgeon.name}` : ''
  const hasAlerts = noCtSoon || noDiskSoon || missing.length > 0 || s.rescan

  return (
    <article id={`scan-${s.id}`} className={classNames('rounded-2xl border p-3 shadow-sm', tone, selected && 'ring-2 ring-brand-400', highlighted && 'ring-4 ring-brand-500')}>
      <div className="flex items-start gap-2">
        <label className="-m-1 flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={selected}
            onChange={() => actions.toggle(s.id)}
            aria-label={t('row.selectPatient', { patientName: s.patient_name })}
          />
        </label>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <h2 className="min-w-0 text-base font-semibold leading-snug text-slate-800 [overflow-wrap:anywhere]">
              {s.patient_name} <PendingMark id={s.id} />
            </h2>
            <span
              className={classNames(
                'chip shrink-0',
                s.status === 'done'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : s.status === 'cancelled'
                    ? 'border-red-200 bg-red-50 text-red-600'
                    : s.status === 'postponed'
                      ? 'border-amber-300 bg-amber-100 text-amber-800'
                      : 'border-slate-200 bg-white/70 text-slate-600',
              )}
            >
              {t(`status.${s.status}`)}
            </span>
          </div>
          <p className="text-sm text-slate-600 [overflow-wrap:anywhere]">
            {[s.hospital?.name, what, surgeon].filter(Boolean).join(' · ')}
          </p>
          <ScanContactLine hospitalId={s.hospital_id} className="text-xs text-slate-500" />
        </div>
      </div>

      <dl className="mt-2 grid grid-cols-2 gap-2 text-sm">
        <div className="min-w-0 rounded-xl bg-white/70 px-2.5 py-1.5">
          <dt className="text-xs text-slate-500">CT</dt>
          <dd className="font-semibold text-slate-800">
            {s.ct_date ? formatDate(s.ct_date) : <span className="font-normal text-slate-500">{t('card.notSet')}</span>}
          </dd>
          {(s.ct_time || ctRel) && (
            <dd className={classNames('text-xs', ctUrgent ? 'font-medium text-red-600' : 'text-slate-500')}>
              {[s.ct_time ? formatTime(s.ct_time) : '', ctRel].filter(Boolean).join(' · ')}
            </dd>
          )}
        </div>
        <div className="min-w-0 rounded-xl bg-white/70 px-2.5 py-1.5">
          <dt className="text-xs text-slate-500">{t('card.surgery')}</dt>
          <dd className="font-semibold text-slate-800">
            {s.surgery_date ? formatDate(s.surgery_date) : <span className="font-normal text-slate-500">{t('card.notSet')}</span>}
          </dd>
        </div>
      </dl>

      {hasAlerts && (
        <div className="mt-2 flex flex-wrap gap-1">
          {noCtSoon && <span className="chip border-fuchsia-200 bg-fuchsia-100 text-fuchsia-700">{t('card.noCtThisWeek')}</span>}
          {!noCtSoon && noDiskSoon && <span className="chip border-orange-200 bg-orange-100 text-orange-700">{t('card.noDiskThisWeek')}</span>}
          {missing.map((m) => (
            <span key={m} className="chip border-sky-200 bg-sky-100 text-sky-700">{m}</span>
          ))}
          {s.rescan && (
            <span
              className={classNames(
                'chip',
                s.rescan_done
                  ? 'border-slate-200 bg-slate-50 text-slate-500'
                  : 'border-rose-200 bg-rose-100 text-rose-700',
              )}
            >
              {s.rescan_done
                ? t('row.rescanDone')
                : t('row.rescanPending', { date: s.rescan_date ? formatDate(s.rescan_date) : t('row.noDate') })}
              {s.rescan_reason && !s.rescan_done ? ` · ${s.rescan_reason}` : ''}
            </span>
          )}
        </div>
      )}

      {(s.status === 'postponed' || s.status === 'cancelled') && s.notes && (
        <p dir="auto" className="mt-2 text-xs font-medium text-slate-700 [overflow-wrap:anywhere]">
          {s.notes.split('\n')[0]}
        </p>
      )}
      {implants && <p className="mt-2 text-xs text-slate-500 [overflow-wrap:anywhere]">{implants}</p>}
      {s.anaesthesia_note && <p className="mt-1 text-xs text-slate-500 [overflow-wrap:anywhere]">{t('card.anaesthesiaNote', { note: s.anaesthesia_note })}</p>}

      <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-slate-200/70 pt-2" role="group" aria-label={t('card.progressAria', { patientName: s.patient_name })}>
        {TOGGLES.map(({ key, label }) => {
          const on = !!s[key]
          return (
            <button
              key={key}
              type="button"
              aria-pressed={on}
              onClick={() => actions.patch(s.id, { [key]: !on })}
              className={classNames(
                'flex min-h-[40px] items-center justify-center gap-1 rounded-xl border px-1 text-[13px] font-medium transition',
                on
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                  : 'border-slate-300 bg-white text-slate-600 hover:border-brand-300',
              )}
            >
              {on && <Check size={14} aria-hidden="true" />}
              {label}
            </button>
          )
        })}
      </div>

      <div className="mt-1.5 flex items-center gap-0.5">
        {s.patient_phone && (
          <a href={`tel:${s.patient_phone.replace(/[^\d+]/g, '')}`} className={ICON_BTN} aria-label={t('card.callAria', { patientName: s.patient_name })} title={t('card.callTitle')}>
            <Phone size={18} />
          </a>
        )}
        <button type="button" className={ICON_BTN} disabled={!hasEvents} onClick={() => actions.invite(s)} aria-label={t('row.outlookInviteAria', { patientName: s.patient_name })} title={t('row.outlookInviteTitle')}>
          <CalendarPlus size={18} />
        </button>
        <button type="button" className={ICON_BTN} onClick={() => actions.status(s)} aria-label={t('row.statusAria', { patientName: s.patient_name })} title={t('row.statusTitle')}>
          <CalendarClock size={18} />
        </button>
        <button type="button" className={ICON_BTN} onClick={() => actions.edit(s)} aria-label={t('row.editAria', { patientName: s.patient_name })} title={t('common.edit')}>
          <Pencil size={18} />
        </button>
        <ConfirmButton
          className={classNames(ICON_BTN, 'ms-auto text-red-500 hover:text-red-600')}
          label={t('row.deleteAria', { patientName: s.patient_name })}
          message={deleteMessage(s.patient_name, t)}
          onConfirm={() => actions.remove(s)}
        >
          <Trash2 size={18} />
        </ConfirmButton>
      </div>
    </article>
  )
})
