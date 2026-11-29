import { Policy } from '@nestjs/authorization';
import type { User } from './users.repository.js';

@Policy()
export class UserPolicy {
  manage(user: User | null) {
    return user?.role === 'admin';
  }
}
