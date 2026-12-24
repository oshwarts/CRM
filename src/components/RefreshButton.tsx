import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useIsFetching, useQueryClient } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { classNames } from '../lib/utils'
import { newVersionAvailable, useOnline } from '../lib/offline'
import { drain, outboxSize } from '../lib/outbox'
import { getLang } from '../lib/lang'

/** pulls the latest data from the server (what other agents added or changed) and loads a new app version if there is one */
export function RefreshButton({ label = false }: { label?: boolean }) {
  const { t } = useTranslation('common')
  const qc = useQueryClient()
  const fetching = useIsFetching()
  const online = useOnline()
  const [busy, setBusy] = useState(false)
  const [doneAt, setDoneAt] = useState<Date | null>(null)

  async function refresh() {
    if (busy || !online) return
    setBusy(true)
    try {
      if (await newVersionAvailable()) {
        window.location.reload()
        return
      }
      // changes of this device that wait to be sent go first: reloading now would put the old values back on the screen
      if (outboxSize() > 0) await drain()
      await qc.invalidateQueries()
      setDoneAt(new Date())
    } finally {
      setBusy(false)
    }
  }

  const spinning = busy || fetching > 0
  const time = doneAt?.toLocaleTimeString(getLang() === 'en' ? 'en-US' : 'he-IL', { hour: '2-digit', minute: '2-digit' })

  return (
    <button
      className={classNames('btn-ghost', label ? 'w-full justify-start' : '!px-2')}
      onClick={refresh}
      aria-label={t('refreshData')}
      disabled={!online}
      title={!online ? t('noNetworkConnection') : time ? t('updatedAt', { time }) : t('refreshData')}
    >
      <RefreshCw size={label ? 16 : 20} className={spinning ? 'animate-spin' : ''} />
      {label && (
        <span className="flex flex-col items-start leading-tight">
          {t('refreshData')}
          {time && <span className="text-[11px] font-normal text-slate-400">{t('updatedAt', { time })}</span>}
        </span>
      )}
    </button>
  )
}
