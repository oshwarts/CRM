import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { CalendarDays, CheckSquare, ScanLine, StickyNote } from 'lucide-react'
import { useMeetings, usePatientScans, useTasks } from '../lib/api'
import { meetingStatusLabelsOf, scanProcedureLabelsOf } from '../lib/types'
import { localDay } from '../lib/localDay'
import { classNames, formatDate, todayISO } from '../lib/utils'
import { Spinner } from './ui'

type Ev = { key: string; date: string; kind: 'meeting' | 'task' | 'scan'; title: string; sub: string; to: string; done: boolean }

const ICON = { meeting: CalendarDays, task: CheckSquare, scan: ScanLine }
const TONE = { meeting: 'bg-brand-50 text-brand-600', task: 'bg-emerald-50 text-emerald-600', scan: 'bg-amber-50 text-amber-600' }

/** one timeline of everything with this doctor: meetings, tasks and surgeries, newest first, grouped by month */
export function DoctorTimeline({ doctorId }: { doctorId: string }) {
  const { t, i18n } = useTranslation('doctors')
  const meetings = useMeetings()
  const tasks = useTasks()
  const scans = usePatientScans()

  const events = useMemo(() => {
    const out: Ev[] = []
    for (const m of meetings.data ?? []) {
      if (!m.meeting_date || !m.meeting_doctors.some((d) => d.doctor?.id === doctorId)) continue
      out.push({ key: `m${m.id}`, date: m.meeting_date, kind: 'meeting', title: m.subject || t('meeting'), sub: [m.status === 'done' ? '' : meetingStatusLabelsOf(t)[m.status], m.hospital?.name, m.summary ? m.summary.slice(0, 120) : ''].filter(Boolean).join(' · '), to: `/meetings/${m.id}?doctor=${doctorId}`, done: m.status === 'done' })
    }
    for (const t2 of tasks.data ?? []) {
      if (t2.doctor_id !== doctorId) continue
      const date = (t2.is_done && localDay(t2.done_at)) || t2.due_date || localDay(t2.created_at) || todayISO()
      out.push({ key: `t${t2.id}`, date, kind: 'task', title: t2.description, sub: t2.is_done ? t('taskDone') : t2.due_date ? t('taskOpenDue', { date: formatDate(t2.due_date) }) : t('taskOpen'), to: '/tasks', done: t2.is_done })
    }
    for (const s of scans.data ?? []) {
      if (s.surgeon_id !== doctorId || !(s.surgery_date ?? s.ct_date)) continue
      out.push({ key: `s${s.id}`, date: (s.surgery_date ?? s.ct_date) as string, kind: 'scan', title: `${scanProcedureLabelsOf(t)[s.procedure_type] ?? s.procedure_type} ${s.side}`.trim(), sub: [s.hospital?.name, s.surgery_date ? t('surgery') : 'CT'].filter(Boolean).join(' · '), to: '/scans', done: s.status === 'done' })
    }
    return out.sort((a, b) => b.date.localeCompare(a.date))
  }, [meetings.data, tasks.data, scans.data, doctorId, t])

  if (meetings.isLoading || tasks.isLoading || scans.isLoading) return <Spinner />
  if (events.length === 0)
    return (
      <p className="flex items-center gap-2 rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
        <StickyNote size={16} /> {t('noActivityRecordedWithDoctor')}
      </p>
    )

  let lastMonth = ''
  return (
    <ol className="relative space-y-1 border-e-2 border-brand-100 pe-5">
      {events.map((e) => {
        const month = new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'he-IL', { month: 'long', year: 'numeric' }).format(new Date(`${e.date}T12:00:00`))
        const head = month !== lastMonth
        lastMonth = month
        const Icon = ICON[e.kind]
        return (
          <li key={e.key}>
            {head && <p className="-me-5 pb-1 pt-3 text-sm font-semibold text-brand-800">{month}</p>}
            <Link to={e.to} className="relative flex items-start gap-3 rounded-xl p-2 transition hover:bg-brand-50/60">
              <span className="absolute -end-[1.65rem] top-3.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-brand-400" />
              <span className={classNames('grid h-9 w-9 shrink-0 place-items-center rounded-lg', TONE[e.kind])}>
                <Icon size={16} />
              </span>
              <span className="min-w-0 flex-1">
                <span dir="auto" className={classNames('block text-sm font-medium', e.done && e.kind === 'task' ? 'text-slate-500 line-through' : 'text-slate-800')}>
                  {e.title}
                </span>
                {e.sub && (
                  <span dir="auto" className="block text-xs text-slate-600">
                    {e.sub}
                  </span>
                )}
              </span>
              <span className="shrink-0 text-xs text-slate-500">{formatDate(e.date)}</span>
            </Link>
          </li>
        )
      })}
    </ol>
  )
}
