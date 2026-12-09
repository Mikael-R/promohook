import { Module } from '@nestjs/common';
import { SessionsModule } from '../auth/sessions.module.js';
import { TelegramModule } from '../telegram/telegram.module.js';
import { UsersController } from './users.controller.js';
import { UserPolicy } from './users.policy.js';
import { UsersRepository } from './users.repository.js';
import { UsersService } from './users.service.js';

@Module({
  imports: [TelegramModule, SessionsModule],
  controllers: [UsersController],
  providers: [UsersRepository, UsersService, UserPolicy],
  exports: [UsersRepository],
})
export class UsersModule {}
