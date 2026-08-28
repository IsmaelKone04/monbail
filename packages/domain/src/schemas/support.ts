import { z } from 'zod';
import {
  SupportTicketCategory,
  SupportTicketPriority,
  SupportTicketStatus,
} from '../enums.js';

export const openTicketSchema = z.object({
  sujet: z.string().trim().min(5).max(160),
  categorie: z.nativeEnum(SupportTicketCategory),
  message: z.string().trim().min(10).max(5000),
  /** E-mail requis seulement si le ticket est ouvert sans compte connecté. */
  email: z.string().trim().email().optional(),
  /** Contexte optionnel fourni par l'UI (ex : id d'un séquestre). */
  entityType: z.string().trim().max(40).optional(),
  entityId: z.string().trim().max(64).optional(),
});
export type OpenTicketInput = z.infer<typeof openTicketSchema>;

export const replyTicketSchema = z.object({
  message: z.string().trim().min(1).max(5000),
});
export type ReplyTicketInput = z.infer<typeof replyTicketSchema>;

export const adminTicketUpdateSchema = z
  .object({
    status: z.nativeEnum(SupportTicketStatus).optional(),
    priorite: z.nativeEnum(SupportTicketPriority).optional(),
    assigneeId: z.string().uuid().nullable().optional(),
    /** Réponse jointe à la mise à jour (facultative). */
    message: z.string().trim().min(1).max(5000).optional(),
    /** Marque le message comme note interne (invisible de l'usager). */
    interne: z.boolean().default(false),
  })
  .refine((v) => v.status || v.priorite || v.assigneeId !== undefined || v.message, {
    message: 'Aucune modification',
  });
export type AdminTicketUpdateInput = z.infer<typeof adminTicketUpdateSchema>;

export const supportMessageSchema = z.object({
  id: z.string().uuid(),
  corps: z.string(),
  fromAgent: z.boolean(),
  interne: z.boolean(),
  auteur: z.string().nullable(),
  createdAt: z.string(),
});
export type SupportMessageView = z.infer<typeof supportMessageSchema>;

export const supportTicketSchema = z.object({
  id: z.string().uuid(),
  reference: z.string(),
  sujet: z.string(),
  categorie: z.nativeEnum(SupportTicketCategory),
  priorite: z.nativeEnum(SupportTicketPriority),
  status: z.nativeEnum(SupportTicketStatus),
  assigneeNom: z.string().nullable(),
  demandeurNom: z.string().nullable(),
  entityType: z.string().nullable(),
  entityId: z.string().nullable(),
  messages: z.array(supportMessageSchema),
  createdAt: z.string(),
  lastReplyAt: z.string().nullable(),
});
export type SupportTicketView = z.infer<typeof supportTicketSchema>;

export const supportTicketListItemSchema = supportTicketSchema
  .omit({ messages: true })
  .extend({ nbMessages: z.number().int().nonnegative() });
export type SupportTicketListItem = z.infer<typeof supportTicketListItemSchema>;
