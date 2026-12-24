// Hebrew (the only language until now) or English. The choice is kept on the device; <html lang>/dir follow it.
import { useEffect, useState } from 'react'
import i18n from '../i18n'

export type Lang = 'he' | 'en'
const KEY = 'ami.lang'

export function getLang(): Lang {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'he'
  } catch {
    return 'he'
  }
}

export function applyLang(lang: Lang) {
  document.documentElement.setAttribute('lang', lang)
  document.documentElement.setAttribute('dir', lang === 'en' ? 'ltr' : 'rtl')
  void i18n.changeLanguage(lang)
}

export function useLang(): [Lang, (l: Lang) => void] {
  const [lang, setLang] = useState<Lang>(getLang)
  useEffect(() => {
    applyLang(lang)
  }, [lang])
  return [
    lang,
    (l) => {
      try {
        localStorage.setItem(KEY, l)
      } catch {
        /* not kept */
      }
      setLang(l)
    },
  ]
}

/** mounted once in the shell: a language switch made in another tab reaches this one too */
export function useLangSync() {
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) applyLang(e.newValue === 'en' ? 'en' : 'he')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
}
