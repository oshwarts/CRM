import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router-dom'
import { Flame, ListChecks } from 'lucide-react'
import { useSetTaskDone, useTasks } from '../lib/api'
import { useAuth } from '../context/AuthProvider'
import { TaskFormModal } from './TaskFormModal'
import { classNames, daysUntil, formatDate } from '../lib/utils'
import { toast } from '../lib/toast'
import { OFFLINE_MESSAGE } from '../lib/offline'
import { failText } from '../lib/homeLogic'

/** my tasks that need attention: overdue, due in the next 3 days, or urgent */
export function HomeTasks({ embedded = false }: { embedded?: boolean }) {
  const { t } = useTranslation('tasks')
  const { user } = useAuth()
  const tasks = useTasks()
  const setDone = useSetTaskDone()
  const [adding, setAdding] = useState(false)

  const mine = (tasks.data ?? []).filter((t) => !t.is_done && t.assignee_id === user?.id)
  const attention = mine
    .filter((t) => {
      const d = daysUntil(t.due_date)
      return t.priority === 'urgent' || (d !== null && d <= 3)
    })
    // overdue first, then by date; an urgent task without a date comes right after today's (not behind everything)
    .sort((a, b) => (daysUntil(a.due_date) ?? 0.5) - (daysUntil(b.due_date) ?? 0.5))
  const overdue = attention.filter((t) => (daysUntil(t.due_date) ?? 0) < 0).length

  return (
    <section className={embedded ? '' : 'card p-4 sm:p-5'}>
      <div className="mb-1 flex flex-wrap items-center justify-between gap-x-3 gap-y-0">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-brand-700">
          <ListChecks size={13} aria-hidden />
          {t('myTasks')}
          {overdue > 0 && <span className="chip whitespace-nowrap border-red-200 bg-red-50 !px-2 !py-0 text-xs text-red-600">{t('overdueSuffix', { count: overdue })}</span>}
        </h3>
        <div className="flex items-center gap-4">
          <button className="inline-flex min-h-[40px] items-center whitespace-nowrap text-sm font-medium text-brand-600 hover:underline" onClick={() => setAdding(true)}>
            {t('addTaskShort')}
          </button>
          <Link to="/tasks" className="inline-flex min-h-[40px] items-center whitespace-nowrap text-sm font-medium text-brand-600 hover:underline">
            {t('allTasks')}{tasks.data ? ` (${mine.length})` : ''} {t('nextArrow')}
          </Link>
        </div>
      </div>

      {tasks.isLoading ? (
        <p role="status" className="text-sm text-slate-600">
          {t('loading')}
        </p>
      ) : tasks.error && !tasks.data ? (
        <p role="alert" className="text-sm text-red-700">
          {t('loadTasksError')}
        </p>
      ) : attention.length === 0 ? (
        <p className="text-sm text-slate-600">
          {mine.length ? t('noUrgentTasks') : t('noOpenTasks')}
        </p>
      ) : (
        <ul className="divide-y divide-slate-100">
          {attention.slice(0, 6).map((t_) => {
            const d = daysUntil(t_.due_date)
            return (
              <li key={t_.id} className="flex items-center gap-1 py-0.5">
                <label className="grid h-11 w-11 shrink-0 cursor-pointer place-items-center">
                  <input
                    type="checkbox"
                    className="h-6 w-6 cursor-pointer accent-emerald-600"
                    checked={false}
                    onChange={() =>
                      setDone.mutate({ task: t_, done: true }, { onError: (e) => toast(failText(e, t('markingTask'), OFFLINE_MESSAGE), { kind: 'error' }) })
                    }
                    aria-label={t('markDone', { description: t_.description })}
                  />
                </label>
                <Link to="/tasks" dir="auto" className="flex min-h-[44px] min-w-0 flex-1 items-center text-sm text-slate-800">
                  <span className="line-clamp-2 break-words">{t_.description}</span>
                </Link>
                {t_.priority === 'urgent' && <Flame size={14} role="img" aria-label={t('urgent')} className="shrink-0 text-red-500" />}
                {t_.due_date && (
                  <span
                    className={classNames(
                      'shrink-0 text-xs',
                      d !== null && d < 0 ? 'font-medium text-red-600' : d === 0 ? 'font-medium text-amber-700' : 'text-slate-600',
                    )}
                  >
                    {d === 0 ? t('today') : d === 1 ? t('tomorrow') : formatDate(t_.due_date)}
                  </span>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {attention.length > 6 && (
        <Link to="/tasks" className="mt-1 flex min-h-[40px] items-center text-sm font-medium text-brand-600 hover:underline">
          {t('moreTasksLink', { count: attention.length - 6 })}
        </Link>
      )}
      {adding && <TaskFormModal onClose={() => setAdding(false)} />}
    </section>
  )
}
