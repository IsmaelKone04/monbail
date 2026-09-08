import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../redis/redis.constants.js';
import { lastMessageKey } from '../last-message.js';
import type { SmsMessage, SmsProvider } from './sms.provider.js';

/**
 * Fournisseur SMS de développement : n'envoie rien, journalise le message et le
 * dépose dans Redis (clé éphémère) pour que les tests de bout en bout puissent
 * relire l'OTP sans qu'aucune route ne l'expose jamais. Interdit en production
 * (voir `assertProductionHardening`).
 */
@Injectable()
export class ConsoleSmsProvider implements SmsProvider {
  readonly name = 'console';
  private readonly logger = new Logger('ConsoleSmsProvider');

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async send({ to, body }: SmsMessage): Promise<void> {
    this.logger.log(`SMS (non envoyé — mode console) → ${to} : ${body}`);
    try {
      await this.redis.set(lastMessageKey('sms', to), body, 'EX', 600);
    } catch {
      /* le stash de debug est optionnel */
    }
  }
}
