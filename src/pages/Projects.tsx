import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Building2, CalendarDays, FolderKanban, Plus, Search } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import { useTasks } from '../lib/api'
import { useProjects } from '../lib/projectsApi'
import { PROJECT_STATUS, projectStats } from '../lib/projects'
import { attention, defaultProjectFilters, filterProjects, projectTotals, sortProjects, type ProjectFilters, type ProjectRow, type ProjectSort } from '../lib/projectList'
import { usePersisted } from '../lib/usePersisted'
import { ProjectFormModal } from '../components/ProjectFormModal'
import { AddFab } from '../components/AddFab'
import { EmptyState, ErrorState, Spinner } from '../components/ui'
import { classNames, daysUntil, formatDate, todayISO } from '../lib/utils'

/** all projects with their progress, what is stuck and what is late: the ones that need a look come first */
export default function Projects() {
  const { t } = useTranslation('projects')
  const SORTS: Record<ProjectSort, string> = { urgent: t('sortUrgent'), target: t('sortTarget'), progress: t('sortProgress'), name: t('sortName') }
  const { user } = useAuth()
  const projects = useProjects()
  const tasks = useTasks()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)
  const [f, setF] = usePersisted<ProjectFilters>('projects.filters', defaultProjectFilters)
  const filters = useMemo<ProjectFilters>(() => ({ ...defaultProjectFilters, ...f }), [f])
  const patch = (p: Partial<ProjectFilters>) => setF({ ...filters, ...p })
  const today = todayISO()

  const rows: ProjectRow[] = useMemo(
    () =>
      (projects.data ?? []).map((p) => ({
        p: p as unknown as ProjectRow['p'],
        stats: projectStats((tasks.data ?? []).filter((t) => t.project_id === p.id)),
      })),
    [projects.data, tasks.data],
  )
  const totals = useMemo(() => projectTotals(rows, today), [rows, today])
  const shown = useMemo(() => sortProjects(filterProjects(rows, filters, today, user?.id), filters.sort, today), [rows, filters, today, user?.id])
  const hospitals = useMemo(() => {
    const m = new Map<string, string>()
    for (const r of rows) if (r.p.hospital) m.set(r.p.hospital.id, r.p.hospital.name)
    return [...m.entries()].sort((a, b) => a[1].localeCompare(b[1], 'he'))
  }, [rows])

  if (projects.isLoading || tasks.isLoading) return <Spinner /> // not 0% on every card while the tasks are still loading
  if (projects.error && !projects.data) return <ErrorState error={projects.error} /> // cached data stays visible when only a background refresh failed
  if (tasks.error && !tasks.data) return <ErrorState error={tasks.error} /> // cached data stays visible when only a background refresh failed

  const filtered = filters.q.trim() !== '' || filters.mine || filters.attentionOnly || filters.hospitalId !== ''
  const card = ({ p, stats }: ProjectRow) => {
    const left = p.target_date ? (daysUntil(p.target_date) ?? null) : null
    const late = !!p.target_date && p.status !== 'done' && (left ?? 0) < 0
    const level = attention({ p, stats }, today)
    return (
      <li key={p.id} className="flex">
        {/* every card has the same parts in the same places (a title of two lines, the details, then the progress, the chips and the next step at the bottom), so the cards of a row are one height */}
        <Link
          to={`/projects/${p.id}`}
          className={classNames('card flex min-h-[11rem] w-full flex-col border-s-4 p-3.5 transition hover:border-brand-300 hover:shadow-sm', level === 'high' ? 'border-s-red-500' : level === 'medium' ? 'border-s-amber-400' : 'border-s-transparent')}
        >
          <div className="flex items-start justify-between gap-2">
            <p dir="auto" className="line-clamp-2 min-h-[2.5rem] min-w-0 break-words text-[15px] font-semibold leading-5 text-slate-800">
              {p.name}
            </p>
            {p.status !== 'active' && <span className="chip shrink-0 border-slate-200 bg-slate-50 !px-2 !py-0 text-xs text-slate-600">{PROJECT_STATUS[p.status]}</span>}
          </div>
          <p className="mt-1.5 flex min-h-[2rem] flex-wrap content-start items-start gap-x-3 gap-y-0.5 text-xs text-slate-500">
            {p.hospital && (
              <span className="inline-flex items-center gap-1">
                <Building2 size={12} aria-hidden="true" /> {p.hospital.name}
              </span>
            )}
            {p.owner && <span>{t('ownerLabel', { name: p.owner.full_name })}</span>}
            {p.target_date && (
              <span className={classNames('inline-flex items-center gap-1', late && 'font-medium text-red-600')}>
                <CalendarDays size={12} aria-hidden="true" /> {t('targetDate', { date: formatDate(p.target_date) })}
                {late ? ` ${t('overdueDays', { days: Math.abs(left ?? 0) })}` : p.status !== 'done' && left !== null && left <= 14 ? ` ${left === 0 ? t('dueToday') : t('dueInDays', { days: left })}` : ''}
              </span>
            )}
          </p>
          <div className="mt-auto pt-2.5">
            <div className="flex items-center gap-3">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={t('progressAriaLabel')} aria-valuemin={0} aria-valuemax={100} aria-valuenow={stats.percent}>
                <div className="h-full bg-emerald-500 transition-all" style={{ width: `${stats.percent}%` }} />
              </div>
              <span className="shrink-0 text-xs font-medium text-slate-600">{stats.total ? `${stats.done}/${stats.total} · ${stats.percent}%` : t('noTasks')}</span>
            </div>
            <div className="mt-1.5 flex min-h-[1.5rem] flex-wrap items-center gap-1.5">
              {stats.blocked.length > 0 && (
                <span className="chip border-red-200 bg-red-50 !px-2 !py-0.5 text-xs text-red-600">
                  <AlertTriangle size={11} aria-hidden="true" /> {t('stuckCount', { count: stats.blocked.length })}
                </span>
              )}
              {stats.overdue.length > 0 && <span className="chip border-amber-200 bg-amber-50 !px-2 !py-0.5 text-xs text-amber-700">{t('overdueCount', { count: stats.overdue.length })}</span>}
            </div>
            <p dir="auto" className="mt-1 line-clamp-1 min-h-[1.25rem] text-sm text-slate-600">
              {stats.next[0] ? (
                <>
                  <span className="text-xs text-slate-500">{t('nextStepLabel')}</span>
                  {stats.next[0].description}
                </>
              ) : (
                <span className="text-xs text-slate-400">{t('noNextStep')}</span>
              )}
            </p>
          </div>
        </Link>
      </li>
    )
  }

  const stat = (label: string, value: number, tone = '') => (
    <div className="flex items-baseline gap-1.5">
      <span className={classNames('text-lg font-semibold leading-none', tone || 'text-slate-800')}>{value}</span>
      <span className="text-xs text-slate-500">{label}</span>
    </div>
  )
  const statusBtn = (k: ProjectFilters['status'], label: string, n: number) => (
    <button key={k} type="button" role="radio" aria-checked={filters.status === k} onClick={() => patch({ status: k })} className={classNames('min-h-[44px] rounded-lg px-3 text-sm font-medium transition lg:min-h-[36px]', filters.status === k ? 'bg-white text-brand-700 shadow-sm' : 'text-slate-600 hover:text-slate-800')}>
      {label} <span className="text-xs text-slate-500">{n}</span>
    </button>
  )
  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button type="button" aria-pressed={on} onClick={onClick} className={classNames('!min-h-[40px] rounded-full border px-3 text-sm font-medium lg:!min-h-[36px]', on ? 'border-brand-500 bg-brand-500 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50')}>
      {label}
    </button>
  )

  return (
    <div className="space-y-3 sm:space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-2xl font-semibold text-brand-800 sm:text-3xl">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#00326d] text-white">
              <FolderKanban size={20} />
            </span>
            {t('pageTitle')}
          </h1>
          <p className="text-sm text-slate-500">{t('pageSubtitle')}</p>
        </div>
        <button className="btn-primary" onClick={() => setCreating(true)}>
          <Plus size={16} />
          {t('newProject')}
        </button>
      </div>

      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm">
            {stat(t('statOpenProjects'), totals.open)}
            {stat(t('statNeedAttention'), totals.needAttention, totals.needAttention ? 'text-red-700' : '')}
            {stat(t('statStuckTasks'), totals.blocked, totals.blocked ? 'text-red-700' : '')}
            {stat(t('statOverdueTasks'), totals.overdue, totals.overdue ? 'text-amber-700' : '')}
          </div>

          <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label={t('filterWhichProjects')} className="grid w-full grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto sm:min-w-[19rem]">
            {statusBtn('open', t('statusOpen'), totals.open)}
            {statusBtn('done', t('statusDone'), totals.done)}
            {statusBtn('all', t('statusAll'), totals.open + totals.done)}
          </div>
            <label className="relative block w-full sm:w-64">
              <Search size={16} aria-hidden className="pointer-events-none absolute end-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input type="search" className="input !pe-9 lg:!py-1.5" aria-label={t('searchAriaLabel')} placeholder={t('searchPlaceholder')} value={filters.q} onChange={(e) => patch({ q: e.target.value })} />
            </label>
            {chip(filters.attentionOnly, t('statNeedAttention'), () => patch({ attentionOnly: !filters.attentionOnly }))}
            {chip(filters.mine, t('mineChip'), () => patch({ mine: !filters.mine }))}
            {hospitals.length > 1 && (
              <select className="input !w-full sm:!w-auto lg:!py-1.5" aria-label={t('hospitalAriaLabel')} value={filters.hospitalId} onChange={(e) => patch({ hospitalId: e.target.value })}>
                <option value="">{t('allHospitals')}</option>
                {hospitals.map(([id, name]) => (
                  <option key={id} value={id}>
                    {name}
                  </option>
                ))}
              </select>
            )}
            <select className="input !w-full sm:!w-auto lg:!py-1.5" aria-label={t('sortAriaLabel')} value={filters.sort} onChange={(e) => patch({ sort: e.target.value as ProjectSort })}>
              {(Object.keys(SORTS) as ProjectSort[]).map((k) => (
                <option key={k} value={k}>
                  {t('sortPrefix', { label: SORTS[k] })}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {shown.length === 0 ? (
        rows.length === 0 ? (
          <EmptyState title={t('emptyNoProjectsTitle')} hint={t('emptyNoProjectsHint')} />
        ) : (
          <EmptyState
            title={filters.status === 'done' && !filtered ? t('emptyNoneDoneTitle') : t('emptyFilteredTitle')}
            hint={filtered ? t('clearFilterHint') : undefined}
            action={filtered ? <button className="btn-secondary" onClick={() => setF({ ...defaultProjectFilters, status: filters.status })}>{t('clearFilterAction')}</button> : undefined}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{shown.map(card)}</ul>
      )}

      <div className="lg:hidden">
        <AddFab label={t('newProject')} onClick={() => setCreating(true)} />
      </div>
      {creating && <ProjectFormModal onClose={() => setCreating(false)} onSaved={(id) => navigate(`/projects/${id}`)} />}
    </div>
  )
}
