import { Body, Controller, Get, HttpCode, Patch, Post, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { i18nIssueMessage, t } from '@nestjs/i18n';
import { z } from 'zod';
import type { User } from '../users/users.repository.js';
import { localeSchema, registerSchema, type LocaleInput, type Register } from '../users/users.schemas.js';
import { CredentialsService } from './credentials.service.js';

const signInSchema = z.object({
  email: z.email(i18nIssueMessage('validation.emailInvalid')).trim(),
  password: z.string().min(1, i18nIssueMessage('validation.passwordRequired')).max(1024),
});
type SignIn = z.infer<typeof signInSchema>;

@Controller('auth')
export class AuthController {
  constructor(
    private readonly credentials: CredentialsService,
    private readonly tokens: TokenService,
  ) {}

  @Public()
  @Post('register')
  async register(@Body({ schema: registerSchema }) body: Register) {
    const user = await this.credentials.register(body);
    const { accessToken, expiresIn } = await this.tokens.issue(String(user.id), { method: 'password' });
    return { accessToken, expiresIn, user };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body({ schema: signInSchema }) body: SignIn) {
    const user = await this.credentials.verify(body.email, body.password);
    if (!user) throw new UnauthorizedException(t('errors.auth.invalidCredentials'));
    const { accessToken, expiresIn } = await this.tokens.issue(String(user.id), { method: 'password' });
    return { accessToken, expiresIn, user };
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
}
