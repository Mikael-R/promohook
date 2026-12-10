import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, asc, eq, inArray } from 'drizzle-orm';
import type { Database } from '../db/database.module.js';
import { telegramAccounts, telegramKeywords, telegramMonitoredChats, users } from '../db/schema.js';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(error) === UNIQUE_VIOLATION || code((error as { cause?: unknown })?.cause) === UNIQUE_VIOLATION;
}

/** `+` and digits, the shape stored on the user. Telegram sometimes omits the `+`. */
export function internationalPhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return digits ? `+${digits}` : null;
}

export interface TelegramAccount {
  telegramUserId: string;
  name: string;
  username: string | null;
  phone: string | null;
  connectedAt: Date;
}

export type ChatKind = (typeof telegramMonitoredChats.$inferSelect)['kind'];

export interface MonitoredChat {
  chatId: string;
  title: string;
  kind: ChatKind;
}

export interface Keyword {
  id: number;
  keyword: string;
  createdAt: Date;
}

const accountColumns = {
  telegramUserId: telegramAccounts.telegramUserId,
  name: telegramAccounts.name,
  username: telegramAccounts.username,
  phone: telegramAccounts.phone,
  connectedAt: telegramAccounts.connectedAt,
};
const chatColumns = {
  chatId: telegramMonitoredChats.chatId,
  title: telegramMonitoredChats.title,
  kind: telegramMonitoredChats.kind,
};
const keywordColumns = {
  id: telegramKeywords.id,
  keyword: telegramKeywords.keyword,
  createdAt: telegramKeywords.createdAt,
};

@Injectable()
export class TelegramRepository {
  constructor(@InjectDrizzle() private readonly db: Database) {}

  async findAccount(userId: number): Promise<TelegramAccount | null> {
    const [account] = await this.db.select(accountColumns).from(telegramAccounts).where(eq(telegramAccounts.userId, userId));
    return account ?? null;
  }

  listAccounts(userIds: number[]): Promise<(TelegramAccount & { userId: number })[]> {
    if (userIds.length === 0) return Promise.resolve([]);
    return this.db
      .select({ userId: telegramAccounts.userId, ...accountColumns })
      .from(telegramAccounts)
      .where(inArray(telegramAccounts.userId, userIds));
  }

  async listUserIds(): Promise<number[]> {
    const rows = await this.db.select({ userId: telegramAccounts.userId }).from(telegramAccounts);
    return rows.map(({ userId }) => userId);
  }

  /** The language stored for this user, used when an alert is sent outside a request. */
  /** The Telegram user id stored at sign-in, or null for a password account. */
  async findUserTelegramId(userId: number): Promise<string | null> {
    const [row] = await this.db.select({ telegramUserId: users.telegramUserId }).from(users).where(eq(users.id, userId));
    return row?.telegramUserId ?? null;
  }

  async findLocale(userId: number): Promise<'en' | 'pt'> {
    const [row] = await this.db.select({ locale: users.locale }).from(users).where(eq(users.id, userId));
    return row?.locale === 'en' ? 'en' : 'pt';
  }

  async findSession(userId: number): Promise<string | null> {
    const [row] = await this.db
      .select({ session: telegramAccounts.session })
      .from(telegramAccounts)
      .where(eq(telegramAccounts.userId, userId));
    return row?.session ?? null;
  }

  async saveAccount(userId: number, data: Omit<TelegramAccount, 'connectedAt'> & { session: string }) {
    const phone = internationalPhone(data.phone);
    const account = { ...data, phone };
    await this.db
      .insert(telegramAccounts)
      .values({ userId, ...account })
      .onConflictDoUpdate({ target: telegramAccounts.userId, set: { ...account, connectedAt: new Date() } });
    if (!phone) return;
    try {
      await this.db.update(users).set({ phone }).where(eq(users.id, userId));
    } catch (error) {
      // Another account already uses this number. The session is still saved.
      if (!isUniqueViolation(error)) throw error;
    }
  }

  async deleteAccount(userId: number) {
    await this.db.delete(telegramAccounts).where(eq(telegramAccounts.userId, userId));
  }

  listChats(userId: number): Promise<MonitoredChat[]> {
    return this.db
      .select(chatColumns)
      .from(telegramMonitoredChats)
      .where(eq(telegramMonitoredChats.userId, userId))
      .orderBy(asc(telegramMonitoredChats.title));
  }

  async addChat(userId: number, chat: MonitoredChat) {
    await this.db
      .insert(telegramMonitoredChats)
      .values({ userId, ...chat })
      .onConflictDoUpdate({
        target: [telegramMonitoredChats.userId, telegramMonitoredChats.chatId],
        set: { title: chat.title, kind: chat.kind },
      });
  }

  async removeChat(userId: number, chatId: string) {
    await this.db
      .delete(telegramMonitoredChats)
      .where(and(eq(telegramMonitoredChats.userId, userId), eq(telegramMonitoredChats.chatId, chatId)));
  }

  /** Null until that chat has been read once. */
  async listCursors(userId: number): Promise<{ chatId: string; lastMessageId: number | null }[]> {
    return this.db
      .select({ chatId: telegramMonitoredChats.chatId, lastMessageId: telegramMonitoredChats.lastMessageId })
      .from(telegramMonitoredChats)
      .where(eq(telegramMonitoredChats.userId, userId));
  }

  async setCursor(userId: number, chatId: string, lastMessageId: number) {
    await this.db
      .update(telegramMonitoredChats)
      .set({ lastMessageId })
      .where(and(eq(telegramMonitoredChats.userId, userId), eq(telegramMonitoredChats.chatId, chatId)));
  }

  listKeywords(userId: number): Promise<Keyword[]> {
    return this.db
      .select(keywordColumns)
      .from(telegramKeywords)
      .where(eq(telegramKeywords.userId, userId))
      .orderBy(asc(telegramKeywords.keyword));
  }

  async addKeyword(userId: number, keyword: string): Promise<Keyword> {
    const [created] = await this.db.insert(telegramKeywords).values({ userId, keyword }).returning(keywordColumns);
    return created;
  }

  async removeKeyword(userId: number, id: number): Promise<boolean> {
    const deleted = await this.db
      .delete(telegramKeywords)
      .where(and(eq(telegramKeywords.id, id), eq(telegramKeywords.userId, userId)))
      .returning({ id: telegramKeywords.id });
    return deleted.length > 0;
  }
}
