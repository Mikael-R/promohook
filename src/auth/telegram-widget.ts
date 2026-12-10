import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import type { TelegramWidget } from './auth.schemas.js';

const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const CLOCK_SKEW_MS = 60_000;

/**
 * Confirms the login widget payload was signed with the bot token.
 * https://core.telegram.org/widgets/login#checking-authorization
 */
export function verifyTelegramWidget(payload: TelegramWidget, botToken: string): boolean {
  const { hash, ...fields } = payload;
  const check = Object.entries(fields)
    .filter((entry): entry is [string, string | number] => entry[1] !== undefined)
    .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  const secret = createHash('sha256').update(botToken).digest();
  const digest = createHmac('sha256', secret).update(check).digest();
  const received = Buffer.from(hash, 'hex');
  return received.length === digest.length && timingSafeEqual(received, digest);
}

/** True when `auth_date` is recent enough to accept. */
export function telegramAuthIsFresh(authDateSeconds: number, now = Date.now()): boolean {
  const age = now - authDateSeconds * 1000;
  return age <= MAX_AGE_MS && age >= -CLOCK_SKEW_MS;
}
