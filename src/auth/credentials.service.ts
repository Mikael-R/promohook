import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { I18nContext, t } from '@nestjs/i18n';
import type { Env } from '../config/env.js';
import { requestLocale } from '../i18n/locale.js';
import { TelegramService } from '../telegram/telegram.service.js';
import { asUsername, type Register } from '../users/users.schemas.js';
import { UsersRepository, type User } from '../users/users.repository.js';
import type { ChangePassword, TelegramWidget } from './auth.schemas.js';
import { SessionsService } from './sessions.service.js';
import { telegramAuthIsFresh, verifyTelegramWidget } from './telegram-widget.js';

const UNIQUE_VIOLATION = '23505';

function uniqueField(error: unknown): 'username' | 'phone' | 'telegram' | null {
  const texts: string[] = [];
  const walk = (value: unknown, seen: Set<unknown>) => {
    if (!value || typeof value !== 'object' || seen.has(value)) return;
    seen.add(value);
    const row = value as { code?: unknown; constraint?: unknown; detail?: unknown; cause?: unknown };
    if (row.code !== UNIQUE_VIOLATION && !row.cause) return;
    if (typeof row.constraint === 'string') texts.push(row.constraint);
    if (typeof row.detail === 'string') texts.push(row.detail);
    walk(row.cause, seen);
  };
  walk(error, new Set());
  if (texts.length === 0) return null;
  const blob = texts.join(' ').toLowerCase();
  if (blob.includes('(username)') || blob.includes('users_username_key')) return 'username';
  if (blob.includes('(phone)') || blob.includes('users_phone_key')) return 'phone';
  if (blob.includes('telegram')) return 'telegram';
  return null;
}

@Injectable()
export class CredentialsService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly telegram: TelegramService,
    private readonly i18n: I18nContext,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Creates a regular user. A duplicate username is a 409. */
  async register({ name, username, password }: Register): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      const created = await this.users.create({
        name,
        username,
        role: 'user',
        passwordHash,
        locale: requestLocale(this.i18n),
      });
      return publicUser(created);
    } catch (error) {
      if (uniqueField(error)) throw new ConflictException(t('errors.users.usernameTaken'));
      throw error;
    }
  }

  /** The user, or null when the username or the password is wrong. */
  async verify(username: string, password: string) {
    const found = await this.users.findCredentials(username);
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
   * Checks the widget signature, then signs in.
   * A Telegram id that has no account yet creates one. No email, phone or password is asked:
   * the phone is copied later from the Telegram session, when the user connects the client.
   */
  async authenticateTelegram(widget: TelegramWidget): Promise<TelegramSignIn> {
    const token = this.config.get('TELEGRAM_BOT_TOKEN', { infer: true });
    if (!token || !this.telegramBotId()) throw new ServiceUnavailableException(t('errors.auth.telegramUnavailable'));
    if (!verifyTelegramWidget(widget, token)) throw new UnauthorizedException(t('errors.auth.telegramInvalid'));
    if (!telegramAuthIsFresh(widget.auth_date)) throw new UnauthorizedException(t('errors.auth.telegramExpired'));

    const telegramUserId = String(widget.id);
    const existing = await this.users.findByTelegramId(telegramUserId);
    const link = existing
      ? await this.telegram.signInState(existing.id)
      : { connected: false, phone: null as string | null };

    try {
      const user = existing
        ? await this.signInExisting(existing, widget, existing.phone ? null : link.phone)
        : await this.createFromTelegram(widget);
      return { user: publicUser(user), telegramConnected: link.connected };
    } catch (error) {
      const field = uniqueField(error);
      if (field === 'phone') throw new ConflictException(t('errors.users.phoneTaken'));
      if (field === 'telegram') throw new ConflictException(t('errors.auth.telegramTaken'));
      throw error;
    }
  }

  /** Creates the account. A taken login name is left empty so the Telegram id still signs in. */
  private async createFromTelegram(widget: TelegramWidget): Promise<User> {
    const data = {
      name: telegramDisplayName(widget),
      username: asUsername(widget.username),
      role: 'user' as const,
      passwordHash: null,
      locale: requestLocale(this.i18n),
      telegramUserId: String(widget.id),
      telegramUsername: widget.username ?? null,
    };
    try {
      return await this.users.create(data);
    } catch (error) {
      if (uniqueField(error) !== 'username' || !data.username) throw error;
      return await this.users.create({ ...data, username: null });
    }
  }

  /** Refreshes the Telegram username, and copies the phone once a session already has it. */
  private async signInExisting(existing: User, widget: TelegramWidget, phone: string | null) {
    const telegramUsername = widget.username ?? null;
    const profile = {
      phone: phone ?? undefined,
      telegramUsername: telegramUsername !== existing.telegramUsername ? telegramUsername : undefined,
    };
    const username = existing.username ? undefined : (asUsername(telegramUsername) ?? undefined);
    try {
      await this.users.updateProfile(existing.id, { ...profile, username });
    } catch (error) {
      if (uniqueField(error) !== 'username') throw error;
      await this.users.updateProfile(existing.id, profile);
    }
    return (
      (await this.users.findById(existing.id)) ?? {
        ...existing,
        phone: phone ?? existing.phone,
        telegramUsername: telegramUsername ?? existing.telegramUsername,
      }
    );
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

export type TelegramSignIn = { user: User; telegramConnected: boolean };

function publicUser(user: User): User {
  return {
    id: user.id,
    name: user.name,
    username: user.username,
    phone: user.phone,
    role: user.role,
    telegramUsername: user.telegramUsername,
    hasPassword: user.hasPassword,
  };
}

function telegramDisplayName(body: TelegramWidget): string {
  const name = [body.first_name, body.last_name]
    .map((part) => part?.trim())
    .filter((part) => part)
    .join(' ')
    .slice(0, 100);
  return name || body.username || 'Telegram';
}
