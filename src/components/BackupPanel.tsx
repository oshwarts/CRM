import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { DatabaseBackup, Download } from 'lucide-react'
import { exportBackup, useSaveAppSetting } from '../lib/api'

/** admin: download every table of the system as one JSON file (a manual backup kept outside the system) */
export function BackupPanel() {
  const { t } = useTranslation('settings')
  const [busy, setBusy] = useState('')
  const [done, setDone] = useState('')
  const [error, setError] = useState('')
  const saveSetting = useSaveAppSetting()

  async function run() {
    setError('')
    setDone('')
    try {
      const data = await exportBackup((tbl) => setBusy(t('exportingTable', { table: tbl })))
      const blob = new Blob([JSON.stringify(data)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `ami-crm-backup-${new Date().toISOString().slice(0, 10)}.json`
      a.click()
      URL.revokeObjectURL(url)
      // the date of the last backup is kept so that the managers are reminded when it gets old
      saveSetting.mutate({ key: 'backup.last', value: new Date().toISOString() })
      const rows = Object.values(data.tables).reduce((n, tbl) => n + tbl.length, 0)
      setDone(t('backupDownloaded', { rows, tables: Object.keys(data.tables).length }))
    } catch (e) {
      setError(e instanceof Error ? e.message : t('exportFailed'))
    } finally {
      setBusy('')
    }
  }

  return (
    <div className="space-y-4">
      <div className="card space-y-3 p-5">
        <h2 className="flex items-center gap-2 text-base font-semibold text-slate-800">
          <DatabaseBackup size={18} className="text-brand-500" />
          {t('manualBackup')}
        </h2>
        <p className="text-sm text-slate-500">{t('manualBackupDescription')}</p>
        <button className="btn-primary max-sm:w-full" onClick={run} disabled={!!busy}>
          <Download size={16} />
          {busy || t('downloadBackup')}
        </button>
        {done && <p role="status" className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">{done}</p>}
        {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <p className="text-xs text-slate-500">{t('backupFilesNote')}</p>
      </div>

      <div className="card space-y-2 p-5 text-sm text-slate-600">
        <h2 className="text-base font-semibold text-slate-800">{t('autoBackupTitle')}</h2>
        <ul className="list-disc space-y-1 pe-5">
          <li>
            {t('autoBackupProPrefix')} <b>Pro</b> {t('autoBackupProSuffix')}
          </li>
          <li>{t('autoBackupPitr')}</li>
          <li>{t('autoBackupRestore')}</li>
        </ul>
      </div>
    </div>
  )
}
