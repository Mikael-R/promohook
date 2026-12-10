import { Injectable, Logger, type OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../config/env.js';

export class BotApiError extends Error {
  constructor(
    readonly code: number,
    message: string,
  ) {
    super(message);
  }
}

/** Sends the alerts through the Bot API: a bot's message rings the phone at once. */
@Injectable()
export class TelegramBot implements OnApplicationBootstrap {
  private readonly logger = new Logger(TelegramBot.name);
  private readonly token?: string;
  private username?: string;

  constructor(config: ConfigService<Env, true>) {
    this.token = config.get('TELEGRAM_BOT_TOKEN', { infer: true });
  }

  get configured() {
    return Boolean(this.token);
  }

  async onApplicationBootstrap() {
    if (!this.configured) return;
    try {
      this.logger.log(`Alertas do Telegram enviados pelo bot @${await this.getUsername()}`);
    } catch (error) {
      this.logger.error(`TELEGRAM_BOT_TOKEN inválido: ${(error as Error).message}`);
    }
  }

  async getUsername() {
    this.username ??= (await this.call<{ username: string }>('getMe', {})).username;
    return this.username;
  }

  /** Whether the user already started the bot, without sending anything. */
  async knows(chatId: string) {
    try {
      await this.call('getChat', { chat_id: chatId });
      return true;
    } catch (error) {
      if (error instanceof BotApiError && error.code < 500) return false;
      throw error;
    }
  }

  /** Throws BotApiError 403 while the user hasn't started the bot (or blocked it). */
  async sendMessage(chatId: string, html: string) {
    await this.call('sendMessage', {
      chat_id: chatId,
      text: html,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
    });
  }

  /** The alert text is the caption, so the photo and the message arrive as one notification. */
  async sendPhoto(chatId: string, html: string, photo: Buffer) {
    const form = new FormData();
    form.append('chat_id', chatId);
    form.append('caption', html);
    form.append('parse_mode', 'HTML');
    form.append('photo', new Blob([new Uint8Array(photo)]), imageFilename(photo));
    await this.callForm('sendPhoto', form);
  }

  private async call<T>(method: string, body: object): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    return this.parse<T>(response);
  }

  private async callForm<T>(method: string, form: FormData): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(30_000),
    });
    return this.parse<T>(response);
  }

  private async parse<T>(response: Response): Promise<T> {
    const data = (await response.json()) as { ok: boolean; result: T; error_code?: number; description?: string };
    if (!data.ok) throw new BotApiError(data.error_code ?? response.status, data.description ?? 'Bot API error');
    return data.result;
  }
}

function imageFilename(photo: Buffer) {
  if (photo[0] === 0x89 && photo[1] === 0x50 && photo[2] === 0x4e && photo[3] === 0x47) return 'alert.png';
  if (photo.subarray(0, 4).toString('ascii') === 'RIFF' && photo.subarray(8, 12).toString('ascii') === 'WEBP') return 'alert.webp';
  return 'alert.jpg';
}
