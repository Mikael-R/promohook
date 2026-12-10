import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthenticationContext, PasswordHasher } from '@nestjs/authentication';
import { I18nContext, t } from '@nestjs/i18n';
import { sessionId } from '../auth/session-id.js';
import { SessionsService } from '../auth/sessions.service.js';
import { requestLocale } from '../i18n/locale.js';
import { TelegramService, type TelegramConnection } from '../telegram/telegram.service.js';
import type { CreateUser, UpdateUser } from './users.schemas.js';
import { UsersRepository, type User, type UserDetails } from './users.repository.js';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(error) === UNIQUE_VIOLATION || code((error as { cause?: unknown })?.cause) === UNIQUE_VIOLATION;
}

/** An external account the user linked, one per service. */
export type UserConnection = { service: 'telegram' } & TelegramConnection;

export interface ManagedUser extends UserDetails {
  connections: UserConnection[];
}

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
    private readonly sessions: SessionsService,
    private readonly context: AuthenticationContext,
    private readonly telegram: TelegramService,
    private readonly i18n: I18nContext,
  ) {}

  async list() {
    return this.withConnections(await this.users.list());
  }

  async create({ password, ...data }: CreateUser): Promise<ManagedUser> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      return {
        ...(await this.users.create({ ...data, passwordHash, locale: requestLocale(this.i18n) })),
        connections: [],
      };
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.users.usernameTaken'));
      throw error;
    }
  }

  async update(actor: User, id: number, { password, ...data }: UpdateUser) {
    if (actor.id === id && data.role && data.role !== 'admin') {
      throw new BadRequestException(t('errors.users.cannotDemoteSelf'));
    }
    const changes = password ? { ...data, passwordHash: await this.passwordHasher.hash(password) } : data;
    let user: UserDetails | null;
    try {
      user = await this.users.update(id, changes);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException(t('errors.users.usernameTaken'));
      throw error;
    }
    if (!user) throw new NotFoundException(t('errors.users.notFound'));
    if (password) {
      const except = actor.id === id ? sessionId(this.context.session) : null;
      await this.sessions.revokeAll(id, except);
    }
    const [updated] = await this.withConnections([user]);
    return updated;
  }

  async delete(actor: User, id: number) {
    if (actor.id === id) throw new BadRequestException(t('errors.users.cannotDeleteSelf'));
    if (!(await this.users.delete(id))) throw new NotFoundException(t('errors.users.notFound'));
  }

  private async withConnections(users: UserDetails[]): Promise<ManagedUser[]> {
    const telegram = await this.telegram.connections(users.map(({ id }) => id));
    return users.map((user) => {
      const connections: UserConnection[] = [];
      const account = telegram.get(user.id);
      if (account) connections.push({ service: 'telegram', ...account });
      return { ...user, connections };
    });
  }
}
