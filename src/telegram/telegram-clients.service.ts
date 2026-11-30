import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nService } from '@nestjs/i18n';
import { Api, TelegramClient } from 'telegram';
import { NewMessage, type NewMessageEvent } from 'telegram/events/index.js';
import { LogLevel, Logger as GramLogger } from 'telegram/extensions/Logger.js';
import { StringSession } from 'telegram/sessions/index.js';
import type { Env } from '../config/env.js';
import { compileKeywords, type KeywordMatcher } from './keywords.js';
import { SessionCipher } from './session-cipher.js';
import { BotApiError, TelegramBot } from './telegram-bot.service.js';
import { isSessionRevoked, rpcErrorMessage } from './telegram-errors.js';
import { TelegramRepository, type ChatKind } from './telegram.repository.js';

const MAX_TEXT_LENGTH = 3000;

export interface DialogChat {
  chatId: string;
  title: string;
  kind: ChatKind;
  archived: boolean;
}

interface Monitor {
  client: TelegramClient;
  /** The account's Telegram user id, where the bot sends the alerts. */
  selfId: string;
  /** chatId → title of the chats the user picked. */
  chats: Map<string, string>;
  match: KeywordMatcher;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Only supergroups and channels (-100…) have links; members open private ones too. */
function messageLink(chatId: string, messageId: number) {
  return chatId.startsWith('-100') ? `https://t.me/c/${chatId.slice(4)}/${messageId}` : null;
}

/** Keeps one connected Telegram client per user that linked an account, and notifies on keyword matches. */
@Injectable()
export class TelegramClients implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TelegramClients.name);
  private readonly monitors = new Map<number, Monitor>();
  private readonly connecting = new Map<number, Promise<TelegramClient | null>>();
  private readonly apiId?: number;
  private readonly apiHash?: string;

  constructor(
    private readonly repository: TelegramRepository,
    private readonly cipher: SessionCipher,
    private readonly bot: TelegramBot,
    private readonly i18n: I18nService,
    config: ConfigService<Env, true>,
  ) {
    this.apiId = config.get('TELEGRAM_API_ID', { infer: true });
    this.apiHash = config.get('TELEGRAM_API_HASH', { infer: true });
  }

  /** Alerts only go out through the bot, so without it there is nothing to monitor for. */
  get configured() {
    return Boolean(this.apiId && this.apiHash && this.bot.configured);
  }

  get credentials() {
    return { apiId: this.apiId!, apiHash: this.apiHash! };
  }

  createClient(session = '', langCode: 'en' | 'pt' = 'pt') {
    const client = new TelegramClient(new StringSession(session), this.apiId!, this.apiHash!, {
      connectionRetries: 5,
      deviceModel: 'PromoHook',
      systemVersion: 'Server',
      appVersion: '1.0',
      langCode,
      baseLogger: new GramLogger(LogLevel.NONE),
    });
    client.onError = async (error) => this.logger.debug(`Telegram: ${error.message}`);
    return client;
  }

  onApplicationBootstrap() {
    if (!this.configured) {
      this.logger.warn(
        'TELEGRAM_API_ID, TELEGRAM_API_HASH ou TELEGRAM_BOT_TOKEN ausentes: monitoramento do Telegram desligado',
      );
      return;
    }
    void this.repository.listUserIds().then(
      (userIds) => Promise.allSettled(userIds.map((userId) => this.connect(userId))),
      (error: Error) => this.logger.error(`Não foi possível carregar as contas do Telegram: ${error.message}`),
    );
  }

  async onApplicationShutdown() {
    await Promise.all([...this.monitors.keys()].map((userId) => this.stop(userId)));
  }

  /** The user's client; connects it from the stored session when it isn't running. Null without an account. */
  async connect(userId: number): Promise<TelegramClient | null> {
    const running = this.monitors.get(userId);
    if (running) return running.client;
    let pending = this.connecting.get(userId);
    if (!pending) {
      pending = this.resume(userId).finally(() => this.connecting.delete(userId));
      this.connecting.set(userId, pending);
    }
    return pending;
  }

  isRunning(userId: number) {
    return this.monitors.has(userId);
  }

  private async resume(userId: number): Promise<TelegramClient | null> {
    const stored = await this.repository.findSession(userId);
    if (!stored) return null;
    let session: string;
    try {
      session = this.cipher.decrypt(stored);
    } catch {
      this.logger.warn(`Sessão do Telegram do usuário ${userId} ilegível (JWT_SECRET mudou?): conta desconectada`);
      await this.repository.deleteAccount(userId);
      return null;
    }
    const client = this.createClient(session, await this.repository.findLocale(userId));
    try {
      await client.connect();
      await client.getMe();
    } catch (error) {
      await client.destroy().catch(() => undefined);
      if (isSessionRevoked(error)) {
        this.logger.warn(
          `Sessão do Telegram do usuário ${userId} foi encerrada (${rpcErrorMessage(error)}): conta desconectada`,
        );
        await this.repository.deleteAccount(userId);
        return null;
      }
      this.logger.error(`Não foi possível conectar o Telegram do usuário ${userId}: ${(error as Error).message}`);
      throw error;
    }
    await this.start(userId, client);
    return client;
  }

  /** Starts monitoring with a signed-in client, replacing the user's previous one. */
  async start(userId: number, client: TelegramClient) {
    const previous = this.monitors.get(userId);
    if (previous && previous.client !== client) await previous.client.destroy().catch(() => undefined);
    const me = await client.getMe();
    this.monitors.set(userId, { client, selfId: me.id.toString(), chats: new Map(), match: () => [] });
    await this.reload(userId);
    // Outgoing too: the user's own posts in a monitored group (a test, for instance) must alert as well.
    client.addEventHandler((event: NewMessageEvent) => this.onMessage(userId, event), new NewMessage({}));
    this.logger.log(`Monitorando o Telegram do usuário ${userId}`);
    void this.startBot(userId).catch((error: Error) =>
      this.logger.warn(`Não foi possível iniciar o bot para o usuário ${userId}: ${error.message}`),
    );
  }

  /** Starts the bot from the account ahead of time, so the first alert doesn't wait for it. */
  private async startBot(userId: number) {
    const monitor = this.monitors.get(userId);
    if (!monitor || (await this.bot.knows(monitor.selfId))) return;
    const username = await this.bot.getUsername();
    await monitor.client.sendMessage(username, { message: '/start' });
  }

  /** Ends the session on Telegram too, so it leaves the account's active sessions list. */
  async logout(userId: number) {
    const client = await this.connect(userId).catch(() => null);
    if (client) await client.invoke(new Api.auth.LogOut()).catch(() => undefined);
    await this.stop(userId);
    await this.repository.deleteAccount(userId);
  }

  async stop(userId: number) {
    const monitor = this.monitors.get(userId);
    if (!monitor) return;
    this.monitors.delete(userId);
    await monitor.client.destroy().catch(() => undefined);
  }

  /** Reads the user's chats and keywords again after they change. */
  async reload(userId: number) {
    const monitor = this.monitors.get(userId);
    if (!monitor) return;
    const [chats, keywords] = await Promise.all([
      this.repository.listChats(userId),
      this.repository.listKeywords(userId),
    ]);
    monitor.chats = new Map(chats.map((chat) => [chat.chatId, chat.title]));
    monitor.match = compileKeywords(keywords.map(({ keyword }) => keyword));
  }

  async listDialogs(client: TelegramClient): Promise<DialogChat[]> {
    const dialogs = await client.getDialogs({});
    return dialogs
      .filter((dialog) => (dialog.isGroup || dialog.isChannel) && dialog.id)
      .map((dialog) => ({
        chatId: dialog.id!.toString(),
        title: dialog.title || dialog.name || 'Sem nome',
        kind: dialog.entity instanceof Api.Channel && dialog.entity.broadcast ? 'channel' : 'group',
        archived: dialog.archived,
      }));
  }

  /**
   * Sends an HTML alert to the user from the bot, which rings the phone at once.
   * A bot can only message users that started it: the account starts it by itself the first time.
   */
  async notify(userId: number, html: string) {
    const monitor = this.monitors.get(userId);
    if (!monitor) throw new Error('Telegram não conectado');
    try {
      await this.bot.sendMessage(monitor.selfId, html);
    } catch (error) {
      if (!(error instanceof BotApiError && error.code === 403)) throw error;
      try {
        const username = await this.bot.getUsername();
        await monitor.client.invoke(new Api.contacts.Unblock({ id: username })).catch(() => undefined);
        await monitor.client.sendMessage(username, { message: '/start' });
      } catch (startError) {
        if (isSessionRevoked(startError)) {
          this.logger.warn(
            `Sessão do Telegram do usuário ${userId} foi encerrada (${rpcErrorMessage(startError)}): conta desconectada`,
          );
          await this.stop(userId);
          await this.repository.deleteAccount(userId);
        }
        throw startError;
      }
      await this.bot.sendMessage(monitor.selfId, html);
    }
  }

  private async onMessage(userId: number, event: NewMessageEvent) {
    const monitor = this.monitors.get(userId);
    const { message } = event;
    const chatId = message.chatId?.toString();
    const title = chatId && monitor?.chats.get(chatId);
    if (!monitor || !chatId || !title || !message.message) return;

    const matches = monitor.match(message.message);
    this.logger.debug(
      `Mensagem em "${title}" (usuário ${userId}): ${matches.length ? `palavras ${matches.join(', ')}` : 'nenhuma palavra'}`,
    );
    if (matches.length === 0) return;

    const text = message.message.length > MAX_TEXT_LENGTH ? `${message.message.slice(0, MAX_TEXT_LENGTH)}…` : message.message;
    const link = messageLink(chatId, message.id);
    const locale = await this.repository.findLocale(userId);
    const html = [
      this.i18n.t('telegram.alertHeading', {
        locale,
        args: { words: escapeHtml(matches.join(', ')), chat: escapeHtml(title) },
      }),
      '',
      escapeHtml(text),
      ...(link ? ['', `<a href="${link}">${this.i18n.t('telegram.alertOpen', { locale })}</a>`] : []),
    ].join('\n');

    try {
      await this.notify(userId, html);
    } catch (error) {
      this.logger.error(`Falha ao notificar o usuário ${userId} no Telegram: ${(error as Error).message}`);
    }
  }
}
