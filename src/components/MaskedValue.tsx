import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Eye, EyeOff } from 'lucide-react'

/** a sensitive number (an ID) shows only its last digits until the person asks to see it: a screen shared or glanced at does not give it away */
export function MaskedValue({ value, visible = 3, label }: { value: string; visible?: number; label?: string }) {
  const { t } = useTranslation('common')
  const [shown, setShown] = useState(false)
  if (!value) return <span className="text-slate-400">—</span>
  const effectiveLabel = label ?? t('idNumber')
  const masked = value.length <= visible ? '•'.repeat(value.length) : `${'•'.repeat(value.length - visible)}${value.slice(-visible)}`
  return (
    <span className="inline-flex items-center gap-1.5">
      <span dir="ltr">{shown ? value : masked}</span>
      <button
        type="button"
        className="grid min-h-[28px] min-w-[28px] place-items-center rounded p-0.5 text-slate-400 hover:text-slate-700"
        aria-label={`${shown ? t('hide') : t('show')} ${effectiveLabel}`}
        aria-pressed={shown}
        title={shown ? t('hide') : t('show')}
        onClick={() => setShown((v) => !v)}
      >
        {shown ? <EyeOff size={13} /> : <Eye size={13} />}
      </button>
    </span>
  )
}
