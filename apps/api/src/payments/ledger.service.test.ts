import { describe, expect, it, vi } from 'vitest';
import { LedgerAccount, LedgerDirection, transfert } from '@monbail/domain';
import { LedgerService, type LedgerTxClient } from './ledger.service.js';

function fakeTx(existing = false): {
  tx: LedgerTxClient;
  created: () => unknown[];
} {
  const rows: unknown[] = [];
  const tx: LedgerTxClient = {
    ledgerEntry: {
      findFirst: vi.fn().mockResolvedValue(existing ? { id: 'x' } : null),
      createMany: vi.fn().mockImplementation((args: { data: unknown[] }) => {
        rows.push(...args.data);
        return Promise.resolve({ count: args.data.length });
      }),
    },
  };
  return { tx, created: () => rows };
}

const service = new LedgerService({} as never);

describe('LedgerService.postEntries', () => {
  it('écrit un lot équilibré et renvoie posted:true', async () => {
    const { tx, created } = fakeTx();
    const res = await service.postEntries(tx, {
      idempotencyKey: 'k1',
      escrowId: 'e1',
      entries: transfert(LedgerAccount.PSP, LedgerAccount.SEQUESTRE, 120_000, 'dépôt'),
    });
    expect(res.posted).toBe(true);
    expect(created()).toHaveLength(2);
  });

  it('refuse un lot déséquilibré (aucune écriture)', async () => {
    const { tx, created } = fakeTx();
    await expect(
      service.postEntries(tx, {
        idempotencyKey: 'k2',
        entries: [
          {
            account: LedgerAccount.SEQUESTRE,
            direction: LedgerDirection.DEBIT,
            amountXof: 100,
            reference: 'a',
          },
          {
            account: LedgerAccount.PSP,
            direction: LedgerDirection.CREDIT,
            amountXof: 90,
            reference: 'a',
          },
        ],
      }),
    ).rejects.toThrow();
    expect(created()).toHaveLength(0);
  });

  it('écrit locationVenteEscrowId sur chaque écriture (pas de retombée dans un groupe tout-null)', async () => {
    const { tx, created } = fakeTx();
    await service.postEntries(tx, {
      idempotencyKey: 'k-lv',
      locationVenteEscrowId: 'lv-1',
      entries: transfert(LedgerAccount.PSP, LedgerAccount.SEQUESTRE, 75_000, 'échéance location-vente'),
    });
    const rows = created() as Array<{ escrowId: unknown; locationVenteEscrowId: unknown }>;
    expect(rows).toHaveLength(2);
    for (const r of rows) {
      expect(r.locationVenteEscrowId).toBe('lv-1');
      expect(r.escrowId).toBeNull();
    }
  });

  it('est idempotent : un lot déjà présent n’est pas réécrit', async () => {
    const { tx, created } = fakeTx(true);
    const res = await service.postEntries(tx, {
      idempotencyKey: 'k3',
      entries: transfert(LedgerAccount.SEQUESTRE, LedgerAccount.BAILLEUR, 50_000, 'avance'),
    });
    expect(res.posted).toBe(false);
    expect(created()).toHaveLength(0);
  });
});
