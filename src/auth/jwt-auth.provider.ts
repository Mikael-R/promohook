import { Injectable } from '@nestjs/common';
import { AuthenticationError, AuthenticationRegistry, JwtBearerProvider, type JwtClaims } from '@nestjs/authentication';
import { t } from '@nestjs/i18n';
import { UsersRepository, type User } from '../users/users.repository.js';
import { sessionId } from './session-id.js';
import { SessionsService } from './sessions.service.js';

declare module '@nestjs/authentication' {
  interface AuthenticationTypes {
    user: User;
    refreshTokens: false;
  }
}

@Injectable()
export class JwtAuth extends JwtBearerProvider<User> {
  constructor(
    private readonly users: UsersRepository,
    private readonly sessions: SessionsService,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  async validate(claims: JwtClaims) {
    const userId = Number(claims.sub);
    if (!claims.sub || !Number.isInteger(userId) || userId <= 0) return null;
    const user = await this.users.findById(userId);
    if (!user) return null;
    const sid = sessionId(claims);
    if (!sid || !(await this.sessions.touchIfActive(sid, user.id))) {
      throw new AuthenticationError(t('errors.auth.sessionEnded'));
    }
    return user;
  }
}
