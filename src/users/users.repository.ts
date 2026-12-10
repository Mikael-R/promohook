import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { asc, eq } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { telegramAccounts, users } from '../db/schema.js';

export interface User {
  id: number;
  name: string;
  /** Login name, or null when a Telegram account has no @username. */
  username: string | null;
  /** International phone (+ and digits), or null when the account has none yet. */
  phone: string | null;
  role: 'admin' | 'user';
  telegramUsername: string | null;
  /** False for an account that signed up with Telegram and never set a password. */
  hasPassword: boolean;
}

export interface UserDetails extends User {
  createdAt: Date;
}

const publicColumns = {
  id: users.id,
  name: users.name,
  username: users.username,
  phone: users.phone,
  role: users.role,
  telegramUsername: users.telegramUsername,
  passwordHash: users.passwordHash,
};
const detailColumns = { ...publicColumns, createdAt: users.createdAt };

function present<T extends { passwordHash: string | null }>(row: T): Omit<T, 'passwordHash'> & { hasPassword: boolean } {
  const { passwordHash, ...user } = row;
  return { ...user, hasPassword: passwordHash !== null };
}

@Injectable()
export class UsersRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findById(id: number): Promise<User | null> {
    const [user] = await this.db.select(publicColumns).from(users).where(eq(users.id, id));
    return user ? present(user) : null;
  }

  async list(): Promise<UserDetails[]> {
    const rows = await this.db
      .select({ ...detailColumns, linkedPhone: telegramAccounts.phone })
      .from(users)
      .leftJoin(telegramAccounts, eq(telegramAccounts.userId, users.id))
      .orderBy(asc(users.name), asc(users.id));
    return rows.map(({ linkedPhone, ...row }) => {
      const user = present(row);
      return { ...user, phone: user.phone ?? linkedPhone };
    });
  }

  async findByTelegramId(telegramUserId: string): Promise<User | null> {
    const [user] = await this.db.select(publicColumns).from(users).where(eq(users.telegramUserId, telegramUserId));
    return user ? present(user) : null;
  }

  async updateProfile(id: number, data: { username?: string | null; phone?: string; telegramUsername?: string | null }) {
    if (data.username === undefined && data.phone === undefined && data.telegramUsername === undefined) return;
    await this.db
      .update(users)
      .set({
        ...(data.username !== undefined ? { username: data.username } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
        ...(data.telegramUsername !== undefined ? { telegramUsername: data.telegramUsername } : {}),
      })
      .where(eq(users.id, id));
  }

  async create(
    data: Omit<UserDetails, 'id' | 'createdAt' | 'telegramUsername' | 'hasPassword' | 'phone'> & {
      passwordHash: string | null;
      locale?: 'en' | 'pt';
      telegramUserId?: string | null;
      telegramUsername?: string | null;
      phone?: string | null;
    },
  ): Promise<UserDetails> {
    const [user] = await this.db.insert(users).values(data).returning(detailColumns);
    return present(user);
  }

  async update(
    id: number,
    data: Partial<Omit<UserDetails, 'id' | 'createdAt' | 'hasPassword'> & { passwordHash: string }>,
  ): Promise<UserDetails | null> {
    const [user] = await this.db.update(users).set(data).where(eq(users.id, id)).returning(detailColumns);
    return user ? present(user) : null;
  }

  async delete(id: number): Promise<boolean> {
    const deleted = await this.db.delete(users).where(eq(users.id, id)).returning({ id: users.id });
    return deleted.length > 0;
  }

  async findCredentials(username: string): Promise<{ user: User; passwordHash: string | null } | null> {
    const [row] = await this.db
      .select({ ...publicColumns, passwordHash: users.passwordHash })
      .from(users)
      .where(eq(users.username, username.toLowerCase()));
    if (!row) return null;
    return { user: present(row), passwordHash: row.passwordHash };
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

  /** Creates the user, or updates name, password and role when the username already exists. */
  async upsert(data: { name: string; username: string; passwordHash: string; role: User['role'] }): Promise<User> {
    const [user] = await this.db
      .insert(users)
      .values({ ...data, username: data.username.toLowerCase() })
      .onConflictDoUpdate({
        target: users.username,
        set: { name: data.name, passwordHash: data.passwordHash, role: data.role },
      })
      .returning(publicColumns);
    return present(user);
  }
}
