import { BadRequestException, HttpException, HttpStatus } from '@nestjs/common';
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

const MESSAGES: Record<string, string> = {
  PHONE_NUMBER_INVALID: 'Número de telefone inválido. Use o formato internacional, ex.: +55 11 91234-5678',
  PHONE_NUMBER_BANNED: 'Este número está banido do Telegram',
  PHONE_NUMBER_FLOOD: 'Muitas tentativas com este número. Tente mais tarde',
  PHONE_CODE_INVALID: 'Código inválido',
  PHONE_CODE_EMPTY: 'Informe o código',
  PASSWORD_HASH_INVALID: 'Senha incorreta',
  API_ID_INVALID: 'TELEGRAM_API_ID ou TELEGRAM_API_HASH inválidos',
};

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
      `O Telegram bloqueou novas tentativas por ${minutes} min. Tente de novo depois`,
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
  const message = rpcErrorMessage(error);
  if (message && MESSAGES[message]) throw new BadRequestException(MESSAGES[message]);
  throw error;
}
