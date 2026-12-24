import { useTranslation } from 'react-i18next'
import { CalendarDays } from 'lucide-react'
import { useSetHospitalCommercial } from '../lib/hospitalStats'
import { formatDays } from '../lib/clinics'
import { DayPicker } from './DayPicker'

/** the days of the week on which the hospital operates: tap the days, it is saved at once (shown on the info and the surgeries tabs) */
export function SurgeryDays({ hospitalId, days }: { hospitalId: string; days: number[] | null | undefined }) {
  const { t } = useTranslation('doctors')
  const save = useSetHospitalCommercial()
  const value = days ?? []
  return (
    <section className="card space-y-2 p-3.5 sm:p-4" aria-label={t('surgeryDaysLabel')}>
      <h2 className="flex items-center gap-2 text-base font-semibold text-brand-800">
        <CalendarDays size={16} aria-hidden /> {t('surgeryDaysAtHospital')}
      </h2>
      <DayPicker label={t('surgeryDaysLabel')} value={value} onChange={(d) => save.mutate({ id: hospitalId, surgery_days: d })} />
      <p className="text-xs text-slate-500" aria-live="polite">
        {value.length > 0 ? t('operatingOnDays', { days: formatDays(value) }) : t('noDaysSelected')}
        {save.isError ? ` · ${t('saveFailed')}` : ''}
      </p>
    </section>
  )
}
