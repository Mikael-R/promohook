import { createI18n } from 'vue-i18n'
import { api, tokenStorage } from '@/lib/api'
import { en } from './en'
import { pt } from './pt'

export type Locale = 'en' | 'pt'
export const LOCALE_KEY = 'promohook.locale'

export function detectLocale(): Locale {
  const stored = localStorage.getItem(LOCALE_KEY)
  if (stored === 'en' || stored === 'pt') return stored
  return navigator.language.toLowerCase().startsWith('en') ? 'en' : 'pt'
}

export function htmlLang(locale: Locale) {
  return locale === 'pt' ? 'pt-BR' : 'en'
}

export const i18n = createI18n({
  legacy: false,
  locale: detectLocale(),
  fallbackLocale: 'pt',
  messages: { en, pt },
})

export function applyLocale(locale: Locale) {
  i18n.global.locale.value = locale
  localStorage.setItem(LOCALE_KEY, locale)
  document.documentElement.lang = htmlLang(locale)
}

/** Saves the current language on the account so Telegram alerts follow it. */
export function persistLocale() {
  if (!tokenStorage.get()) return Promise.resolve()
  return api('/auth/locale', {
    method: 'PATCH',
    body: JSON.stringify({ locale: i18n.global.locale.value }),
  }).catch(() => undefined)
}

export function setLocale(locale: Locale) {
  applyLocale(locale)
  void persistLocale()
}

applyLocale(detectLocale())
