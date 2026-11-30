import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import type { User } from '../users/users.repository.js';
import { TelegramLoginService } from './telegram-login.service.js';
import {
  chatIdSchema,
  createKeywordSchema,
  keywordIdSchema,
  listChatsQuerySchema,
  sendCodeSchema,
  verifyCodeSchema,
  verifyPasswordSchema,
  type CreateKeyword,
  type SendCode,
  type VerifyCode,
  type VerifyPassword,
} from './telegram.schemas.js';
import { TelegramService } from './telegram.service.js';

/**
 * The photo URLs do not include the account, so a cached response would show
 * the previous account's picture after a sign-out.
 */
const PHOTO_HEADERS = { 'Cache-Control': 'private, no-store' };

/** Each user manages only their own Telegram account, chats and keywords. */
@Controller('telegram')
@Can.Anyone()
export class TelegramController {
  constructor(
    private readonly telegram: TelegramService,
    private readonly login: TelegramLoginService,
  ) {}

  @Get()
  status(@CurrentUser() user: User) {
    return this.telegram.status(user.id);
  }

  @Post('login/code')
  @HttpCode(200)
  sendCode(@CurrentUser() user: User, @Body({ schema: sendCodeSchema }) body: SendCode) {
    return this.telegram.sendCode(user.id, body.phone);
  }

  /** Answers the next step: the 2FA password, or null when the account is connected. */
  @Post('login/verify')
  @HttpCode(200)
  async verifyCode(@CurrentUser() user: User, @Body({ schema: verifyCodeSchema }) body: VerifyCode) {
    return { next: await this.login.verifyCode(user.id, body.code) };
  }

  @Post('login/password')
  @HttpCode(204)
  verifyPassword(@CurrentUser() user: User, @Body({ schema: verifyPasswordSchema }) body: VerifyPassword) {
    return this.login.verifyPassword(user.id, body.password);
  }

  @Delete('login')
  @HttpCode(204)
  cancelLogin(@CurrentUser() user: User) {
    return this.login.cancel(user.id);
  }

  @Delete('account')
  @HttpCode(204)
  disconnect(@CurrentUser() user: User) {
    return this.telegram.disconnect(user.id);
  }

  @Get('account/photo')
  async accountPhoto(@CurrentUser() user: User) {
    const photo = await this.telegram.accountPhoto(user.id);
    if (!photo) return new Response(null, { status: 404, headers: PHOTO_HEADERS });
    return new Response(new Uint8Array(photo), {
      headers: { ...PHOTO_HEADERS, 'Content-Type': 'image/jpeg' },
    });
  }

  @Post('test')
  @HttpCode(204)
  sendTest(@CurrentUser() user: User) {
    return this.telegram.sendTest(user.id);
  }

  @Get('chats')
  listChats(@CurrentUser() user: User, @Query('refresh', { schema: listChatsQuerySchema }) refresh: boolean) {
    return this.telegram.listChats(user.id, refresh);
  }

  @Get('chats/:chatId/photo')
  async chatPhoto(@CurrentUser() user: User, @Param('chatId', { schema: chatIdSchema }) chatId: string) {
    const photo = await this.telegram.chatPhoto(user.id, chatId);
    if (!photo) return new Response(null, { status: 404, headers: PHOTO_HEADERS });
    return new Response(new Uint8Array(photo), {
      headers: { ...PHOTO_HEADERS, 'Content-Type': 'image/jpeg' },
    });
  }

  @Put('chats/:chatId/monitor')
  @HttpCode(204)
  monitorChat(@CurrentUser() user: User, @Param('chatId', { schema: chatIdSchema }) chatId: string) {
    return this.telegram.monitorChat(user.id, chatId);
  }

  @Delete('chats/:chatId/monitor')
  @HttpCode(204)
  unmonitorChat(@CurrentUser() user: User, @Param('chatId', { schema: chatIdSchema }) chatId: string) {
    return this.telegram.unmonitorChat(user.id, chatId);
  }

  @Get('keywords')
  listKeywords(@CurrentUser() user: User) {
    return this.telegram.listKeywords(user.id);
  }

  @Post('keywords')
  addKeyword(@CurrentUser() user: User, @Body({ schema: createKeywordSchema }) body: CreateKeyword) {
    return this.telegram.addKeyword(user.id, body.keyword);
  }

  @Delete('keywords/:id')
  @HttpCode(204)
  removeKeyword(@CurrentUser() user: User, @Param('id', { schema: keywordIdSchema }) id: number) {
    return this.telegram.removeKeyword(user.id, id);
  }
}
