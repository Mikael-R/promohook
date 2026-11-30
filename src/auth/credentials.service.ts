import { ConflictException, Injectable } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { Register } from '../users/users.schemas.js';
import { UsersRepository, type User } from '../users/users.repository.js';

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
  ) {}

  /** Creates a regular user. A duplicate email is a 409. */
  async register({ name, email, password }: Register): Promise<User> {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      const created = await this.users.create({ name, email, role: 'user', passwordHash });
      return { id: created.id, name: created.name, email: created.email, role: created.role };
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe um usuário com este e-mail');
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
}
