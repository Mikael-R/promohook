import { PasswordHasher } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './db/database.module.js';
import { UsersModule } from './users/users.module.js';
import { UsersRepository } from './users/users.repository.js';

const adminSchema = z.object({
  ADMIN_NAME: z.string().min(1).default('Administrador'),
  ADMIN_EMAIL: z.email(),
  ADMIN_PASSWORD: z.string(),
});

@Module({ imports: [AppConfigModule, DatabaseModule, UsersModule] })
class SeedModule { }

async function seed() {
  const app = await NestFactory.createApplicationContext(SeedModule, { logger: ['error', 'warn'] });
  try {
    const env = adminSchema.parse(process.env);
    const admin = await app.get(UsersRepository).upsert({
      name: env.ADMIN_NAME,
      email: env.ADMIN_EMAIL,
      passwordHash: await new PasswordHasher().hash(env.ADMIN_PASSWORD),
      role: 'admin',
    });
    console.log(`Admin pronto: ${admin.email} (id ${admin.id})`);
  } finally {
    await app.close();
  }
}
await seed();
