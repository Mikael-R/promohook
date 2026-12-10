import { BadRequestException, ConflictException, Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { I18nContext, t } from '@nestjs/i18n';
import { requestLocale } from '../i18n/locale.js';
import { Api, TelegramClient } from 'telegram';
import { computeCheck } from 'telegram/Password.js';
import type { StringSession } from 'telegram/sessions/index.js';
import { SessionCipher } from './session-cipher.js';
import { TelegramClients } from './telegram-clients.service.js';
import { rpcErrorMessage, toHttpError } from './telegram-errors.js';
import { TelegramRepository } from './telegram.repository.js';

const LOGIN_TTL_MS = 10 * 60 * 1000;

export type LoginStep = { step: 'code'; phone: string } | { step: 'password'; phone: string; hint: string | null };

interface PendingLogin {
  client: TelegramClient;
  phone: string;
  phoneCodeHash: string;
  passwordHint?: string | null;
  timer: NodeJS.Timeout;
}

/** Signs in to Telegram in steps (phone, code, then the 2FA password if the account has one). */
@Injectable()
export class TelegramLoginService implements OnApplicationShutdown {
  private readonly pending = new Map<number, PendingLogin>();

  constructor(
    private readonly clients: TelegramClients,
    private readonly repository: TelegramRepository,
    private readonly cipher: SessionCipher,
    private readonly i18n: I18nContext,
  ) {}

  current(userId: number): LoginStep | null {
    const login = this.pending.get(userId);
    if (!login) return null;
    return login.passwordHint === undefined
      ? { step: 'code', phone: login.phone }
      : { step: 'password', phone: login.phone, hint: login.passwordHint };
  }

  async sendCode(userId: number, phone: string): Promise<LoginStep> {
    await this.cancel(userId);
    const client = this.clients.createClient('', requestLocale(this.i18n));
    try {
      await client.connect();
      const { phoneCodeHash } = await client.sendCode(this.clients.credentials, phone);
      const timer = setTimeout(() => void this.cancel(userId), LOGIN_TTL_MS);
      this.pending.set(userId, { client, phone, phoneCodeHash, timer });
      return { step: 'code', phone };
    } catch (error) {
      await client.destroy().catch(() => undefined);
      toHttpError(error);
    }
  }

  async verifyCode(userId: number, code: string): Promise<LoginStep | null> {
    const login = this.require(userId, 'code');
    try {
      const result = await login.client.invoke(
        new Api.auth.SignIn({ phoneNumber: login.phone, phoneCodeHash: login.phoneCodeHash, phoneCode: code }),
      );
      if (result instanceof Api.auth.AuthorizationSignUpRequired) {
        await this.cancel(userId);
        throw new BadRequestException(t('errors.telegram.noAccount'));
      }
    } catch (error) {
      const message = rpcErrorMessage(error);
      if (message === 'SESSION_PASSWORD_NEEDED') {
        const password = await login.client.invoke(new Api.account.GetPassword());
        login.passwordHint = password.hint ?? null;
        return this.current(userId);
      }
      if (message === 'PHONE_CODE_EXPIRED') {
        await this.cancel(userId);
        throw new BadRequestException(t('errors.telegram.codeExpired'));
      }
      toHttpError(error);
    }
    await this.complete(userId, login);
    return null;
  }

  async verifyPassword(userId: number, password: string): Promise<void> {
    const login = this.require(userId, 'password');
    try {
      const srp = await login.client.invoke(new Api.account.GetPassword());
      await login.client.invoke(new Api.auth.CheckPassword({ password: await computeCheck(srp, password) }));
    } catch (error) {
      toHttpError(error);
    }
    await this.complete(userId, login);
  }

  async cancel(userId: number) {
    const login = this.pending.get(userId);
    if (!login) return;
    this.pending.delete(userId);
    clearTimeout(login.timer);
    await login.client.destroy().catch(() => undefined);
  }

  async onApplicationShutdown() {
    await Promise.all([...this.pending.keys()].map((userId) => this.cancel(userId)));
  }

  private require(userId: number, step: LoginStep['step']) {
    const login = this.pending.get(userId);
    if (!login || this.current(userId)?.step !== step) {
      throw new ConflictException(t('errors.telegram.loginExpired'));
    }
    return login;
  }

  private async complete(userId: number, login: PendingLogin) {
    this.pending.delete(userId);
    clearTimeout(login.timer);
    const me = await login.client.getMe();
    const ownerId = await this.repository.findUserTelegramId(userId);
    if (ownerId && ownerId !== me.id.toString()) {
      await login.client.invoke(new Api.auth.LogOut()).catch(() => undefined);
      await login.client.destroy().catch(() => undefined);
      throw new BadRequestException(t('errors.telegram.differentAccount'));
    }
    const session = (login.client.session as StringSession).save();
    await this.repository.saveAccount(userId, {
      session: this.cipher.encrypt(session),
      telegramUserId: me.id.toString(),
      name: [me.firstName, me.lastName].filter(Boolean).join(' ') || me.username || 'Telegram',
      username: me.username ?? null,
      phone: me.phone ?? null,
    });
    await this.clients.start(userId, login.client);
  }
}
