import { Inject, Injectable, Module } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../redis/redis.constants.js';

/** Forme de retour attendue par `@nestjs/throttler` (non exportée par le paquet). */
interface ThrottlerStorageRecord {
  totalHits: number;
  timeToExpire: number;
}

/**
 * Stockage du compteur de limitation de débit dans Redis plutôt qu'en mémoire :
 * le comptage reste cohérent même si plusieurs instances de l'API tournent
 * derrière un répartiteur de charge.
 *
 * Modèle : une clé par (empreinte d'appelant + route), incrémentée à chaque
 * requête, expirée automatiquement au bout de la fenêtre `ttl`.
 */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage {
  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async increment(key: string, ttl: number): Promise<ThrottlerStorageRecord> {
    const redisKey = `throttle:${key}`;
    const result = await this.redis.multi().incr(redisKey).pttl(redisKey).exec();

    const totalHits = Number(result?.[0]?.[1] ?? 1);
    let msToExpire = Number(result?.[1]?.[1] ?? -1);

    // -1 : clé sans expiration (première requête de la fenêtre) → on la pose.
    if (msToExpire < 0) {
      await this.redis.pexpire(redisKey, ttl);
      msToExpire = ttl;
    }

    return { totalHits, timeToExpire: Math.ceil(msToExpire / 1000) };
  }
}

/** Module minimal pour rendre le stockage injectable dans `ThrottlerModule.forRootAsync`. */
@Module({
  providers: [RedisThrottlerStorage],
  exports: [RedisThrottlerStorage],
})
export class RedisThrottlerStorageModule {}
