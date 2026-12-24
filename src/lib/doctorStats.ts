// The rows of the doctors list: contact rhythm, who needs contact now, surgeries in a chosen window, loyalty, missing details.
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { addDays, format } from 'date-fns'
import { contactState, type ContactState } from './cadence'
import { supabase } from './supabase'
import type { DoctorListItem, MeetingWithRelations, PatientScanRow, CompetitorIntelRow } from './types'
import type { PlannedSurgery } from './plannedSurgeries'
import { todayISO } from './utils'
import type { TFunction } from 'i18next'

/** a doctor without a cadence who was not met for this long needs contact too */
export const STALE_DAYS = 60

export const WINDOW_DAYS = [30, 90, 180, 365] as const
/** the surgeries-window options shown on the doctors list, translated (pass the 'doctors'-namespace t) */
export const windowsOf = (t: TFunction): { days: number; label: string }[] => [
  { days: 30, label: t('windowMonth') },
  { days: 90, label: t('window3Months') },
  { days: 180, label: t('windowHalfYear') },
  { days: 365, label: t('windowYear') },
]

// the same meaning as in the competitor record (lib/competitors.ts): loyal = loyal to the competitor, open = open to a switch,
// leaning = leaning towards US (green)
/** short loyalty labels, translated (pass the 'doctors'-namespace t) */
export const loyaltyShortOf = (t: TFunction): Record<string, string> => ({
  loyal: t('loyaltyShortLoyal'),
  open: t('loyaltyShortOpen'),
  leaning: t('loyaltyShortLeaning'),
})
export const LOYALTY_CHIP: Record<string, string> = {
  loyal: 'border-red-200 bg-red-50 text-red-700',
  open: 'border-amber-200 bg-amber-50 text-amber-700',
  leaning: 'border-emerald-200 bg-emerald-50 text-emerald-700',
}

export type Need = 'due' | 'stale' | 'soon' | ''

export type DoctorRow = {
  d: DoctorListItem
  hospitals: string[]
  robots: string[]
  companies: string[]
  contact: ContactState
  daysSince: number | null
  /** days since the last meeting that took place — or, when there was none, since the doctor was added */
  idleDays: number
  /** due: past the cadence · stale: no cadence and no contact for STALE_DAYS · soon: due within a week · always '' for a doctor who is not relevant */
  need: Need
  surgeries: number
  loyalty: '' | 'loyal' | 'leaning' | 'open'
  missing: string[]
}

export const daysBetween = (a: string, b: string) => Math.round((new Date(`${b}T12:00:00`).getTime() - new Date(`${a}T12:00:00`).getTime()) / 86_400_000)

export function buildDoctorRows(input: {
  doctors: DoctorListItem[]
  meetings: MeetingWithRelations[]
  scans: PatientScanRow[]
  planned: PlannedSurgery[]
  intel: CompetitorIntelRow[]
  robotNames: Map<string, string>
  companyNames: Map<string, string>
  windowDays: number
}): DoctorRow[] {
  const today = todayISO()
  const since = format(addDays(new Date(), -input.windowDays), 'yyyy-MM-dd')

  const surgeries = new Map<string, number>()
  const add = (id: string | null, n: number) => id && surgeries.set(id, (surgeries.get(id) ?? 0) + n)
  for (const s of input.scans) if (s.status !== 'cancelled' && s.surgery_date && s.surgery_date >= since && s.surgery_date <= today) add(s.surgeon_id, 1)
  for (const s of input.planned) if (s.status !== 'cancelled' && s.surgery_date >= since && s.surgery_date <= today) add(s.doctor_id, s.cases ?? 1)

  // the latest stated loyalty of every doctor (records come newest first)
  const loyalty = new Map<string, DoctorRow['loyalty']>()
  for (const i of input.intel) if (i.doctor_id && i.loyalty && !loyalty.has(i.doctor_id)) loyalty.set(i.doctor_id, i.loyalty as DoctorRow['loyalty'])

  return input.doctors.map((d) => {
    const contact = contactState(d, input.meetings)
    const daysSince = contact.lastDate ? daysBetween(contact.lastDate, today) : null
    // never met: the clock starts when the doctor was added (as in the contact rhythm), so a doctor added yesterday is not "stale"
    const idleDays = daysBetween(contact.lastDate ?? d.created_at.slice(0, 10), today)
    let need: Need = ''
    if (!contact.nextMeeting && d.status !== 'lost') {
      if (contact.status === 'due') need = 'due'
      else if (contact.status === 'none' && idleDays >= STALE_DAYS) need = 'stale'
      else if (contact.status === 'soon') need = 'soon'
    }
    const missing: string[] = []
    if (!d.phone) missing.push('טלפון')
    if (d.doctor_hospitals.length === 0) missing.push('בית חולים')
    if (d.doctor_procedures.length === 0) missing.push('הליכים')
    return {
      d,
      hospitals: d.doctor_hospitals.map((h) => h.hospital?.name).filter((x): x is string => !!x),
      robots: d.doctor_robotic_systems.map((r) => input.robotNames.get(r.system_id)).filter((x): x is string => !!x),
      companies: d.doctor_companies.map((c) => input.companyNames.get(c.company_id)).filter((x): x is string => !!x),
      contact,
      daysSince,
      idleDays,
      need,
      surgeries: surgeries.get(d.id) ?? 0,
      loyalty: loyalty.get(d.id) ?? '',
      missing,
    }
  })
}

/** a quick change of the status or the contact rhythm of a doctor, straight from the list; the list shows the change at once and takes it back if the save fails */
export function usePatchDoctor() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...patch }: { id: string; status?: string; contact_cadence_days?: number | null; lost_reason?: string; lost_at?: string | null }) => {
      const { error } = await supabase.from('doctors').update(patch).eq('id', id)
      if (error) throw error
    },
    onMutate: async ({ id, ...patch }) => {
      await qc.cancelQueries({ queryKey: ['doctors'] })
      const before = qc.getQueryData<DoctorListItem[]>(['doctors'])
      if (before) qc.setQueryData<DoctorListItem[]>(['doctors'], before.map((d) => (d.id === id ? { ...d, ...patch } : d)))
      return { before }
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(['doctors'], ctx.before)
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['doctors'] })
      qc.invalidateQueries({ queryKey: ['doctor'] })
      qc.invalidateQueries({ queryKey: ['pipeline-doctors'] })
    },
  })
}

/** the titles offered in the doctor form: the standard ones, plus the doctor's own when it is something else ('ד״ר', 'פרופ׳') — so that editing never shows (or saves) another title */
export function titleOptions(current: string | null | undefined, standard: readonly string[]): string[] {
  const c = (current ?? '').trim()
  return c && !standard.includes(c) ? [c, ...standard] : [...standard]
}
