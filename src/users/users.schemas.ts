import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';

export const userIdSchema = z.coerce.number().int().positive();

export const localeSchema = z.object({ locale: z.enum(['en', 'pt']) });
export type LocaleInput = z.infer<typeof localeSchema>;

const name = z
  .string()
  .trim()
  .min(1, i18nIssueMessage('validation.nameRequired'))
  .max(100, i18nIssueMessage('validation.nameTooLong'));
const email = z.email(i18nIssueMessage('validation.emailInvalid')).trim().toLowerCase();
const password = z.string().min(8, i18nIssueMessage('validation.passwordTooShort')).max(1024);
const role = z.enum(['admin', 'user']);

export const createUserSchema = z.object({ name, email, password, role: role.default('user') });
export type CreateUser = z.infer<typeof createUserSchema>;

/** Public sign-up. Role is never accepted: new accounts are always regular users. */
export const registerSchema = z.object({ name, email, password });
export type Register = z.infer<typeof registerSchema>;

export const updateUserSchema = z
  .object({ name, email, password, role })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, i18nIssueMessage('validation.updateEmpty'));
export type UpdateUser = z.infer<typeof updateUserSchema>;
