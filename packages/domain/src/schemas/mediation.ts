import { z } from 'zod';
import { DisputeStatus } from '../enums.js';

export const disputeMessageSchema = z.object({
  id: z.string().uuid(),
  corps: z.string(),
  fromMediateur: z.boolean(),
  auteur: z.string(),
  createdAt: z.string(),
});
export type DisputeMessageView = z.infer<typeof disputeMessageSchema>;

export const postMediationMessageSchema = z.object({
  message: z.string().trim().min(1).max(4000),
});
export type PostMediationMessageInput = z.infer<typeof postMediationMessageSchema>;

export const mediationThreadSchema = z.object({
  disputeId: z.string().uuid(),
  escrowId: z.string().uuid(),
  status: z.nativeEnum(DisputeStatus),
  motif: z.string(),
  description: z.string(),
  ouvertPar: z.string(),
  ouvertLe: z.string(),
  messages: z.array(disputeMessageSchema),
  /** Décision d'arbitrage si le litige est tranché. */
  decision: z.string().nullable(),
  motivation: z.string().nullable(),
});
export type MediationThread = z.infer<typeof mediationThreadSchema>;
