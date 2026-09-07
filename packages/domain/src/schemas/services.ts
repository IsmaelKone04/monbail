import { z } from 'zod';
import { Commune } from '../enums.js';
import { SURFACE_MAX, SURFACE_MIN } from '../constants.js';
import {
  LogementTaille,
  ServiceDistance,
  ServiceRequestStatus,
  ServiceType,
  SERVICE_ETAGE_MAX,
} from '../services.js';
import { phoneCI } from './common.js';

const serviceType = z.nativeEnum(ServiceType);
const serviceRequestStatus = z.nativeEnum(ServiceRequestStatus);
const logementTaille = z.nativeEnum(LogementTaille);
const serviceDistance = z.nativeEnum(ServiceDistance);

/** Options communes aux deux formulaires (estimation et dépôt de demande). */
export const serviceEstimationInputSchema = z.object({
  type: serviceType,
  surfaceM2: z.number().int().min(SURFACE_MIN).max(SURFACE_MAX),
  nombrePieces: z.number().int().min(0).max(20),
  // Déménagement
  distance: serviceDistance.optional(),
  etagesSansAscenseur: z.number().int().min(0).max(SERVICE_ETAGE_MAX).optional(),
  emballage: z.boolean().optional(),
  // Ménage
  menageApprofondi: z.boolean().optional(),
  vitres: z.boolean().optional(),
});
export type ServiceEstimationInput = z.infer<typeof serviceEstimationInputSchema>;

export const estimationServiceSchema = z.object({
  type: serviceType,
  taille: logementTaille,
  montantEstime: z.number().int(),
  fourchetteBasse: z.number().int(),
  fourchetteHaute: z.number().int(),
  hypotheses: z.array(z.string()),
});
export type EstimationServiceView = z.infer<typeof estimationServiceSchema>;

export const createServiceRequestSchema = serviceEstimationInputSchema
  .extend({
    commune: z.nativeEnum(Commune),
    quartier: z.string().trim().min(2).max(80).optional(),
    adresse: z.string().trim().max(160).optional(),
    /** Déménagement : commune de départ (le logement quitté). */
    communeDepart: z.nativeEnum(Commune).optional(),
    dateSouhaitee: z.coerce.date().optional(),
    notes: z.string().trim().max(2000).optional(),
    /** Rattachement facultatif à un séquestre (emménagement en cours). */
    escrowId: z.string().uuid().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.type === 'DEMENAGEMENT' && !v.communeDepart) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['communeDepart'],
        message: 'La commune de départ est requise pour un déménagement',
      });
    }
  });
export type CreateServiceRequestInput = z.infer<typeof createServiceRequestSchema>;

export const serviceRequestSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  type: serviceType,
  status: serviceRequestStatus,
  taille: logementTaille,
  commune: z.nativeEnum(Commune),
  quartier: z.string().nullable(),
  adresse: z.string().nullable(),
  communeDepart: z.nativeEnum(Commune).nullable(),
  distance: serviceDistance.nullable(),
  surfaceM2: z.number().int(),
  nombrePieces: z.number().int(),
  options: z.object({
    etagesSansAscenseur: z.number().int().nullable(),
    emballage: z.boolean(),
    menageApprofondi: z.boolean(),
    vitres: z.boolean(),
  }),
  dateSouhaitee: z.string().nullable(),
  notes: z.string().nullable(),
  montantEstime: z.number().int(),
  fourchetteBasse: z.number().int(),
  fourchetteHaute: z.number().int(),
  hypotheses: z.array(z.string()),
  // Suivi
  prestataireNom: z.string().nullable(),
  prestataireTelephone: z.string().nullable(),
  montantDevis: z.number().int().nullable(),
  dateProgrammee: z.string().nullable(),
  messagePrestataire: z.string().nullable(),
  /** Renseigné uniquement dans la vue admin ; `null` pour l'usager. */
  noteInterne: z.string().nullable(),
  escrowId: z.string().nullable(),
  // Avis (après réalisation)
  note: z.number().int().nullable(),
  commentaire: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type ServiceRequestView = z.infer<typeof serviceRequestSchema>;

export const serviceRequestListItemSchema = serviceRequestSchema.pick({
  id: true,
  reference: true,
  type: true,
  status: true,
  commune: true,
  montantEstime: true,
  montantDevis: true,
  dateProgrammee: true,
  prestataireNom: true,
  note: true,
  createdAt: true,
});
export type ServiceRequestListItem = z.infer<typeof serviceRequestListItemSchema>;

export const rateServiceRequestSchema = z.object({
  note: z.coerce.number().int().min(1).max(5),
  commentaire: z.string().trim().max(1000).optional(),
});
export type RateServiceRequestInput = z.infer<typeof rateServiceRequestSchema>;

export const adminServiceRequestUpdateSchema = z
  .object({
    status: serviceRequestStatus.optional(),
    prestataireId: z.string().uuid().nullable().optional(),
    montantDevis: z.number().int().positive().nullable().optional(),
    dateProgrammee: z.coerce.date().nullable().optional(),
    messagePrestataire: z.string().trim().max(2000).optional(),
    noteInterne: z.string().trim().max(2000).optional(),
  })
  .refine(
    (v) =>
      v.status !== undefined ||
      v.prestataireId !== undefined ||
      v.montantDevis !== undefined ||
      v.dateProgrammee !== undefined ||
      v.messagePrestataire !== undefined ||
      v.noteInterne !== undefined,
    { message: 'Aucune modification' },
  );
export type AdminServiceRequestUpdateInput = z.infer<typeof adminServiceRequestUpdateSchema>;

// ── Prestataires référencés ──────────────────────────────────────────────────

export const serviceProviderSchema = z.object({
  id: z.string().uuid(),
  nom: z.string(),
  type: serviceType,
  communes: z.array(z.nativeEnum(Commune)),
  telephone: z.string(),
  email: z.string().nullable(),
  actif: z.boolean(),
  noteMoyenne: z.number().nullable(),
  nbAvis: z.number().int(),
  createdAt: z.string(),
});
export type ServiceProviderView = z.infer<typeof serviceProviderSchema>;

/** Vue publique d'un prestataire (crédibilité, sans le téléphone en clair). */
export const serviceProviderPublicSchema = serviceProviderSchema.pick({
  id: true,
  nom: true,
  type: true,
  communes: true,
  noteMoyenne: true,
  nbAvis: true,
});
export type ServiceProviderPublic = z.infer<typeof serviceProviderPublicSchema>;

export const createServiceProviderSchema = z.object({
  nom: z.string().trim().min(2).max(120),
  type: serviceType,
  communes: z.array(z.nativeEnum(Commune)).min(1),
  telephone: phoneCI,
  email: z.string().trim().email().optional(),
  actif: z.boolean().default(true),
});
export type CreateServiceProviderInput = z.infer<typeof createServiceProviderSchema>;

export const adminServiceProviderUpdateSchema = z
  .object({
    nom: z.string().trim().min(2).max(120).optional(),
    communes: z.array(z.nativeEnum(Commune)).min(1).optional(),
    telephone: phoneCI.optional(),
    email: z.string().trim().email().nullable().optional(),
    actif: z.boolean().optional(),
  })
  .refine((v) => Object.keys(v).length > 0, { message: 'Aucune modification' });
export type AdminServiceProviderUpdateInput = z.infer<typeof adminServiceProviderUpdateSchema>;

/** Fiche descriptive d'un service, servie sur la page /services. */
export const serviceOffreSchema = z.object({
  type: serviceType,
  titre: z.string(),
  description: z.string(),
  inclus: z.array(z.string()),
  aPartirDe: z.number().int(),
});
export type ServiceOffre = z.infer<typeof serviceOffreSchema>;
