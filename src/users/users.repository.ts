import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { eq } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { users } from '../db/schema.js';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'user';
}

const publicColumns = { id: users.id, name: users.name, email: users.email, role: users.role };

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findById(id: number): Promise<User | null> {
    const [user] = await this.db.select(publicColumns).from(users).where(eq(users.id, id));
    return user ?? null;
  }

  async findCredentials(email: string): Promise<{ user: User; passwordHash: string } | null> {
    const [row] = await this.db
      .select({ ...publicColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.email, email.toLowerCase()));
    if (!row) return null;
    const { passwordHash, ...user } = row;
    return { user, passwordHash };
  }

  async updatePasswordHash(id: number, passwordHash: string) {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));
  }

  /** Creates the user, or updates name, password and role when the email already exists. */
  async upsert(data: { name: string; email: string; passwordHash: string; role: User['role'] }): Promise<User> {
    const [user] = await this.db
      .insert(users)
      .values({ ...data, email: data.email.toLowerCase() })
      .onConflictDoUpdate({
        target: users.email,
        set: { name: data.name, passwordHash: data.passwordHash, role: data.role },
      })
      .returning(publicColumns);
    return user;
  }
}
