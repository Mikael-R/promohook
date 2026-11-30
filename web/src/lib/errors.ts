import { i18n } from '@/i18n'
import { ApiError } from '@/lib/api'

/** A message safe to show: the API's translated text, or a local fallback. */
export function errorMessage(error: unknown) {
  if (error instanceof ApiError) return error.message || i18n.global.t('common.unexpected')
  return i18n.global.t('common.offline')
}
