import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';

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
