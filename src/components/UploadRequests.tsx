import { useTranslation } from 'react-i18next'
import type { TFunction } from 'i18next'
import { Check, FileUp, X } from 'lucide-react'
import { useAuth } from '../context/AuthProvider'
import { LARGE_LIMIT, useDecideUpload, useUploadRequests, type UploadRequest } from '../lib/largeFiles'
import { toast } from '../lib/toast'
import { classNames, formatDate } from '../lib/utils'
import { EmptyState, Spinner } from './ui'

const mb = (n: number) => `${(n / 1024 / 1024).toFixed(n >= 10 * 1024 * 1024 ? 0 : 1)}MB`
const statusOf = (t: TFunction): Record<UploadRequest['status'], { label: string; chip: string }> => ({
  pending: { label: t('settings:uploadPending'), chip: 'border-amber-200 bg-amber-50 text-amber-700' },
  approved: { label: t('settings:uploadApproved'), chip: 'border-emerald-200 bg-emerald-50 text-emerald-700' },
  rejected: { label: t('settings:uploadRejected'), chip: 'border-red-200 bg-red-50 text-red-700' },
  used: { label: t('settings:uploadUsed'), chip: 'border-slate-200 bg-slate-50 text-slate-500' },
})

/** requests to upload a file over the limit: managers approve or reject; everybody sees their own */
export function UploadRequests() {
  const { t } = useTranslation('settings')
  const STATUS = statusOf(t)
  const { isAdmin } = useAuth()
  const q = useUploadRequests()
  const decide = useDecideUpload()
  if (q.isLoading) return <Spinner />
  const rows = q.data ?? []
  const pending = rows.filter((r) => r.status === 'pending')
  const rest = rows.filter((r) => r.status !== 'pending')

  function reject(r: UploadRequest) {
    const note = window.prompt(t('rejectUploadPrompt', { name: r.file_name }), '')
    if (note === null) return
    decide.mutate({ id: r.id, approve: false, note })
  }

  const row = (r: UploadRequest, actions: boolean) => (
    <li key={r.id} className="flex flex-wrap items-center gap-2 py-2.5 text-sm">
      <FileUp size={16} className="shrink-0 text-brand-500" />
      <div className="min-w-0 flex-1 basis-40">
        <p dir="auto" className="font-medium text-slate-800 [overflow-wrap:anywhere]">
          {r.file_name}
        </p>
        <p className="text-xs text-slate-500">
          {mb(r.file_size)} · {r.purpose || t('clinicalInfo')}
          {isAdmin && r.requester?.full_name ? ` · ${r.requester.full_name}` : ''} · {formatDate(r.created_at.slice(0, 10))}
          {r.decision_note ? ` · ${r.decision_note}` : ''}
        </p>
      </div>
      {actions ? (
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:gap-1.5">
          <button type="button" className="btn-primary" disabled={decide.isPending} onClick={() => decide.mutate({ id: r.id, approve: true }, { onSuccess: () => toast(t('uploadApprovedToast')) })}>
            <Check size={15} /> {t('approve')}
          </button>
          <button type="button" className="btn-secondary" disabled={decide.isPending} onClick={() => reject(r)}>
            <X size={15} /> {t('reject')}
          </button>
        </div>
      ) : (
        <span className={classNames('chip', STATUS[r.status].chip)}>{STATUS[r.status].label}</span>
      )}
    </li>
  )

  return (
    <div className="space-y-4">
      <p className="text-sm text-slate-600">{t('uploadRequestsDescription', { limit: mb(LARGE_LIMIT) })}</p>
      {isAdmin && (
        <section className="card p-4">
          <h2 className="mb-1 text-base font-semibold text-slate-800">{t('awaitingApproval', { count: pending.length })}</h2>
          {pending.length === 0 ? <p className="py-2 text-sm text-slate-500">{t('noPendingRequests')}</p> : <ul className="divide-y divide-slate-100">{pending.map((r) => row(r, true))}</ul>}
        </section>
      )}
      <section className="card p-4">
        <h2 className="mb-1 text-base font-semibold text-slate-800">{isAdmin ? t('recentRequests') : t('myRequests')}</h2>
        {(isAdmin ? rest : rows).length === 0 ? <EmptyState title={t('noRequests')} /> : <ul className="divide-y divide-slate-100">{(isAdmin ? rest : rows).map((r) => row(r, false))}</ul>}
      </section>
    </div>
  )
}
