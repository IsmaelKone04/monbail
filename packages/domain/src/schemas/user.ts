import { z } from 'zod';
import {
  KycDocumentStatus,
  KycDocumentType,
  KycStatus,
  MobileMoneyOperator,
  UserRole,
} from '../enums.js';
import { phoneCI } from './common.js';

export const publicUserSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  role: z.nativeEnum(UserRole),
  kycStatus: z.nativeEnum(KycStatus),
  memberSince: z.string(),
  /** Score de fiabilité monbail (0..100), null si pas encore d'historique. */
  monbailScore: z.number().min(0).max(100).nullable(),
  badges: z.array(z.string()),
});
export type PublicUser = z.infer<typeof publicUserSchema>;

export const updateProfileSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    email: z.string().trim().toLowerCase().email().nullable().optional(),
  })
  .refine((v) => v.fullName !== undefined || v.email !== undefined, {
    message: 'Aucune modification fournie',
  });
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;

/** Vue « Mon compte » — identité + réputation + état de vérification. */
export const accountSchema = z.object({
  id: z.string().uuid(),
  phone: z.string(),
  fullName: z.string(),
  email: z.string().nullable(),
  role: z.nativeEnum(UserRole),
  kycStatus: z.nativeEnum(KycStatus),
  kycRejectionReason: z.string().nullable(),
  organisationId: z.string().uuid().nullable(),
  monbailScore: z.number().min(0).max(100).nullable(),
  memberSince: z.string(),
  mobileMoneyVerified: z.boolean(),
  badges: z.array(z.string()),
});
export type Account = z.infer<typeof accountSchema>;

/** Détail d'une pièce KYC pour l'espace de vérification et la revue admin. */
export const kycDocumentViewSchema = z.object({
  id: z.string().uuid(),
  type: z.nativeEnum(KycDocumentType),
  status: z.nativeEnum(KycDocumentStatus),
  rejectionReason: z.string().nullable(),
  createdAt: z.string(),
  /** URL de lecture temporaire (revue admin uniquement). */
  viewUrl: z.string().url().optional(),
});
export type KycDocumentView = z.infer<typeof kycDocumentViewSchema>;

export const kycDossierSchema = z.object({
  status: z.nativeEnum(KycStatus),
  rejectionReason: z.string().nullable(),
  submittedAt: z.string().nullable(),
  documents: z.array(kycDocumentViewSchema),
  mobileMoney: z
    .object({
      operator: z.nativeEnum(MobileMoneyOperator),
      phone: z.string(),
      accountName: z.string(),
      verifiedAt: z.string().nullable(),
    })
    .nullable(),
});
export type KycDossier = z.infer<typeof kycDossierSchema>;

/** Déclaration du compte Mobile Money — sert de preuve d'identité (compte nominatif). */
export const mobileMoneyClaimSchema = z.object({
  operator: z.nativeEnum(MobileMoneyOperator),
  phone: phoneCI,
  accountName: z.string().trim().min(2).max(120),
});
export type MobileMoneyClaimInput = z.infer<typeof mobileMoneyClaimSchema>;

export const kycSubmitSchema = z.object({
  documents: z
    .array(
      z.object({
        type: z.nativeEnum(KycDocumentType),
        /** Clé de l'objet uploadé au stockage S3 (obtenue via /uploads/sign). */
        storageKey: z.string().min(1),
      }),
    )
    .min(1),
  mobileMoney: mobileMoneyClaimSchema,
});
export type KycSubmitInput = z.infer<typeof kycSubmitSchema>;

/** Décision admin sur un dossier KYC. */
export const kycDecisionSchema = z.object({
  userId: z.string().uuid(),
  decision: z.enum(['VERIFIE', 'REJETE']),
  motif: z.string().max(500).optional(),
});
export type KycDecisionInput = z.infer<typeof kycDecisionSchema>;

/** Décision admin sur une demande d'agrément d'agence. */
export const organisationDecisionSchema = z.object({
  decision: z.enum(['AGREEE', 'REJETEE']),
  motif: z.string().max(500).optional(),
});
export type OrganisationDecisionInput = z.infer<typeof organisationDecisionSchema>;

/** Onboarding entreprise pour un compte Gestionnaire / Agence agréée. */
export const agencyOnboardingSchema = z.object({
  raisonSociale: z.string().trim().min(2).max(160),
  rccm: z.string().trim().min(4).max(40),
  numeroAgrement: z.string().trim().min(3).max(60),
  carteProfessionnelle: z.string().trim().min(3).max(60),
  documents: z
    .array(
      z.object({
        type: z.nativeEnum(KycDocumentType),
        storageKey: z.string().min(1),
      }),
    )
    .min(1),
});
export type AgencyOnboardingInput = z.infer<typeof agencyOnboardingSchema>;
