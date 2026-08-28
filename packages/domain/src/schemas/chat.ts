import { z } from 'zod';

/** Longueur maximale d'un message (doit rester alignée avec `CHAT_MESSAGE_MAX_LEN` côté API). */
export const CHAT_MESSAGE_MAX_LEN = 2000;

/** Score de gravité de `analyserMessageChat` à partir duquel on ouvre un signalement anti-fraude. */
export const CHAT_SEVERITE_SIGNALEMENT = 3;

export const startConversationSchema = z.object({
  listingId: z.string().uuid(),
  /** Premier message facultatif envoyé avec l'ouverture. */
  message: z.string().trim().min(1).max(CHAT_MESSAGE_MAX_LEN).optional(),
});
export type StartConversationInput = z.infer<typeof startConversationSchema>;

export const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(CHAT_MESSAGE_MAX_LEN),
  /** Clés de stockage S3 de pièces jointes (images). */
  attachments: z.array(z.string().min(1).max(500)).max(5).default([]),
});
export type SendMessageInput = z.infer<typeof sendMessageSchema>;

export const listMessagesQuerySchema = z.object({
  /** Curseur : ne renvoyer que les messages antérieurs à cet identifiant. */
  before: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});
export type ListMessagesQuery = z.infer<typeof listMessagesQuerySchema>;

export const messageSchema = z.object({
  id: z.string().uuid(),
  conversationId: z.string().uuid(),
  senderId: z.string().uuid(),
  /** Corps servi au client : masqué pour le destinataire, en clair pour l'expéditeur. */
  body: z.string(),
  /** `true` si des coordonnées ont été retirées de ce message. */
  masque: z.boolean(),
  avertissementArnaque: z.boolean(),
  attachments: z.array(z.string().url()),
  createdAt: z.string(),
  readAt: z.string().nullable(),
});
export type ChatMessage = z.infer<typeof messageSchema>;

export const conversationParticipantSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string(),
  role: z.string(),
});
export type ConversationParticipant = z.infer<typeof conversationParticipantSchema>;

export const conversationSchema = z.object({
  id: z.string().uuid(),
  listingId: z.string().uuid(),
  listingTitre: z.string(),
  contactDebloque: z.boolean(),
  participants: z.array(conversationParticipantSchema),
  dernierMessage: messageSchema.nullable(),
  nonLus: z.number().int().nonnegative(),
  updatedAt: z.string(),
});
export type Conversation = z.infer<typeof conversationSchema>;

export const conversationDetailSchema = conversationSchema.extend({
  messages: z.array(messageSchema),
  /** `true` s'il reste des messages plus anciens à charger. */
  aPlusAncien: z.boolean(),
});
export type ConversationDetail = z.infer<typeof conversationDetailSchema>;

/** Événements WebSocket temps réel (namespace `/chat`). */
export const WS_EVENTS = {
  MESSAGE_NEW: 'message:new',
  MESSAGE_READ: 'message:read',
  TYPING: 'conversation:typing',
  PRESENCE: 'presence',
  ESCROW_UPDATE: 'escrow:update',
} as const;

export type WsEvent = (typeof WS_EVENTS)[keyof typeof WS_EVENTS];

/** Charge utile émise par le client pour rejoindre / signaler la frappe. */
export const wsJoinSchema = z.object({ conversationId: z.string().uuid() });
export const wsTypingSchema = z.object({
  conversationId: z.string().uuid(),
  actif: z.boolean(),
});
export type WsTypingInput = z.infer<typeof wsTypingSchema>;

export const wsMessageReadSchema = z.object({ conversationId: z.string().uuid() });
