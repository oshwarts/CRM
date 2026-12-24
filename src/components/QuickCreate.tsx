import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { CalendarDays, CheckSquare, ScanLine, Scissors, Stethoscope, X } from 'lucide-react'
import { MeetingFormModal } from './MeetingFormModal'
import { TaskFormModal } from './TaskFormModal'
import { ScanFormModal } from './ScanFormModal'
import { DoctorFormModal } from './DoctorFormModal'
import { PlannedSurgeryModal } from './PlannedSurgeryModal'
import { useDialog } from './ui'

type Kind = 'meeting' | 'task' | 'surgery' | 'scan' | 'doctor'

const OPTIONS: { kind: Kind; labelKey: string; hintKey: string; icon: React.ReactNode }[] = [
  { kind: 'meeting', labelKey: 'quickCreateMeeting', hintKey: 'quickCreateMeetingHint', icon: <CalendarDays size={22} /> },
  { kind: 'task', labelKey: 'quickCreateTask', hintKey: 'quickCreateTaskHint', icon: <CheckSquare size={22} /> },
  { kind: 'surgery', labelKey: 'quickCreateSurgery', hintKey: 'quickCreateSurgeryHint', icon: <Scissors size={22} /> },
  { kind: 'scan', labelKey: 'quickCreateScan', hintKey: 'quickCreateScanHint', icon: <ScanLine size={22} /> },
  { kind: 'doctor', labelKey: 'quickCreateDoctor', hintKey: 'quickCreateDoctorHint', icon: <Stethoscope size={22} /> },
]

/** the "+" menu: create the common things from any page */
export function QuickCreate({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('common')
  const [kind, setKind] = useState<Kind | null>(null)
  const box = useRef<HTMLDivElement>(null)
  // Escape, focus and scroll lock while the menu itself is open (the forms that follow are dialogs of their own)
  useDialog(kind === null, onClose, box)
  if (kind === 'meeting') return <MeetingFormModal open onClose={onClose} />
  if (kind === 'task') return <TaskFormModal onClose={onClose} />
  if (kind === 'surgery') return <PlannedSurgeryModal onClose={onClose} />
  if (kind === 'scan') return <ScanFormModal onClose={onClose} />
  if (kind === 'doctor') return <DoctorFormModal open onClose={onClose} />
  return (
    <div className="fixed inset-0 z-[65] flex items-end justify-center bg-slate-900/50 p-3 backdrop-blur-sm sm:items-center" onClick={onClose} role="dialog" aria-modal="true" aria-label={t('new')}>
      <div ref={box} tabIndex={-1} className="w-full max-w-sm rounded-3xl bg-white p-4 shadow-pop outline-none" onClick={(e) => e.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-800">{t('whatToAdd')}</h2>
          <button className="grid h-10 w-10 place-items-center rounded-full text-slate-400 hover:bg-slate-100" onClick={onClose} aria-label={t('close')}>
            <X size={18} />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {OPTIONS.map((o) => (
            <button key={o.kind} className="flex flex-col items-start gap-2 rounded-2xl border border-brand-100 bg-brand-50/50 p-4 text-start transition hover:border-brand-300 hover:bg-brand-50" onClick={() => setKind(o.kind)}>
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-white text-brand-600 shadow-sm">{o.icon}</span>
              <span>
                <span className="block font-semibold text-brand-800">{t(o.labelKey)}</span>
                <span className="block text-xs text-slate-500">{t(o.hintKey)}</span>
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
