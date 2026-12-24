import { Link } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, ChevronDown } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import type { AgentRow, TeamModel } from '../../lib/teamStats'
import { change, stuckText } from '../../lib/teamStats'
import { classNames } from '../../lib/utils'
import { BigNumber, DeltaBadge, FunnelBars, Meter, Spark, TrendBars } from './TeamCharts'
import { FunnelAnalysis } from './FunnelAnalysis'

const nameOf = (r: AgentRow) => r.agent.full_name || r.agent.email

function AgentCard({ r }: { r: AgentRow }) {
  const { t } = useTranslation('reports')
  const reds = r.attention.filter((a) => a.level === 'red').length
  const tone = reds > 0 ? 'border-red-300' : r.attention.length > 0 ? 'border-amber-300' : 'border-brand-100/70'
  return (
    <Link to={`/agents/${r.agent.id}`} className={classNames('card block space-y-3 p-4 transition hover:shadow-pop', tone)}>
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#00326d] font-semibold text-white">{(nameOf(r).trim()[0] ?? '?').toUpperCase()}</span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-brand-800">{nameOf(r)}</p>
          <p className="text-xs text-slate-500">
            {r.lastMeetingDays === null ? t('noMeetingsLogged') : r.lastMeetingDays === 0 ? t('lastMeetingToday') : t('lastMeetingDaysAgo', { days: r.lastMeetingDays })}
          </p>
        </div>
        {r.attention.length > 0 && (
          <span className={classNames('chip shrink-0', reds > 0 ? 'border-red-200 bg-red-50 text-red-700' : 'border-amber-200 bg-amber-50 text-amber-700')} title={t('attentionPoints')}>
            <AlertTriangle size={12} aria-hidden /> {r.attention.length}
            <span className="sr-only">{t('attentionPoints')}</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <p className="text-xs text-slate-500">{t('meetings')}</p>
          <p className="flex items-center gap-2">
            <span className="text-2xl font-semibold text-brand-800">{r.m.meetings_held}</span>
            <Spark values={r.meetingsSeries} />
          </p>
          <DeltaBadge d={change(r.m.meetings_held, r.prev.meetings_held)} />
        </div>
        <div>
          <p className="text-xs text-slate-500">{t('surgeriesCovered')}</p>
          <p className="text-2xl font-semibold text-brand-800">{r.m.surgeries_covered}</p>
          <DeltaBadge d={change(r.m.surgeries_covered, r.prev.surgeries_covered)} />
        </div>
      </div>

      <div className="space-y-1.5">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-12 shrink-0">{t('goals')}</span>
          <div className="flex-1">{r.goalsCount > 0 ? <Meter pct={r.goalsAvg} /> : <span className="text-slate-400">{t('notSet')}</span>}</div>
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="w-12 shrink-0">{t('training')}</span>
          <div className="flex-1">
            <Meter pct={r.training.pct} />
          </div>
        </div>
      </div>

      {r.attention.length > 0 && (
        <p className={classNames('border-t border-slate-100 pt-2 text-xs', r.attention[0].level === 'red' ? 'text-red-700' : 'text-amber-700')}>
          ● {r.attention[0].text}
          {r.attention.length > 1 && <span className="text-slate-500"> · {t('andMore', { count: r.attention.length - 1 })}</span>}
        </p>
      )}
    </Link>
  )
}

function AgentsTable({ model, t }: { model: TeamModel; t: TFunction }) {
  const cell = (v: number | string | null, bad = false) => <td className={classNames('p-2.5 text-center', bad && 'font-semibold text-red-600')}>{v ?? '—'}</td>
  return (
    <div tabIndex={0} role="region" aria-label={t('agentsTableAria')} className="card overflow-x-auto">
      <table className="w-full min-w-[820px] text-sm">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-start text-xs text-slate-500">
            <th className="p-2.5 font-medium">{t('agent')}</th>
            <th className="p-2.5 text-center font-medium">{t('meetingsHeld')}</th>
            <th className="p-2.5 text-center font-medium">{t('doctorsOverdueContact')}</th>
            <th className="p-2.5 text-center font-medium">{t('openTasks')}</th>
            <th className="p-2.5 text-center font-medium">{t('overdue')}</th>
            <th className="p-2.5 text-center font-medium">{t('blocked')}</th>
            <th className="p-2.5 text-center font-medium">{t('completed')}</th>
            <th className="p-2.5 text-center font-medium">{t('scans')}</th>
            <th className="p-2.5 text-center font-medium">{t('counts')}</th>
            <th className="p-2.5 text-center font-medium">{t('goals')}</th>
          </tr>
        </thead>
        <tbody>
          {model.agents.map((r) => (
            <tr key={r.agent.id} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-2.5">
                <Link to={`/agents/${r.agent.id}`} className="font-medium text-brand-700 hover:underline">
                  {nameOf(r)}
                </Link>
              </td>
              {cell(r.m.meetings_held)}
              {cell(r.m.cadence_due, r.m.cadence_due > 0)}
              {cell(r.m.tasks_open)}
              {cell(r.m.tasks_overdue, r.m.tasks_overdue > 0)}
              {cell(r.m.tasks_blocked, r.m.tasks_blocked > 0)}
              {cell(r.m.tasks_done)}
              {cell(r.m.scans_created)}
              {cell(r.m.consumable_counts)}
              <td className="p-2.5 text-center">{r.goalsCount === 0 ? <span className="text-slate-400">—</span> : <span className="text-xs">{r.goalsAvg}% ({r.goalsCount})</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

/** the first screen of the team page: the numbers, who needs attention, a card per agent, the trends */
export function TeamOverview({ model }: { model: TeamModel }) {
  const { t } = useTranslation('reports')
  const { kpis, series, funnel } = model
  const reds = model.attention.filter((a) => a.level === 'red')
  // the attention list, one block per agent
  const byAgent = new Map<string, { name: string; id: string; items: { level: 'red' | 'amber'; text: string }[] }>()
  for (const a of model.attention) {
    const e = byAgent.get(a.agent.id) ?? { name: a.agent.full_name || a.agent.email, id: a.agent.id, items: [] }
    e.items.push({ level: a.level, text: a.text })
    byAgent.set(a.agent.id, e)
  }

  return (
    <div className="space-y-5">
      <section aria-label={t('teamMetrics')} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <BigNumber label={t('makoSurgeries')} value={kpis.surgeries.value} delta={kpis.surgeries} />
        <BigNumber label={t('meetingsHeld')} value={kpis.meetings.value} delta={kpis.meetings} />
        <BigNumber label={t('goalAttainment')} value={kpis.hasGoals ? kpis.goals.value : null} suffix="%" delta={kpis.goals} points />
        <BigNumber label={t('trainingProgress')} value={kpis.training.pct} suffix="%" sub={kpis.training.stuck > 0 ? stuckText(kpis.training.stuck) : t('noStuckTraining')} />
      </section>

      <section className={classNames('card p-4', reds.length > 0 ? 'border-red-200' : model.attention.length > 0 ? 'border-amber-200' : 'border-emerald-200')}>
        <h2 className="mb-2 flex items-center gap-2 text-base font-semibold">
          {model.attention.length === 0 ? <CheckCircle2 size={18} className="text-emerald-600" /> : <AlertTriangle size={18} className={reds.length > 0 ? 'text-red-600' : 'text-amber-600'} />}
          {model.attention.length === 0 ? t('allGoodNoAttention') : t('needsAttentionCount', { count: byAgent.size })}
        </h2>
        {byAgent.size > 0 && (
          <ul className="grid gap-x-6 gap-y-3 text-sm md:grid-cols-2">
            {[...byAgent.values()].map((e) => (
              <li key={e.id}>
                <Link to={`/agents/${e.id}`} className="inline-flex min-h-8 items-center font-semibold text-brand-700 hover:underline">
                  {e.name}
                </Link>
                <ul className="me-3 mt-0.5 space-y-0.5">
                  {e.items.map((it, i) => (
                    <li key={i} className={it.level === 'red' ? 'text-red-600' : 'text-amber-700'}>
                      ● {it.text}
                    </li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-2 text-base font-semibold">{t('agentsPeriod', { period: model.period.label })}</h2>
        {model.agents.length === 0 ? (
          <p className="text-sm text-slate-500">{t('noAgents')}</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
            {model.agents.map((r) => (
              <AgentCard key={r.agent.id} r={r} />
            ))}
          </div>
        )}
      </section>

      <section className="grid gap-3 lg:grid-cols-3">
        <div className="card p-4">
          <h2 className="mb-1 text-base font-semibold">{t('makoSurgeriesByMonth')}</h2>
          <TrendBars series={series} field="surgeries" />
        </div>
        <div className="card p-4">
          <h2 className="mb-1 text-base font-semibold">{t('meetingsHeldByMonth')}</h2>
          <TrendBars series={series} field="meetings" />
        </div>
        <div className="card p-4">
          <h2 className="mb-1 text-base font-semibold">{t('prospectFunnel')}</h2>
          <p className="mb-2 text-xs text-slate-500">{t('pipelineAndClosingStatus', { total: model.potentialTotal, closing: model.closing })}</p>
          <FunnelBars funnel={funnel} />
        </div>
      </section>

      <section className="card p-4">
        <h2 className="mb-1 text-base font-semibold">{t('funnelInNumbers')}</h2>
        <FunnelAnalysis model={model} />
      </section>

      <details className="group">
        <summary className="flex min-h-10 cursor-pointer list-none items-center gap-1.5 text-sm font-medium text-brand-700">
          <ChevronDown size={16} className="transition group-open:rotate-180" /> {t('fullMetricsTable')}
        </summary>
        <div className="mt-2">
          <AgentsTable model={model} t={t} />
          <p className="mt-1 text-xs text-slate-400">{t('taskCountsAreCurrent')}</p>
        </div>
      </details>
    </div>
  )
}
