import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { Module } from '@nestjs/common';
import { APP_PIPE } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import {
  AcceptLanguageLocaleResolver,
  HeaderLocaleResolver,
  I18nModule,
  I18nStandardSchemaValidationPipe,
  JsonI18nLoader,
} from '@nestjs/i18n';
import { createObserveModule } from '@nestjs/observe';
import { ServeStaticModule } from '@nestjs/serve-static';
import { AuthModule } from './auth/auth.module.js';
import './i18n/translations.js';
import { AppConfigModule } from './config/config.module.js';
import type { Env } from './config/env.js';
import { DatabaseModule } from './db/database.module.js';
import { HealthModule } from './health/health.module.js';
import { TelegramModule } from './telegram/telegram.module.js';
import { UsersModule } from './users/users.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

const webDist = join(import.meta.dirname, '..', 'web', 'dist');

@Module({
  imports: [
    // Distributed tracing, auto-correlated logs, request/job metrics, error
    // telemetry, alarms, and more — out of the box. Sign up at https://observe.nestjs.com
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? '',
      appSecret: process.env.OBSERVE_APP_SECRET ?? '',
      runtimeMetrics: !process.versions?.['webcontainer'],
      serviceId: 'promohook',
      http: { ignore: ['/health', '/ready'] },
    }),
    I18nModule.forRoot({
      defaultLocale: 'pt',
      supportedLocales: ['en', 'pt'],
      loader: new JsonI18nLoader({ path: join(import.meta.dirname, 'i18n') }),
      resolvers: [new HeaderLocaleResolver('x-lang'), new AcceptLanguageLocaleResolver()],
    }),
    AppConfigModule,
    DatabaseModule,
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        accessToken: {
          key: config.get('JWT_SECRET', { infer: true }),
          ttl: config.get('JWT_TTL', { infer: true }),
        },
        refreshToken: false,
      }),
    }),
    AuthorizationModule.forRoot(),
    AuthModule,
    UsersModule,
    TelegramModule,
    HealthModule,
    // In development the Vite dev server serves the front end.
    ...(existsSync(webDist)
      ? [ServeStaticModule.forRoot({ rootPath: webDist, exclude: ['/api/{*path}', '/health', '/ready'] })]
      : []),
  ],
  providers: [{ provide: APP_PIPE, useValue: new I18nStandardSchemaValidationPipe() }],
})
export class AppModule {}
