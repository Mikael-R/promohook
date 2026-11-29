import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DrizzleModule } from '@nestjs/drizzle';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import { migrate } from 'drizzle-orm/node-postgres/migrator';
import type { Env } from '../config/env.js';

export type Database = NodePgDatabase;

@Module({
  imports: [
    DrizzleModule.forRootAsync({
      inject: [ConfigService],
      useFactory: async (config: ConfigService<Env, true>) => {
        const db = drizzle({
          connection: {
            host: config.get('DB_HOST', { infer: true }),
            port: config.get('DB_PORT', { infer: true }),
            user: config.get('DB_USER', { infer: true }),
            password: config.get('DB_PASSWORD', { infer: true }),
            database: config.get('DB_NAME', { infer: true }),
            ssl: config.get('DB_SSL', { infer: true }) ? { rejectUnauthorized: false } : false,
          },
        });
        await migrate(db, { migrationsFolder: join(import.meta.dirname, '..', '..', 'drizzle') });
        return { db };
      },
    }),
  ],
})
export class DatabaseModule {}
