import { useTranslation } from 'react-i18next'
import { Monitor, Moon, Sun } from 'lucide-react'
import { useTextSize, useThemeMode, type TextSize, type ThemeMode } from '../lib/theme'
import { classNames } from '../lib/utils'

const OPTIONS: { mode: ThemeMode; labelKey: string; Icon: typeof Sun }[] = [
  { mode: 'system', labelKey: 'themeSystem', Icon: Monitor },
  { mode: 'light', labelKey: 'themeLight', Icon: Sun },
  { mode: 'dark', labelKey: 'themeDark', Icon: Moon },
]

const SIZES: { size: TextSize; labelKey: string; cls: string }[] = [
  { size: 'compact', labelKey: 'sizeCompact', cls: 'text-[11px]' },
  { size: 'regular', labelKey: 'sizeRegular', cls: 'text-sm' },
  { size: 'large', labelKey: 'sizeLarge', cls: 'text-lg' },
]

/** light / dark / follow the device, and the size of everything */
export function ThemeToggle() {
  const { t } = useTranslation('common')
  const [mode, setMode] = useThemeMode()
  const [size, setSize] = useTextSize()
  return (
    <>
    <div className="mb-1 flex items-center gap-1 rounded-full bg-slate-100 p-1" role="group" aria-label={t('screenAppearance')}>
      {OPTIONS.map(({ mode: m, labelKey, Icon }) => (
        <button
          key={m}
          type="button"
          title={t(labelKey)}
          aria-label={t(labelKey)}
          aria-pressed={mode === m}
          onClick={() => setMode(m)}
          className={classNames(
            'flex flex-1 items-center justify-center rounded-full py-1.5',
            mode === m ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500 hover:text-slate-700',
          )}
        >
          <Icon size={15} />
        </button>
      ))}
    </div>
    <div className="mb-1 flex items-center gap-1 rounded-full bg-slate-100 p-1" role="group" aria-label={t('displaySize')}>
      {SIZES.map(({ size: z, labelKey, cls }) => (
        <button
          key={z}
          type="button"
          title={t(labelKey)}
          aria-label={t(labelKey)}
          aria-pressed={size === z}
          onClick={() => setSize(z)}
          className={classNames('flex flex-1 items-center justify-center rounded-full py-1 font-semibold leading-6', cls, size === z ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500 hover:text-slate-700')}
        >
          A
        </button>
      ))}
    </div>
    </>
  )
}
