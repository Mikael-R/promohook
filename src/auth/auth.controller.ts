import { Body, Controller, Get, HttpCode, Patch, Post, Req, UnauthorizedException } from '@nestjs/common';
import { CurrentSession, CurrentUser, Public, TokenService, type JwtClaims } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { i18nIssueMessage, t } from '@nestjs/i18n';
import type { Request } from 'express';
import { z } from 'zod';
import type { User } from '../users/users.repository.js';
import { localeSchema, registerSchema, type LocaleInput, type Register } from '../users/users.schemas.js';
import { changePasswordSchema, telegramLoginSchema, type ChangePassword, type TelegramLogin } from './auth.schemas.js';
import { CredentialsService } from './credentials.service.js';
import { sessionId } from './session-id.js';
import { SessionsService, type ClientMeta } from './sessions.service.js';

const signInSchema = z.object({
  email: z.email(i18nIssueMessage('validation.emailInvalid')).trim(),
  password: z.string().min(1, i18nIssueMessage('validation.passwordRequired')).max(1024),
});
type SignIn = z.infer<typeof signInSchema>;

function clientOf(request: Request): ClientMeta {
  const header = request.headers['user-agent'];
  const userAgent = typeof header === 'string' ? header.trim().slice(0, 512) : '';
  const ip = (request.ip || request.socket?.remoteAddress || '').replace(/^::ffff:/, '').slice(0, 64);
  return { userAgent: userAgent || null, ip: ip || null };
}

@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
    private readonly sessions: SessionsService,
  ) {}

  @Public()
  @Post('register')
  async register(@Body({ schema: registerSchema }) body: Register, @Req() request: Request) {
    const user = await this.credentials.register(body);
    return this.issue(user, request);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: signInSchema }) body: SignIn, @Req() request: Request) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException(t('errors.auth.invalidCredentials'));
    return this.issue(user, request);
  }

  /** Whether the Telegram login button can be shown, and the bot id the widget needs. */
  @Public()
  @Get('telegram')
  telegram() {
    const botId = this.credentials.telegramBotId();
    return { enabled: botId !== null, botId };
  }

  /**
   * Signs in with the Telegram widget. Creates the account when that Telegram has none.
   * Without an email, or without a phone while Telegram is not connected yet, answers
   * `needs_profile` and creates nothing.
   */
  @Public()
  @Post('telegram')
  @HttpCode(200)
  async signInWithTelegram(@Body({ schema: telegramLoginSchema }) body: TelegramLogin, @Req() request: Request) {
    const result = await this.credentials.authenticateTelegram(body);
    if (result.status === 'needs_profile') return result;
    return {
      status: 'ok' as const,
      telegramConnected: result.telegramConnected,
      ...(await this.issue(result.user, request, 'telegram')),
    };
  }

  @Get('me')
  @Can.Anyone()
  me(@CurrentUser() user: User) {
    return user;
  }

  /** Remembers the language picked in the app, including for Telegram alerts. */
  @Patch('locale')
  @HttpCode(204)
  @Can.Anyone()
  async setLocale(@CurrentUser() user: User, @Body({ schema: localeSchema }) body: LocaleInput) {
    await this.credentials.setLocale(user.id, body.locale);
  }

  /** Active sign-ins, and the recent login history. */
  @Get('sessions')
  @Can.Anyone()
  listSessions(@CurrentUser() user: User, @CurrentSession() session: JwtClaims) {
    return this.sessions.list(user.id, sessionId(session));
  }

  /** Ends every sign-in, including this one. */
  @Post('sessions/revoke-all')
  @HttpCode(204)
  @Can.Anyone()
  async revokeAll(@CurrentUser() user: User) {
    await this.sessions.revokeAll(user.id);
  }

  /** Ends the sign-in of this token. */
  @Post('logout')
  @HttpCode(204)
  @Can.Anyone()
  async logout(@CurrentUser() user: User, @CurrentSession() session: JwtClaims) {
    const id = sessionId(session);
    if (id) await this.sessions.revoke(id, user.id);
  }

  @Post('password')
  @HttpCode(204)
  @Can.Anyone()
  async changePassword(
    @CurrentUser() user: User,
    @CurrentSession() session: JwtClaims,
    @Body({ schema: changePasswordSchema }) body: ChangePassword,
  ) {
    await this.credentials.changePassword(user.id, body, sessionId(session));
  }

  private async issue(user: User, request: Request, method: 'password' | 'telegram' = 'password') {
    const id = await this.sessions.open(user.id, clientOf(request));
    const { accessToken, expiresIn } = await this.tokens.issue(String(user.id), {
      method,
      claims: { sid: id },
    });
    return { accessToken, expiresIn, user };
  }
}
