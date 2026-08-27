import type { RedisOptions } from 'ioredis';
import { AppConfigService } from '../../config/config.module.js';

/** Options de connexion Redis pour BullMQ (exige `maxRetriesPerRequest: null`). */
export function bullConnection(config: AppConfigService): RedisOptions {
  const password = config.get('REDIS_PASSWORD');
  return {
    host: config.get('REDIS_HOST'),
    port: config.get('REDIS_PORT'),
    ...(password ? { password } : {}),
    maxRetriesPerRequest: null,
  };
}
