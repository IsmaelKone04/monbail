import { describe, expect, it, vi } from 'vitest';
import { ServicesService } from './services.service.js';

type ReqRow = Record<string, unknown>;

function makeService(opts: { request?: ReqRow; enabled?: boolean } = {}) {
  const current: ReqRow = {
    id: '11111111-1111-1111-1111-111111111111',
    reference: 'SRV-ABCDE',
    requesterId: 'user-1',
    type: 'MENAGE',
    status: 'NOUVELLE',
    taille: 'MOYEN',
    commune: 'COCODY',
    quartier: null,
    adresse: null,
    surfaceM2: 60,
    nombrePieces: 3,
    communeDepart: null,
    distance: null,
    etagesSansAscenseur: null,
    emballage: false,
    menageApprofondi: false,
    vitres: false,
    dateSouhaitee: null,
    notes: null,
    montantEstime: 35_000,
    fourchetteBasse: 30_000,
    fourchetteHaute: 40_000,
    hypotheses: ['Ménage complet'],
    prestataireId: null,
    montantDevis: null,
    dateProgrammee: null,
    messagePrestataire: null,
    noteInterne: null,
    escrowId: null,
    note: null,
    commentaire: null,
    createdAt: new Date('2026-09-05T09:00:00Z'),
    updatedAt: new Date('2026-09-05T09:00:00Z'),
    ...opts.request,
  };

  const prisma = {
    serviceRequest: {
      create: vi.fn(async ({ data }: { data: ReqRow }) => {
        Object.assign(current, data, { prestataire: null });
        return current;
      }),
      findUnique: vi.fn(async () => ({ ...current })),
      findUniqueOrThrow: vi.fn(async () => ({ ...current, prestataire: null })),
      findMany: vi.fn(async () => [{ ...current, prestataire: null }]),
      update: vi.fn(async ({ data }: { data: ReqRow }) => {
        Object.assign(current, data);
        return current;
      }),
      aggregate: vi.fn(async () => ({ _avg: { note: 4 }, _count: { note: 2 } })),
    },
    serviceProvider: {
      update: vi.fn(async () => ({})),
    },
    user: { findMany: vi.fn(async () => [{ id: 'admin-1' }]) },
  };
  const notifications = { push: vi.fn(async () => undefined) };
  const audit = { record: vi.fn(async () => undefined) };
  const config = {
    get: vi.fn((k: string) =>
      k === 'SERVICE_MARKETPLACE_ENABLED' ? (opts.enabled ?? true) : undefined,
    ),
  };
  const service = new ServicesService(
    prisma as never,
    notifications as never,
    audit as never,
    config as never,
  );
  return { service, prisma, notifications, current };
}

const ctx = { ip: null, userAgent: null };

describe('ServicesService.estimer', () => {
  it('délègue au barème déterministe du domaine', () => {
    const { service } = makeService();
    const r = service.estimer({
      type: 'DEMENAGEMENT',
      surfaceM2: 30,
      nombrePieces: 1,
      distance: 'MEME_COMMUNE',
    });
    expect(r.montantEstime).toBe(45_000);
    expect(r.taille).toBe('PETIT');
  });
});

describe('ServicesService.create', () => {
  it('fige l’estimation, génère une référence et notifie les admins', async () => {
    const { service, prisma, notifications } = makeService();
    const view = await service.create(
      'user-1',
      { type: 'MENAGE', surfaceM2: 60, nombrePieces: 3, commune: 'COCODY', menageApprofondi: true },
      ctx,
    );
    const data = prisma.serviceRequest.create.mock.calls[0]![0].data as ReqRow;
    // 35 000 × 1,4 = 49 000 → arrondi au multiple de 5 000 le plus proche = 50 000
    expect(data.montantEstime).toBe(50_000);
    expect(String(data.reference)).toMatch(/^SRV-[A-Z0-9]{5}$/);
    expect(view.reference).toBe(data.reference);
    expect(notifications.push).toHaveBeenCalledWith(
      'admin-1',
      'SERVICE_DEMANDE_RECUE',
      expect.objectContaining({ type: 'MENAGE' }),
    );
  });

  it('refuse quand la place de marché est désactivée', async () => {
    const { service } = makeService({ enabled: false });
    await expect(
      service.create('user-1', { type: 'MENAGE', surfaceM2: 60, nombrePieces: 3, commune: 'COCODY' }, ctx),
    ).rejects.toThrow(/pas encore disponible/);
  });
});

describe('ServicesService.cancel', () => {
  it('refuse d’annuler une prestation déjà réalisée', async () => {
    const { service } = makeService({ request: { status: 'REALISEE' } });
    await expect(service.cancel('user-1', 'id')).rejects.toThrow(/ne peut plus être annulée/);
  });
  it('annule une demande encore ouverte', async () => {
    const { service, current } = makeService({ request: { status: 'DEVIS_ENVOYE' } });
    await service.cancel('user-1', 'id');
    expect(current.status).toBe('ANNULEE');
  });
});

describe('ServicesService.rate', () => {
  it('refuse une note avant réalisation', async () => {
    const { service } = makeService({ request: { status: 'PLANIFIEE' } });
    await expect(service.rate('user-1', 'id', { note: 5 })).rejects.toThrow(/une fois réalisée/);
  });
  it('enregistre la note et recalcule la moyenne du prestataire', async () => {
    const { service, prisma, current } = makeService({
      request: { status: 'REALISEE', prestataireId: 'prov-1' },
    });
    await service.rate('user-1', 'id', { note: 4, commentaire: 'Rapide' });
    expect(current.note).toBe(4);
    expect(prisma.serviceProvider.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ noteMoyenne: 4, nbAvis: 2 }) }),
    );
  });
});

describe('ServicesService.adminUpdate', () => {
  it('exige un montant de devis avant de passer en DEVIS_ENVOYE', async () => {
    const { service } = makeService();
    await expect(
      service.adminUpdate('admin-1', 'id', { status: 'DEVIS_ENVOYE' }),
    ).rejects.toThrow(/montant du devis/);
  });
  it('notifie l’usager au changement de statut', async () => {
    const { service, notifications } = makeService();
    await service.adminUpdate('admin-1', 'id', { status: 'EN_QUALIFICATION' });
    expect(notifications.push).toHaveBeenCalledWith(
      'user-1',
      'SERVICE_STATUT',
      expect.objectContaining({ status: 'EN_QUALIFICATION' }),
    );
  });
});
