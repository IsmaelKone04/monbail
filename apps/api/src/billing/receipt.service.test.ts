import { describe, expect, it, vi } from 'vitest';
import { ReceiptType } from '@monbail/domain';
import { ReceiptService } from './receipt.service.js';

function makeService(tvaRate = 0) {
  const receipts: Array<Record<string, unknown>> = [];
  let seq = 0;

  const prisma = {
    receipt: {
      findUnique: vi.fn(async ({ where }: { where: { paymentId: string } }) =>
        receipts.find((r) => r.paymentId === where.paymentId) ?? null,
      ),
      findFirst: vi.fn(async ({ where }: { where: { escrowId: string; type: string } }) =>
        receipts.find((r) => r.escrowId === where.escrowId && r.type === where.type) ?? null,
      ),
      findMany: vi.fn(async () => receipts),
    },
    $transaction: vi.fn(async (fn: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        receipt: {
          create: vi.fn(async ({ data }: { data: Record<string, unknown> }) => {
            seq += 1;
            const row = { id: `r${seq}`, sequence: seq, ...data };
            receipts.push(row);
            return row;
          }),
          update: vi.fn(async ({ where, data }: { where: { id: string }; data: Record<string, unknown> }) => {
            const row = receipts.find((r) => r.id === where.id)!;
            Object.assign(row, data);
            return row;
          }),
        },
      };
      return fn(tx);
    }),
  };
  const pricing = { tvaRate: vi.fn(async () => tvaRate) };
  return { service: new ReceiptService(prisma as never, pricing as never), receipts };
}

describe('ReceiptService.emit', () => {
  it('numérote séquentiellement et sans TVA laisse HT = TTC', async () => {
    const { service } = makeService(0);
    const r1 = await service.emit({
      userId: 'u1',
      type: ReceiptType.BOOST_ANNONCE,
      montantTTC: 6000,
      paymentId: 'p1',
      lignes: [{ libelle: 'Boost', montantHT: 6000 }],
    });
    expect(r1.numero).toMatch(/^REC-\d{4}-00001$/);
    expect(r1.montantHT).toBe(6000);
    expect(r1.montantTVA).toBe(0);

    const r2 = await service.emit({
      userId: 'u2',
      type: ReceiptType.BOOST_ANNONCE,
      montantTTC: 2000,
      paymentId: 'p2',
      lignes: [{ libelle: 'Boost', montantHT: 2000 }],
    });
    expect(r2.numero).toMatch(/00002$/);
  });

  it('avec TVA 18 % décompose le TTC', async () => {
    const { service } = makeService(0.18);
    const r = await service.emit({
      userId: 'u1',
      type: ReceiptType.PACK_VENTE_SECURISEE,
      montantTTC: 11_800,
      paymentId: 'p3',
      lignes: [{ libelle: 'Pack', montantHT: 11_800 }],
    });
    expect(r.montantHT).toBe(10_000);
    expect(r.montantTVA).toBe(1_800);
  });

  it('est idempotent sur paymentId', async () => {
    const { service, receipts } = makeService();
    await service.emit({
      userId: 'u1',
      type: ReceiptType.BOOST_ANNONCE,
      montantTTC: 6000,
      paymentId: 'p9',
      lignes: [],
    });
    await service.emit({
      userId: 'u1',
      type: ReceiptType.BOOST_ANNONCE,
      montantTTC: 6000,
      paymentId: 'p9',
      lignes: [],
    });
    expect(receipts).toHaveLength(1);
  });

  it('est idempotent sur (escrowId, type) pour une commission', async () => {
    const { service, receipts } = makeService();
    const input = {
      userId: 'u1',
      type: ReceiptType.COMMISSION_SEQUESTRE_LOCATION,
      montantTTC: 12_000,
      escrowId: 'e1',
      lignes: [],
    };
    await service.emit(input);
    await service.emit(input);
    expect(receipts).toHaveLength(1);
  });
});
