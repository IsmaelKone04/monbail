import { describe, expect, it } from 'vitest';
import {
  CHAT_MESSAGE_MAX_LEN,
  listMessagesQuerySchema,
  sendMessageSchema,
  startConversationSchema,
  wsTypingSchema,
} from './chat.js';

describe('sendMessageSchema', () => {
  it('rejette un corps vide et un corps trop long', () => {
    expect(sendMessageSchema.safeParse({ body: '   ' }).success).toBe(false);
    expect(
      sendMessageSchema.safeParse({ body: 'x'.repeat(CHAT_MESSAGE_MAX_LEN + 1) }).success,
    ).toBe(false);
  });

  it('applique un tableau de pièces jointes vide par défaut et plafonne à 5', () => {
    const ok = sendMessageSchema.parse({ body: 'bonjour' });
    expect(ok.attachments).toEqual([]);
    expect(
      sendMessageSchema.safeParse({ body: 'a', attachments: ['1', '2', '3', '4', '5', '6'] }).success,
    ).toBe(false);
  });
});

describe('startConversationSchema', () => {
  it('exige un listingId au format uuid, message facultatif', () => {
    expect(startConversationSchema.safeParse({ listingId: 'pas-un-uuid' }).success).toBe(false);
    const ok = startConversationSchema.parse({
      listingId: '00000000-0000-0000-0000-000000000000',
    });
    expect(ok.message).toBeUndefined();
  });
});

describe('listMessagesQuerySchema', () => {
  it('coerce limit et applique le défaut', () => {
    expect(listMessagesQuerySchema.parse({}).limit).toBe(30);
    expect(listMessagesQuerySchema.parse({ limit: '10' }).limit).toBe(10);
    expect(listMessagesQuerySchema.safeParse({ limit: '999' }).success).toBe(false);
  });
});

describe('wsTypingSchema', () => {
  it('valide la charge utile de frappe', () => {
    expect(
      wsTypingSchema.safeParse({
        conversationId: '00000000-0000-0000-0000-000000000000',
        actif: true,
      }).success,
    ).toBe(true);
  });
});
