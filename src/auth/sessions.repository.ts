import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, desc, eq, isNull, ne } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { authSessions } from '../db/schema.js';

export interface AuthSession {
  id: string;
  userAgent: string | null;
  ip: string | null;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
  revokedAt: Date | null;
}

const columns = {
  id: authSessions.id,
  userAgent: authSessions.userAgent,
  ip: authSessions.ip,
  createdAt: authSessions.createdAt,
  lastSeenAt: authSessions.lastSeenAt,
  expiresAt: authSessions.expiresAt,
  revokedAt: authSessions.revokedAt,
};

@Injectable()
export class SessionsRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async create(data: {
    id: string;
    userId: number;
    userAgent: string | null;
    ip: string | null;
    expiresAt: Date;
  }): Promise<void> {
    const now = new Date();
    await this.db.insert(authSessions).values({ ...data, createdAt: now, lastSeenAt: now });
  }

  list(userId: number): Promise<AuthSession[]> {
    return this.db
      .select(columns)
      .from(authSessions)
      .where(eq(authSessions.userId, userId))
      .orderBy(desc(authSessions.createdAt))
      .limit(50);
  }

  async findOwned(id: string, userId: number): Promise<Pick<AuthSession, 'lastSeenAt' | 'expiresAt' | 'revokedAt'> | null> {
    const [row] = await this.db
      .select({ lastSeenAt: authSessions.lastSeenAt, expiresAt: authSessions.expiresAt, revokedAt: authSessions.revokedAt })
      .from(authSessions)
      .where(and(eq(authSessions.id, id), eq(authSessions.userId, userId)));
    return row ?? null;
  }

  /** Moves `lastSeenAt` forward only while the sign-in is still active. */
  async markSeen(id: string, userId: number, at: Date): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ lastSeenAt: at })
      .where(and(eq(authSessions.id, id), eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
  }

  async revoke(id: string, userId: number): Promise<void> {
    await this.db
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(and(eq(authSessions.id, id), eq(authSessions.userId, userId), isNull(authSessions.revokedAt)));
  }

  /** Ends every active sign-in of the user. `exceptId` stays, so a password change keeps this device. */
  async revokeAll(userId: number, exceptId?: string | null): Promise<void> {
    const owned = [eq(authSessions.userId, userId), isNull(authSessions.revokedAt)];
    await this.db
      .update(authSessions)
      .set({ revokedAt: new Date() })
      .where(and(...owned, exceptId ? ne(authSessions.id, exceptId) : undefined));
  }
}
