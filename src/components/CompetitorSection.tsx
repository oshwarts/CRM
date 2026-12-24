import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Camera, CheckSquare, ChevronDown, Pencil, Plus, Swords, X } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import {
  shrinkImage,
  useCompetitorIntel,
  useCompetitors,
  useDeleteIntel,
  useDoctors,
  useEquipmentImageUrl,
  useHospitals,
  useSaveIntel,
  type IntelFormData,
} from '../lib/api'
import { useAuth } from '../context/AuthProvider'
import type { CompetitorIntelRow } from '../lib/types'
import { LOSS_REASONS, LOYALTY_LABELS, LOYALTY_TONE, OUTCOME_LABELS, OUTCOME_TONE, isStale, money } from '../lib/competitors'
import { classNames, formatDate, plusDaysISO, todayISO } from '../lib/utils'
import { ConfirmButton, EmptyState, Field, Modal } from './ui'
import { SearchSelect } from './SearchSelect'
import { TaskFormModal } from './TaskFormModal'

const num = (v: string): number | null => {
  const n = Number(v.replace(/[,₪\s]/g, ''))
  return v.trim() === '' || Number.isNaN(n) ? null : n
}

/** a stored picture (private bucket, short-lived link) */
export function IntelPicture({ path, onRemove }: { path: string; onRemove?: () => void }) {
  const { t } = useTranslation('reports')
  const url = useEquipmentImageUrl(path)
  return (
    <span className="relative inline-block">
      {url.data ? (
        <a href={url.data} target="_blank" rel="noopener noreferrer">
          <img src={url.data} alt="" loading="lazy" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
        </a>
      ) : (
        <span className="block h-20 w-20 animate-pulse rounded-lg bg-slate-100" />
      )}
      {onRemove && (
        <button type="button" className="absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-slate-700 text-white" onClick={onRemove} aria-label={t('removeImage')}>
          <X size={12} />
        </button>
      )}
    </span>
  )
}

/** add / edit a competitor record. The top part is enough for a quick note from the field; the rest is folded. */
export function IntelFormModal({
  intel,
  defaults,
  onClose,
}: {
  intel?: CompetitorIntelRow | null
  defaults?: Partial<IntelFormData>
  onClose: () => void
}) {
  const { t } = useTranslation('reports')
  const { isAdmin } = useAuth()
  const competitors = useCompetitors()
  const doctors = useDoctors()
  const hospitals = useHospitals()
  const save = useSaveIntel()
  const del = useDeleteIntel()
  const [error, setError] = useState('')
  const [more, setMore] = useState(!!intel)
  const [manual, setManual] = useState(!!intel && !intel.competitor_id && !!intel.competitor)
  const [d, setD] = useState<IntelFormData>(() =>
    intel
      ? {
          id: intel.id,
          competitor_id: intel.competitor_id,
          competitor: intel.competitor,
          product: intel.product,
          offer: intel.offer,
          notes: intel.notes,
          intel_date: intel.intel_date,
          doctor_id: intel.doctor_id,
          hospital_id: intel.hospital_id,
          outcome: (intel.outcome as IntelFormData['outcome']) ?? 'open',
          loss_reason: intel.loss_reason,
          contract_end: intel.contract_end,
          tender_name: intel.tender_name,
          tender_due: intel.tender_due,
          loyalty: (intel.loyalty as IntelFormData['loyalty']) ?? '',
          price_per_case: intel.price_per_case,
          implant_price: intel.implant_price,
          payment_terms: intel.payment_terms,
          image_paths: intel.image_paths ?? [],
        }
      : {
          competitor_id: null,
          competitor: '',
          product: '',
          offer: '',
          notes: '',
          intel_date: todayISO(),
          doctor_id: null,
          hospital_id: null,
          outcome: 'open',
          loss_reason: '',
          contract_end: null,
          tender_name: '',
          tender_due: null,
          loyalty: '',
          price_per_case: null,
          implant_price: null,
          payment_terms: '',
          image_paths: [],
          ...defaults,
        },
  )
  const [newPics, setNewPics] = useState<{ blob: Blob; url: string }[]>([])
  const set = (p: Partial<IntelFormData>) => setD((x) => ({ ...x, ...p }))

  const list = (competitors.data ?? []).filter((c) => c.active || c.id === d.competitor_id)
  const chosen = list.find((c) => c.id === d.competitor_id)

  async function addPictures(files: FileList | null) {
    if (!files) return
    const added: { blob: Blob; url: string }[] = []
    for (const f of [...files].slice(0, 6)) {
      const blob = await shrinkImage(f)
      added.push({ blob, url: URL.createObjectURL(blob) })
    }
    setNewPics((x) => [...x, ...added].slice(0, 6))
  }

  async function submit() {
    setError('')
    if (!d.competitor.trim()) return setError(t('chooseOrWriteCompetitor'))
    if (d.outcome === 'lost' && !d.loss_reason) {
      setMore(true)
      return setError(t('markLossReason'))
    }
    try {
      await save.mutateAsync({ ...d, newImages: newPics.map((p) => p.blob) })
      newPics.forEach((p) => URL.revokeObjectURL(p.url))
      onClose()
    } catch (e) {
      setError(e instanceof Error ? e.message : t('saveFailed'))
    }
  }

  return (
    <Modal open onClose={onClose} title={intel ? t('editCompetitorActivity') : t('newCompetitorActivity')} size="md">
      <div className="space-y-3">
        <Field label={t('competitor')}>
          {manual ? (
            <div className="flex gap-2">
              <input className="input" placeholder={t('competitorName')} value={d.competitor} onChange={(e) => set({ competitor: e.target.value, competitor_id: null })} autoFocus />
              <button type="button" className="btn-secondary shrink-0" onClick={() => { setManual(false); set({ competitor: '', competitor_id: null }) }}>
                {t('fromList')}
              </button>
            </div>
          ) : (
            <select
              className="input"
              value={d.competitor_id ?? ''}
              onChange={(e) => {
                if (e.target.value === '__other') {
                  setManual(true)
                  set({ competitor: '', competitor_id: null })
                } else {
                  const c = list.find((x) => x.id === e.target.value)
                  set({ competitor_id: c?.id ?? null, competitor: c?.name ?? '', product: d.product || c?.products.split(',')[0]?.trim() || '' })
                }
              }}
            >
              <option value="">{t('selectCompetitor')}</option>
              {list.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
              <option value="__other">{t('otherNotListed')}</option>
            </select>
          )}
          {manual && <p className="mt-1 text-xs text-slate-400">{isAdmin ? t('addCompetitorOnCompetitorsPageHint') : t('managerWillAddToListHint')}</p>}
        </Field>

        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('hospital')}>
            <SearchSelect options={(hospitals.data ?? []).map((h) => ({ id: h.id, label: h.name }))} value={d.hospital_id} onChange={(id) => set({ hospital_id: id })} placeholder={t('selectHospital')} />
          </Field>
          <Field label={t('doctorOptional')}>
            <SearchSelect options={(doctors.data ?? []).map((x) => ({ id: x.id, label: `${x.title} ${x.name}`.trim() }))} value={d.doctor_id} onChange={(id) => set({ doctor_id: id })} placeholder={t('selectDoctor')} />
          </Field>
        </div>

        <Field label={t('whatYouSawHeard')}>
          <textarea className="input min-h-20" dir="auto" value={d.notes} onChange={(e) => set({ notes: e.target.value })} placeholder={t('oneOrTwoSentences')} />
        </Field>

        <button type="button" className="flex w-full items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm font-medium text-slate-600" onClick={() => setMore((v) => !v)}>
          {t('moreDetailsProductOutcomeContractPricesImages')}
          <ChevronDown size={16} className={classNames('transition', more && 'rotate-180')} />
        </button>

        {more && (
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('productRobotImplant')}>
                <input className="input" value={d.product} onChange={(e) => set({ product: e.target.value })} placeholder={chosen?.products || t('egRosaVelys')} />
              </Field>
              <Field label={t('date')}>
                <input type="date" className="input" value={d.intel_date} onChange={(e) => set({ intel_date: e.target.value })} />
              </Field>
            </div>
            <Field label={t('whatTheyOfferTerms')}>
              <textarea className="input min-h-16" dir="auto" value={d.offer} onChange={(e) => set({ offer: e.target.value })} placeholder={t('discountsFinancingTrainingEquipmentLoanHint')} />
            </Field>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('outcomeAgainstUs')}>
                <select className="input" value={d.outcome} onChange={(e) => set({ outcome: e.target.value as IntelFormData['outcome'] })}>
                  {Object.entries(OUTCOME_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </Field>
              {d.outcome === 'lost' && (
                <Field label={t('lossReason')}>
                  <select className="input" value={d.loss_reason} onChange={(e) => set({ loss_reason: e.target.value })}>
                    <option value="">{t('select')}</option>
                    {LOSS_REASONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
              {d.doctor_id && (
                <Field label={t('doctorAttitudeToCompetitor')}>
                  <select className="input" value={d.loyalty} onChange={(e) => set({ loyalty: e.target.value as IntelFormData['loyalty'] })}>
                    <option value="">{t('unknown')}</option>
                    {Object.entries(LOYALTY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                </Field>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label={t('contractEndWithCompetitor')}>
                <input type="date" className="input" value={d.contract_end ?? ''} onChange={(e) => set({ contract_end: e.target.value || null })} />
              </Field>
              <Field label={t('tenderName')}>
                <input className="input" dir="auto" value={d.tender_name} onChange={(e) => set({ tender_name: e.target.value })} />
              </Field>
              {d.tender_name.trim() !== '' && (
                <Field label={t('tenderSubmissionCloseDate')}>
                  <input type="date" className="input" value={d.tender_due ?? ''} onChange={(e) => set({ tender_due: e.target.value || null })} />
                </Field>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <Field label={t('pricePerCase')}>
                <input className="input" inputMode="decimal" dir="ltr" value={d.price_per_case ?? ''} onChange={(e) => set({ price_per_case: num(e.target.value) })} />
              </Field>
              <Field label={t('implantPrice')}>
                <input className="input" inputMode="decimal" dir="ltr" value={d.implant_price ?? ''} onChange={(e) => set({ implant_price: num(e.target.value) })} />
              </Field>
              <Field label={t('paymentTerms')}>
                <input className="input" dir="auto" value={d.payment_terms} onChange={(e) => set({ payment_terms: e.target.value })} />
              </Field>
            </div>

            <div>
              <span className="label">{t('imagesPriceListBrochureOffer')}</span>
              <div className="flex flex-wrap gap-2">
                {d.image_paths.map((p) => (
                  <IntelPicture key={p} path={p} onRemove={() => set({ image_paths: d.image_paths.filter((x) => x !== p) })} />
                ))}
                {newPics.map((p) => (
                  <span key={p.url} className="relative inline-block">
                    <img src={p.url} alt="" className="h-20 w-20 rounded-lg border border-slate-200 object-cover" />
                    <button type="button" className="absolute -left-1.5 -top-1.5 grid h-6 w-6 place-items-center rounded-full bg-slate-700 text-white" onClick={() => setNewPics((x) => x.filter((y) => y !== p))} aria-label={t('removeImage')}>
                      <X size={12} />
                    </button>
                  </span>
                ))}
                {d.image_paths.length + newPics.length < 6 && (
                  <label className="grid h-20 w-20 cursor-pointer place-items-center rounded-lg border border-dashed border-slate-300 text-slate-400 hover:bg-slate-50">
                    <Camera size={22} />
                    <input type="file" accept="image/*" multiple className="hidden" onChange={(e) => void addPictures(e.target.files)} />
                  </label>
                )}
              </div>
            </div>
          </div>
        )}

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <div className="flex items-center justify-between border-t border-slate-200 pt-3">
          <div>
            {intel && (
              <ConfirmButton message={t('confirmDeleteRecord')} onConfirm={() => del.mutate(intel.id, { onSuccess: onClose })}>
                {t('delete')}
              </ConfirmButton>
            )}
          </div>
          <div className="flex gap-2">
            <button className="btn-secondary" onClick={onClose}>
              {t('cancel')}
            </button>
            <button className="btn-primary" onClick={submit} disabled={save.isPending}>
              {save.isPending ? t('saving') : t('save')}
            </button>
          </div>
        </div>
      </div>
    </Modal>
  )
}

/** the one-line facts of a record (outcome, loyalty, contract …) as chips */
export function IntelChips({ i }: { i: CompetitorIntelRow }) {
  const { t } = useTranslation('reports')
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {i.meeting && (
        <Link to={`/meetings/${i.meeting.id}`} className="chip inline-flex min-h-[28px] items-center border-sky-200 bg-sky-50 !px-2 !py-0 text-sky-700 hover:underline">
          {t('fromMeetingColon')} <span dir="auto" className="ms-1 max-w-[14rem] truncate">{i.meeting.subject}</span>
        </Link>
      )}
      {i.outcome !== 'open' && (
        <span className={classNames('chip !px-2 !py-0', OUTCOME_TONE[i.outcome])}>
          {OUTCOME_LABELS[i.outcome]}
          {i.outcome === 'lost' && i.loss_reason ? `: ${i.loss_reason}` : ''}
        </span>
      )}
      {i.loyalty && <span className={classNames('chip !px-2 !py-0', LOYALTY_TONE[i.loyalty])}>{LOYALTY_LABELS[i.loyalty]}</span>}
      {i.contract_end && <span className="chip border-violet-200 bg-violet-50 !px-2 !py-0 text-violet-700">{t('contractUntil', { date: formatDate(i.contract_end) })}</span>}
      {i.tender_name && (
        <span className="chip border-violet-200 bg-violet-50 !px-2 !py-0 text-violet-700">
          {t('tenderColon')} {i.tender_name}
          {i.tender_due ? ` · ${t('untilDate', { date: formatDate(i.tender_due) })}` : ''}
        </span>
      )}
      {(i.price_per_case !== null || i.implant_price !== null) && (
        <span className="chip border-slate-200 bg-white !px-2 !py-0 text-slate-600">
          {i.price_per_case !== null ? t('perCasePrice', { price: money(i.price_per_case) }) : ''}
          {i.price_per_case !== null && i.implant_price !== null ? ' · ' : ''}
          {i.implant_price !== null ? t('implantPriceValue', { price: money(i.implant_price) }) : ''}
        </span>
      )}
      {i.payment_terms && <span className="chip border-slate-200 bg-white !px-2 !py-0 text-slate-600">{i.payment_terms}</span>}
      {isStale(i) && <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0 text-amber-700">{t('notUpdatedOver90Days')}</span>}
    </span>
  )
}

/** a task prepared from a record ("a counter move"), ready to adjust and save */
export function taskFromIntel(i: CompetitorIntelRow, t: TFunction) {
  return {
    description: t('respondToCompetitorTask', { competitor: i.competitor, product: i.product ? ` (${i.product})` : '', hospital: i.hospital ? ` — ${i.hospital.name}` : '' }),
    notes: [i.offer, i.notes].filter(Boolean).join('\n'),
    doctor_id: i.doctor_id,
    hospital_id: i.hospital_id,
    due_date: i.contract_end && i.contract_end > plusDaysISO(14) ? plusDaysISO(14) : plusDaysISO(7),
  }
}

/** competitor activity linked to one doctor or one hospital */
export function CompetitorSection({ doctorId, hospitalId }: { doctorId?: string; hospitalId?: string }) {
  const { t } = useTranslation('reports')
  const intel = useCompetitorIntel()
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<CompetitorIntelRow | null>(null)
  const [taskFor, setTaskFor] = useState<CompetitorIntelRow | null>(null)
  const list = (intel.data ?? []).filter((i) => (doctorId ? i.doctor_id === doctorId : hospitalId ? i.hospital_id === hospitalId : false))
  // the doctor's current situation: the newest record that tells which competitor he works with and how loyal he is
  const current = doctorId ? list.find((i) => i.loyalty) ?? list[0] : undefined

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-slate-600">
          <Swords size={14} /> {t('competitorActivityCount', { count: list.length })}
        </h2>
        <button className="btn-secondary" onClick={() => setAdding(true)}>
          <Plus size={16} /> {t('add')}
        </button>
      </div>
      {current && (
        <p className="flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
          {t('currentlyWorksWith')} <b>{current.competitor}</b>
          {current.product && ` (${current.product})`}
          {current.loyalty && <span className={classNames('chip !px-2 !py-0', LOYALTY_TONE[current.loyalty])}>{LOYALTY_LABELS[current.loyalty]}</span>}
        </p>
      )}
      {list.length === 0 ? (
        <EmptyState title={t('noCompetitorActivityDocumented')} hint={t('clickAddToDocumentHint')} />
      ) : (
        <ul className="space-y-2">
          {list.map((i) => (
            <li key={i.id} className="card space-y-1.5 p-3 text-sm">
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 flex-1 break-words font-medium text-slate-800">
                  {i.competitor}
                  {i.product && <span className="font-normal text-slate-500"> · {i.product}</span>}
                  <span className="block text-xs font-normal text-slate-500">{formatDate(i.intel_date)}</span>
                </p>
                <div className="flex shrink-0 gap-1">
                  <button className="btn-ghost !px-2.5" onClick={() => setTaskFor(i)} aria-label={t('createTaskFromRecordAria', { competitor: i.competitor })} title={t('createTaskFromRecord')}>
                    <CheckSquare size={16} />
                  </button>
                  <button className="btn-ghost !px-2.5" onClick={() => setEditing(i)} aria-label={t('editRecordAria', { competitor: i.competitor })}>
                    <Pencil size={16} />
                  </button>
                </div>
              </div>
              <IntelChips i={i} />
              {i.offer && <p dir="auto" className="whitespace-pre-line break-words text-slate-600">{i.offer}</p>}
              {i.notes && <p dir="auto" className="whitespace-pre-line break-words text-xs text-slate-500">{i.notes}</p>}
              {i.image_paths?.length > 0 && (
                <span className="flex flex-wrap gap-1.5">
                  {i.image_paths.map((p) => (
                    <IntelPicture key={p} path={p} />
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding && <IntelFormModal onClose={() => setAdding(false)} defaults={{ doctor_id: doctorId ?? null, hospital_id: hospitalId ?? null }} />}
      {editing && <IntelFormModal intel={editing} onClose={() => setEditing(null)} />}
      {taskFor && <TaskFormModal onClose={() => setTaskFor(null)} defaults={taskFromIntel(taskFor, t)} />}
    </div>
  )
}
