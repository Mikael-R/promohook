import type { User } from '@/composables/useAuth'
import { api } from '@/lib/api'

export interface LoginRecord {
  createdAt: string
  lastSeenAt: string
  userAgent: string | null
  ip: string | null
  current: boolean
  active: boolean
}

export interface AccountAccess {
  sessions: LoginRecord[]
  logins: LoginRecord[]
}

export interface PasswordChange {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export const accountApi = {
  access: () => api<AccountAccess>('/auth/sessions'),
  revokeAll: () => api<void>('/auth/sessions/revoke-all', { method: 'POST' }),
  changePassword: (body: PasswordChange) =>
    api<void>('/auth/password', { method: 'POST', body: JSON.stringify(body) }),
}

/** A short browser and system name from a user agent, or null when nothing is recognizable. */
export function deviceLabel(userAgent: string | null): string | null {
  if (!userAgent) return null
  const browser = /Edg\//.test(userAgent)
    ? 'Edge'
    : /Chrome\//.test(userAgent)
      ? 'Chrome'
      : /Firefox\//.test(userAgent)
        ? 'Firefox'
        : /Safari\//.test(userAgent)
          ? 'Safari'
          : null
  const os = /iPhone|iPad/.test(userAgent)
    ? 'iOS'
    : /Android/.test(userAgent)
      ? 'Android'
      : /Windows/.test(userAgent)
        ? 'Windows'
        : /Mac OS/.test(userAgent)
          ? 'macOS'
          : /Linux/.test(userAgent)
            ? 'Linux'
            : null
  const label = [browser, os].filter(Boolean).join(' · ')
  return label || null
}

/** Login name, or @username, for an account that signed up with Telegram. */
export function accountLabel(user: Pick<User, 'name' | 'username' | 'telegramUsername'>) {
  if (user.username) return user.username
  if (user.telegramUsername) return `@${user.telegramUsername}`
  return user.name
}
