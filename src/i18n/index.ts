// Every locale file under locales/{he,en}/<namespace>.json is picked up automatically, so a new
// module's translations just need a same-named file in each folder - nothing here has to change.
import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

type Dict = Record<string, unknown>

function loadLocale(globResult: Record<string, { default: Dict }>): Record<string, Dict> {
  const out: Record<string, Dict> = {}
  for (const path in globResult) {
    const ns = path.split('/').pop()!.replace(/\.json$/, '')
    out[ns] = globResult[path].default
  }
  return out
}

const heFiles = import.meta.glob('./locales/he/*.json', { eager: true }) as Record<string, { default: Dict }>
const enFiles = import.meta.glob('./locales/en/*.json', { eager: true }) as Record<string, { default: Dict }>

let initialLang = 'he'
try {
  if (localStorage.getItem('ami.lang') === 'en') initialLang = 'en'
} catch {
  /* default to he */
}

void i18n.use(initReactI18next).init({
  resources: {
    he: loadLocale(heFiles),
    en: loadLocale(enFiles),
  },
  lng: initialLang,
  fallbackLng: 'he',
  defaultNS: 'common',
  ns: Object.keys(loadLocale(heFiles)),
  interpolation: { escapeValue: false },
  returnNull: false,
})

export default i18n
