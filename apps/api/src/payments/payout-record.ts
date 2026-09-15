import { Prisma } from '@prisma/client';
import type { PaymentPurpose } from '@prisma/client';
import type { MobileMoneyOperator } from '@monbail/domain';

/**
 * Motif porté par un versement sortant gelé faute de coordonnées Mobile Money
 * pour le bénéficiaire. L'admin le régularise depuis la file des versements en
 * saisissant l'opérateur et le numéro (`relancerVersement`).
 */
export const MOTIF_VERSEMENT_SANS_COMPTE_MM =
  'Bénéficiaire sans compte Mobile Money vérifié — saisir l’opérateur et le numéro pour régulariser';

/** Coordonnées Mobile Money d'un bénéficiaire de versement, quand elles existent. */
export interface BeneficiaireVersement {
  operator: MobileMoneyOperator;
  phone: string;
}

interface DonneesVersementArgs {
  /** Identifiant du `Payment` (généré en amont pour servir de `reference` au PSP). */
  id: string;
  purpose: PaymentPurpose;
  /** Nom du fournisseur actif (`this.provider.name`). */
  provider: string;
  /** Clé d'idempotence de l'initiation (une intention = un `Payment`). */
  idempotencyKey: string;
  amount: number;
  currency: string;
  /** Référence rendue par `provider.initiate` — vide quand aucun appel n'a eu lieu. */
  providerRef: string;
  /** Coordonnées du bénéficiaire, ou `null` s'il n'a pas de compte Mobile Money. */
  beneficiaire: BeneficiaireVersement | null;
  /** Séquestre de rattachement (un seul des quatre est renseigné). */
  cible: {
    escrowId?: string | null;
    saleEscrowId?: string | null;
    reservationEscrowId?: string | null;
    locationVenteEscrowId?: string | null;
  };
}

/**
 * Construit les données d'un `Payment` de versement sortant (libération /
 * remboursement), quelle que soit la disponibilité des coordonnées du
 * bénéficiaire :
 *
 * - **bénéficiaire connu** → `EN_ATTENTE` : le balayage (CinetPay Transfer ou
 *   simulateur) exécutera le virement ;
 * - **bénéficiaire sans compte Mobile Money** → `ECHOUE` d'emblée, avec un motif
 *   explicite : le versement dû reste **visible** dans la file admin
 *   (`GET /admin/escrow/versements`) et régularisable, au lieu de n'être qu'une
 *   ligne de journal. Le grand livre a déjà crédité le compte interne du
 *   bénéficiaire : les fonds sont dus, c'est un incident d'exploitation.
 */
export function donneesVersement(args: DonneesVersementArgs): Prisma.PaymentUncheckedCreateInput {
  const base: Prisma.PaymentUncheckedCreateInput = {
    id: args.id,
    purpose: args.purpose,
    provider: args.provider,
    idempotencyKey: args.idempotencyKey,
    amount: args.amount,
    currency: args.currency,
    escrowId: args.cible.escrowId ?? null,
    saleEscrowId: args.cible.saleEscrowId ?? null,
    reservationEscrowId: args.cible.reservationEscrowId ?? null,
    locationVenteEscrowId: args.cible.locationVenteEscrowId ?? null,
  };

  if (args.beneficiaire) {
    return {
      ...base,
      providerRef: args.providerRef || null,
      operator: args.beneficiaire.operator,
      payerPhone: args.beneficiaire.phone,
      status: 'EN_ATTENTE',
    };
  }

  return {
    ...base,
    providerRef: null,
    operator: null,
    payerPhone: null,
    status: 'ECHOUE',
    failureReason: MOTIF_VERSEMENT_SANS_COMPTE_MM,
  };
}
