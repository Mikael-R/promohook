import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import { I18nContext, t } from '@nestjs/i18n';
import { requestLocale } from '../i18n/locale.js';
import type { Register } from '../users/users.schemas.js';
import { UsersRepository, type User } from '../users/users.repository.js';
import type { ChangePassword } from './auth.schemas.js';
import { SessionsService } from './sessions.service.js';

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
      return { id: created.id, name: created.name, email: created.email, role: created.role };
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.users.emailTaken'));
      throw error;
    }
  }

  /** The user, or null when the email or the password is wrong. */
  async verify(email: string, password: string) {
    const found = await this.users.findCredentials(email);
    const valid = await this.passwordHasher.verify(password, found?.passwordHash);
    if (!valid || !found) return null;
    if (this.passwordHasher.needsRehash(found.passwordHash)) {
      await this.users.updatePasswordHash(found.user.id, await this.passwordHasher.hash(password));
    }
    return found.user;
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
