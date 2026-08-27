import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import * as argon2 from 'argon2';
import { AppConfigService } from '../../config/config.module.js';

/**
 * Centralise toutes les opérations de hachage :
 *   - mots de passe : argon2id (vérifiable, lent, paramétré OWASP) ;
 *   - jetons de rafraîchissement : SHA-256 + poivre (lookup déterministe en base) ;
 *   - identifiants techniques (IP, empreinte d'appareil) : SHA-256 + poivre,
 *     pseudonymisation non réversible pour l'anti-fraude et le Data Lake.
 */
@Injectable()
export class HashingService {
  private readonly pepper: string;
  private readonly argonOptions: argon2.Options;

  constructor(config: AppConfigService) {
    this.pepper = config.get('HASH_PEPPER');
    this.argonOptions = {
      type: argon2.argon2id,
      memoryCost: config.get('ARGON2_MEMORY_COST'),
      timeCost: config.get('ARGON2_TIME_COST'),
      parallelism: config.get('ARGON2_PARALLELISM'),
    };
  }

  hashPassword(plain: string): Promise<string> {
    return argon2.hash(plain, this.argonOptions);
  }

  async verifyPassword(hash: string, plain: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, plain, this.argonOptions);
    } catch {
      return false;
    }
  }

  /** Génère un jeton opaque (non-JWT) pour le refresh, ainsi que son empreinte stockable. */
  generateOpaqueToken(): { token: string; hash: string } {
    const token = randomBytes(48).toString('base64url');
    return { token, hash: this.hashToken(token) };
  }

  /** Empreinte déterministe d'un jeton (pour retrouver la ligne RefreshToken). */
  hashToken(token: string): string {
    return createHash('sha256').update(`${this.pepper}:${token}`).digest('hex');
  }

  /** Pseudonymisation non réversible d'une donnée technique (IP, device id, compte MM…). */
  pseudonymise(value: string | undefined | null): string | null {
    if (!value) return null;
    return createHash('sha256').update(`${this.pepper}:${value.trim().toLowerCase()}`).digest('hex');
  }

  /** Comparaison à temps constant de deux empreintes hex. */
  safeEqualHex(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
  }
}
