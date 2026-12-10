import { PasswordHasher } from '@nestjs/authentication';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { z } from 'zod';
import { AppConfigModule } from './config/config.module.js';
import { DatabaseModule } from './db/database.module.js';
import { UsersRepository } from './users/users.repository.js';

const adminSchema = z.object({
  ADMIN_NAME: z.string().min(1).default('Administrador'),
  ADMIN_USERNAME: z
    .string()
    .trim()
    .toLowerCase()
    .min(3)
    .max(32)
    .regex(/^[a-z0-9_]+$/),
  ADMIN_PASSWORD: z.string(),
});

@Module({ imports: [AppConfigModule, DatabaseModule], providers: [UsersRepository] })
class SeedModule { }

async function seed() {
  const app = await NestFactory.createApplicationContext(SeedModule, { logger: ['error', 'warn'] });
  try {
    const env = adminSchema.parse(process.env);
    const admin = await app.get(UsersRepository).upsert({
      name: env.ADMIN_NAME,
      username: env.ADMIN_USERNAME,
      passwordHash: await new PasswordHasher().hash(env.ADMIN_PASSWORD),
      role: 'admin',
    });
    console.log(`Admin pronto: ${admin.username} (id ${admin.id})`);
  } finally {
    await app.close();
  }
}
await seed();
