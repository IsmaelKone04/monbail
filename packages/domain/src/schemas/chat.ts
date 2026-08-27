import { z } from 'zod';

export const startConversationSchema = z.object({
  listingId: z.string().uuid(),
});
export type StartConversationInput = z.infer<typeof startConversationSchema>;

export const sendMessageSchema = z.object({
  conversationId: z.string().uuid(),
  body: z.string().trim().min(1).max(2000),
  /** Clés de stockage de pièces jointes (images) — passées à l'OCR anti-fuite. */
  attachments: z.array(z.string().min(1)).max(5).default([]),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const messageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderId: z.string().uuid(),
  body: z.string(),
  masque: z.boolean(),
  avertissementArnaque: z.boolean(),
  attachments: z.array(z.string().url()),
  createdAt: z.string(),
  readAt: z.string().nullable(),
});
export type ChatMessage = z.infer<typeof messageSchema>;

export const conversationSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  contactDebloque: z.boolean(),
  participants: z.array(
    z.object({ id: z.string().uuid(), fullName: z.string(), role: z.string() }),
  ),
  dernierMessage: messageSchema.nullable(),
  nonLus: z.number().int().nonnegative(),
  updatedAt: z.string(),
});
export type Conversation = z.infer<typeof conversationSchema>;

/** Événements WebSocket temps réel. */
export const WS_EVENTS = {
  MESSAGE_NEW: 'message:new',
  MESSAGE_READ: 'message:read',
  TYPING: 'conversation:typing',
  PRESENCE: 'presence',
  ESCROW_UPDATE: 'escrow:update',
} as const;
