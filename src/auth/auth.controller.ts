import { Body, Controller, Get, HttpCode, Post, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, Public, TokenService } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { z } from 'zod';
import type { User } from '../users/users.repository.js';
import { registerSchema, type Register } from '../users/users.schemas.js';
import { CredentialsService } from './credentials.service.js';

const signInSchema = z.object({
  email: z.email().trim(),
  password: z.string().min(1).max(1024),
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
    if (!user) throw new UnauthorizedException('E-mail ou senha inválidos');
    const { accessToken, expiresIn } = await this.tokens.issue(String(user.id), { method: 'password' });
    return { accessToken, expiresIn, user };
  }

  @Get('me')
  @Can.Anyone()
  me(@CurrentUser() user: User) {
    return user;
  }
}
