import { I18nContext } from '@nestjs/i18n';

export type AppLocale = 'en' | 'pt';

/** The locale of the current request, narrowed to the languages this app ships. */
export function requestLocale(i18n: I18nContext): AppLocale {
  return i18n.locale === 'en' ? 'en' : 'pt';
}
