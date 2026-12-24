import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check, Copy, Mic, Plus, Trash2 } from 'lucide-react'
import { useMyTokens, useCreateToken, useRevokeToken } from '../lib/voiceTokens'
import { ConfirmButton, Field, Spinner } from '../components/ui'
import { formatDate } from '../lib/utils'

const FUNCTION_URL = 'https://ajgmbytiuidjeiaklxdc.supabase.co/functions/v1/voice-add-task'

function CopyBox({ value }: { value: string }) {
  const { t } = useTranslation('common')
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
      <code dir="ltr" className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap text-xs text-slate-700">
        {value}
      </code>
      <button
        type="button"
        className="btn-ghost shrink-0 !px-2"
        onClick={() => {
          navigator.clipboard.writeText(value).catch(() => undefined)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        }}
        aria-label={t('copy')}
      >
        {copied ? <Check size={15} className="text-emerald-600" /> : <Copy size={15} />}
      </button>
    </div>
  )
}

/** step-by-step instructions for building the Siri Shortcut, with the actual token baked in once one was just created */
function Instructions({ token }: { token?: string }) {
  const { t } = useTranslation('common')
  return (
    <div className="space-y-3 text-sm leading-relaxed text-slate-700">
      <p>
        {t('voiceTaskStep0Pre')} <strong>{t('voiceTaskShortcutsApp')}</strong> {t('voiceTaskStep0Post')}
      </p>
      <ol className="list-decimal space-y-2 pe-5">
        <li>
          {t('voiceTaskStep1Pre')} <strong>{t('voiceTaskDictateText')}</strong> {t('voiceTaskStep1Post')}
        </li>
        <li>
          {t('voiceTaskStep2Pre')} <strong>{t('voiceTaskGetContents')}</strong>:
          <ul className="mt-1 list-disc space-y-1 pe-5 text-xs text-slate-600">
            <li>
              URL: <code dir="ltr">{FUNCTION_URL}</code>
            </li>
            <li>{t('voiceTaskMethod')}</li>
            <li>
              {t('voiceTaskHeaders')} <code dir="ltr">Authorization</code> = <code dir="ltr">Bearer {token ?? t('voiceTaskYourToken')}</code>
            </li>
            <li>{t('voiceTaskRequestBody')}</li>
          </ul>
        </li>
        <li>
          {t('voiceTaskStep3Pre')} <strong>{t('voiceTaskShowResult')}</strong> {t('voiceTaskStep3Post')}
        </li>
        <li>
          {t('voiceTaskStep4Pre')} <strong>{t('voiceTaskAddTask')}</strong>{t('voiceTaskStep4Post')}
        </li>
      </ol>
      <p className="text-xs text-slate-500">
        {t('voiceTaskFooterPre')} "<strong>{t('voiceTaskHeySiri')}</strong>" {t('voiceTaskFooterPost')}
      </p>
    </div>
  )
}

export default function VoiceTask() {
  const { t } = useTranslation('common')
  const tokens = useMyTokens()
  const create = useCreateToken()
  const revoke = useRevokeToken()
  const [label, setLabel] = useState('')
  const [justCreated, setJustCreated] = useState<string | null>(null)
  const [error, setError] = useState('')

  function submit() {
    setError('')
    create.mutate(label.trim() || t('voiceTaskMyDevice'), {
      onSuccess: (token) => {
        setJustCreated(token)
        setLabel('')
      },
      onError: () => setError(t('voiceTaskCreateFailed')),
    })
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div>
        <h1 className="flex items-center gap-2 text-2xl font-semibold text-brand-800 sm:text-3xl">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#00326d] text-white">
            <Mic size={20} aria-hidden />
          </span>
          {t('voiceTaskTitle')}
        </h1>
        <p className="mt-1 text-sm text-slate-600">{t('voiceTaskIntro1')}</p>
        <p className="mt-1 text-sm text-slate-600">{t('voiceTaskIntro2')}</p>
      </div>

      {justCreated && (
        <div className="card space-y-3 border-2 border-emerald-300 bg-emerald-50 p-4">
          <p className="text-sm font-semibold text-emerald-800">{t('voiceTaskTokenCreated')}</p>
          <CopyBox value={justCreated} />
          <Instructions token={justCreated} />
          <button type="button" className="btn-secondary" onClick={() => setJustCreated(null)}>
            {t('voiceTaskDoneClose')}
          </button>
        </div>
      )}

      {!justCreated && (
        <div className="card space-y-3 p-4">
          <Field label={t('voiceTaskDeviceNameLabel')}>
            <input className="input" dir="auto" placeholder={t('voiceTaskDeviceNamePlaceholder')} value={label} onChange={(e) => setLabel(e.target.value)} />
          </Field>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          <button type="button" className="btn-primary" disabled={create.isPending} onClick={submit}>
            <Plus size={16} /> {create.isPending ? t('voiceTaskCreating') : t('voiceTaskCreateToken')}
          </button>
        </div>
      )}

      <div className="card p-4">
        <h2 className="mb-2 text-base font-semibold text-slate-800">{t('voiceTaskMyDevices')}</h2>
        {tokens.isLoading ? (
          <Spinner />
        ) : (tokens.data ?? []).length === 0 ? (
          <p className="text-sm text-slate-500">{t('voiceTaskNoTokenYet')}</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {(tokens.data ?? []).map((tk) => (
              <li key={tk.id} className="flex items-center justify-between gap-2 py-2 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-slate-800">{tk.label || t('voiceTaskUnnamed')}</p>
                  <p className="text-xs text-slate-500">
                    {t('voiceTaskCreatedOn', { date: formatDate(tk.created_at) })}
                    {tk.last_used_at ? ` · ${t('voiceTaskLastUsed', { date: formatDate(tk.last_used_at) })}` : ` · ${t('voiceTaskNeverUsed')}`}
                  </p>
                </div>
                <ConfirmButton className="btn-ghost !px-2 text-slate-400 hover:text-red-500" message={t('voiceTaskRevokeConfirm', { label: tk.label || t('voiceTaskUnnamed') })} onConfirm={() => revoke.mutate(tk.id)}>
                  <Trash2 size={15} />
                </ConfirmButton>
              </li>
            ))}
          </ul>
        )}
      </div>

      {!justCreated && (
        <div className="card p-4">
          <h2 className="mb-2 text-base font-semibold text-slate-800">{t('voiceTaskHowToSetUp')}</h2>
          <Instructions />
        </div>
      )}
    </div>
  )
}
