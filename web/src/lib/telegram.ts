import { api } from '@/lib/api'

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
}

export interface Keyword {
  id: number
  keyword: string
  createdAt: string
}

const json = (data: unknown) => JSON.stringify(data)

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
  monitor: (chatId: string) => api<null>(`/telegram/chats/${chatId}/monitor`, { method: 'PUT' }),
  unmonitor: (chatId: string) => api<null>(`/telegram/chats/${chatId}/monitor`, { method: 'DELETE' }),

  keywords: () => api<Keyword[]>('/telegram/keywords'),
  addKeyword: (keyword: string) => api<Keyword>('/telegram/keywords', { method: 'POST', body: json({ keyword }) }),
  removeKeyword: (id: number) => api<null>(`/telegram/keywords/${id}`, { method: 'DELETE' }),
}
