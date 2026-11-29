import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post } from '@nestjs/common';
import { CurrentUser } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { UserPolicy } from './users.policy.js';
import type { User } from './users.repository.js';
import {
  createUserSchema,
  updateUserSchema,
  userIdSchema,
  type CreateUser,
  type UpdateUser,
} from './users.schemas.js';
import { UsersService } from './users.service.js';

@Controller('users')
@Can(UserPolicy, 'manage')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list() {
    return this.users.list();
  }

  @Post()
  create(@Body({ schema: createUserSchema }) body: CreateUser) {
    return this.users.create(body);
  }

  @Patch(':id')
  update(
    @CurrentUser() actor: User,
    @Param('id', { schema: userIdSchema }) id: number,
    @Body({ schema: updateUserSchema }) body: UpdateUser,
  ) {
    return this.users.update(actor, id, body);
  }

  @Delete(':id')
  @HttpCode(204)
  delete(@CurrentUser() actor: User, @Param('id', { schema: userIdSchema }) id: number) {
    return this.users.delete(actor, id);
  }
}
