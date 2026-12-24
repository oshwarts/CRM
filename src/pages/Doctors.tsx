import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, BookUser, Download, CalendarDays, CheckSquare, Heart, MessageCircle, Phone, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { useCompanies, useCompetitorIntel, useDoctors, useFavorites, useHospitals, useMeetings, usePatientScans, usePipelineDoctors, useProcedures, useRoboticSystems, useToggleFavorite } from '../lib/api'
import { usePlannedSurgeries } from '../lib/plannedSurgeries'
import { buildDoctorRows, daysBetween, LOYALTY_CHIP, loyaltyShortOf, STALE_DAYS, usePatchDoctor, windowsOf, type DoctorRow, type Need } from '../lib/doctorStats'
import { cadenceLabelsOf, cadenceLabelFn } from '../lib/cadence'
import { matchesWords, searchKey, searchWords } from '../lib/contactMatch'
import { usePersisted } from '../lib/usePersisted'
import { expandProcedure } from '../lib/procedures'
import { downloadCsv } from '../lib/csv'
import { DoctorFormModal } from '../components/DoctorFormModal'
import { MeetingFormModal } from '../components/MeetingFormModal'
import { TaskFormModal } from '../components/TaskFormModal'
import { telHref, whatsappNumber } from '../components/QuickContact'
import { SmartContactImport } from '../components/SmartContactImport'
import { EmptyState, ErrorState, Field, Modal, Spinner } from '../components/ui'
import { CURRENT_YEAR, doctorStatusLabelsOf } from '../lib/types'
import { usePipelineStages, useStageSince } from '../lib/pipeline'
import { classNames, formatDate, isOverdue, todayISO } from '../lib/utils'

const collator = new Intl.Collator('he')
const byName = (a: DoctorRow, b: DoctorRow) => collator.compare(a.d.name, b.d.name)

const NEED_RANK: Record<Need, number> = { due: 0, stale: 1, soon: 2, '': 3 }
const SORTS: Record<string, { labelKey: string; cmp: (a: DoctorRow, b: DoctorRow) => number }> = {
  name: { labelKey: 'sortName', cmp: byName },
  // overdue first (the most overdue first), then stale (the longest without contact first), then due within a week (the nearest first)
  need: { labelKey: 'sortNeedContact', cmp: (a, b) => NEED_RANK[a.need] - NEED_RANK[b.need] || (a.need === 'stale' ? b.idleDays - a.idleDays : (a.contact.daysToDue ?? 0) - (b.contact.daysToDue ?? 0)) || byName(a, b) },
  last: { labelKey: 'sortLastMeeting', cmp: (a, b) => (b.daysSince ?? 9999) - (a.daysSince ?? 9999) || byName(a, b) },
  surgeries: { labelKey: 'sortSurgeries', cmp: (a, b) => b.surgeries - a.surgeries || byName(a, b) },
}

type Only = '' | 'need' | 'missing' | 'fav'
type StatusFilter = '' | 'client' | 'potential' | 'lost'

/** a long list is drawn in pages: the phone does not carry hundreds of cards at once */
const PAGE = 40

type Patch = Parameters<ReturnType<typeof usePatchDoctor>['mutate']>[0]
type RowActions = {
  onPatch: (p: Patch) => void
  onLost: (row: DoctorRow) => void
  onFav: (doctorId: string, isFavorite: boolean) => void
  onMeeting: (doctorId: string) => void
  onTask: (doctorId: string) => void
}

/** the table on a wide screen, cards on the phone: only one of them is drawn (a list of hundreds is heavy enough once) */
const WIDE = '(min-width: 1024px)'
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const m = window.matchMedia(WIDE)
      m.addEventListener('change', cb)
      return () => m.removeEventListener('change', cb)
    },
    () => window.matchMedia(WIDE).matches,
    () => false,
  )
}

const daysText = (n: number, t: TFunction) => (n === 1 ? t('oneDay') : t('nDays', { count: n }))

function NeedChip({ row }: { row: DoctorRow }) {
  const { t } = useTranslation('doctors')
  const { need, contact, daysSince } = row
  if (need === 'due')
    return <span className="chip border-red-200 bg-red-50 !px-2 !py-0 text-[12px] text-red-700">{t('overdueContact')}{contact.daysToDue != null ? ` ${daysText(Math.abs(contact.daysToDue), t)}` : ''}</span>
  if (need === 'stale')
    return <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0 text-[12px] text-amber-700">{daysSince === null ? t('notMetYet') : t('noContactFor', { days: daysText(daysSince, t) })}</span>
  if (need === 'soon')
    return <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0 text-[12px] text-amber-700">{contact.daysToDue === 0 ? t('contactToday') : contact.daysToDue === 1 ? t('contactTomorrow') : t('contactInDays', { count: contact.daysToDue })}</span>
  return null
}

function lastMeetingText(row: DoctorRow, t: TFunction) {
  return row.daysSince === null ? t('noMeetings') : row.daysSince <= 0 ? t('lastMeetingToday') : row.daysSince === 1 ? t('lastMeetingYesterday') : t('lastMeetingDaysAgo', { count: row.daysSince })
}

const MISSING_FIELD_KEY: Record<string, string> = { 'טלפון': 'missingFieldPhone', 'בית חולים': 'missingFieldHospital', 'הליכים': 'missingFieldProcedures' }
function missingFieldsText(missing: string[], t: TFunction) {
  return missing.map((m) => t(MISSING_FIELD_KEY[m] ?? m)).join(', ')
}

function ContactCell({ row, onPatch }: { row: DoctorRow; onPatch: (p: Patch) => void }) {
  const { t } = useTranslation('doctors')
  return (
    <div className="space-y-1 text-xs">
      <p className="text-slate-600" title={row.contact.lastDate ? formatDate(row.contact.lastDate) : undefined}>
        {lastMeetingText(row, t)}
      </p>
      {row.contact.nextMeeting && <p className="text-brand-700">{t('nextMeetingOn', { date: formatDate(row.contact.nextMeeting) })}</p>}
      <NeedChip row={row} />
      <CadenceSelect row={row} onPatch={onPatch} />
    </div>
  )
}

function StatusSelect({ row, onLost, onPatch }: { row: DoctorRow; onLost: (row: DoctorRow) => void; onPatch: (p: Patch) => void }) {
  const { t } = useTranslation('doctors')
  const potential = row.d.status === 'potential'
  return (
    <select
      className={classNames('max-w-full rounded-full border !py-0.5 ps-2 pe-3 text-xs font-medium min-h-[40px] lg:min-h-[28px]', potential ? 'border-amber-200 bg-amber-50 text-amber-700' : row.d.status === 'lost' ? 'border-slate-300 bg-slate-100 text-slate-600' : 'border-emerald-200 bg-emerald-50 text-emerald-700')}
      value={row.d.status}
      aria-label={t('statusOf', { name: row.d.name })}
      onChange={(e) => {
        const v = e.target.value
        if (v === 'lost') onLost(row)
        else onPatch({ id: row.d.id, status: v, ...(row.d.status === 'lost' ? { lost_reason: '', lost_at: null } : {}) })
      }}
    >
      {Object.entries(doctorStatusLabelsOf(t)).map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  )
}

/** closing a doctor as not relevant asks for the reason — in a dialog (a browser prompt is unusable on the phone) */
function LostDialog({ row, onClose, onPatch }: { row: DoctorRow; onClose: () => void; onPatch: (p: Patch) => void }) {
  const { t } = useTranslation('doctors')
  const [reason, setReason] = useState('')
  const save = () => {
    onPatch({ id: row.d.id, status: 'lost', lost_reason: reason.trim(), lost_at: todayISO() })
    onClose()
  }
  return (
    <Modal open onClose={onClose} title={t('moveToIrrelevant')} size="md">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <p className="text-sm text-slate-600">
          {t('willMoveToIrrelevant', { title: row.d.title, name: row.d.name })}
        </p>
        <Field label={t('whyNotRelevantField')}>
          <input className="input" autoFocus enterKeyHint="done" dir="auto" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('whyNotRelevantPlaceholder')} />
        </Field>
        <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('cancel')}
          </button>
          <button type="submit" className="btn-primary max-sm:flex-1">
            {t('moveAction')}
          </button>
        </div>
      </form>
    </Modal>
  )
}

function StatusInfo({ row, cases, since }: { row: DoctorRow; cases?: number; since?: string }) {
  const { t } = useTranslation('doctors')
  if (row.d.status !== 'potential') return null
  const overdue = !!row.d.next_step_date && isOverdue(row.d.next_step_date)
  return (
    <div className="space-y-0.5 text-xs">
      <p className="text-brand-700">
        {row.d.pipeline_stage ? t('stageLabel', { stage: row.d.pipeline_stage }) : <span className="text-amber-700">{t('stageNotSetYet')}</span>}
        {since && row.d.pipeline_stage ? ` · ${daysText(Math.max(0, daysBetween(since, todayISO())), t)}` : ''}
        {cases != null && cases > 0 ? <span className="text-slate-600"> · {t('casesInYear', { year: CURRENT_YEAR, count: cases })}</span> : ''}
      </p>
      {row.d.next_step && (
        <p className="text-slate-700">
          ← {row.d.next_step}
          {row.d.next_step_date && <span className={classNames('me-1', overdue ? 'font-semibold text-red-600' : 'text-slate-500')}> · {formatDate(row.d.next_step_date)}</span>}
        </p>
      )}
      {!row.d.next_step && row.d.next_step_date && (
        <p className={overdue ? 'font-semibold text-red-600' : 'text-slate-500'}>{t('nextStepLabel', { step: formatDate(row.d.next_step_date) })}</p>
      )}
      {!row.d.next_step && !row.d.next_step_date && <p className="text-amber-700">{t('noNextStep')}</p>}
    </div>
  )
}

function StatusCell({ row, cases, since, onLost, onPatch }: { row: DoctorRow; cases?: number; since?: string; onLost: (row: DoctorRow) => void; onPatch: (p: Patch) => void }) {
  return (
    <div className="space-y-1">
      <StatusSelect row={row} onLost={onLost} onPatch={onPatch} />
      <StatusInfo row={row} cases={cases} since={since} />
    </div>
  )
}

/** the contact rhythm, as a small select */
function CadenceSelect({ row, className, onPatch }: { row: DoctorRow; className?: string; onPatch: (p: Patch) => void }) {
  const { t } = useTranslation('doctors')
  const cadenceLabels = cadenceLabelsOf(t)
  return (
    <select
      className={classNames('min-w-0 max-w-full rounded-lg border border-slate-200 bg-white !py-0.5 ps-1 pe-2 text-[12px] text-slate-600 min-h-[40px] lg:min-h-[26px]', className)}
      value={row.d.contact_cadence_days ?? ''}
      aria-label={t('contactCadenceOf', { name: row.d.name })}
      title={t('contactCadenceTitle')}
      onChange={(e) => onPatch({ id: row.d.id, contact_cadence_days: e.target.value ? Number(e.target.value) : null })}
    >
      <option value="">{t('noCadence')}</option>
      {/* a rhythm that is not in the list (set elsewhere) must still show */}
      {row.d.contact_cadence_days && !(row.d.contact_cadence_days in cadenceLabels) && <option value={row.d.contact_cadence_days}>{cadenceLabelFn(t)(row.d.contact_cadence_days)}</option>}
      {Object.entries(cadenceLabels).map(([days, label]) => (
        <option key={days} value={days}>
          {label}
        </option>
      ))}
    </select>
  )
}

function Actions({ row, fav, onFav, onMeeting, onTask }: { row: DoctorRow; fav: boolean; onFav: () => void; onMeeting: () => void; onTask: () => void }) {
  const { t } = useTranslation('doctors')
  const btn = 'grid h-[40px] w-[40px] lg:h-9 lg:w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-brand-700 transition hover:bg-brand-100'
  const phone = row.d.phone?.trim() ?? ''
  const tel = telHref(phone)
  const wa = whatsappNumber(phone)
  return (
    <div className="flex items-center gap-1">
      {tel && (
        <a href={tel} className={btn} aria-label={t('callTo', { name: row.d.name })} title={phone}>
          <Phone size={16} />
        </a>
      )}
      {wa.length >= 7 && (
        <a href={`https://wa.me/${wa}`} target="_blank" rel="noreferrer" className={btn} aria-label={t('whatsappTo', { name: row.d.name })} title={t('quickContactWhatsapp')}>
          <MessageCircle size={16} />
        </a>
      )}
      <button type="button" className={btn} aria-label={t('newMeetingWith', { name: row.d.name })} title={t('newMeeting')} onClick={onMeeting}>
        <CalendarDays size={16} />
      </button>
      <button type="button" className={btn} aria-label={t('taskOn', { name: row.d.name })} title={t('task')} onClick={onTask}>
        <CheckSquare size={16} />
      </button>
      <button type="button" className={classNames(btn, fav ? '!text-red-500' : '!text-slate-400')} aria-pressed={fav} aria-label={fav ? t('removeFromFavorites', { name: row.d.name }) : t('addToFavorites', { name: row.d.name })} onClick={onFav}>
        <Heart size={16} fill={fav ? 'currentColor' : 'none'} />
      </button>
    </div>
  )
}

function Name({ row, inline, hideLink }: { row: DoctorRow; inline?: boolean; hideLink?: boolean }) {
  const { t } = useTranslation('doctors')
  const hospital = row.hospitals.length > 0 ? `${row.hospitals[0]}${row.hospitals.length > 1 ? ` +${row.hospitals.length - 1}` : ''}` : ''
  return (
    <div className={classNames('min-w-0', !inline && 'max-w-[13rem]')}>
      {!hideLink && (
        <Link to={`/doctors/${row.d.id}`} className="break-words text-base font-semibold leading-snug text-brand-700 hover:underline lg:text-sm">
          {row.d.title} {row.d.name}
        </Link>
      )}
      {inline ? (
        // phone: position and hospital on one line; the position is the one that is cut with an ellipsis
        (row.d.position || hospital) && (
          <p className="flex min-w-0 gap-1 text-xs text-slate-500">
            {row.d.position && <span className="min-w-0 truncate">{row.d.position}</span>}
            {row.d.position && hospital && <span aria-hidden="true">·</span>}
            {hospital && <span className={classNames('truncate', row.d.position ? 'max-w-[55%] shrink-0' : 'min-w-0')}>{hospital}</span>}
          </p>
        )
      ) : (
        <>
          {row.d.position && <p className="truncate text-xs text-slate-500">{row.d.position}</p>}
          {hospital && <p className="truncate text-xs text-slate-500">{hospital}</p>}
        </>
      )}
      {row.missing.length > 0 && <p className="mt-0.5 text-xs text-amber-700">{t('missingLabel', { items: missingFieldsText(row.missing, t) })}</p>}
    </div>
  )
}

/** one doctor as a row of the table (memo: typing in the search box does not redraw the rows that stay) */
const TableRow = memo(function TableRow({ r, fav, cases, since, windowLabel, a }: { r: DoctorRow; fav: boolean; cases?: number; since?: string; windowLabel: string; a: RowActions }) {
  const { t } = useTranslation('doctors')
  return (
    <tr className="border-b border-slate-100 align-top hover:bg-slate-50">
      <td className="p-2.5">
        <Name row={r} />
      </td>
      <td className="p-2.5">
        <StatusCell row={r} cases={cases} since={since} onLost={a.onLost} onPatch={a.onPatch} />
      </td>
      <td className="p-2.5 text-xs text-slate-600">
        {r.robots.length > 0 && <p>{t('robotLabel', { robots: r.robots.join(' · ') })}</p>}
        {r.companies.length > 0 && <p>{r.companies.join(' · ')}</p>}
        {r.robots.length === 0 && r.companies.length === 0 && <span className="text-slate-400">—</span>}
      </td>
      <td className="p-2.5">
        <ContactCell row={r} onPatch={a.onPatch} />
      </td>
      <td className="p-2.5 text-center text-base font-semibold text-brand-800" title={t('surgeriesInWindow', { window: windowLabel })}>
        {r.surgeries || <span className="text-slate-400">0</span>}
      </td>
      <td className="p-2.5">{r.loyalty ? <span className={classNames('chip !px-2 !py-0 text-[12px]', LOYALTY_CHIP[r.loyalty])}>{loyaltyShortOf(t)[r.loyalty]}</span> : <span className="text-xs text-slate-400">{t('unknown')}</span>}</td>
      <td className="whitespace-nowrap p-2.5">
        <Actions row={r} fav={fav} onFav={() => a.onFav(r.d.id, fav)} onMeeting={() => a.onMeeting(r.d.id)} onTask={() => a.onTask(r.d.id)} />
      </td>
    </tr>
  )
})

/** one doctor as a card on the phone — the name and status first, then what to do about the doctor */
const DoctorCard = memo(function DoctorCard({ r, fav, cases, since, windowLabel, showSurgeries, a }: { r: DoctorRow; fav: boolean; cases?: number; since?: string; windowLabel: string; showSurgeries: boolean; a: RowActions }) {
  const { t } = useTranslation('doctors')
  const extras = [...r.robots, ...r.companies].join(' · ')
  return (
    <li className="card space-y-1.5 p-3">
      <div className="flex items-start justify-between gap-2">
        <Link to={`/doctors/${r.d.id}`} className="flex min-h-[40px] min-w-[44px] items-center break-words text-base font-semibold leading-snug text-brand-700 hover:underline">
          {r.d.title} {r.d.name}
        </Link>
        <div className="shrink-0">
          <StatusSelect row={r} onLost={a.onLost} onPatch={a.onPatch} />
        </div>
      </div>
      <Name inline hideLink row={r} />
      <StatusInfo row={r} cases={cases} since={since} />
      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
        <NeedChip row={r} />
        <span>{lastMeetingText(r, t)}</span>
        {r.contact.nextMeeting && <span className="text-brand-700">{t('nextOn', { date: formatDate(r.contact.nextMeeting) })}</span>}
      </div>
      {(showSurgeries || r.loyalty || extras) && (
        <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-600">
          {showSurgeries && (
            <span>
              {t('surgeriesInWindowLabel', { window: windowLabel })} <b className="text-sm text-brand-800">{r.surgeries}</b>
            </span>
          )}
          {r.loyalty && <span className={classNames('chip !px-2 !py-0 text-[12px]', LOYALTY_CHIP[r.loyalty])}>{loyaltyShortOf(t)[r.loyalty]}</span>}
          {extras && <span>{extras}</span>}
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
        <Actions row={r} fav={fav} onFav={() => a.onFav(r.d.id, fav)} onMeeting={() => a.onMeeting(r.d.id)} onTask={() => a.onTask(r.d.id)} />
        <CadenceSelect row={r} onPatch={a.onPatch} className="min-w-[6.5rem] flex-1 sm:flex-none" />
      </div>
    </li>
  )
})

/** the doctors: a list to work from — who needs contact, the contact rhythm, surgeries, loyalty, the pipeline of potential doctors — and cards on the phone */
export default function Doctors() {
  const { t } = useTranslation('doctors')
  const doctors = useDoctors()
  const meetings = useMeetings()
  const scans = usePatientScans()
  const planned = usePlannedSurgeries()
  const intel = useCompetitorIntel()
  const pipeline = usePipelineDoctors()
  const { names: stageNames } = usePipelineStages()
  const stageSince = useStageSince()
  const companies = useCompanies()
  const systems = useRoboticSystems()
  const procedures = useProcedures()
  const hospitals = useHospitals()
  const favorites = useFavorites()
  const toggleFav = useToggleFavorite()
  const patchDoctor = usePatchDoctor()
  const wide = useWide()
  const [params] = useSearchParams()

  const [showAdd, setShowAdd] = useState(false)
  const [showImport, setShowImport] = useState(false)
  const [modal, setModal] = useState<{ kind: 'meeting' | 'task'; doctorId: string } | null>(null)
  const [lostRow, setLostRow] = useState<DoctorRow | null>(null)
  const [q, setQ] = usePersisted('doctors.q', '')
  const [status, setStatus] = usePersisted<StatusFilter>('doctors.status', '')
  const [stage, setStage] = usePersisted('doctors.stage', '')
  const [companyId, setCompanyId] = usePersisted('doctors.company', '')
  const [procedureId, setProcedureId] = usePersisted('doctors.procedure', '')
  const [hospitalId, setHospitalId] = usePersisted('doctors.hospital', '')
  const [robotId, setRobotId] = usePersisted('doctors.robot', '')
  const [only, setOnly] = usePersisted<Only>('doctors.only', '')
  const [sort, setSort] = usePersisted('doctors.sort', 'name')
  const [windowDays, setWindowDays] = usePersisted('doctors.window', 90)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)

  const favBusy = useRef(false)
  const { mutate: mutatePatch } = patchDoctor
  const { mutate: mutateFav } = toggleFav
  // stable callbacks for the rows (a row is redrawn only when its own data changes)
  const rowActions = useMemo<RowActions>(
    () => ({
      onPatch: (p) => mutatePatch(p),
      onLost: setLostRow,
      // a second tap while the first is being saved is ignored (it would add the same favourite twice)
      onFav: (doctorId, isFavorite) => {
        if (favBusy.current) return
        favBusy.current = true
        mutateFav({ doctorId, isFavorite }, { onSettled: () => (favBusy.current = false) })
      },
      onMeeting: (doctorId) => setModal({ kind: 'meeting', doctorId }),
      onTask: (doctorId) => setModal({ kind: 'task', doctorId }),
    }),
    [mutatePatch, mutateFav],
  )

  // "potential doctors" used to be a page of its own: the old link opens this list on that segment
  useEffect(() => {
    const s = params.get('status')
    if (s === 'potential' || s === 'client' || s === 'lost') {
      setStatus(s)
      if (s === 'potential') setSort('stage')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // a new search or filter starts from the top of the list again
  useEffect(() => {
    setLimit(PAGE)
  }, [q, status, stage, companyId, procedureId, hospitalId, robotId, only, sort])

  // cases per year of the potential doctors, as the old pipeline page showed them
  const casesNow = useMemo(() => {
    const m = new Map<string, number>()
    for (const p of pipeline.data ?? []) m.set(p.id, p.case_volumes.filter((v) => v.year === CURRENT_YEAR).reduce((n, v) => n + v.count, 0))
    return m
  }, [pipeline.data])

  const favSet = useMemo(() => new Set(favorites.data ?? []), [favorites.data])
  const rows = useMemo(
    () =>
      buildDoctorRows({
        doctors: doctors.data ?? [],
        meetings: meetings.data ?? [],
        scans: scans.data ?? [],
        planned: planned.data ?? [],
        intel: intel.data ?? [],
        robotNames: new Map((systems.data ?? []).map((s) => [s.id, s.name])),
        companyNames: new Map((companies.data ?? []).map((c) => [c.id, c.name])),
        windowDays,
      }),
    [doctors.data, meetings.data, scans.data, planned.data, intel.data, systems.data, companies.data, windowDays],
  )

  // the numbers on the chips are the doctors of the chosen segment (all = everyone who is still relevant), as the list under them is
  const counts = useMemo(() => {
    const inSegment = rows.filter((r) => (status ? r.d.status === status : r.d.status !== 'lost'))
    return {
      all: rows.filter((r) => r.d.status !== 'lost').length,
      lost: rows.filter((r) => r.d.status === 'lost').length,
      client: rows.filter((r) => r.d.status === 'client').length,
      potential: rows.filter((r) => r.d.status === 'potential').length,
      need: inSegment.filter((r) => r.need === 'due' || r.need === 'stale').length,
      missing: inSegment.filter((r) => r.missing.length > 0).length,
    }
  }, [rows, status])

  // what the search looks in: title, name, position and hospitals of each doctor (normalised once, not on every key)
  const haystacks = useMemo(() => new Map(rows.map((r) => [r.d.id, searchKey(`${r.d.title} ${r.d.name} ${r.d.position} ${r.hospitals.join(' ')}`)])), [rows])

  const shown = useMemo(() => {
    const words = searchWords(q)
    const list = rows.filter((r) => {
      const d = r.d
      if (status ? d.status !== status : d.status === 'lost') return false
      if (stage && d.pipeline_stage !== stage) return false
      if (companyId && !d.doctor_companies.some((c) => c.company_id === companyId)) return false
      if (procedureId) {
        // a parent procedure matches the doctors of all of its sub-procedures
        const ids = expandProcedure(procedureId, procedures.data ?? [])
        if (!d.doctor_procedures.some((p) => ids.has(p.procedure_id))) return false
      }
      if (hospitalId && !d.doctor_hospitals.some((h) => h.hospital_id === hospitalId)) return false
      if (robotId && !d.doctor_robotic_systems.some((s) => s.system_id === robotId)) return false
      if (only === 'need' && !(r.need === 'due' || r.need === 'stale')) return false
      if (only === 'missing' && r.missing.length === 0) return false
      if (only === 'fav' && !favSet.has(d.id)) return false
      if (words.length && !matchesWords(words, haystacks.get(d.id) ?? '')) return false
      return true
    })
    // by stage: the managers' order of the stages, the furthest first
    const byStage = (a: DoctorRow, b: DoctorRow) => stageNames.indexOf(b.d.pipeline_stage) - stageNames.indexOf(a.d.pipeline_stage) || byName(a, b)
    return [...list].sort(sort === 'stage' ? byStage : (SORTS[sort] ?? SORTS.name).cmp)
  }, [rows, haystacks, q, status, stage, companyId, procedureId, procedures.data, hospitalId, robotId, only, sort, favSet, stageNames])

  const windows = windowsOf(t)
  const windowLabel = windows.find((w) => w.days === windowDays)?.label ?? t('nDays', { count: windowDays })

  /** the list as shown (filters and sort applied) as a file for Excel */
  const exportCsv = () =>
    downloadCsv(
      `${t('doctorsCsvFileName')}-${todayISO()}.csv`,
      [t('nameField'), t('titleField'), t('roleField'), t('status'), t('pipelineStageField'), t('nextStep'), t('nextStepDateField'), t('hospitals'), t('phoneField'), t('emailField'), t('robotColumn'), t('companyColumn'), t('cadenceDaysColumn'), t('lastMeetingColumn'), t('daysSinceLastMeetingColumn'), t('surgeriesInWindow', { window: windowLabel }), t('loyaltyColumn')],
      shown.map((r) => [
        r.d.name, r.d.title, r.d.position, doctorStatusLabelsOf(t)[r.d.status] ?? r.d.status, r.d.pipeline_stage, r.d.next_step, r.d.next_step_date,
        r.hospitals.join(' · '), r.d.phone, r.d.email, r.robots.join(' · '), r.companies.join(' · '), r.d.contact_cadence_days, r.contact.lastDate, r.daysSince, r.surgeries, loyaltyShortOf(t)[r.loyalty] ?? '',
      ]),
    )

  const anyFilter = !!(q || status || stage || companyId || procedureId || hospitalId || robotId || only)
  const clearAll = () => {
    setQ('')
    setStatus('')
    setStage('')
    setCompanyId('')
    setProcedureId('')
    setHospitalId('')
    setRobotId('')
    setOnly('')
  }
  const extraFilters = [hospitalId, procedureId, companyId, robotId, stage].filter(Boolean).length

  if (doctors.isLoading) return <Spinner />
  if (doctors.error && !doctors.data) return <ErrorState error={doctors.error} />

  const visible = shown.slice(0, limit)

  const segment = (label: string, value: StatusFilter, n: number) => (
    <button
      key={label}
      type="button"
      aria-pressed={status === value}
      onClick={() => {
        setStatus(value)
        if (value !== 'potential') setStage('')
      }}
      className={classNames('min-h-[40px] flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-medium transition sm:px-4', status === value ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-800')}
    >
      {label} <span className={classNames('me-0.5 text-xs', status === value ? 'text-brand-600' : 'text-slate-500')}>{n}</span>
    </button>
  )

  const quick = (label: string, n: number | null, active: boolean, onClick: () => void, tone: 'warn' | 'plain' | 'fav') => (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={classNames(
        'chip !min-h-[40px] !px-3 !text-[13px]',
        active
          ? tone === 'warn'
            ? 'border-amber-400 bg-amber-100 text-amber-800 ring-1 ring-amber-300'
            : tone === 'fav'
              ? 'border-red-300 bg-red-50 text-red-600 ring-1 ring-red-200'
              : 'border-brand-400 bg-brand-50 text-brand-700 ring-1 ring-brand-200'
          : tone === 'warn' && n
            ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
      )}
    >
      {tone === 'fav' && <Heart size={13} fill={active ? 'currentColor' : 'none'} />}
      {label}
      {n !== null && <b className="font-semibold">{n}</b>}
    </button>
  )

  const select = 'input !w-full sm:!w-auto'


  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div>
          <h1 className="text-2xl font-semibold text-brand-800 sm:text-3xl">{t('doctorsTitle')}</h1>
          <p className="hidden text-sm text-slate-500 sm:block">{t('doctorsPageHint')}</p>
        </div>
        <div className="flex gap-2">
          <Link to="/doctors/digest" className="btn-secondary !px-3 sm:!px-4">
            {t('whatsNew')}
          </Link>
          <Link to="/investigations" className="btn-secondary !px-3 sm:!px-4">
            {t('investigations')}
          </Link>
          <button className="btn-secondary !px-3 sm:!px-4" onClick={() => setShowImport(true)}>
            <BookUser size={16} /> <span className="hidden sm:inline">{t('importContact')}</span>
            <span className="sm:hidden">{t('importShort')}</span>
          </button>
          <button className="btn-primary !px-3 sm:!px-4" onClick={() => setShowAdd(true)}>
            <Plus size={16} /> <span className="hidden sm:inline">{t('addDoctor')}</span>
            <span className="sm:hidden">{t('newDoctorShort')}</span>
          </button>
        </div>
      </div>

      {/* who: one segmented row (no scrolling) and, under it, what needs attention */}
      <div className="flex flex-wrap gap-1 rounded-xl bg-slate-100 p-1">
        {segment(t('all'), '', counts.all)}
        {segment(t('clientsSegment'), 'client', counts.client)}
        {segment(t('potentialsSegment'), 'potential', counts.potential)}
        {(counts.lost > 0 || status === 'lost') && segment(t('notRelevantSegment'), 'lost', counts.lost)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {quick(t('needsContact'), counts.need, only === 'need', () => setOnly(only === 'need' ? '' : 'need'), 'warn')}
        {quick(t('missingDetails'), counts.missing, only === 'missing', () => setOnly(only === 'missing' ? '' : 'missing'), 'plain')}
        {quick(t('favoritesSegment'), null, only === 'fav', () => setOnly(only === 'fav' ? '' : 'fav'), 'fav')}
      </div>

      <div className="card space-y-2 p-2.5 sm:p-3">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-0 flex-1 sm:max-w-xs">
            <Search size={16} className="pointer-events-none absolute end-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input className="input !pe-10" type="search" enterKeyHint="search" aria-label={t('searchDoctorOrHospital')} placeholder={t('doctorOrHospitalPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button type="button" className={classNames('btn-secondary shrink-0 sm:hidden', extraFilters > 0 && '!border-brand-500 !bg-brand-50')} onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen}>
            <SlidersHorizontal size={16} /> {t('filter')}{extraFilters > 0 ? ` (${extraFilters})` : ''}
          </button>
          <div className={classNames('w-full gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center', filtersOpen ? 'grid grid-cols-2' : 'hidden')}>
            <select className={select} value={hospitalId} aria-label={t('hospitalFilterLabel')} onChange={(e) => setHospitalId(e.target.value)}>
              <option value="">{t('allHospitals')}</option>
              {(hospitals.data ?? []).map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name}
                </option>
              ))}
            </select>
            <select className={select} value={procedureId} aria-label={t('procedureFilterLabel')} onChange={(e) => setProcedureId(e.target.value)}>
              <option value="">{t('allProcedures')}</option>
              {(procedures.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <select className={select} value={companyId} aria-label={t('companyFilterLabel')} onChange={(e) => setCompanyId(e.target.value)}>
              <option value="">{t('allCompanies')}</option>
              {(companies.data ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <select className={select} value={robotId} aria-label={t('robotFilterLabel')} onChange={(e) => setRobotId(e.target.value)}>
              <option value="">{t('allRobots')}</option>
              {(systems.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            {status === 'potential' && (
              <select className={select} value={stage} aria-label={t('pipelineStageFilterLabel')} onChange={(e) => setStage(e.target.value)}>
                <option value="">{t('allStages')}</option>
                {stageNames.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            )}
            <select className={select} value={windowDays} aria-label={t('surgeriesWindowFilterLabel')} onChange={(e) => setWindowDays(Number(e.target.value))}>
              {windows.map((w) => (
                <option key={w.days} value={w.days}>
                  {t('surgeriesColonLabel', { label: w.label })}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <p className="shrink-0 text-sm text-slate-600" aria-live="polite">
          {shown.length === 1 ? t('oneDoctorCount') : t('doctorsCount', { count: shown.length })}
          {anyFilter ? ` ${t('ofTotalCount', { count: status === 'lost' ? counts.lost : counts.all })}` : ''}
        </p>
        {anyFilter && (
          <button type="button" className="shrink-0 px-1 text-sm font-medium text-brand-600 underline" onClick={clearAll}>
            {t('clearFilter')}
          </button>
        )}
        <select className="input !w-auto min-w-0 max-w-full flex-1 !min-h-[40px] !py-1 text-sm sm:!flex-none" value={sort} aria-label={t('sort')} onChange={(e) => setSort(e.target.value)}>
          {[...Object.entries(SORTS), ['stage', { labelKey: 'sortPipelineStage' }] as [string, { labelKey: string }]].map(([k, s]) => (
            <option key={k} value={k}>
              {t('sortColonLabel', { label: t(s.labelKey) })}
            </option>
          ))}
        </select>
        <button type="button" className="btn-ghost !px-2.5" onClick={exportCsv} aria-label={t('exportListToExcel')} title={t('exportToExcel')}>
          <Download size={16} />
          <span className="hidden whitespace-nowrap text-xs sm:inline">{t('exportToExcel')}</span>
        </button>
      </div>

      {shown.length === 0 ? (
        rows.length === 0 ? (
          <EmptyState
            title={t('noDoctorsYet')}
            hint={t('addFirstDoctorOrImportHint')}
            action={
              <button className="btn-primary" onClick={() => setShowAdd(true)}>
                <Plus size={16} /> {t('addDoctor')}
              </button>
            }
          />
        ) : (
          <EmptyState
            title={t('noDoctorMatchesFilter')}
            hint={t('tryAnotherSearchOrRemoveFilters')}
            action={
              <button className="btn-secondary" onClick={clearAll}>
                {t('clearFilter')}
              </button>
            }
          />
        )
      ) : (
        <>
          {wide ? (
            // a table
            <div tabIndex={0} role="region" aria-label={t('doctorsTable')} className="card overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-start text-xs text-slate-500">
                    <th className="p-2.5 font-medium">{t('doctorColumn')}</th>
                    <th className="p-2.5 font-medium">{t('status')}</th>
                    <th className="p-2.5 font-medium">{t('robotAndCompanyColumn')}</th>
                    <th className="p-2.5 font-medium">{t('contactColumn')}</th>
                    <th className="p-2.5 text-center font-medium">{t('surgeriesInWindow', { window: windowLabel })}</th>
                    <th className="p-2.5 font-medium">{t('loyaltyColumn')}</th>
                    <th className="p-2.5 font-medium">{t('actionsColumn')}</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <TableRow key={r.d.id} r={r} fav={favSet.has(r.d.id)} cases={casesNow.get(r.d.id)} since={stageSince.data?.get(r.d.id)?.since} windowLabel={windowLabel} a={rowActions} />
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <ul className="space-y-2">
              {visible.map((r) => (
                <DoctorCard key={r.d.id} r={r} fav={favSet.has(r.d.id)} cases={casesNow.get(r.d.id)} since={stageSince.data?.get(r.d.id)?.since} windowLabel={windowLabel} showSurgeries={r.surgeries > 0 || sort === 'surgeries'} a={rowActions} />
              ))}
            </ul>
          )}

          {shown.length > visible.length && (
            <div className="flex justify-center">
              <button type="button" className="btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>
                {t('showMoreCount', { count: shown.length - visible.length })}
              </button>
            </div>
          )}
        </>
      )}

      <p className="flex items-start gap-1.5 text-xs text-slate-500">
        <AlertTriangle size={12} className="mt-0.5 shrink-0" /> {t('needsContactExplanation', { days: STALE_DAYS })}
      </p>

      {showAdd && <DoctorFormModal open={showAdd} onClose={() => setShowAdd(false)} />}
      {showImport && <SmartContactImport onClose={() => setShowImport(false)} />}
      {lostRow && <LostDialog row={lostRow} onClose={() => setLostRow(null)} onPatch={rowActions.onPatch} />}
      {modal?.kind === 'meeting' && <MeetingFormModal open onClose={() => setModal(null)} defaultDoctorId={modal.doctorId} />}
      {modal?.kind === 'task' && <TaskFormModal defaults={{ doctor_id: modal.doctorId }} onClose={() => setModal(null)} />}
    </div>
  )
}
