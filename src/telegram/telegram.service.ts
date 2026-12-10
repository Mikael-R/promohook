import {
  BadGatewayException,
  ConflictException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { t } from '@nestjs/i18n';
import type { TelegramClient } from 'telegram';
import { normalizeKeyword } from './keywords.js';
import { BotApiError, TelegramBot } from './telegram-bot.service.js';
import { TelegramClients, chatLink, type DialogChat } from './telegram-clients.service.js';
import { isSessionRevoked, toHttpError } from './telegram-errors.js';
import { TelegramLoginService } from './telegram-login.service.js';
import { internationalPhone, TelegramRepository } from './telegram.repository.js';

const UNIQUE_VIOLATION = '23505';
const DIALOGS_TTL_MS = 60 * 1000;

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(error) === UNIQUE_VIOLATION || code((error as { cause?: unknown })?.cause) === UNIQUE_VIOLATION;
}

export interface ChatOption extends DialogChat {
  monitored: boolean;
  /** False when the user left the chat after picking it. */
  available: boolean;
}

export interface TelegramConnection {
  /** How the linked account shows up: @username, or the name when it has none. */
  account: string;
  connectedAt: Date;
  /** False while the server isn't connected to Telegram for this account. */
  online: boolean;
}

@Injectable()
export class TelegramService {
  private readonly dialogs = new Map<number, { chats: DialogChat[]; loadedAt: number }>();

  constructor(
    private readonly clients: TelegramClients,
    private readonly login: TelegramLoginService,
    private readonly repository: TelegramRepository,
    private readonly bot: TelegramBot,
  ) {}

  async status(userId: number) {
    const account = this.clients.configured ? await this.repository.findAccount(userId) : null;
    const online = this.clients.isRunning(userId);
    if (account && !online) void this.clients.connect(userId).catch(() => undefined);
    return {
      configured: this.clients.configured,
      /** Username of the bot that sends the alerts. */
      bot: this.bot.configured ? await this.bot.getUsername().catch(() => null) : null,
      account: account && { ...account, online },
      login: this.login.current(userId),
    };
  }

  /**
   * Whether this user already has a Telegram session, and the number stored on it.
   * Used while signing in with the login widget, which does not create that session.
   */
  async signInState(userId: number): Promise<{ connected: boolean; phone: string | null }> {
    const account = await this.repository.findAccount(userId);
    return { connected: account !== null, phone: internationalPhone(account?.phone) };
  }

  /** The linked accounts of these users, keyed by user id. Doesn't reconnect the ones that are offline. */
  async connections(userIds: number[]): Promise<Map<number, TelegramConnection>> {
    const accounts = await this.repository.listAccounts(userIds);
    return new Map(
      accounts.map(({ userId, name, username, connectedAt }) => [
        userId,
        { account: username ? `@${username}` : name, connectedAt, online: this.clients.isRunning(userId) },
      ]),
    );
  }

  async sendCode(userId: number, phone: string) {
    this.requireConfigured();
    if (await this.repository.findAccount(userId)) {
      throw new ConflictException(t('errors.telegram.alreadyConnected'));
    }
    return this.login.sendCode(userId, phone);
  }

  async disconnect(userId: number) {
    await this.login.cancel(userId);
    await this.clients.logout(userId);
    this.dialogs.delete(userId);
  }

  async sendTest(userId: number) {
    await this.client(userId);
    try {
      await this.clients.notify(userId, t('telegram.test'));
    } catch (error) {
      if (error instanceof BotApiError) {
        throw new BadGatewayException(t('errors.telegram.botRejected', { args: { message: error.message } }));
      }
      await this.sessionEnded(userId, error);
      throw error;
    }
  }

  async listChats(userId: number, refresh: boolean): Promise<ChatOption[]> {
    const dialogs = await this.loadDialogs(userId, refresh);
    const monitored = await this.repository.listChats(userId);
    const monitoredIds = new Set(monitored.map(({ chatId }) => chatId));
    const dialogIds = new Set(dialogs.map(({ chatId }) => chatId));
    return [
      ...dialogs.map((chat) => ({ ...chat, monitored: monitoredIds.has(chat.chatId), available: true })),
      ...monitored
        .filter(({ chatId }) => !dialogIds.has(chatId))
        .map((chat) => ({
          ...chat,
          archived: false,
          monitored: true,
          available: false,
          link: chatLink(chat.chatId),
          hasPhoto: false,
        })),
    ];
  }

  async monitorChat(userId: number, chatId: string) {
    const find = (chats: DialogChat[]) => chats.find((chat) => chat.chatId === chatId);
    const chat = find(await this.loadDialogs(userId, false)) ?? find(await this.loadDialogs(userId, true));
    if (!chat) throw new NotFoundException(t('errors.telegram.chatNotFound'));
    await this.repository.addChat(userId, { chatId, title: chat.title, kind: chat.kind });
    // The messages already in the chat are not alerts. Only what arrives after this.
    try {
      await this.clients.markCaughtUp(userId, chatId);
    } catch (error) {
      await this.sessionEnded(userId, error);
      throw error;
    }
    await this.clients.reload(userId);
  }

  async accountPhoto(userId: number): Promise<Buffer | null> {
    const client = await this.client(userId);
    try {
      return await this.clients.downloadSelfPhoto(client);
    } catch (error) {
      await this.sessionEnded(userId, error);
      throw error;
    }
  }

  async chatPhoto(userId: number, chatId: string): Promise<Buffer | null> {
    const client = await this.client(userId);
    try {
      return await this.clients.downloadChatPhoto(client, chatId);
    } catch (error) {
      await this.sessionEnded(userId, error);
      throw error;
    }
  }

  async unmonitorChat(userId: number, chatId: string) {
    await this.repository.removeChat(userId, chatId);
    await this.clients.reload(userId);
  }

  listKeywords(userId: number) {
    return this.repository.listKeywords(userId);
  }

  async addKeyword(userId: number, keyword: string) {
    try {
      const created = await this.repository.addKeyword(userId, normalizeKeyword(keyword));
      await this.clients.reload(userId);
      return created;
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.telegram.keywordTaken'));
      throw error;
    }
  }

  async removeKeyword(userId: number, id: number) {
    if (!(await this.repository.removeKeyword(userId, id))) throw new NotFoundException(t('errors.telegram.keywordNotFound'));
    await this.clients.reload(userId);
  }

  private requireConfigured() {
    if (!this.clients.configured) {
      throw new ServiceUnavailableException(t('errors.telegram.notConfigured'));
    }
  }

  private async client(userId: number): Promise<TelegramClient> {
    this.requireConfigured();
    let client: TelegramClient | null;
    try {
      client = await this.clients.connect(userId);
    } catch {
      throw new ServiceUnavailableException(t('errors.telegram.unavailable'));
    }
    if (!client) throw new ConflictException(t('errors.telegram.connectFirst'));
    return client;
  }

  /** A dead Telegram session is a 409, and the linked account is removed so the client isn't reused. */
  private async sessionEnded(userId: number, error: unknown): Promise<never> {
    if (await this.clients.dropIfRevoked(userId, error)) {
      this.dialogs.delete(userId);
      throw new ConflictException(t('errors.telegram.sessionRevoked'));
    }
    toHttpError(error);
  }

  private async loadDialogs(userId: number, refresh: boolean) {
    const cached = this.dialogs.get(userId);
    if (!refresh && cached && this.clients.isRunning(userId) && Date.now() - cached.loadedAt < DIALOGS_TTL_MS) {
      return cached.chats;
    }
    const client = await this.client(userId);
    try {
      const chats = await this.clients.listDialogs(client);
      this.dialogs.set(userId, { chats, loadedAt: Date.now() });
      return chats;
    } catch (error) {
      await this.sessionEnded(userId, error);
      throw error;
    }
  }
}
