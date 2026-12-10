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
export const usernameSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, i18nIssueMessage('validation.usernameTooShort'))
  .max(32, i18nIssueMessage('validation.usernameTooLong'))
  .regex(/^[a-z0-9_]+$/, i18nIssueMessage('validation.usernameInvalid'));

/** A Telegram @username that can also be the login name, or null when it cannot. */
export function asUsername(value: string | null | undefined): string | null {
  if (!value) return null;
  const username = value.trim().toLowerCase();
  return /^[a-z0-9_]{3,32}$/.test(username) ? username : null;
}

const password = z.string().min(8, i18nIssueMessage('validation.passwordTooShort')).max(1024);
const role = z.enum(['admin', 'user']);

export const createUserSchema = z.object({ name, username: usernameSchema, password, role: role.default('user') });
export type CreateUser = z.infer<typeof createUserSchema>;

/** Public sign-up. Role is never accepted: new accounts are always regular users. */
export const registerSchema = z.object({ name, username: usernameSchema, password });
export type Register = z.infer<typeof registerSchema>;

export const updateUserSchema = z
  .object({ name, username: usernameSchema, password, role })
  .partial()
  .refine((changes) => Object.keys(changes).length > 0, i18nIssueMessage('validation.updateEmpty'));
export type UpdateUser = z.infer<typeof updateUserSchema>;
