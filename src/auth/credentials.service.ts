import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { I18nContext, t } from '@nestjs/i18n';
import type { Env } from '../config/env.js';
import { requestLocale } from '../i18n/locale.js';
import type { Register } from '../users/users.schemas.js';
import { UsersRepository, type User } from '../users/users.repository.js';
import type { ChangePassword, TelegramAuth } from './auth.schemas.js';
import { SessionsService } from './sessions.service.js';
import { telegramAuthIsFresh, verifyTelegramWidget } from './telegram-widget.js';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(error) === UNIQUE_VIOLATION || code((error as { cause?: unknown })?.cause) === UNIQUE_VIOLATION;
}

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly i18n: I18nContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Creates a regular user. A duplicate email is a 409. */
  async register({ name, email, password }: Register): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      const created = await this.users.create({
        name,
        email,
        role: 'user',
        passwordHash,
        locale: requestLocale(this.i18n),
      });
      return publicUser(created);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.users.emailTaken'));
      throw error;
    }
  }

  /** The user, or null when the email or the password is wrong. */
  async verify(email: string, password: string) {
    const found = await this.users.findCredentials(email);
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found?.passwordHash) return null;
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, await this.passwordHasher.hash(password));
    }
    return found.user;
  }

  /** Bot id for the login widget, or null when the bot token is missing. */
  telegramBotId(): string | null {
    const token = this.config.get('TELEGRAM_BOT_TOKEN', { infer: true });
    const id = token?.split(':')[0] ?? '';
    return /^\d{6,}$/.test(id) ? id : null;
  }

  /**
   * Checks the widget signature, then finds the account (`login`) or creates it (`register`).
   * A reused Telegram id on sign-up is a 409; a missing one on sign-in is a 401.
   */
  async authenticateTelegram(body: TelegramAuth, mode: 'login' | 'register'): Promise<User> {
    const token = this.config.get('TELEGRAM_BOT_TOKEN', { infer: true });
    if (!token || !this.telegramBotId()) throw new ServiceUnavailableException(t('errors.auth.telegramUnavailable'));
    if (!verifyTelegramWidget(body, token)) throw new UnauthorizedException(t('errors.auth.telegramInvalid'));
    if (!telegramAuthIsFresh(body.auth_date)) throw new UnauthorizedException(t('errors.auth.telegramExpired'));
    const telegramUserId = String(body.id);
    const existing = await this.users.findByTelegramId(telegramUserId);
    if (mode === 'login') {
      if (!existing) throw new UnauthorizedException(t('errors.auth.telegramUnknown'));
      if (body.username && body.username !== existing.telegramUsername) {
        await this.users.setTelegramUsername(existing.id, body.username);
        return { ...existing, telegramUsername: body.username };
      }
      return existing;
    }
    if (existing) throw new ConflictException(t('errors.auth.telegramTaken'));
    try {
      const created = await this.users.create({
        name: telegramDisplayName(body),
        email: null,
        role: 'user',
        passwordHash: null,
        locale: requestLocale(this.i18n),
        telegramUserId,
        telegramUsername: body.username ?? null,
      });
      return publicUser(created);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.auth.telegramTaken'));
      throw error;
    }
  }

  setLocale(userId: number, locale: 'en' | 'pt') {
    return this.users.updateLocale(userId, locale);
  }

  /**
   * Replaces the password after the current one checks out.
   * Other sign-ins end; `exceptSessionId` is the device that asked, and stays.
   */
  async changePassword(userId: number, { currentPassword, newPassword }: ChangePassword, exceptSessionId: string | null) {
    const hash = await this.users.findPasswordHash(userId);
    const valid = await this.passwordHasher.verify(currentPassword, hash ?? undefined);
    if (!valid || !hash) throw new BadRequestException(t('errors.auth.currentPasswordInvalid'));
    if (currentPassword === newPassword) throw new BadRequestException(t('errors.auth.passwordUnchanged'));
    await this.users.updatePasswordHash(userId, await this.passwordHasher.hash(newPassword));
    await this.sessions.revokeAll(userId, exceptSessionId);
  }
}

function publicUser(user: User): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    telegramUsername: user.telegramUsername,
    hasPassword: user.hasPassword,
  };
}

function telegramDisplayName(body: TelegramAuth): string {
  const name = [body.first_name, body.last_name]
    .map((part) => part?.trim())
    .filter((part) => part)
    .join(' ')
    .slice(0, 100);
  return name || body.username || 'Telegram';
}
