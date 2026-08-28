import { Module } from '@nestjs/common';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule, AppConfigService } from '../../config/config.module.js';
import {
  RedisThrottlerStorage,
  RedisThrottlerStorageModule,
} from './redis-throttler.storage.js';

/**
 * Configuration de la limitation de débit. Un seul « throttler » global
 * (`default`) est déclaré ; les routes sensibles le resserrent localement avec
 * `@Throttle({ default: { limit, ttl } })`.
 */
@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      imports: [AppConfigModule, RedisThrottlerStorageModule],
      inject: [AppConfigService, RedisThrottlerStorage],
      useFactory: (config: AppConfigService, storage: RedisThrottlerStorage) => ({
        throttlers: [
          {
            name: 'default',
            ttl: config.get('THROTTLE_TTL_MS'),
            limit: config.get('THROTTLE_LIMIT'),
          },
        ],
        storage,
        errorMessage: 'Trop de requêtes — réessayez dans un moment.',
      }),
    }),
  ],
  exports: [ThrottlerModule],
})
export class ThrottlerConfigModule {}
