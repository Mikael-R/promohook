import { i18nIssueMessage } from '@nestjs/i18n';
import { z } from 'zod';

export const phoneSchema = z
  .string()
  .trim()
  .transform((phone) => phone.replace(/[\s().-]/g, ''))
  .pipe(z.string().regex(/^\+?\d{8,15}$/, i18nIssueMessage('validation.phoneInvalid')))
  .transform((phone) => (phone.startsWith('+') ? phone : `+${phone}`));

export const sendCodeSchema = z.object({
  phone: phoneSchema,
});
export type SendCode = z.infer<typeof sendCodeSchema>;

export const verifyCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{4,8}$/, i18nIssueMessage('validation.codeDigits')),
});
export type VerifyCode = z.infer<typeof verifyCodeSchema>;

export const verifyPasswordSchema = z.object({
  password: z.string().min(1, i18nIssueMessage('validation.passwordRequired')).max(256),
});
export type VerifyPassword = z.infer<typeof verifyPasswordSchema>;

export const chatIdSchema = z.string().regex(/^-?\d{1,20}$/, i18nIssueMessage('validation.chatInvalid'));

export const listChatsQuerySchema = z.stringbool().optional().default(false);

export const keywordIdSchema = z.coerce.number().int().positive();

export const createKeywordSchema = z.object({
  keyword: z
    .string()
    .trim()
    .min(2, i18nIssueMessage('validation.keywordTooShort'))
    .max(100, i18nIssueMessage('validation.keywordTooLong')),
});
export type CreateKeyword = z.infer<typeof createKeywordSchema>;
