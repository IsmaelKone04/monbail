import { z } from 'zod';
import { CancellationPolicy, MobileMoneyOperator } from '../enums.js';
import type { ReservationStatus, ShortStayEscrowState } from '../enums.js';
import {
  CAPACITE_VOYAGEURS_MAX,
  NUITEE_MAX,
  NUITEE_MIN,
  REMISE_SEJOUR_PROLONGE_MAX_PCT,
  SEJOUR_NUITS_MAX,
  SEJOUR_NUITS_MIN,
  SEUIL_SEJOUR_PROLONGE_MIN_NUITS,
  nuitsEntre,
} from '../courte-duree.js';
import { heureJour, isoDate } from './common.js';

/**
 * Conditions d'une annonce meublée courte durée, saisies au dépôt de l'annonce.
 * Embarqué dans `createListingSchema` sous la clé `courteDuree` quand
 * `transactionType === COURTE_DUREE`.
 */
export const courteDureeTermsSchema = z
  .object({
    tarifJournee: z.number().int().min(NUITEE_MIN).max(NUITEE_MAX),
    tarifDemiJournee: z.number().int().min(NUITEE_MIN).max(NUITEE_MAX).optional(),
    sejourProlongeSeuilNuits: z
      .number()
      .int()
      .min(SEUIL_SEJOUR_PROLONGE_MIN_NUITS)
      .max(SEJOUR_NUITS_MAX)
      .optional(),
    sejourProlongeRemisePct: z
      .number()
      .int()
      .min(1)
      .max(REMISE_SEJOUR_PROLONGE_MAX_PCT)
      .optional(),
    sejourMinNuits: z.number().int().min(SEJOUR_NUITS_MIN).max(SEJOUR_NUITS_MAX).default(1),
    sejourMaxNuits: z.number().int().min(SEJOUR_NUITS_MIN).max(SEJOUR_NUITS_MAX).optional(),
    capaciteVoyageurs: z.number().int().min(1).max(CAPACITE_VOYAGEURS_MAX),
    heureArriveeDebut: heureJour.default('14:00'),
    heureArriveeFin: heureJour.default('21:00'),
    heureDepart: heureJour.default('11:00'),
    animauxAutorises: z.boolean().default(false),
    fumeurAutorise: z.boolean().default(false),
    mineursAutorises: z.boolean().default(true),
    fetesAutorisees: z.boolean().default(false),
    reglesComplementaires: z.string().trim().max(2000).optional(),
    politiqueAnnulation: z.nativeEnum(CancellationPolicy).default(CancellationPolicy.MODEREE),
  })
  .superRefine((v, ctx) => {
    if ((v.sejourProlongeSeuilNuits == null) !== (v.sejourProlongeRemisePct == null)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sejourProlongeRemisePct'],
        message:
          'Renseignez le seuil (nuits) ET la remise (%) de séjour prolongé, ou aucun des deux.',
      });
    }
    if (v.sejourMaxNuits != null && v.sejourMaxNuits < v.sejourMinNuits) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sejourMaxNuits'],
        message: 'La durée maximale doit être supérieure ou égale à la durée minimale.',
      });
    }
    if (
      v.sejourProlongeSeuilNuits != null &&
      v.sejourProlongeSeuilNuits <= v.sejourMinNuits
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sejourProlongeSeuilNuits'],
        message: 'Le seuil de séjour prolongé doit dépasser la durée minimale de séjour.',
      });
    }
  });
export type CourteDureeTermsInput = z.infer<typeof courteDureeTermsSchema>;

/** Vue publique des conditions courte durée d'une annonce. */
export const courteDureeTermsViewSchema = z.object({
  tarifJournee: z.number(),
  tarifDemiJournee: z.number().nullable(),
  sejourProlongeSeuilNuits: z.number().nullable(),
  sejourProlongeRemisePct: z.number().nullable(),
  sejourMinNuits: z.number(),
  sejourMaxNuits: z.number().nullable(),
  capaciteVoyageurs: z.number(),
  heureArriveeDebut: z.string(),
  heureArriveeFin: z.string(),
  heureDepart: z.string(),
  animauxAutorises: z.boolean(),
  fumeurAutorise: z.boolean(),
  mineursAutorises: z.boolean(),
  fetesAutorisees: z.boolean(),
  reglesComplementaires: z.string().nullable(),
  politiqueAnnulation: z.nativeEnum(CancellationPolicy),
});
export type CourteDureeTerms = z.infer<typeof courteDureeTermsViewSchema>;

// ── Disponibilité (calendrier) ──────────────────────────────────────────────

export const availabilityBlockSchema = z
  .object({
    dateDebut: isoDate,
    dateFin: isoDate,
    motif: z.string().trim().max(200).optional(),
  })
  .superRefine((v, ctx) => {
    if (nuitsEntre(v.dateDebut, v.dateFin) < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateFin'],
        message: 'La date de fin doit être postérieure à la date de début.',
      });
    }
  });
export type AvailabilityBlockInput = z.infer<typeof availabilityBlockSchema>;

export interface AvailabilityBlock {
  id: string;
  dateDebut: string;
  dateFin: string;
  /** `MANUEL` = bloqué par l'hôte ; `RESERVATION` = réservation confirmée. */
  origine: 'MANUEL' | 'RESERVATION';
  motif: string | null;
}

export interface ListingAvailability {
  listingId: string;
  sejourMinNuits: number;
  sejourMaxNuits: number | null;
  blocks: AvailabilityBlock[];
}

// ── Réservation ─────────────────────────────────────────────────────────────

export const createReservationSchema = z
  .object({
    listingId: z.string().uuid(),
    dateArrivee: isoDate,
    dateDepart: isoDate,
    nbVoyageurs: z.number().int().min(1).max(CAPACITE_VOYAGEURS_MAX),
    message: z.string().trim().max(1000).optional(),
  })
  .superRefine((v, ctx) => {
    if (nuitsEntre(v.dateArrivee, v.dateDepart) < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateDepart'],
        message: 'Le séjour doit compter au moins une nuit.',
      });
    }
  });
export type CreateReservationInput = z.infer<typeof createReservationSchema>;

/** Devis (calcul de prix) d'un séjour, sans créer de réservation. */
export const devisSejourSchema = z
  .object({
    listingId: z.string().uuid(),
    dateArrivee: isoDate,
    dateDepart: isoDate,
  })
  .superRefine((v, ctx) => {
    if (nuitsEntre(v.dateArrivee, v.dateDepart) < 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['dateDepart'],
        message: 'Le séjour doit compter au moins une nuit.',
      });
    }
  });
export type DevisSejourInput = z.infer<typeof devisSejourSchema>;

export interface DevisSejourView {
  nbNuits: number;
  tarifJournee: number;
  sousTotal: number;
  remiseSejourProlonge: number;
  montantSejour: number;
  fraisService: number;
  totalADeposer: number;
  disponible: boolean;
}

export const reservationDecisionSchema = z.object({
  reservationId: z.string().uuid(),
  decision: z.enum(['ACCEPTER', 'REFUSER']),
  motif: z.string().trim().max(500).optional(),
});
export type ReservationDecisionInput = z.infer<typeof reservationDecisionSchema>;

export const cancelReservationSchema = z.object({
  reservationId: z.string().uuid(),
  motif: z.string().trim().max(1000).optional(),
});
export type CancelReservationInput = z.infer<typeof cancelReservationSchema>;

/** Paiement du séjour (encaissement en séquestre) via Mobile Money. */
export const fundReservationSchema = z.object({
  reservationId: z.string().uuid(),
  operator: z.nativeEnum(MobileMoneyOperator),
  payerPhone: z
    .string()
    .trim()
    .transform((v) => v.replace(/[\s.-]/g, ''))
    .pipe(z.string().regex(/^\+?\d{8,15}$/, 'Numéro payeur invalide')),
});
export type FundReservationInput = z.infer<typeof fundReservationSchema>;

export const confirmArriveeSchema = z.object({
  reservationId: z.string().uuid(),
});
export type ConfirmArriveeInput = z.infer<typeof confirmArriveeSchema>;

export const stayLitigeSchema = z.object({
  reservationId: z.string().uuid(),
  motif: z.string().trim().min(10, 'Précisez le motif du litige').max(1000),
});
export type StayLitigeInput = z.infer<typeof stayLitigeSchema>;

/** Décision d'arbitrage admin sur un litige de séjour courte durée. */
export const stayArbitrageSchema = z
  .object({
    reservationEscrowId: z.string().uuid(),
    issue: z.enum(['LIBERER_HOTE', 'REMBOURSER_VOYAGEUR', 'PARTAGE']),
    /** Part (0..1) revenant à l'hôte en cas de PARTAGE. */
    partHote: z.number().min(0).max(1).optional(),
    motivation: z.string().trim().min(10).max(2000),
  })
  .superRefine((v, ctx) => {
    if (v.issue === 'PARTAGE' && v.partHote === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['partHote'],
        message: 'La part de l’hôte est requise pour un partage',
      });
    }
  });
export type StayArbitrageInput = z.infer<typeof stayArbitrageSchema>;

export interface ReservationSummary {
  id: string;
  listingId: string;
  listingTitre: string;
  role: 'VOYAGEUR' | 'HOTE';
  status: ReservationStatus;
  dateArrivee: string;
  dateDepart: string;
  nbNuits: number;
  nbVoyageurs: number;
  montantSejour: number;
  createdAt: string;
}

export interface ShortStayEscrowLine {
  state: ShortStayEscrowState;
  montantSejour: number;
  fraisService: number;
  commission: number;
  totalADeposer: number;
  netHote: number;
  arriveeConfirmeeAt: string | null;
  liberationPrevueLe: string | null;
  paiements: Array<{
    id: string;
    purpose: string;
    amount: number;
    status: string;
    initiatedAt: string;
  }>;
  evenements: Array<{ de: string; vers: string; evenement: string; le: string }>;
}

export interface ReservationDetail extends ReservationSummary {
  politiqueAnnulation: CancellationPolicy;
  message: string | null;
  motifDecision: string | null;
  heureArriveeDebut: string;
  heureArriveeFin: string;
  heureDepart: string;
  reglementInterieur: {
    animauxAutorises: boolean;
    fumeurAutorise: boolean;
    mineursAutorises: boolean;
    fetesAutorisees: boolean;
    reglesComplementaires: string | null;
  };
  /** Barème appliqué si le voyageur annule maintenant (null si non pertinent). */
  apercuAnnulation: {
    remboursePct: number;
    remboursementVoyageur: number;
  } | null;
  sequestre: ShortStayEscrowLine | null;
  paiementEcheanceLe: string | null;
}

export const CANCELLATION_POLICY_LABEL: Record<CancellationPolicy, string> = {
  FLEXIBLE: 'Flexible — remboursement intégral jusqu’à 24 h avant l’arrivée',
  MODEREE: 'Modérée — 100 % jusqu’à 5 jours, 50 % jusqu’à 24 h',
  STRICTE: 'Stricte — 100 % jusqu’à 14 jours, 50 % jusqu’à 7 jours',
};

export const RESERVATION_STATUS_LABEL: Record<ReservationStatus, string> = {
  DEMANDE: 'Demande envoyée',
  ACCEPTEE: 'Acceptée — à payer',
  REFUSEE: 'Refusée',
  EXPIREE: 'Expirée',
  CONFIRMEE: 'Confirmée',
  EN_COURS: 'Séjour en cours',
  TERMINEE: 'Terminée',
  ANNULEE_VOYAGEUR: 'Annulée par le voyageur',
  ANNULEE_HOTE: 'Annulée par l’hôte',
};
