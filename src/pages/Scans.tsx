import { useDeferredValue, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { useSearchParams } from 'react-router-dom'
import { CalendarPlus, Copy, Download, FileInput, Plus, X } from 'lucide-react'
import {
  useDeletePatientScan,
  useImplantFields,
  useMakoHospitals,
  usePatchPatientScan,
  usePatientScans,
} from '../lib/api'
import { ScanFormModal, type ScanDraft } from '../components/ScanFormModal'
import { ReferralImportModal } from '../components/ReferralImportModal'
import { EmptyState, ErrorState, Spinner } from '../components/ui'
import {
  type PatientScanRow,
} from '../lib/types'
import { QUICK_TESTS, type ScanQuick } from '../lib/scanAlerts'
import { useToday } from '../lib/useToday'
import { ScanCard, type ScanActions } from '../components/ScanCard'
import { ScanRow } from '../components/ScanRow'
import { ScanStatusModal } from '../components/ScanStatusModal'
import { DEFAULT_WINDOW, compareByWindow, inWindow, matchesScanQuery, parseScanParams, revealScan, windowSummary, type ScanWindow } from '../lib/scanList'
import {
  copyText,
  downloadIcs,
  implantSummary,
  scanEvents,
  scansToText,
} from '../lib/scanExport'
import {
  classNames,
  csvCell,
  csvTextDigits,
  formatDate,
  formatTime,
} from '../lib/utils'

/** the alert chips above the list: each one is a one-tap filter for the scans that need attention (who belongs to a chip: QUICK_TESTS) */
const QUICK_TONES: { key: ScanQuick; tone: string }[] = [
  { key: 'overdue', tone: 'border-red-200 bg-red-50 text-red-700' },
  { key: 'noct', tone: 'border-fuchsia-200 bg-fuchsia-50 text-fuchsia-700' },
  { key: 'nodisk', tone: 'border-orange-200 bg-orange-50 text-orange-700' },
  { key: 'week', tone: 'border-amber-200 bg-amber-50 text-amber-700' },
  { key: 'open', tone: 'border-sky-200 bg-sky-50 text-sky-700' },
  { key: 'rescan', tone: 'border-rose-200 bg-rose-50 text-rose-700' },
  { key: 'postponed', tone: 'border-amber-300 bg-amber-100 text-amber-800' },
  { key: 'nodate', tone: 'border-slate-300 bg-slate-100 text-slate-700' },
]

const WINDOW_KEYS: ScanWindow[] = ['w1', 'w2', 'month', 'all', 'past']

/** a long list shows its first page; "show more" adds the next (300 scans drawn at once are a slow screen) */
const PAGE = 50

function inviteFor(list: PatientScanRow[], t: TFunction) {
  const events = list.flatMap(scanEvents)
  if (events.length === 0) return
  downloadIcs(events, list.length === 1 ? t('page.icsFilenameOne', { name: list[0].patient_name }) : t('page.icsFilenameMany'))
}

/** a table on a desktop, cards below it — only the one that shows is built (300 scans twice are a slow screen) */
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

export default function Scans() {
  const { t } = useTranslation('scans')
  const scans = usePatientScans()
  const makoHospitals = useMakoHospitals()
  const del = useDeletePatientScan()
  const patch = usePatchPatientScan()
  const wide = useWide()
  const implantRows = useImplantFields().data

  const [params] = useSearchParams()
  const link = useMemo(() => parseScanParams(params), [params])

  const [showAdd, setShowAdd] = useState(false)
  const [showReferral, setShowReferral] = useState(false)
  const [prefill, setPrefill] = useState<{ draft: Partial<ScanDraft>; notices: string[] } | null>(null)
  const [editing, setEditing] = useState<PatientScanRow | null>(null)
  const [q, setQ] = useState('')
  // the list follows the typing a moment later, so a long list never makes the box lag
  const dq = useDeferredValue(q)
  const [hospital, setHospital] = useState(link.hospital)
  const [status, setStatus] = useState('')
  const [quick, setQuick] = useState<ScanQuick | ''>('')
  // opens on the surgeries of the next two weeks (from a hospital: the coming month; a link may ask for another window)
  const [window, setWindow] = useState<ScanWindow>(link.window)
  // a scan a link points at: shown, scrolled to and marked for a few seconds
  const [highlight, setHighlight] = useState('')
  const [limit, setLimit] = useState(PAGE)
  const [statusFor, setStatusFor] = useState<PatientScanRow | null>(null)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [copied, setCopied] = useState(false)

  const today = useToday()

  const hospitals = useMemo(() => {
    const m = new Map<string, string>()
    for (const h of makoHospitals.data ?? []) m.set(h.id, h.name)
    for (const s of scans.data ?? []) if (s.hospital) m.set(s.hospital.id, s.hospital.name)
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'he'))
  }, [scans.data, makoHospitals.data])

  const rows = useMemo(() => {
    return (scans.data ?? [])
      .filter((s) => {
        if (hospital && s.hospital_id !== hospital) return false
        if (status && s.status !== status) return false
        if (quick && !QUICK_TESTS[quick](s)) return false
        // a status or an alert chosen on purpose shows what it is about, wherever its date is; otherwise the window of dates decides
        if (!status && !quick && !inWindow(s, window, today)) return false
        if (!matchesScanQuery(s, dq)) return false
        return true
      })
      .sort(compareByWindow(window))
  }, [scans.data, hospital, status, quick, dq, window, today])

  const quickCounts = useMemo(
    () => QUICK_TONES.map((x) => ({ ...x, label: t(`quick.${x.key}`), count: (scans.data ?? []).filter((r) => QUICK_TESTS[x.key](r)).length })),
    // (the tests read the clock: a new day, `today`, counts again)
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scans.data, today, t],
  )
  const filtered = !!(q || hospital || status || quick || window !== DEFAULT_WINDOW)

  function clearFilters() {
    setQ('')
    setHospital('')
    setStatus('')
    setQuick('')
    setWindow(DEFAULT_WINDOW)
    setHighlight('')
  }

  // another filter starts the list again from its first page
  useEffect(() => setLimit(PAGE), [hospital, status, quick, dq, window])

  // a link to one scan (?highlight=<id>): the view widens to show it (its hospital, the whole list if its date is outside the window)
  const linkDone = useRef(false)
  useEffect(() => {
    if (linkDone.current || !link.highlight || !scans.data) return
    linkDone.current = true
    const s = scans.data.find((x) => x.id === link.highlight)
    if (!s) return
    const view = revealScan(s, { hospital: link.hospital, window: link.window }, today)
    setHospital(view.hospital)
    setWindow(view.window)
    setHighlight(s.id)
  }, [link, scans.data, today])

  // …the page that holds it is opened, it scrolls into view, and the mark goes away after a few seconds
  useEffect(() => {
    if (!highlight) return
    const at = rows.findIndex((s) => s.id === highlight)
    if (at >= limit) return setLimit(at + 1)
    const t = setTimeout(() => document.getElementById(`scan-${highlight}`)?.scrollIntoView({ block: 'center' }), 50)
    const off = setTimeout(() => setHighlight(''), 6000)
    return () => {
      clearTimeout(t)
      clearTimeout(off)
    }
  }, [highlight, rows, limit, wide])

  const shown = rows.slice(0, limit)
  const selectedRows = rows.filter((s) => selected.has(s.id))
  const allSelected = rows.length > 0 && selectedRows.length === rows.length

  // one stable object for every row, so that a row whose scan did not change is not drawn again
  const { mutate: patchScan } = patch
  const { mutate: deleteScan } = del
  const actions = useMemo<ScanActions>(
    () => ({
      toggle: (id) =>
        setSelected((cur) => {
          const n = new Set(cur)
          if (n.has(id)) n.delete(id)
          else n.add(id)
          return n
        }),
      edit: setEditing,
      status: setStatusFor,
      invite: (s) => inviteFor([s], t),
      remove: (s) => deleteScan(s.id),
      patch: (id, p) => patchScan({ id, patch: p }),
    }),
    [patchScan, deleteScan, t],
  )

  function toggleAll() {
    setSelected(allSelected ? new Set() : new Set(rows.map((s) => s.id)))
  }

  async function copySelected() {
    if (await copyText(scansToText(selectedRows))) {
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  function exportCsv() {
    // the file leaves the system with details of patients: say so before it is created
    if (!globalThis.confirm(t('page.exportConfirm', { count: rows.length }))) return
    const head = [
      t('page.csvSurgeryDate'), t('page.csvHospital'), t('page.csvFullName'), t('page.csvId'), t('page.csvPhone'), t('page.csvDob'), t('page.csvFund'), t('page.csvInsurance'),
      t('page.csvSurgeon'), t('page.csvType'), t('page.csvSide'), t('page.csvCtDate'), t('page.csvCtTime'), t('page.csvAnaesthesia'), t('page.csvScanned'), t('page.csvDisk'), t('page.csvPlanReady'),
      t('page.csvRescan'), t('page.csvRescanDate'), t('page.csvRescanReason'), t('page.csvImplantSizes'), t('page.csvStatus'), t('page.csvNotes'),
    ]
    const body = rows.map((s) => [
      formatDate(s.surgery_date), s.hospital?.name ?? '', s.patient_name, s.patient_id_number,
      s.patient_phone, formatDate(s.patient_dob), s.health_fund, s.insurance,
      s.surgeon ? `${s.surgeon.title} ${s.surgeon.name}` : '',
      t(`procedureType.${s.procedure_type}`) ?? s.procedure_type, s.side,
      formatDate(s.ct_date), formatTime(s.ct_time), s.anaesthesia_note,
      s.scanned ? t('page.yes') : t('page.no'), s.disk_collected ? t('page.yes') : t('page.no'), s.plan_ready ? t('page.yes') : t('page.no'),
      s.rescan ? (s.rescan_done ? t('page.csvRescanDoneValue') : t('page.yes')) : '', formatDate(s.rescan_date), s.rescan_reason,
      implantSummary(s, implantRows), t(`status.${s.status}`) ?? s.status, s.notes,
    ])
    // the ID and the phone (columns 3 and 4) stay text in Excel: a leading zero is not dropped
    const csv = [head, ...body]
      .map((r) => r.map((c, i) => (i === 3 || i === 4 ? csvTextDigits(c) : csvCell(c))).join(','))
      .join('\n')
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = t('page.csvFilename')
    a.click()
    // (a phone browser starts the download a moment after the click)
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-brand-800 sm:text-3xl">{t('nav:scans')}</h1>
          <p className="text-sm text-slate-500">
            {t('page.subtitle')}
          </p>
        </div>
        <div className="flex w-full gap-2 sm:w-auto">
          <button className="btn-primary flex-1 sm:flex-none" onClick={() => setShowAdd(true)}>
            <Plus size={16} />
            {t('page.addPatient')}
          </button>
          <button className="btn-secondary flex-1 sm:flex-none" onClick={() => setShowReferral(true)}>
            <FileInput size={16} />
            {t('page.importReferral')}
          </button>
          <button className="btn-secondary !px-3 sm:!px-5" onClick={exportCsv} disabled={rows.length === 0}>
            <Download size={16} />
            <span className="sr-only sm:not-sr-only">{t('page.exportCsv')}</span>
          </button>
        </div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden" role="group" aria-label={t('page.quickFilterAria')}>
        <button
          type="button"
          aria-pressed={quick === ''}
          onClick={() => setQuick('')}
          className={classNames(
            'chip !min-h-[40px] shrink-0 whitespace-nowrap',
            quick === '' ? 'border-brand-400 bg-brand-50 text-brand-700 ring-1 ring-brand-400' : 'border-slate-200 bg-white text-slate-600',
          )}
        >
          {t('page.all')} · {scans.data?.length ?? 0}
        </button>
        {quickCounts
          .filter((x) => x.count > 0 || quick === x.key)
          .map((x) => (
            <button
              key={x.key}
              type="button"
              aria-pressed={quick === x.key}
              onClick={() => setQuick(quick === x.key ? '' : x.key)}
              className={classNames('chip !min-h-[40px] shrink-0 whitespace-nowrap', x.tone, quick === x.key && 'font-bold ring-2 ring-current')}
            >
              {x.label} · {x.count}
            </button>
          ))}
      </div>

      <div className="card space-y-2 p-3 md:flex md:flex-wrap md:items-center md:gap-3 md:space-y-0 md:p-4">
        <input className="input md:w-64" aria-label={t('page.search')} placeholder={t('page.searchPlaceholder')} value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="grid grid-cols-2 gap-2 md:contents">
          <select className="input min-w-0 md:w-52" aria-label={t('page.hospital')} value={hospital} onChange={(e) => setHospital(e.target.value)}>
            <option value="">{t('page.allHospitals')}</option>
            {hospitals.map(([id, name]) => (
              <option key={id} value={id}>{name}</option>
            ))}
          </select>
          <select className="input min-w-0 md:w-40" aria-label={t('form.status')} value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">{t('page.allStatuses')}</option>
            {(['planned', 'postponed', 'cancelled', 'done'] as const).map((v) => (
              <option key={v} value={v}>{t(`status.${v}`)}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2 md:ms-auto">
          <span className="shrink-0 text-sm text-slate-500" aria-hidden="true">{t('form.theSurgery')}</span>
          <div role="group" aria-label={t('page.surgeryWindowAria')} className="grid flex-1 grid-cols-5 gap-1 rounded-xl bg-slate-100 p-1 md:flex-none">
            {WINDOW_KEYS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={window === v}
                onClick={() => setWindow(v)}
                className={classNames(
                  'min-h-[40px] rounded-lg px-2 text-sm font-medium transition md:px-3',
                  window === v ? 'bg-white text-brand-600 shadow-sm' : 'text-slate-600 hover:text-slate-800',
                )}
              >
                {t(`window.${v}`)}
              </button>
            ))}
          </div>
        </div>
      </div>

      {scans.isLoading && <Spinner />}
      {scans.error && !scans.data && <ErrorState error={scans.error} />}
      {scans.data && rows.length === 0 && (
        <EmptyState
          title={filtered ? t('page.emptyFiltered') : scans.data.length > 0 ? t('page.emptyNoUpcoming') : t('page.emptyNone')}
          hint={filtered ? t('page.emptyFilteredHint') : scans.data.length > 0 ? t('page.emptyNoUpcomingHint') : t('page.emptyNoneHint')}
          action={
            !filtered && scans.data.length > 0 ? (
              <button className="btn-secondary" onClick={() => setWindow('all')}>{t('page.showAllScans')}</button>
            ) : filtered ? (
              <button className="btn-secondary" onClick={clearFilters}>{t('page.clearFilter')}</button>
            ) : (
              <button className="btn-primary" onClick={() => setShowAdd(true)}>
                <Plus size={16} />
                {t('page.addPatient')}
              </button>
            )
          }
        />
      )}

      {rows.length > 0 && (
        <div className="flex items-center justify-between gap-2 px-1 text-sm text-slate-600">
          <span>
            {t('page.patientsCount', { count: rows.length })}
            {!status && !quick && <span className="text-slate-500"> · {windowSummary(window, today)}</span>}
            {filtered && (
              <button className="me-3 ms-3 inline-flex items-center gap-1 text-brand-600 underline" onClick={clearFilters}>
                <X size={14} aria-hidden="true" />
                {t('page.clearFilter')}
              </button>
            )}
          </span>
          <label className="flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap lg:hidden">
            <input type="checkbox" className="h-5 w-5" checked={allSelected} onChange={toggleAll} />
            {t('page.selectAll')}
          </label>
        </div>
      )}

      {rows.length > 0 && !wide && (
        <div className="grid gap-3 md:grid-cols-2">
          {shown.map((s) => (
            <ScanCard key={s.id} s={s} selected={selected.has(s.id)} highlighted={highlight === s.id} implantRows={implantRows} today={today} actions={actions} />
          ))}
        </div>
      )}

      {rows.length > 0 && wide && (
        <div tabIndex={0} className="card relative overflow-x-auto" role="region" aria-label={t('page.tableAria')}>
          <table className="w-full min-w-[1250px] text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-start text-slate-500">
                <th className="p-2">
                  <input type="checkbox" className="h-4 w-4" checked={allSelected} onChange={toggleAll} title={t('page.selectAll')} aria-label={t('page.selectAll')} />
                </th>
                {['surgery', 'hospital', 'fullName', 'id', 'phone', 'fund', 'surgeon', 'type', 'side', 'ct', 'anaesthesia', 'scanned', 'disk', 'planReady', 'implantSizes', 'status', 'actions'].map((h) => (
                  <th key={h} className="whitespace-nowrap p-2 font-medium">{h === 'actions' ? <span className="sr-only">{t('page.colActions')}</span> : t(`page.col${h.charAt(0).toUpperCase()}${h.slice(1)}`)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((s) => (
                <ScanRow key={s.id} s={s} selected={selected.has(s.id)} highlighted={highlight === s.id} implantRows={implantRows} today={today} actions={actions} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {rows.length > shown.length && (
        <div className="flex justify-center">
          <button type="button" className="btn-secondary" onClick={() => setLimit((l) => l + PAGE)}>
            {t('page.showMore', { count: rows.length - shown.length })}
          </button>
        </div>
      )}

      {selectedRows.length > 0 && (
        <div
          role="region"
          aria-label={t('page.selectedActionsAria')}
          className="card sticky bottom-[calc(env(safe-area-inset-bottom)+4.5rem)] z-20 space-y-2 border-brand-200 bg-brand-50 p-3 shadow-lg md:bottom-4 md:flex md:items-center md:space-y-0"
        >
          <div className="flex items-center justify-between gap-2 md:contents">
            <span className="text-sm font-semibold text-slate-800 md:me-2">{t('page.selectedCount', { count: selectedRows.length })}</span>
            <button className="btn-ghost md:order-last" onClick={() => setSelected(new Set())}>
              <X size={16} aria-hidden="true" />
              {t('page.clearSelection')}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2 md:flex">
            <button className="btn-secondary" onClick={copySelected}>
              <Copy size={16} />
              {copied ? t('page.copied') : t('page.copyData')}
            </button>
            <button
              className="btn-secondary"
              onClick={() => inviteFor(selectedRows, t)}
              disabled={!selectedRows.some((s) => s.ct_date || (s.rescan && s.rescan_date))}
            >
              <CalendarPlus size={16} />
              {t('page.outlookInvite')}
            </button>
          </div>
        </div>
      )}

      {showAdd && <ScanFormModal onClose={() => setShowAdd(false)} />}
      {showReferral && (
        <ReferralImportModal
          onClose={() => setShowReferral(false)}
          onResult={(draft, notices) => {
            setShowReferral(false)
            setPrefill({ draft, notices })
          }}
        />
      )}
      {prefill && (
        <ScanFormModal initial={prefill.draft} notices={prefill.notices} onClose={() => setPrefill(null)} />
      )}
      {editing && <ScanFormModal scan={editing} onClose={() => setEditing(null)} />}
      {statusFor && <ScanStatusModal scan={statusFor} onClose={() => setStatusFor(null)} />}
    </div>
  )
}
