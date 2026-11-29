import { ConfigModule } from '@nestjs/config';
import { envSchema } from './env.js';

export const AppConfigModule = ConfigModule.forRoot({
  isGlobal: true,
  validationSchema: envSchema,
});
