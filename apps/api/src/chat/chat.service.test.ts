import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { ChatService } from './chat.service.js';

type Json = Record<string, unknown>;

interface MessageCreateArgs {
  data: {
    senderId: string;
    body: string;
    bodyMasked: string;
    suspect: boolean;
    avertissementArnaque: boolean;
    severite: number;
    raisons: string[];
    attachments: string[];
    conversationId: string;
  };
}

/**
 * Fabrique un `ChatService` avec des doubles minimalistes. Chaque test exerce
 * seulement une partie des appels Prisma.
 */
function makeService() {
  const messages: Array<Json & { id: string }> = [];
  const fraudSignals: Array<{ pattern: string; severite: number }> = [];
  const notifications: Array<{ userId: string; template: string }> = [];

  const tx = {
    message: {
      create: (args: MessageCreateArgs) => {
        const row = {
          id: `m${messages.length + 1}`,
          createdAt: new Date('2026-09-01T10:00:00Z'),
          readAt: null,
          ...args.data,
          sender: { id: args.data.senderId, fullName: 'Expéditeur', role: 'LOCATAIRE' },
        };
        messages.push(row);
        return Promise.resolve(row);
      },
    },
    conversation: { update: () => Promise.resolve({}) },
  };

  const prisma = {
    conversation: {
      findUnique: () =>
        Promise.resolve({
          id: 'c1',
          listingId: 'l1',
          locataireId: 'loc1',
          proprietaireId: 'prop1',
          contactDebloque: false,
          lastMessageAt: null,
          createdAt: new Date('2026-09-01T09:00:00Z'),
        }),
      upsert: () => Promise.resolve({ id: 'c1' }),
      update: () => Promise.resolve({}),
      findMany: () => Promise.resolve([]),
    },
    listing: {
      findUnique: () =>
        Promise.resolve({ id: 'l1', titre: 'Studio Cocody', status: 'PUBLIEE', ownerId: 'prop1' }),
    },
    user: {
      findUnique: () => Promise.resolve({ kycStatus: 'VERIFIE', id: 'x', fullName: 'X', role: 'LOCATAIRE' }),
      findMany: () => Promise.resolve([{ id: 'admin1' }]),
    },
    message: {
      findMany: () => Promise.resolve([...messages].reverse()),
      count: () => Promise.resolve(0),
      updateMany: () => Promise.resolve({ count: 2 }),
      groupBy: () => Promise.resolve([]),
      findUnique: () => Promise.resolve({ createdAt: new Date('2026-09-01T10:00:00Z') }),
    },
    fraudSignal: {
      create: (args: { data: { pattern: string; severite: number } }) => {
        fraudSignals.push(args.data);
        return Promise.resolve(args.data);
      },
    },
    $transaction: (fn: (client: typeof tx) => Promise<unknown>) => fn(tx),
  };

  const storage = { createDownloadUrl: (k: string) => Promise.resolve(`https://cdn/${k}`) };
  const notif = {
    push: (userId: string, template: string) => {
      notifications.push({ userId, template });
      return Promise.resolve();
    },
  };
  const audit = { record: () => Promise.resolve() };
  const hashing = { pseudonymise: (v: string | null) => (v ? `h(${v})` : null) };
  const config = {
    get: (k: string) =>
      k === 'CHAT_HISTORY_PAGE_SIZE' ? 30 : k === 'CHAT_FRAUD_SEVERITY_THRESHOLD' ? 3 : undefined,
  };
  const realtime = { emitNewMessage: vi.fn(), emitRead: vi.fn(), emitTyping: vi.fn() };
  const score = { record: vi.fn(async () => undefined) };

  const service = new ChatService(
    prisma as never,
    storage as never,
    notif as never,
    audit as never,
    hashing as never,
    config as never,
    realtime as never,
    score as never,
  );
  return { service, realtime, fraudSignals, notifications };
}

const ctx = { ip: '10.0.0.1', userAgent: 'jest' };

describe('ChatService.sendMessage', () => {
  it('masque un numéro pour le destinataire mais pas pour l’expéditeur', async () => {
    const { service, realtime } = makeService();
    const msg = await service.sendMessage(
      'loc1',
      'c1',
      { body: 'Appelle-moi au 07 08 09 10 11', attachments: [] },
      ctx,
    );
    expect(msg.body).toContain('07 08 09 10 11');
    expect(msg.masque).toBe(false);

    expect(realtime.emitNewMessage).toHaveBeenCalledTimes(2);
    const payloads = realtime.emitNewMessage.mock.calls.map(
      (c) => c[1] as { masque: boolean; body: string },
    );
    const versDestinataire = payloads.find((p) => p.masque);
    expect(versDestinataire?.body).toContain('[numéro masqué]');
  });

  it('refuse une pièce jointe qui n’appartient pas à l’expéditeur', async () => {
    const { service } = makeService();
    await expect(
      service.sendMessage(
        'loc1',
        'c1',
        { body: 'voici', attachments: ['chat/prop1/2026-09/abc.jpg'] },
        ctx,
      ),
    ).rejects.toThrow(/pièce jointe/i);
  });

  it('ouvre un signalement anti-fraude et notifie les admins au-delà du seuil', async () => {
    const { service, fraudSignals, notifications } = makeService();
    await service.sendMessage(
      'loc1',
      'c1',
      { body: 'payez l’avance en cash directement, mon whatsapp 07 08 09 10 11', attachments: [] },
      ctx,
    );
    expect(fraudSignals).toHaveLength(1);
    expect(fraudSignals[0].pattern).toMatch(/CHAT_FUITE_COORDONNEES/);
    expect(
      notifications.some((n) => n.userId === 'admin1' && n.template === 'CHAT_ALERTE_FRAUDE'),
    ).toBe(true);
  });

  it('n’ouvre pas de signalement pour un message anodin', async () => {
    const { service, fraudSignals } = makeService();
    await service.sendMessage(
      'loc1',
      'c1',
      { body: 'Bonjour, le studio est-il libre le 1er ?', attachments: [] },
      ctx,
    );
    expect(fraudSignals).toHaveLength(0);
  });

  it('rejette un non-participant', async () => {
    const { service } = makeService();
    await expect(
      service.sendMessage('intrus', 'c1', { body: 'hello', attachments: [] }, ctx),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('ChatService.startConversation', () => {
  it('interdit au propriétaire d’ouvrir une conversation sur sa propre annonce', async () => {
    const { service } = makeService();
    await expect(
      service.startConversation('prop1', { listingId: 'l1' }, ctx),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

describe('ChatService.markConversationRead', () => {
  it('émet un accusé de lecture quand des messages passent à lu', async () => {
    const { service, realtime } = makeService();
    const res = await service.markConversationRead('loc1', 'c1');
    expect(res.misAJour).toBe(2);
    expect(realtime.emitRead).toHaveBeenCalledWith(
      'c1',
      ['loc1', 'prop1'],
      'loc1',
      expect.any(String),
    );
  });
});
