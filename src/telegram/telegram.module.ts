import { Module } from '@nestjs/common';
import { SessionCipher } from './session-cipher.js';
import { TelegramBot } from './telegram-bot.service.js';
import { TelegramClients } from './telegram-clients.service.js';
import { TelegramLoginService } from './telegram-login.service.js';
import { TelegramController } from './telegram.controller.js';
import { TelegramRepository } from './telegram.repository.js';
import { TelegramService } from './telegram.service.js';

@Module({
  controllers: [TelegramController],
  providers: [TelegramRepository, SessionCipher, TelegramBot, TelegramClients, TelegramLoginService, TelegramService],
  exports: [TelegramService],
})
export class TelegramModule {}
