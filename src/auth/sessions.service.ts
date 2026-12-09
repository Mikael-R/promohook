import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';
import { SessionsRepository, type AuthSession } from './sessions.repository.js';

const UNITS: Record<string, number> = { ms: 1, s: 1_000, m: 60_000, h: 3_600_000, d: 86_400_000, w: 604_800_000 };

/** Same shapes `JWT_TTL` accepts (`8h`, `15m`). Anything else keeps the access token's default of 8 hours. */
function ttlMs(value: string): number {
  const match = /^(\d+(?:\.\d+)?)(ms|s|m|h|d|w)$/.exec(value.trim());
  if (!match) return 8 * 3_600_000;
  return Math.round(Number(match[1]) * UNITS[match[2]]);
}

export interface ClientMeta {
  userAgent: string | null;
  ip: string | null;
}

export interface LoginRecord {
  createdAt: Date;
  lastSeenAt: Date;
  userAgent: string | null;
  ip: string | null;
  current: boolean;
  active: boolean;
}

@Injectable()
export class SessionsService {
  private readonly lifetimeMs: number;

  constructor(
    private readonly sessions: SessionsRepository,
    config: ConfigService<Env, true>,
  ) {
    this.lifetimeMs = ttlMs(config.get('JWT_TTL', { infer: true }));
  }

  /** Records a sign-in and returns the id to put on the access token. */
  async open(userId: number, client: ClientMeta): Promise<string> {
    const id = randomUUID();
    await this.sessions.create({ id, userId, ...client, expiresAt: new Date(Date.now() + this.lifetimeMs) });
    return id;
  }

  async list(userId: number, currentId: string | null): Promise<{ sessions: LoginRecord[]; logins: LoginRecord[] }> {
    const now = Date.now();
    const logins = (await this.sessions.list(userId)).map((row) => this.toRecord(row, currentId, now));
    return { sessions: logins.filter((login) => login.active), logins };
  }

  /** True when this token's sign-in is still active. Refreshes last seen at most once a minute. */
  async touchIfActive(id: string, userId: number): Promise<boolean> {
    const row = await this.sessions.findOwned(id, userId);
    const now = Date.now();
    if (!row || row.revokedAt || !(now < row.expiresAt.getTime())) return false;
    if (now - row.lastSeenAt.getTime() >= 60_000) await this.sessions.markSeen(id, userId, new Date(now));
    return true;
  }

  revoke(id: string, userId: number) {
    return this.sessions.revoke(id, userId);
  }

  revokeAll(userId: number, exceptId?: string | null) {
    return this.sessions.revokeAll(userId, exceptId);
  }

  private toRecord(row: AuthSession, currentId: string | null, now: number): LoginRecord {
    return {
      createdAt: row.createdAt,
      lastSeenAt: row.lastSeenAt,
      userAgent: row.userAgent,
      ip: row.ip,
      current: row.id === currentId,
      active: row.revokedAt === null && now < row.expiresAt.getTime(),
    };
  }
}
