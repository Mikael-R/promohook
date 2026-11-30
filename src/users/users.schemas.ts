import { z } from 'zod';

export const userIdSchema = z.coerce.number().int().positive();

const name = z.string().trim().min(1, 'Informe o nome').max(100, 'O nome pode ter no máximo 100 caracteres');
const email = z.email('E-mail inválido').trim().toLowerCase();
const password = z.string().min(8, 'A senha precisa ter pelo menos 8 caracteres').max(1024);
const role = z.enum(['admin', 'user']);

export const createUserSchema = z.object({ name, email, password, role: role.default('user') });
export type CreateUser = z.infer<typeof createUserSchema>;

/** Public sign-up. Role is never accepted: new accounts are always regular users. */
export const registerSchema = z.object({ name, email, password });
export type Register = z.infer<typeof registerSchema>;

export const updateUserSchema = z
  .object({ name, email, password, role })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, 'Informe ao menos um campo para atualizar');
export type UpdateUser = z.infer<typeof updateUserSchema>;
