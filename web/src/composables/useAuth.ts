import { computed, ref } from 'vue'
import { persistLocale } from '@/i18n'
import { api, ApiError, tokenStorage } from '@/lib/api'

export interface User {
  id: number
  name: string
  email: string | null
  /** International phone, or null when the account has none yet. */
  phone: string | null
  role: 'admin' | 'user'
  telegramUsername: string | null
  hasPassword: boolean
}

export interface TelegramAuthPayload {
  id: number
  first_name: string
  last_name?: string
  username?: string
  photo_url?: string
  auth_date: number
  hash: string
}

interface LoginResponse {
  accessToken: string
  expiresIn: number
  user: User
}

export type TelegramSignInResult =
  | { status: 'needs_profile'; missing: Array<'email' | 'phone'> }
  | ({ status: 'ok'; telegramConnected: boolean } & LoginResponse)

const user = ref<User | null>(null)

export function useAuth() {
  const isAuthenticated = computed(() => user.value !== null)

  function applySession(result: LoginResponse) {
    tokenStorage.set(result.accessToken)
    user.value = result.user
    void persistLocale()
  }

  async function register(name: string, email: string, password: string) {
    const result = await api<LoginResponse>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ name, email, password }),
    })
    applySession(result)
  }

  async function login(email: string, password: string) {
    const result = await api<LoginResponse>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    })
    applySession(result)
  }

  /**
   * Signs in with Telegram, creating the account when it does not exist.
   * `needs_profile` means the email or the phone is still required; nothing was created.
   */
  async function signInWithTelegram(
    payload: TelegramAuthPayload & { email?: string; phone?: string },
  ): Promise<TelegramSignInResult> {
    const result = await api<TelegramSignInResult>('/auth/telegram', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    if (result.status === 'ok') applySession(result)
    return result
  }

  /** Reloads the signed-in user from the server. */
  async function refresh() {
    const current = await api<User>('/auth/me')
    user.value = current
    return current
  }

  /** Loads the user from the stored token; false when there's none or it expired. */
  async function restore() {
    if (user.value) return true
    if (!tokenStorage.get()) return false
    try {
      user.value = await api<User>('/auth/me')
      return true
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        tokenStorage.clear()
        return false
      }
      throw error
    }
  }

  function clearSession() {
    tokenStorage.clear()
    user.value = null
  }

  /** Ends this sign-in on the server, then drops the token. A failed request still signs out locally. */
  async function logout() {
    if (tokenStorage.get()) {
      try {
        await api<void>('/auth/logout', { method: 'POST' })
      } catch {
        // The browser still forgets the token, so the next request is anonymous.
      }
    }
    clearSession()
  }

  return {
    user,
    isAuthenticated,
    register,
    login,
    signInWithTelegram,
    refresh,
    restore,
    logout,
    clearSession,
  }
}
