import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PasswordHasher } from '@nestjs/authentication';
import type { CreateUser, UpdateUser } from './users.schemas.js';
import { UsersRepository, type User } from './users.repository.js';

const UNIQUE_VIOLATION = '23505';

function isUniqueViolation(error: unknown): boolean {
  const code = (e: unknown) => (e as { code?: unknown } | null)?.code;
  return code(error) === UNIQUE_VIOLATION || code((error as { cause?: unknown })?.cause) === UNIQUE_VIOLATION;
}

@Injectable()
export class UsersService {
  constructor(
    private readonly users: UsersRepository,
    private readonly passwordHasher: PasswordHasher,
  ) {}

  list() {
    return this.users.list();
  }

  async create({ password, ...data }: CreateUser) {
    const passwordHash = await this.passwordHasher.hash(password);
    try {
      return await this.users.create({ ...data, passwordHash });
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe um usuário com este e-mail');
      throw error;
    }
  }

  async update(actor: User, id: number, { password, ...data }: UpdateUser) {
    if (actor.id === id && data.role && data.role !== 'admin') {
      throw new BadRequestException('Você não pode remover seu próprio acesso de administrador');
    }
    const changes = password ? { ...data, passwordHash: await this.passwordHasher.hash(password) } : data;
    try {
      const user = await this.users.update(id, changes);
      if (!user) throw new NotFoundException('Usuário não encontrado');
      return user;
    } catch (error) {
      if (isUniqueViolation(error)) throw new ConflictException('Já existe um usuário com este e-mail');
      throw error;
    }
  }

  async delete(actor: User, id: number) {
    if (actor.id === id) throw new BadRequestException('Você não pode excluir a si mesmo');
    if (!(await this.users.delete(id))) throw new NotFoundException('Usuário não encontrado');
  }
}
