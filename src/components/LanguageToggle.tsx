import { useLang, type Lang } from '../lib/lang'
import { classNames } from '../lib/utils'

const OPTIONS: { lang: Lang; label: string }[] = [
  { lang: 'he', label: 'עברית' },
  { lang: 'en', label: 'English' },
]

/** Hebrew or English - switches <html lang>/dir along with the UI text */
export function LanguageToggle() {
  const [lang, setLang] = useLang()
  return (
    <div className="mb-1 flex items-center gap-1 rounded-full bg-slate-100 p-1" role="group" aria-label="שפת המערכת">
      {OPTIONS.map(({ lang: l, label }) => (
        <button
          key={l}
          type="button"
          title={label}
          aria-label={label}
          aria-pressed={lang === l}
          onClick={() => setLang(l)}
          className={classNames(
            'flex flex-1 items-center justify-center rounded-full py-1.5 text-xs font-semibold',
            lang === l ? 'bg-white text-brand-700 shadow-card' : 'text-slate-500 hover:text-slate-700',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
