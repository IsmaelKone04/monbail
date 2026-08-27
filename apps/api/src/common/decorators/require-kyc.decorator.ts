import { SetMetadata } from '@nestjs/common';

export const REQUIRE_KYC_KEY = 'requireKyc';

/**
 * Exige un KYC au statut `VERIFIE` pour accéder à la route (voir `KycVerifiedGuard`).
 * Utilisé pour la publication d'annonces, l'ouverture d'un séquestre, etc.
 */
export const RequireKyc = (): MethodDecorator & ClassDecorator =>
  SetMetadata(REQUIRE_KYC_KEY, true);
