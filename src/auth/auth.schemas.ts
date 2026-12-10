import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';
import { phoneSchema } from '../telegram/telegram.schemas.js';

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, i18nIssueMessage('validation.passwordRequired')).max(1024),
    newPassword: z.string().min(8, i18nIssueMessage('validation.passwordTooShort')).max(1024),
    confirmPassword: z.string().min(1, i18nIssueMessage('validation.passwordRequired')).max(1024),
  })
  .refine((body) => body.newPassword === body.confirmPassword, {
    path: ['confirmPassword'],
    error: i18nIssueMessage('validation.passwordMismatch'),
  });

export type ChangePassword = z.infer<typeof changePasswordSchema>;

/** Fields the Telegram login widget signs. `hash` is excluded from the check string. */
export const telegramWidgetSchema = z.object({
  id: z.number().int().positive(),
  first_name: z.string().max(256),
  last_name: z.string().max(256).optional(),
  username: z.string().max(64).optional(),
  photo_url: z.string().max(512).optional(),
  auth_date: z.number().int().positive(),
  hash: z.string().regex(/^[a-f0-9]{64}$/),
});

export type TelegramWidget = z.infer<typeof telegramWidgetSchema>;

/**
 * Widget payload plus the email and phone this app asks for.
 * Those two are not part of the signature: Telegram never signs them.
 */
export const telegramLoginSchema = telegramWidgetSchema.extend({
  email: z.email(i18nIssueMessage('validation.emailInvalid')).trim().toLowerCase().optional(),
  phone: phoneSchema.optional(),
});

export type TelegramLogin = z.infer<typeof telegramLoginSchema>;
