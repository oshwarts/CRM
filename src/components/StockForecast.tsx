import { SettingsLink } from './SettingsLink'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { addDays, format } from 'date-fns'
import { Copy, TrendingDown } from 'lucide-react'
import { useConsumableItems, usePatientScans } from '../lib/api'
import { useConsumableUsage } from '../lib/forecastApi'
import { forecastStock, type UsageMap } from '../lib/consumables'
import { copyText } from '../lib/scanExport'
import { classNames, formatDate, todayISO } from '../lib/utils'

type Count = { counted_on: string; lines: { item_id: string; qty: number }[] }
const num = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))

/** what will be missing in this hospital after the planned surgeries, from the last stock count */
export function StockForecast({ hospitalId, lastCount, minOf }: { hospitalId: string; lastCount: Count | undefined; minOf: (itemId: string, fallback: number) => number }) {
  const { t } = useTranslation('scans')
  const items = useConsumableItems()
  const usage = useConsumableUsage()
  const scans = usePatientScans()
  const [days, setDays] = useState(30)
  const [notice, setNotice] = useState('')
  const today = todayISO()

  const usageMap: UsageMap = useMemo(() => {
    const m: UsageMap = new Map()
    for (const u of usage.data ?? []) m.set(u.item_id, { ...m.get(u.item_id), [u.procedure_type]: u.qty_per_case })
    return m
  }, [usage.data])

  const result = useMemo(
    () =>
      forecastStock({
        items: items.data ?? [],
        usage: usageMap,
        minOf,
        lastCount,
        scans: scans.data ?? [],
        hospitalId,
        today,
        horizon: format(addDays(new Date(`${today}T12:00:00`), days), 'yyyy-MM-dd'),
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [items.data, usageMap, lastCount, scans.data, hospitalId, today, days],
  )

  if ((usage.data ?? []).length === 0) {
    return (
      <section className="card p-4">
        <h2 className="mb-1 flex items-center gap-1.5 font-semibold text-slate-800">
          <TrendingDown size={16} className="text-brand-500" /> {t('forecast.title')}
        </h2>
        <p className="text-sm text-slate-400">
          {t('forecast.needUsageSetupHint')}{' '}
          <SettingsLink className="font-medium text-brand-600 underline">{t('forecast.settingsLink')}</SettingsLink>
        </p>
      </section>
    )
  }

  const needed = result.rows.filter((r) => r.order > 0)
  const typesText = (n: Record<'knee' | 'uni' | 'hip', number>) =>
    (['knee', 'uni', 'hip'] as const)
      .filter((pt) => n[pt] > 0)
      .map((pt) => `${t(`procedureType.${pt}`)} ${n[pt]}`)
      .join(', ')
  const totalAhead = result.ahead.knee + result.ahead.uni + result.ahead.hip

  async function copy() {
    const text = [t('forecast.forecastDaysAhead', { days }), ...needed.map((r) => t('forecast.orderLine', { catalog: r.item.catalog_number ? `${r.item.catalog_number} ` : '', name: r.item.name, order: r.order }))].join('\n')
    setNotice((await copyText(text)) ? t('consumables.listCopied') : t('consumables.copyFailed'))
  }

  return (
    <section className="card space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-1.5 font-semibold text-slate-800">
          <TrendingDown size={16} className="text-brand-500" /> {t('forecast.title')}
        </h2>
        <select className="input !w-auto" value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label={t('forecast.horizonAria')}>
          {[14, 30, 60, 90].map((d) => (
            <option key={d} value={d}>
              {t('forecast.daysAhead', { days: d })}
            </option>
          ))}
        </select>
      </div>
      <p className="text-xs text-slate-500">
        {lastCount ? t('forecast.perLastCount', { date: formatDate(lastCount.counted_on) }) : t('forecast.noCountYet')}
        {Object.values(result.since).some((n) => n > 0) && ` · ${t('forecast.usedSinceCount', { types: typesText(result.since) })}`}
        {' · '}
        {totalAhead > 0 ? t('forecast.plannedAhead', { days, types: typesText(result.ahead) }) : t('forecast.noPlannedAhead', { days })}
      </p>

      {result.rows.length === 0 ? (
        <p className="text-sm text-slate-400">{t('forecast.noUsageDefined')}</p>
      ) : (
        <>
          {needed.length === 0 ? (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{t('forecast.stockSufficient')}</p>
          ) : (
            <p className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
              {t('forecast.itemsNeedOrder', { count: needed.length, units: needed.reduce((s, r) => s + r.order, 0) })}
            </p>
          )}
          {/* a phone: one card per item instead of a seven-column table that scrolls sideways */}
          <ul className="space-y-2 sm:hidden" aria-label={t('forecast.forecastByItemAria')}>
            {[...result.rows].sort((a, b) => b.order - a.order).map((r) => (
              <li key={r.item.id} className={classNames('rounded-xl border p-3', r.order > 0 ? 'border-red-200 bg-red-50/50' : 'border-slate-200 bg-white')}>
                <div className="flex items-start justify-between gap-2">
                  <div dir="ltr" className="min-w-0 text-start [overflow-wrap:anywhere]">
                    <p className="font-medium text-slate-800">{r.item.name}</p>
                    {r.item.catalog_number && <p className="text-xs text-slate-500">{r.item.catalog_number}</p>}
                  </div>
                  {r.order > 0 ? <span className="shrink-0 rounded-lg bg-red-100 px-2.5 py-1 text-sm font-bold text-red-700">{t('forecast.orderN', { n: r.order })}</span> : <span className="shrink-0 text-sm text-emerald-600">{t('forecast.sufficientMark')}</span>}
                </div>
                <dl className="mt-2 grid grid-cols-5 gap-1 text-center">
                  {([['counted', r.counted ?? '—'], ['used', num(r.usedSince)], ['planned', num(r.planned)], ['projected', r.projected === null ? '—' : num(r.projected)], ['minimum', r.min]] as const).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-white/70 py-1">
                      <dt className="text-[11px] text-slate-500">{t(`forecast.col.${k}`)}</dt>
                      <dd dir="ltr" className={classNames('text-sm font-medium', k === 'projected' && r.projected !== null && r.projected < 0 ? 'text-red-600' : 'text-slate-800')}>{v}</dd>
                    </div>
                  ))}
                </dl>
              </li>
            ))}
          </ul>
          <div tabIndex={0} className="hidden overflow-x-auto sm:block">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-end text-xs text-slate-500">
                  <th className="py-1.5 font-medium">{t('forecast.col.item')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.counted')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.usedSince')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.planned')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.projected')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.minimum')}</th>
                  <th className="py-1.5 text-center font-medium">{t('forecast.col.toOrder')}</th>
                </tr>
              </thead>
              <tbody>
                {result.rows.map((r) => (
                  <tr key={r.item.id} className="border-b border-slate-100">
                    <td dir="ltr" className="py-1.5 text-start text-slate-800 [overflow-wrap:anywhere]">
                      {r.item.name}
                      {r.item.catalog_number && <span className="block text-xs text-slate-400">{r.item.catalog_number}</span>}
                    </td>
                    <td className="text-center text-slate-600">{r.counted ?? '—'}</td>
                    <td className="text-center text-slate-600">{num(r.usedSince)}</td>
                    <td className="text-center text-slate-600">{num(r.planned)}</td>
                    <td className={classNames('text-center font-medium', r.projected !== null && r.projected < 0 ? 'text-red-600' : 'text-slate-800')}>
                      {r.projected === null ? '—' : num(r.projected)}
                    </td>
                    <td className="text-center text-slate-500">{r.min}</td>
                    <td className="text-center">
                      {r.order > 0 ? <span className="rounded-lg bg-red-50 px-2 py-0.5 font-bold text-red-600">{r.order}</span> : <span className="text-emerald-600">✓</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center gap-3">
            <button className="btn-secondary" onClick={copy} disabled={needed.length === 0}>
              <Copy size={15} /> {t('forecast.copyOrderList')}
            </button>
            {notice && <span className="text-xs text-slate-500">{notice}</span>}
          </div>
          <p className="text-xs text-slate-400">
            {t('forecast.disclaimer')}
          </p>
        </>
      )}
    </section>
  )
}
