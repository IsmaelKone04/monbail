import { Inject, Injectable, Logger } from '@nestjs/common';
import type Redis from 'ioredis';
import { REDIS_CLIENT } from '../../redis/redis.constants.js';
import { lastMessageKey } from '../last-message.js';
import type { MailMessage, MailProvider } from './mail.provider.js';

/**
 * Fournisseur e-mail de développement : n'envoie rien, journalise le message et
 * le dépose dans Redis (clé éphémère) pour les tests de bout en bout.
 */
@Injectable()
export class ConsoleMailProvider implements MailProvider {
  readonly name = 'console';
  private readonly logger = new Logger('ConsoleMailProvider');

  constructor(@Inject(REDIS_CLIENT) private readonly redis: Redis) {}

  async send({ to, subject, text }: MailMessage): Promise<void> {
    this.logger.log(`E-mail (non envoyé — mode console) → ${to} | ${subject}\n${text}`);
    try {
      await this.redis.set(lastMessageKey('mail', to), `${subject}\n${text}`, 'EX', 600);
    } catch {
      /* le stash de debug est optionnel */
    }
  }
}
