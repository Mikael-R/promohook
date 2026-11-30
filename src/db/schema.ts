import { integer, pgEnum, pgTable, primaryKey, text, timestamp, unique } from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', ['admin', 'user']);

export const users = pgTable('users', {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  name: text().notNull(),
  email: text().notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  role: userRole().notNull().default('user'),
  /** UI language, also used for Telegram alerts. `en` or `pt`. */
  locale: text().notNull().default('pt'),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

export const telegramAccounts = pgTable('telegram_accounts', {
  userId: integer('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  /** GramJS StringSession, encrypted with SessionCipher. */
  session: text().notNull(),
  telegramUserId: text('telegram_user_id').notNull(),
  name: text().notNull(),
  username: text(),
  phone: text(),
  connectedAt: timestamp('connected_at', { withTimezone: true }).notNull().defaultNow(),
});

export const telegramChatKind = pgEnum('telegram_chat_kind', ['group', 'channel']);

export const telegramMonitoredChats = pgTable(
  'telegram_monitored_chats',
  {
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** Marked peer id as GramJS gives it (-100… for supergroups and channels). */
    chatId: text('chat_id').notNull(),
    title: text().notNull(),
    kind: telegramChatKind().notNull(),
    /** Highest message id already considered. Null until the first read of this chat. */
    lastMessageId: integer('last_message_id'),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.chatId] })],
);

export const telegramKeywords = pgTable(
  'telegram_keywords',
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    keyword: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [unique().on(table.userId, table.keyword)],
);
