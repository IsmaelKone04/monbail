import { describe, expect, it, vi } from 'vitest';
import { ScoreEventReason } from '@monbail/domain';
import { ScoreService } from './score.service.js';

function makeService() {
  const events: Array<{ userId: string; reason: string; delta: number; factKey: string }> = [];
  let lastScore: number | null = null;

  const prisma = {
    scoreEvent: {
      upsert: vi.fn(async ({ where, create }: { where: { userId_factKey: { userId: string; factKey: string } }; create: { userId: string; reason: string; delta: number; factKey: string } }) => {
        const exists = events.some(
          (e) => e.userId === where.userId_factKey.userId && e.factKey === where.userId_factKey.factKey,
        );
        if (!exists) events.push(create);
        return { createdAt: new Date(), delta: create.delta };
      }),
      findMany: vi.fn(async ({ where }: { where: { userId: string } }) =>
        events.filter((e) => e.userId === where.userId).map((e) => ({ reason: e.reason, delta: e.delta })),
      ),
    },
    user: {
      update: vi.fn(async ({ data }: { data: { monbailScore: number } }) => {
        lastScore = data.monbailScore;
        return {};
      }),
      findUnique: vi.fn(async () => ({ monbailScore: lastScore, scoreUpdatedAt: new Date() })),
    },
  };
  const config = { get: vi.fn(() => true) };
  const service = new ScoreService(prisma as never, config as never);
  return { service, prisma, getLastScore: () => lastScore };
}

describe('ScoreService', () => {
  it('recalcule un score déterministe à partir du journal', async () => {
    const { service, getLastScore } = makeService();
    await service.record('u1', ScoreEventReason.KYC_VERIFIE, 'kyc-verifie');
    expect(getLastScore()).toBe(65); // base 50 + 15
    await service.record('u1', ScoreEventReason.TRANSACTION_ABOUTIE, 'escrow-abouti:e1');
    expect(getLastScore()).toBe(70); // + 5
  });

  it('est idempotent : rejouer le même fait ne rebouge pas le score', async () => {
    const { service, prisma, getLastScore } = makeService();
    await service.record('u1', ScoreEventReason.SIGNALEMENT_FONDE, 'sig:1');
    const apres1 = getLastScore();
    await service.record('u1', ScoreEventReason.SIGNALEMENT_FONDE, 'sig:1');
    expect(getLastScore()).toBe(apres1);
    // 2 upserts mais un seul événement stocké
    expect(prisma.scoreEvent.upsert).toHaveBeenCalledTimes(2);
  });

  it('détaille le score par motif', async () => {
    const { service } = makeService();
    await service.record('u1', ScoreEventReason.KYC_VERIFIE, 'kyc-verifie');
    const d = await service.detail('u1');
    expect(d.lignes[0].reason).toBe(ScoreEventReason.KYC_VERIFIE);
    expect(d.lignes[0].libelle).toBe('Identité vérifiée');
  });
});
