import { z } from 'zod';
import { KycDocumentType, OrganisationRole, OrganisationStatus } from '../enums.js';

export const organisationDocumentViewSchema = z.object({
  id: z.string().uuid(),
  type: z.nativeEnum(KycDocumentType),
  createdAt: z.string(),
  viewUrl: z.string().url().optional(),
});
export type OrganisationDocumentView = z.infer<typeof organisationDocumentViewSchema>;

export const organisationViewSchema = z.object({
  id: z.string().uuid(),
  raisonSociale: z.string(),
  rccm: z.string(),
  numeroAgrement: z.string(),
  status: z.nativeEnum(OrganisationStatus),
  myRole: z.nativeEnum(OrganisationRole).nullable(),
  memberCount: z.number().int(),
  createdAt: z.string(),
  documents: z.array(organisationDocumentViewSchema),
});
export type OrganisationView = z.infer<typeof organisationViewSchema>;

export const organisationSummarySchema = z.object({
  id: z.string().uuid(),
  raisonSociale: z.string(),
  rccm: z.string(),
  numeroAgrement: z.string(),
  status: z.nativeEnum(OrganisationStatus),
  ownerName: z.string(),
  submittedAt: z.string(),
});
export type OrganisationSummary = z.infer<typeof organisationSummarySchema>;
