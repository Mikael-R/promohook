import { BadRequestException, ConflictException, Injectable, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { ConfigService } from '@nestjs/config';
import { I18nContext, t } from '@nestjs/i18n';
import type { Env } from '../config/env.js';
import { requestLocale } from '../i18n/locale.js';
import { TelegramService } from '../telegram/telegram.service.js';
import type { Register } from '../users/users.schemas.js';
import { UsersRepository, type User } from '../users/users.repository.js';
import type { ChangePassword, TelegramLogin, TelegramWidget } from './auth.schemas.js';
import { SessionsService } from './sessions.service.js';
import { telegramAuthIsFresh, verifyTelegramWidget } from './telegram-widget.js';

const UNIQUE_VIOLATION = '23505';

function uniqueField(error: unknown): 'email' | 'phone' | 'telegram' | null {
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
  if (blob.includes('email')) return 'email';
  if (blob.includes('phone')) return 'phone';
  return 'telegram';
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
      if (uniqueField(error)) throw new ConflictException(t('errors.users.emailTaken'));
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
   * Checks the widget signature, then signs in.
   * A Telegram id that has no account yet creates one: email is required, password is not.
   * The phone is required until a Telegram session exists, and is stored on the user.
   * Returns `needs_profile` instead of a user when the email or the phone is still missing.
   */
  async authenticateTelegram(body: TelegramLogin): Promise<TelegramSignIn> {
    const token = this.config.get('TELEGRAM_BOT_TOKEN', { infer: true });
    if (!token || !this.telegramBotId()) throw new ServiceUnavailableException(t('errors.auth.telegramUnavailable'));
    const { email: givenEmail, phone: givenPhone, ...widget } = body;
    if (!verifyTelegramWidget(widget, token)) throw new UnauthorizedException(t('errors.auth.telegramInvalid'));
    if (!telegramAuthIsFresh(body.auth_date)) throw new UnauthorizedException(t('errors.auth.telegramExpired'));

    const telegramUserId = String(body.id);
    const existing = await this.users.findByTelegramId(telegramUserId);
    const link = existing
      ? await this.telegram.signInState(existing.id)
      : { connected: false, phone: null as string | null };
    const email = existing?.email ?? givenEmail;
    const phone = givenPhone ?? existing?.phone ?? link.phone;
    const missing: Array<'email' | 'phone'> = [];
    if (!email) missing.push('email');
    if (!link.connected && !phone) missing.push('phone');
    if (missing.length > 0 || !email) return { status: 'needs_profile', missing };

    try {
      const user = existing
        ? await this.signInExisting(existing, widget, email, givenPhone ?? (!existing.phone ? link.phone : null))
        : await this.users.create({
            name: telegramDisplayName(widget),
            email,
            phone,
            role: 'user',
            passwordHash: null,
            locale: requestLocale(this.i18n),
            telegramUserId,
            telegramUsername: widget.username ?? null,
          });
      return { status: 'ready', user: publicUser(user), telegramConnected: link.connected };
    } catch (error) {
      const field = uniqueField(error);
      if (field === 'email') throw new ConflictException(t('errors.users.emailTaken'));
      if (field === 'phone') throw new ConflictException(t('errors.users.phoneTaken'));
      if (field === 'telegram') throw new ConflictException(t('errors.auth.telegramTaken'));
      throw error;
    }
  }

  /** Fills the email or phone the account still lacks, and refreshes the Telegram username. */
  private async signInExisting(existing: User, widget: TelegramWidget, email: string, phone: string | null) {
    await this.users.updateProfile(existing.id, {
      email: existing.email ? undefined : email,
      phone: phone ?? undefined,
      telegramUsername: widget.username && widget.username !== existing.telegramUsername ? widget.username : undefined,
    });
    return (await this.users.findById(existing.id)) ?? { ...existing, email, phone: phone ?? existing.phone, telegramUsername: widget.username ?? existing.telegramUsername };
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

export type TelegramSignIn =
  | { status: 'needs_profile'; missing: Array<'email' | 'phone'> }
  | { status: 'ready'; user: User; telegramConnected: boolean };

function publicUser(user: User): User {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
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
