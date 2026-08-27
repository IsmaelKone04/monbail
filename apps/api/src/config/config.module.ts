import { Global, Module } from '@nestjs/common';
import { ConfigModule as NestConfigModule, ConfigService } from '@nestjs/config';
import { validateEnv, type Env } from './env.schema.js';

/**
 * Service de configuration typé : `config.get('DATABASE_URL')` renvoie un `string`,
 * `config.get('API_PORT')` un `number`, etc.
 */
export class AppConfigService {
  constructor(private readonly inner: ConfigService<Env, true>) {}

  get<K extends keyof Env>(key: K): Env[K] {
    return this.inner.get(key, { infer: true });
  }

  get isProduction(): boolean {
    return this.get('NODE_ENV') === 'production';
  }

  get corsOrigins(): string[] {
    return this.get('CORS_ORIGINS')
      .split(',')
      .map((o) => o.trim())
      .filter(Boolean);
  }
}

@Global()
@Module({
  imports: [
    NestConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
  ],
  providers: [
    {
      provide: AppConfigService,
      useFactory: (inner: ConfigService<Env, true>) => new AppConfigService(inner),
      inject: [ConfigService],
    },
  ],
  exports: [AppConfigService],
})
export class AppConfigModule {}
