import { z } from 'zod';

export const sendCodeSchema = z.object({
  phone: z
    .string()
    .trim()
    .transform((phone) => phone.replace(/[\s().-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Informe o telefone com DDI e DDD, ex.: +55 11 91234-5678'))
    .transform((phone) => (phone.startsWith('+') ? phone : `+${phone}`)),
});
export type SendCode = z.infer<typeof sendCodeSchema>;

export const verifyCodeSchema = z.object({
  code: z.string().trim().regex(/^\d{4,8}$/, 'O código tem só números'),
});
export type VerifyCode = z.infer<typeof verifyCodeSchema>;

export const verifyPasswordSchema = z.object({
  password: z.string().min(1, 'Informe a senha').max(256),
});
export type VerifyPassword = z.infer<typeof verifyPasswordSchema>;

export const chatIdSchema = z.string().regex(/^-?\d{1,20}$/, 'Grupo inválido');

export const listChatsQuerySchema = z.stringbool().optional().default(false);

export const keywordIdSchema = z.coerce.number().int().positive();

export const createKeywordSchema = z.object({
  keyword: z
    .string()
    .trim()
    .min(2, 'A palavra precisa ter pelo menos 2 caracteres')
    .max(100, 'A palavra pode ter no máximo 100 caracteres'),
});
export type CreateKeyword = z.infer<typeof createKeywordSchema>;
