import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertTriangle, Clock, RefreshCw, Trash2 } from 'lucide-react'
import { discardOp, drain, resolveConflict, retryOp, useOutbox, type Op } from '../lib/outbox'
import { useOnline } from '../lib/offline'
import { queryClient } from '../lib/queryClient'
import { conflictFieldLabel, conflictValue } from '../lib/conflictFormat'
import { fieldLabels } from './AuditLog'
import { Modal } from './ui'
import { useLang } from '../lib/lang'

const fmtTime = (ms: number, lang: 'he' | 'en') =>
  new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'he-IL', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(ms))

/** the name of a doctor / hospital / person that a field points to, from what the app already loaded */
function nameOf(field: string, id: string): string | undefined {
  const find = <T extends { id: string }>(key: string) => queryClient.getQueryData<T[]>([key])?.find((x) => x.id === id)
  if (field === 'doctor_id' || field === 'surgeon_id') {
    const d = find<{ id: string; name: string; title?: string }>('doctors')
    return d && `${d.title ?? ''} ${d.name}`.trim()
  }
  if (field === 'hospital_id') return find<{ id: string; name: string }>('hospitals')?.name
  if (field === 'coordinator_contact_id') return find<{ id: string; name: string }>('contacts')?.name
  const a = find<{ id: string; full_name: string; email?: string }>('agents')
  return a && (a.full_name || a.email)
}

function ConflictCard({ op }: { op: Op }) {
  const { t } = useTranslation('settings')
  const FIELD_LABELS = fieldLabels(t)
  const [choice, setChoice] = useState<Record<string, 'server' | 'mine'>>({})
  const [busy, setBusy] = useState(false)
  const conflicts = op.conflicts ?? []
  const ready = conflicts.every((c) => choice[c.field])
  const all = (who: 'server' | 'mine') => setChoice(Object.fromEntries(conflicts.map((c) => [c.field, who])))
  return (
    <div className="space-y-2">
      <p className="text-xs text-red-600">{t('conflictExplanation')}</p>
      {conflicts.map((c) => (
        <div key={c.field} role="radiogroup" aria-label={conflictFieldLabel(c.field, FIELD_LABELS)} className="rounded-lg border border-slate-200 p-2 text-sm">
          <p aria-hidden className="mb-1 text-xs font-medium text-slate-500">{conflictFieldLabel(c.field, FIELD_LABELS)}</p>
          {(['server', 'mine'] as const).map((who) => (
            <label key={who} className="flex cursor-pointer items-start gap-2 py-0.5">
              <input type="radio" name={`${op.id}-${c.field}`} checked={choice[c.field] === who} onChange={() => setChoice((x) => ({ ...x, [c.field]: who }))} />
              <span dir="auto" className="min-w-0 break-words">
                <span className="text-xs text-slate-400">{who === 'server' ? t('serverVersion') : t('myChange')}</span>
                {conflictValue(c.field, who === 'server' ? c.server : c.mine, nameOf)}
              </span>
            </label>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button
          className="btn-primary"
          disabled={!ready || busy}
          onClick={() => {
            setBusy(true)
            void resolveConflict(op.id, choice).finally(() => setBusy(false))
          }}
        >
          {t('applyChoice')}
        </button>
        <button type="button" className="btn-ghost text-xs" onClick={() => all('server')}>
          {t('allLikeServer')}
        </button>
        <button type="button" className="btn-ghost text-xs" onClick={() => all('mine')}>
          {t('allLikeMine')}
        </button>
      </div>
    </div>
  )
}

/** every change waiting to be sent, with what to do about the ones that failed or collided with someone else's edit */
export function OutboxPanel({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('settings')
  const [lang] = useLang()
  const { ops, draining } = useOutbox()
  const online = useOnline()

  return (
    <Modal open onClose={onClose} title={t('pendingChanges')} size="md">
      <div className="space-y-3">
        {ops.length === 0 ? (
          <p className="text-sm text-slate-500">{t('noPendingChanges')}</p>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <p className="text-sm text-slate-500">{online ? t('changesSentAutomatically') : t('noConnectionNote')}</p>
              <button className="btn-secondary shrink-0 whitespace-nowrap" disabled={!online || draining} onClick={() => void drain()}>
                <RefreshCw size={14} className={draining ? 'animate-spin' : ''} />
                {t('sendNow')}
              </button>
            </div>
            <ul className="space-y-2">
              {ops.map((op) => (
                <li key={op.id} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p dir="auto" className="break-words text-sm font-medium text-slate-800">
                        {op.label}
                      </p>
                      <p className="text-xs text-slate-400">{t('savedAt', { time: fmtTime(op.createdAt, lang) })}</p>
                    </div>
                    {op.state === 'pending' && (
                      <span className="chip shrink-0 border-amber-200 bg-amber-50 !px-2 !py-0 text-xs text-amber-700">
                        <Clock size={12} /> {t('pending')}
                      </span>
                    )}
                    {op.state === 'conflict' && (
                      <span className="chip shrink-0 border-red-200 bg-red-50 !px-2 !py-0 text-xs text-red-600">
                        <AlertTriangle size={12} /> {t('conflict')}
                      </span>
                    )}
                    {op.state === 'failed' && (
                      <span className="chip shrink-0 border-red-200 bg-red-50 !px-2 !py-0 text-xs text-red-600">
                        <AlertTriangle size={12} /> {t('failed')}
                      </span>
                    )}
                  </div>
                  {op.state === 'conflict' && <div className="mt-2"><ConflictCard op={op} /></div>}
                  {op.state === 'failed' && (
                    <div className="mt-2 space-y-2">
                      <p className="text-xs text-red-600">{op.error}</p>
                      <div className="flex gap-2">
                        <button className="btn-secondary" onClick={() => void retryOp(op.id)} disabled={!online}>
                          {t('tryAgain')}
                        </button>
                        <button
                          className="btn-ghost text-red-600"
                          onClick={() => {
                            if (window.confirm(t('discardChangeConfirm', { label: op.label }))) void discardOp(op.id)
                          }}
                        >
                          <Trash2 size={14} /> {t('discardChange')}
                        </button>
                      </div>
                    </div>
                  )}
                  {op.state === 'pending' && (
                    <button
                      className="mt-1 min-h-[36px] text-xs text-slate-500 hover:text-red-600 hover:underline"
                      onClick={() => {
                        if (window.confirm(t('cancelChangeConfirm', { label: op.label }))) void discardOp(op.id)
                      }}
                    >
                      {t('cancelChange')}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </Modal>
  )
}
