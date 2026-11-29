import { api } from '@/lib/api'
import type { User } from '@/composables/useAuth'

export interface ManagedUser extends User {
  createdAt: string
}

export interface UserInput {
  name: string
  email: string
  role: User['role']
  password?: string
}

export const usersApi = {
  list: () => api<ManagedUser[]>('/users'),
  create: (data: UserInput) => api<ManagedUser>('/users', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: number, data: Partial<UserInput>) =>
    api<ManagedUser>(`/users/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  remove: (id: number) => api<null>(`/users/${id}`, { method: 'DELETE' }),
}
