import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { users } from '../db/schema.js';

export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'user';
}

export interface UserDetails extends User {
  createdAt: Date;
}

const publicColumns = { id: users.id, name: users.name, email: users.email, role: users.role };
const detailColumns = { ...publicColumns, createdAt: users.createdAt };

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findById(id: number): Promise<User | null> {
    const [user] = await this.db.select(publicColumns).from(users).where(eq(users.id, id));
    return user ?? null;
  }

  list(): Promise<UserDetails[]> {
    return this.db.select(detailColumns).from(users).orderBy(asc(users.name), asc(users.id));
  }

  async create(
    data: Omit<UserDetails, 'id' | 'createdAt'> & { passwordHash: string; locale?: 'en' | 'pt' },
  ): Promise<UserDetails> {
    const [user] = await this.db.insert(users).values(data).returning(detailColumns);
    return user;
  }

  async update(
    id: number,
    data: Partial<Omit<UserDetails, 'id' | 'createdAt'> & { passwordHash: string }>,
  ): Promise<UserDetails | null> {
    const [user] = await this.db.update(users).set(data).where(eq(users.id, id)).returning(detailColumns);
    return user ?? null;
  }

  async delete(id: number): Promise<boolean> {
    const deleted = await this.db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    return deleted.length > 0;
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

  async findPasswordHash(id: number): Promise<string | null> {
    const [row] = await this.db.select({ passwordHash: users.passwordHash }).from(users).where(eq(users.id, id));
    return row?.passwordHash ?? null;
  }

  async updatePasswordHash(id: number, passwordHash: string) {
    await this.db.update(users).set({ passwordHash }).where(eq(users.id, id));
  }

  async updateLocale(id: number, locale: 'en' | 'pt') {
    await this.db.update(users).set({ locale }).where(eq(users.id, id));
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
