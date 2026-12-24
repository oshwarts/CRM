import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { KeyRound } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { copyText } from '../lib/scanExport'
import { Modal } from './ui'
import type { Profile } from '../lib/types'

/** managers: creates a one-time link with which the user chooses a new password (nobody sees the password) */
export function ResetLinkButton({ user }: { user: Profile }) {
  const { t } = useTranslation('settings')
  const [busy, setBusy] = useState(false)
  const [link, setLink] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [copied, setCopied] = useState(false)

  async function create() {
    if (!window.confirm(t('resetLinkConfirm', { name: user.full_name || user.email }))) return
    setBusy(true)
    setError('')
    const { data, error: err } = await supabase.functions.invoke('admin-reset-link', { body: { user_id: user.id, origin: window.location.origin } })
    setBusy(false)
    if (err || !data?.link) {
      setError(data?.error ?? err?.message ?? t('resetLinkFailed'))
      return
    }
    setLink(data.link as string)
  }

  return (
    <>
      <button className="btn-secondary" disabled={busy} onClick={create} title={t('resetLinkTitle')}>
        <KeyRound size={16} />
        {t('resetPassword')}
      </button>
      {error && <span className="basis-full text-xs text-red-600">{error}</span>}
      {link && (
        <Modal open onClose={() => setLink(null)} title={t('resetLinkModalTitle', { name: user.full_name || user.email })} size="md">
          <div className="space-y-3 text-sm">
            <p className="text-slate-600">{t('resetLinkInstructions')}</p>
            <textarea className="input min-h-24 font-mono text-xs" dir="ltr" readOnly value={link} onFocus={(e) => e.currentTarget.select()} />
            <div className="flex justify-end gap-2">
              <button
                className="btn-primary"
                onClick={async () => {
                  setCopied(await copyText(link))
                }}
              >
                {copied ? t('copied') : t('copyLink')}
              </button>
              <button className="btn-secondary" onClick={() => setLink(null)}>
                {t('close')}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  )
}
