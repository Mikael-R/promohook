import { Injectable, Logger, type OnApplicationBootstrap, type OnApplicationShutdown } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { I18nService } from '@nestjs/i18n';
import { Api, TelegramClient, errors } from 'telegram';
import { NewMessage, Raw, type NewMessageEvent } from 'telegram/events/index.js';
import { LogLevel, Logger as GramLogger } from 'telegram/extensions/Logger.js';
import { StringSession } from 'telegram/sessions/index.js';
import type { Env } from '../config/env.js';
import { compileKeywords, type KeywordMatcher } from './keywords.js';
import { SessionCipher } from './session-cipher.js';
import { BotApiError, TelegramBot } from './telegram-bot.service.js';
import { isSessionRevoked, rpcErrorMessage } from './telegram-errors.js';
import { TelegramRepository, type ChatKind } from './telegram.repository.js';

const MAX_TEXT_LENGTH = 3000;
/** Telegram caption limit. A longer alert is shortened so the photo and the text stay one message. */
const CAPTION_LIMIT = 1024;
/** Bot API rejects photos above this. Larger files fall back to the text alert. */
const PHOTO_ALERT_BYTES = 10 * 1024 * 1024;
const IMAGE_DOWNLOAD_MS = 25_000;
/** How often monitored chats are read. The live event is faster when it arrives; this catches what it misses. */
const SYNC_INTERVAL_MS = 15_000;
/**
 * A chat that was already monitored (no cursor yet) alerts matches from this window only,
 * so turning the server on does not replay a channel's whole history.
 */
const FIRST_SYNC_LOOKBACK_SECONDS = 12 * 60 * 60;
/** How many messages the first read walks back while they are still inside the lookback window. */
const FIRST_SYNC_PAGE = 100;
const FIRST_SYNC_PAGES = 5;

export interface DialogChat {
  chatId: string;
  title: string;
  kind: ChatKind;
  archived: boolean;
  /** t.me link, or null for a basic group (no public address). */
  link: string | null;
  /** True when the chat has a profile photo the client can download. */
  hasPhoto: boolean;
}

/** Small JPEGs, keyed by Telegram's photo id so a new picture replaces the old one. */
const PHOTO_CACHE_LIMIT = 300;

interface Monitor {
  client: TelegramClient;
  /** The account's Telegram user id, where the bot sends the alerts. */
  selfId: string;
  /** chatId → title of the chats the user picked. */
  chats: Map<string, string>;
  /** chatId → highest message id already considered. Null until the first read. */
  cursors: Map<string, number | null>;
  /** chatId:messageId of alerts already sent, so the live event and the poll don't both send. */
  seen: Set<string>;
  match: KeywordMatcher;
  dialogsLoaded: boolean;
  syncing: boolean;
  timer?: ReturnType<typeof setInterval>;
}

interface IncomingMessage {
  id: number;
  chatId?: { toString(): string } | null;
  message?: string;
  date?: number;
  media?: Api.TypeMessageMedia;
  downloadMedia?: () => Promise<string | Buffer | undefined>;
}

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Same alert as the text notification, shortened to `limit` without cutting an HTML entity. */
function renderAlert(heading: string, text: string, open: string | null, limit: number) {
  const tail = open ? `\n\n${open}` : '';
  const head = `${heading}\n\n`;
  const room = limit - head.length - tail.length - 1;
  if (room < 1) return `${heading}${tail}`.slice(0, limit);
  let end = Math.min(text.length, room);
  while (end > 0 && escapeHtml(text.slice(0, end)).length > room) end--;
  const body = end < text.length ? `${escapeHtml(text.slice(0, end))}…` : escapeHtml(text);
  const html = `${head}${body}${tail}`;
  return html.length <= limit ? html : html.slice(0, limit);
}

function withTimeout<T>(promise: Promise<T>, ms: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error('tempo esgotado')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** A photo or an image file on the message itself. Link-preview pictures are not the message's image. */
function isAttachedImage(media: Api.TypeMessageMedia | undefined) {
  if (media instanceof Api.MessageMediaPhoto) return media.photo instanceof Api.Photo;
  if (!(media instanceof Api.MessageMediaDocument) || !(media.document instanceof Api.Document)) return false;
  const mime = media.document.mimeType;
  if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') return false;
  if (documentBytes(media.document) > PHOTO_ALERT_BYTES) return false;
  return !media.document.attributes.some(
    (attr) => attr instanceof Api.DocumentAttributeSticker || attr instanceof Api.DocumentAttributeAnimated,
  );
}

function documentBytes(document: Api.Document) {
  const bytes = Number(document.size.toString());
  return Number.isFinite(bytes) ? bytes : Number.POSITIVE_INFINITY;
}

/** Only supergroups and channels (-100…) have links; members open private ones too. */
function messageLink(chatId: string, messageId: number) {
  return chatId.startsWith('-100') ? `https://t.me/c/${chatId.slice(4)}/${messageId}` : null;
}

/** Opens the chat itself. Public ones use @username; private supergroups and channels open at the first message. */
export function chatLink(chatId: string, username?: string | null) {
  if (username) return `https://t.me/${username}`;
  return chatId.startsWith('-100') ? `https://t.me/c/${chatId.slice(4)}/1` : null;
}

function isMissingEntity(error: unknown) {
  return rpcErrorMessage(error) === 'CHANNEL_INVALID' || (error as Error).message?.includes('Could not find the input entity');
}

function chatPhotoId(entity: Api.TypeUser | Api.TypeChat | undefined): string | null {
  if (!(entity instanceof Api.Chat || entity instanceof Api.Channel)) return null;
  return entity.photo instanceof Api.ChatPhoto ? entity.photo.photoId.toString() : null;
}

function userPhotoId(user: Api.User): string | null {
  return user.photo instanceof Api.UserProfilePhoto ? user.photo.photoId.toString() : null;
}

/** Keeps one connected Telegram client per user that linked an account, and notifies on keyword matches. */
@Injectable()
export class TelegramClients implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly logger = new Logger(TelegramClients.name);
  private readonly monitors = new Map<number, Monitor>();
  private readonly photos = new Map<string, Buffer>();
  private readonly photoLoads = new Map<string, Promise<Buffer | null>>();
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

  /**
   * Telegram rejected the auth key (the session was terminated, or it never belonged to this
   * connection). Forgets the linked account so the next call doesn't keep using it.
   */
  async dropIfRevoked(userId: number, error: unknown) {
    if (!isSessionRevoked(error)) return false;
    const running = this.monitors.has(userId);
    const stored = await this.repository.findSession(userId);
    if (!running && !stored) return true;
    this.logger.warn(
      `Sessão do Telegram do usuário ${userId} foi encerrada (${rpcErrorMessage(error)}): conta desconectada`,
    );
    await this.stop(userId);
    if (stored) await this.repository.deleteAccount(userId);
    return true;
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
      if (await this.dropIfRevoked(userId, error)) return null;
      this.logger.error(`Não foi possível conectar o Telegram do usuário ${userId}: ${(error as Error).message}`);
      throw error;
    }
    await this.start(userId, client);
    return client;
  }

  /** Starts monitoring with a signed-in client, replacing the user's previous one. */
  async start(userId: number, client: TelegramClient) {
    const previous = this.monitors.get(userId);
    if (previous) clearInterval(previous.timer);
    if (previous && previous.client !== client) await previous.client.destroy().catch(() => undefined);
    const me = await client.getMe();
    const monitor: Monitor = {
      client,
      selfId: me.id.toString(),
      chats: new Map(),
      cursors: new Map(),
      seen: new Set(),
      match: () => [],
      dialogsLoaded: false,
      syncing: false,
    };
    this.monitors.set(userId, monitor);
    await this.reload(userId);
    // Outgoing too: the user's own posts in a monitored group (a test, for instance) must alert as well.
    client.addEventHandler((event: NewMessageEvent) => this.onMessage(userId, event), new NewMessage({}));
    // GramJS never fetches the channel difference, so a busy account gets UpdateChannelTooLong
    // and then no more posts. The channels the user monitors are exactly that case.
    client.addEventHandler((update: Api.TypeUpdate) => {
      if (!(update instanceof Api.UpdateChannelTooLong)) return;
      const chatId = `-100${update.channelId}`;
      if (this.monitors.get(userId)?.chats.has(chatId)) void this.syncChat(userId, chatId);
    }, new Raw({}));
    monitor.timer = setInterval(() => void this.sync(userId), SYNC_INTERVAL_MS);
    void this.sync(userId);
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
    clearInterval(monitor.timer);
    this.monitors.delete(userId);
    await monitor.client.destroy().catch(() => undefined);
  }

  /** Reads the user's chats and keywords again after they change. */
  async reload(userId: number) {
    const monitor = this.monitors.get(userId);
    if (!monitor) return;
    const [chats, keywords, cursors] = await Promise.all([
      this.repository.listChats(userId),
      this.repository.listKeywords(userId),
      this.repository.listCursors(userId),
    ]);
    monitor.chats = new Map(chats.map((chat) => [chat.chatId, chat.title]));
    monitor.match = compileKeywords(keywords.map(({ keyword }) => keyword));
    const stored = new Map(cursors.map((cursor) => [cursor.chatId, cursor.lastMessageId]));
    const next = new Map<string, number | null>();
    for (const chat of chats) {
      const fromDb = stored.get(chat.chatId) ?? null;
      const inMemory = monitor.cursors.get(chat.chatId);
      next.set(chat.chatId, inMemory == null ? fromDb : fromDb == null ? inMemory : Math.max(inMemory, fromDb));
    }
    monitor.cursors = next;
  }

  /**
   * Records the latest message already in the chat, without alerting.
   * Enabling a chat must not replay what was posted before.
   */
  async markCaughtUp(userId: number, chatId: string) {
    const monitor = this.monitors.get(userId);
    if (!monitor) return;
    try {
      await this.ensureDialogs(monitor);
      const latest = await monitor.client.getMessages(chatId, { limit: 1 });
      await this.advance(userId, chatId, latest[0]?.id ?? 0);
    } catch (error) {
      if (await this.dropIfRevoked(userId, error)) throw error;
      this.logger.warn(`Não foi possível marcar o chat ${chatId} como em dia: ${(error as Error).message}`);
    }
  }

  async listDialogs(client: TelegramClient): Promise<DialogChat[]> {
    const dialogs = await client.getDialogs({});
    return dialogs
      .filter((dialog) => (dialog.isGroup || dialog.isChannel) && dialog.id)
      .map((dialog) => {
        const chatId = dialog.id!.toString();
        const username = dialog.entity instanceof Api.Channel ? dialog.entity.username : null;
        return {
          chatId,
          title: dialog.title || dialog.name || 'Sem nome',
          kind: dialog.entity instanceof Api.Channel && dialog.entity.broadcast ? 'channel' : 'group',
          archived: dialog.archived,
          link: chatLink(chatId, username),
          hasPhoto: chatPhotoId(dialog.entity) != null,
        };
      });
  }

  /** The chat's small profile photo, or null when it has none. Cached by photo id. */
  async downloadChatPhoto(client: TelegramClient, chatId: string): Promise<Buffer | null> {
    let entity: Api.TypeUser | Api.TypeChat;
    try {
      const found = await client.getEntity(chatId);
      if (Array.isArray(found)) return null;
      entity = found;
    } catch (error) {
      if (isMissingEntity(error)) return null;
      throw error;
    }
    const photoId = chatPhotoId(entity);
    if (!photoId) return null;
    return this.cachedPhoto(photoId, () => this.fetchChatPhoto(client, entity, photoId));
  }

  /** The signed-in account's small profile photo, or null when it has none. Cached by photo id. */
  async downloadSelfPhoto(client: TelegramClient): Promise<Buffer | null> {
    const me = await client.getMe();
    const photoId = userPhotoId(me);
    if (!photoId) return null;
    return this.cachedPhoto(photoId, () => this.fetchChatPhoto(client, me, photoId));
  }

  private cachedPhoto(photoId: string, load: () => Promise<Buffer | null>) {
    const cached = this.photos.get(photoId);
    if (cached) return cached;
    const pending = this.photoLoads.get(photoId);
    if (pending) return pending;
    const promise = load().finally(() => this.photoLoads.delete(photoId));
    this.photoLoads.set(photoId, promise);
    return promise;
  }

  private async fetchChatPhoto(client: TelegramClient, entity: Api.TypeUser | Api.TypeChat, photoId: string) {
    try {
      const bytes = await client.downloadProfilePhoto(entity, { isBig: false });
      if (!Buffer.isBuffer(bytes) || bytes.length === 0) return null;
      if (this.photos.size >= PHOTO_CACHE_LIMIT) {
        const oldest = this.photos.keys().next().value;
        if (oldest) this.photos.delete(oldest);
      }
      this.photos.set(photoId, bytes);
      return bytes;
    } catch (error) {
      if (error instanceof errors.FloodWaitError) {
        this.logger.warn(`Telegram pediu espera de ${error.seconds}s ao baixar a foto ${photoId}`);
        return null;
      }
      throw error;
    }
  }

  /**
   * Sends an HTML alert to the user from the bot, which rings the phone at once.
   * When the matched message has a photo, that photo goes out with the alert as its caption.
   * A bot can only message users that started it: the account starts it by itself the first time.
   */
  async notify(userId: number, html: string, photo?: { bytes: Buffer; caption: string }) {
    const monitor = this.monitors.get(userId);
    if (!monitor) throw new Error('Telegram não conectado');
    try {
      await this.pushAlert(monitor.selfId, photo?.caption ?? html, photo?.bytes);
    } catch (error) {
      if (!this.isBotForbidden(error)) {
        if (!photo) throw error;
        this.logger.warn(`Imagem do alerta recusada, enviando só o texto: ${(error as Error).message}`);
        await this.pushAlert(monitor.selfId, html);
        return;
      }
      try {
        const username = await this.bot.getUsername();
        await monitor.client.invoke(new Api.contacts.Unblock({ id: username })).catch(() => undefined);
        await monitor.client.sendMessage(username, { message: '/start' });
      } catch (startError) {
        await this.dropIfRevoked(userId, startError);
        throw startError;
      }
      try {
        await this.pushAlert(monitor.selfId, photo?.caption ?? html, photo?.bytes);
      } catch (retryError) {
        if (!photo || this.isBotForbidden(retryError)) throw retryError;
        this.logger.warn(`Imagem do alerta recusada, enviando só o texto: ${(retryError as Error).message}`);
        await this.pushAlert(monitor.selfId, html);
      }
    }
  }

  private isBotForbidden(error: unknown) {
    return error instanceof BotApiError && error.code === 403;
  }

  private async pushAlert(chatId: string, html: string, photo?: Buffer) {
    if (photo) await this.bot.sendPhoto(chatId, html, photo);
    else await this.bot.sendMessage(chatId, html);
  }

  private async onMessage(userId: number, event: NewMessageEvent) {
    const monitor = this.monitors.get(userId);
    const chatId = event.message.chatId?.toString();
    if (!monitor || !chatId || !monitor.chats.has(chatId)) return;
    const cursor = monitor.cursors.get(chatId);
    if (cursor != null && cursor > 0 && event.message.id <= cursor) return;
    if (await this.deliver(userId, event.message)) await this.advance(userId, chatId, event.message.id);
  }

  /** Reads the monitored chats. The live handler misses channel posts once Telegram says the gap is too long. */
  private async sync(userId: number) {
    const monitor = this.monitors.get(userId);
    if (!monitor || monitor.syncing) return;
    monitor.syncing = true;
    try {
      await this.ensureDialogs(monitor);
      for (const chatId of [...monitor.chats.keys()]) {
        if (!this.monitors.has(userId)) return;
        await this.syncChat(userId, chatId);
      }
    } catch (error) {
      if (await this.dropIfRevoked(userId, error)) return;
      const wait = error instanceof errors.FloodWaitError ? ` (esperar ${error.seconds}s)` : '';
      this.logger.warn(`Falha ao buscar mensagens do usuário ${userId}${wait}: ${(error as Error).message}`);
    } finally {
      if (this.monitors.get(userId) === monitor) monitor.syncing = false;
    }
  }

  private async syncChat(userId: number, chatId: string) {
    const monitor = this.monitors.get(userId);
    if (!monitor?.chats.has(chatId)) return;
    const cursor = monitor.cursors.get(chatId) ?? null;
    const first = cursor == null || cursor === 0;
    let messages;
    try {
      messages = first
        ? await this.recentMessages(monitor, chatId)
        : await monitor.client.getMessages(chatId, { minId: cursor ?? 0, limit: 50, reverse: true });
    } catch (error) {
      if (error instanceof errors.FloodWaitError || isSessionRevoked(error)) throw error;
      this.logger.warn(`Não foi possível ler "${monitor.chats.get(chatId)}" do usuário ${userId}: ${(error as Error).message}`);
      return;
    }
    const ordered = [...messages].filter((message) => message.id).sort((a, b) => a.id - b.id);
    const cutoff = Math.floor(Date.now() / 1000) - FIRST_SYNC_LOOKBACK_SECONDS;
    let checkpoint = cursor ?? 0;
    for (const message of ordered) {
      if (first && (message.date ?? 0) < cutoff) {
        checkpoint = Math.max(checkpoint, message.id);
        continue;
      }
      if (!(await this.deliver(userId, message))) return;
      checkpoint = Math.max(checkpoint, message.id);
    }
    await this.advance(userId, chatId, checkpoint);
  }

  /** Newest messages, walking back until the lookback window is covered or the page cap is hit. */
  private async recentMessages(monitor: Monitor, chatId: string) {
    const cutoff = Math.floor(Date.now() / 1000) - FIRST_SYNC_LOOKBACK_SECONDS;
    const collected: IncomingMessage[] = [];
    let offsetId = 0;
    for (let page = 0; page < FIRST_SYNC_PAGES; page++) {
      const batch = await monitor.client.getMessages(chatId, offsetId ? { limit: FIRST_SYNC_PAGE, offsetId } : { limit: FIRST_SYNC_PAGE });
      if (batch.length === 0) break;
      collected.push(...batch);
      const oldest = batch[batch.length - 1];
      if (!oldest?.id || (oldest.date ?? 0) < cutoff) break;
      offsetId = oldest.id;
    }
    return collected;
  }

  private async ensureDialogs(monitor: Monitor) {
    if (monitor.dialogsLoaded) return;
    await monitor.client.getDialogs({});
    monitor.dialogsLoaded = true;
  }

  /** False only when a matching alert failed to send, so the cursor stays put and the next read retries it. */
  private async deliver(userId: number, message: IncomingMessage): Promise<boolean> {
    const monitor = this.monitors.get(userId);
    const chatId = message.chatId?.toString();
    const title = chatId && monitor?.chats.get(chatId);
    if (!monitor || !chatId || !title || !message.message) return true;

    const matches = monitor.match(message.message);
    this.logger.debug(
      `Mensagem em "${title}" (usuário ${userId}): ${matches.length ? `palavras ${matches.join(', ')}` : 'nenhuma palavra'}`,
    );
    if (matches.length === 0) return true;
    const key = `${chatId}:${message.id}`;
    if (monitor.seen.has(key)) return true;
    if (monitor.seen.size > 5000) monitor.seen.clear();
    monitor.seen.add(key);

    const text = message.message.length > MAX_TEXT_LENGTH ? `${message.message.slice(0, MAX_TEXT_LENGTH)}…` : message.message;
    const link = messageLink(chatId, message.id);
    const locale = await this.repository.findLocale(userId);
    const heading = this.i18n.t('telegram.alertHeading', {
      locale,
      args: { words: escapeHtml(matches.join(', ')), chat: escapeHtml(title) },
    });
    const open = link ? `<a href="${link}">${this.i18n.t('telegram.alertOpen', { locale })}</a>` : null;
    const html = [heading, '', escapeHtml(text), ...(open ? ['', open] : [])].join('\n');
    const image = await this.attachedImage(message);
    const caption = !image || html.length <= CAPTION_LIMIT ? html : renderAlert(heading, message.message, open, CAPTION_LIMIT);

    try {
      await this.notify(userId, html, image ? { bytes: image, caption } : undefined);
      this.logger.log(`Alerta para o usuário ${userId}: ${matches.join(', ')} em "${title}"${image ? ' (com imagem)' : ''}`);
      return true;
    } catch (error) {
      monitor.seen.delete(key);
      this.logger.error(`Falha ao notificar o usuário ${userId} no Telegram: ${(error as Error).message}`);
      return false;
    }
  }

  /** The photo or image file attached to the message. Null when there is none or the download fails. */
  private async attachedImage(message: IncomingMessage) {
    if (!isAttachedImage(message.media) || !message.downloadMedia) return null;
    try {
      const data = await withTimeout(message.downloadMedia(), IMAGE_DOWNLOAD_MS);
      if (!Buffer.isBuffer(data) || data.length === 0) return null;
      if (data.length > PHOTO_ALERT_BYTES) {
        this.logger.warn(`Imagem do alerta com ${data.length} bytes, acima do limite; enviando só o texto`);
        return null;
      }
      return data;
    } catch (error) {
      const wait = error instanceof errors.FloodWaitError ? ` (esperar ${error.seconds}s)` : '';
      this.logger.warn(`Não foi possível baixar a imagem do alerta${wait}: ${(error as Error).message}`);
      return null;
    }
  }

  /** Moves the cursor forward only. A slower poll must not walk back over a message the live handler already took. */
  private async advance(userId: number, chatId: string, messageId: number) {
    const monitor = this.monitors.get(userId);
    const previous = monitor?.cursors.get(chatId);
    if (previous != null && messageId <= previous) return;
    monitor?.cursors.set(chatId, messageId);
    await this.repository.setCursor(userId, chatId, messageId);
  }
}
