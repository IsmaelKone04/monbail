import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { REDIS_CLIENT } from '../../redis/redis.constants.js';

/** Sous-ensemble d'ioredis réellement utilisé — facilite le test unitaire. */
export interface RedisLike {
  set(
    key: string,
    value: string,
    ...args: (string | number)[]
  ): Promise<string | null>;
  get(key: string): Promise<string | null>;
  del(...keys: string[]): Promise<number>;
}

interface StoredResult<T> {
  value: T;
}

const LOCK_TTL_SECONDS = 30;

/**
 * Garantit qu'une opération sensible (initiation d'un paiement, traitement d'un
 * webhook, libération de fonds) n'est exécutée **qu'une seule fois** pour une
 * clé donnée, même en cas de double-clic, de nouvelle tentative réseau ou de
 * livraison en double d'un webhook.
 *
 * Modèle :
 *   1. pose d'un verrou court `SET NX` sur `idem:<clé>:lock` ;
 *   2. si le verrou échoue mais qu'un résultat est déjà stocké → on renvoie ce
 *      résultat (`replayed: true`), sans ré-exécuter ;
 *   3. si le verrou échoue et qu'aucun résultat n'existe → une exécution est en
 *      cours ailleurs → 409 (le client réessaiera) ;
 *   4. sinon on exécute, on stocke le résultat `ttlSeconds`, on libère le verrou.
 *
 * Un échec de l'opération libère le verrou sans rien stocker : la clé reste
 * réutilisable pour une nouvelle tentative.
 */
@Injectable()
export class IdempotencyService {
  private readonly logger = new Logger(IdempotencyService.name);

  constructor(@Inject(REDIS_CLIENT) private readonly redis: RedisLike) {}

  async run<T>(
    key: string,
    ttlSeconds: number,
    operation: () => Promise<T>,
  ): Promise<{ replayed: boolean; result: T }> {
    const resultKey = `idem:${key}`;
    const lockKey = `idem:${key}:lock`;

    const existing = await this.readResult<T>(resultKey);
    if (existing) return { replayed: true, result: existing.value };

    const token = randomUUID();
    const locked = await this.redis.set(lockKey, token, 'EX', LOCK_TTL_SECONDS, 'NX');
    if (locked !== 'OK') {
      const raced = await this.readResult<T>(resultKey);
      if (raced) return { replayed: true, result: raced.value };
      throw new ConflictException('Opération identique déjà en cours. Réessayez dans un instant.');
    }

    try {
      const result = await operation();
      await this.redis.set(resultKey, JSON.stringify({ value: result }), 'EX', ttlSeconds);
      return { replayed: false, result };
    } finally {
      await this.redis.del(lockKey).catch((err) => {
        this.logger.warn(`Libération du verrou d'idempotence impossible (${lockKey}): ${err}`);
        return 0;
      });
    }
  }

  /** Résultat déjà mémorisé pour cette clé, le cas échéant. */
  async peek<T>(key: string): Promise<T | undefined> {
    const stored = await this.readResult<T>(`idem:${key}`);
    return stored?.value;
  }

  private async readResult<T>(resultKey: string): Promise<StoredResult<T> | null> {
    const raw = await this.redis.get(resultKey);
    if (!raw) return null;
    try {
      return JSON.parse(raw) as StoredResult<T>;
    } catch {
      return null;
    }
  }
}
