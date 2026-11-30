import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
import { t } from '@nestjs/i18n';
import { errors } from 'telegram';

const REVOKED = new Set([
  'AUTH_KEY_UNREGISTERED',
  'AUTH_KEY_INVALID',
  'AUTH_KEY_DUPLICATED',
  'SESSION_REVOKED',
  'SESSION_EXPIRED',
  'USER_DEACTIVATED',
  'USER_DEACTIVATED_BAN',
]);

const MESSAGES = {
  PHONE_NUMBER_INVALID: 'errors.telegram.phoneInvalid',
  PHONE_NUMBER_BANNED: 'errors.telegram.phoneBanned',
  PHONE_NUMBER_FLOOD: 'errors.telegram.phoneFlood',
  PHONE_CODE_INVALID: 'errors.telegram.codeInvalid',
  PHONE_CODE_EMPTY: 'errors.telegram.codeEmpty',
  PASSWORD_HASH_INVALID: 'errors.telegram.passwordInvalid',
  API_ID_INVALID: 'errors.telegram.apiInvalid',
} as const;

export function rpcErrorMessage(error: unknown) {
  return error instanceof errors.RPCError ? error.errorMessage : undefined;
}

/** The session was terminated (from the phone, for instance): only signing in again brings it back. */
export function isSessionRevoked(error: unknown) {
  const message = rpcErrorMessage(error);
  return message !== undefined && REVOKED.has(message);
}

/** Known Telegram errors as 4xx answers; anything else is rethrown. */
export function toHttpError(error: unknown): never {
  if (error instanceof errors.FloodWaitError) {
    const minutes = Math.max(1, Math.ceil(error.seconds / 60));
    throw new HttpException(
      t('errors.telegram.floodWait', { args: { count: minutes } }),
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  const message = rpcErrorMessage(error);
  if (message && message in MESSAGES) throw new BadRequestException(t(MESSAGES[message as keyof typeof MESSAGES]));
  throw error;
}
