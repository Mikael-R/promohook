import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),

  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().positive().default(5432),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string().min(1),
  DB_NAME: z.string().min(1),
  DB_SSL: z.stringbool().default(false),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET precisa ter pelo menos 32 caracteres'),
  JWT_TTL: z.string().default('8h'),

  // https://my.telegram.org > API development tools. Without them the Telegram page stays disabled.
  TELEGRAM_API_ID: z.preprocess((value) => value || undefined, z.coerce.number().int().positive().optional()),
  TELEGRAM_API_HASH: z.preprocess((value) => value || undefined, z.string().optional()),
  // From @BotFather. The alerts come from this bot; without it the Telegram page stays disabled too.
  TELEGRAM_BOT_TOKEN: z.preprocess((value) => value || undefined, z.string().optional()),
});

export type Env = z.infer<typeof envSchema>;
