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

  private async call<T>(method: string, body: object): Promise<T> {
    const response = await fetch(`https://api.telegram.org/bot${this.token}/${method}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10_000),
    });
    const data = (await response.json()) as { ok: boolean; result: T; error_code?: number; description?: string };
    if (!data.ok) throw new BotApiError(data.error_code ?? response.status, data.description ?? 'Bot API error');
    return data.result;
  }
}
