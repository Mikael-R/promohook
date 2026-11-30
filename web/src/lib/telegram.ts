import { ApiError, api, tokenStorage } from '@/lib/api'

export interface TelegramAccount {
  telegramUserId: string
  name: string
  username: string | null
  phone: string | null
  connectedAt: string
  /** False while the server is (re)connecting to Telegram. */
  online: boolean
}

export type LoginStep = { step: 'code'; phone: string } | { step: 'password'; phone: string; hint: string | null }

export interface TelegramStatus {
  configured: boolean
  /** Username of the bot that sends the alerts; null when the server isn't configured. */
  bot: string | null
  account: TelegramAccount | null
  login: LoginStep | null
}

export interface TelegramChat {
  chatId: string
  title: string
  kind: 'group' | 'channel'
  archived: boolean
  monitored: boolean
  /** False when the user left the chat after picking it. */
  available: boolean
  /** t.me address, or null when the chat has none (a basic group). */
  link: string | null
  /** True when the chat has a profile photo. */
  hasPhoto: boolean
}

export interface Keyword {
  id: number
  keyword: string
  createdAt: string
}

const json = (data: unknown) => JSON.stringify(data)

async function photo(path: string) {
  const headers = new Headers()
  const token = tokenStorage.get()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  // The photo URL does not include the account, so a cached response would
  // keep showing the previous account's picture after a sign-out.
  const response = await fetch(path, { headers, cache: 'no-store' })
  if (response.status === 404) return null
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as { message?: string | string[] } | null
    const message = Array.isArray(body?.message) ? body.message.join(', ') : body?.message
    throw new ApiError(response.status, typeof message === 'string' ? message : '')
  }
  return response.blob()
}

export const telegramApi = {
  status: () => api<TelegramStatus>('/telegram'),
  sendCode: (phone: string) => api<LoginStep>('/telegram/login/code', { method: 'POST', body: json({ phone }) }),
  verifyCode: (code: string) =>
    api<{ next: LoginStep | null }>('/telegram/login/verify', { method: 'POST', body: json({ code }) }),
  verifyPassword: (password: string) =>
    api<null>('/telegram/login/password', { method: 'POST', body: json({ password }) }),
  cancelLogin: () => api<null>('/telegram/login', { method: 'DELETE' }),
  disconnect: () => api<null>('/telegram/account', { method: 'DELETE' }),
  sendTest: () => api<null>('/telegram/test', { method: 'POST' }),

  chats: (refresh = false) => api<TelegramChat[]>(`/telegram/chats${refresh ? '?refresh=true' : ''}`),
  accountPhoto: () => photo('/api/telegram/account/photo'),
  chatPhoto: (chatId: string) => photo(`/api/telegram/chats/${encodeURIComponent(chatId)}/photo`),
  monitor: (chatId: string) => api<null>(`/telegram/chats/${chatId}/monitor`, { method: 'PUT' }),
  unmonitor: (chatId: string) => api<null>(`/telegram/chats/${chatId}/monitor`, { method: 'DELETE' }),

  keywords: () => api<Keyword[]>('/telegram/keywords'),
  addKeyword: (keyword: string) => api<Keyword>('/telegram/keywords', { method: 'POST', body: json({ keyword }) }),
  removeKeyword: (id: number) => api<null>(`/telegram/keywords/${id}`, { method: 'DELETE' }),
}
