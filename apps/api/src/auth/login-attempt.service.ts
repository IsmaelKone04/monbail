import { HttpException, HttpStatus, Inject, Injectable } from '@nestjs/common';
import type Redis from 'ioredis';
import { HashingService } from '../common/crypto/hashing.service.js';
import { AppConfigService } from '../config/config.module.js';
import { REDIS_CLIENT } from '../redis/redis.constants.js';

/**
 * Verrouillage anti-bruteforce de la connexion, complémentaire à la limitation de
 * débit par IP : on compte les échecs par **identifiant** (téléphone) *et* par
 * **IP**. Au-delà du seuil dans la fenêtre glissante, toute tentative est refusée
 * (429) jusqu'à expiration — même avec le bon mot de passe — ce qui casse le
 * balayage d'un même compte depuis plusieurs IP comme le balayage de plusieurs
 * comptes depuis une IP.
 */
@Injectable()
export class LoginAttemptService {
  private readonly max: number;
  private readonly windowSeconds: number;

  constructor(
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
    private readonly hashing: HashingService,
    config: AppConfigService,
  ) {
    this.max = config.get('LOGIN_MAX_ATTEMPTS');
    this.windowSeconds = config.get('LOGIN_LOCK_WINDOW_S');
  }

  private keys(phone: string, ip: string | null): string[] {
    const phoneKey = `login:fail:phone:${this.hashing.pseudonymise(phone) ?? 'inconnu'}`;
    const ipKey = `login:fail:ip:${this.hashing.pseudonymise(ip) ?? 'inconnu'}`;
    return [phoneKey, ipKey];
  }

  /** À appeler avant de vérifier le mot de passe. Lève 429 si un verrou est actif. */
  async assertNotLocked(phone: string, ip: string | null): Promise<void> {
    const counts = await this.redis.mget(...this.keys(phone, ip));
    const locked = counts.some((c) => c !== null && Number(c) >= this.max);
    if (locked) {
      throw new HttpException(
        'Trop de tentatives de connexion. Réessayez dans quelques minutes.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  /** À appeler après un échec d'authentification. */
  async recordFailure(phone: string, ip: string | null): Promise<void> {
    const pipeline = this.redis.multi();
    for (const key of this.keys(phone, ip)) {
      pipeline.incr(key);
      pipeline.expire(key, this.windowSeconds);
    }
    await pipeline.exec();
  }

  /** À appeler après une connexion réussie : remet les compteurs à zéro. */
  async reset(phone: string, ip: string | null): Promise<void> {
    await this.redis.del(...this.keys(phone, ip));
  }
}
