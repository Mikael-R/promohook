import { api } from '@/lib/api'
import type { User } from '@/composables/useAuth'

export type ConnectionService = 'telegram'

/** An external account the user linked, one per service. */
export interface UserConnection {
  service: ConnectionService
  /** How the linked account shows up, like @username. */
  account: string
  connectedAt: string
  /** False while the server isn't connected to the service for this account. */
  online: boolean
}

export interface ManagedUser extends User {
  createdAt: string
  connections: UserConnection[]
}

export interface UserInput {
  name: string
  username: string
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
