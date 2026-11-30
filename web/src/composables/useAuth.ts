import { computed, ref } from 'vue'
import { persistLocale } from '@/i18n'
import { api, ApiError, tokenStorage } from '@/lib/api'

export interface User {
  id: number
  name: string
  email: string
  role: 'admin' | 'user'
}

interface LoginResponse {
  accessToken: string
  expiresIn: number
  user: User
}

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

  function logout() {
    tokenStorage.clear()
    user.value = null
  }

  return { user, isAuthenticated, register, login, restore, logout }
}
