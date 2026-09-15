import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { assertLivreEquilibre, type LedgerAccount, type LedgerEntryDraft } from '@monbail/domain';
import { PrismaService } from '../prisma/prisma.service.js';

/** Sous-ensemble du client Prisma transactionnel réellement utilisé ici. */
export interface LedgerTxClient {
  ledgerEntry: {
    findFirst(args: {
      where: { idempotencyKey: string };
      select?: { id: true };
    }): Promise<{ id: string } | null>;
    createMany(args: { data: Prisma.LedgerEntryCreateManyInput[] }): Promise<{ count: number }>;
  };
}

export interface PostEntriesInput {
  /** Clé du LOT : une transition = un lot ; rejouer le lot est sans effet. */
  idempotencyKey: string;
  escrowId?: string | null;
  saleEscrowId?: string | null;
  reservationEscrowId?: string | null;
  locationVenteEscrowId?: string | null;
  entries: LedgerEntryDraft[];
  metadata?: Prisma.InputJsonValue;
}

interface IntegrityRow {
  escrowId: string | null;
  saleEscrowId: string | null;
  reservationEscrowId: string | null;
  locationVenteEscrowId: string | null;
  debit: bigint;
  credit: bigint;
}

/**
 * Grand livre append-only. Aucune méthode ne fait d'`UPDATE` ni de `DELETE` :
 * une correction est une nouvelle écriture inverse. Toute écriture passe par
 * `postEntries`, dans la transaction qui porte aussi la transition d'état.
 */
@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Écrit un lot d'écritures équilibré. Idempotent sur `idempotencyKey` : si le
   * lot est déjà présent, ne réécrit rien et renvoie `{ posted: false }`.
   */
  async postEntries(tx: LedgerTxClient, input: PostEntriesInput): Promise<{ posted: boolean }> {
    assertLivreEquilibre(input.entries);

    const deja = await tx.ledgerEntry.findFirst({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true },
    });
    if (deja) return { posted: false };

    await tx.ledgerEntry.createMany({
      data: input.entries.map((e) => ({
        escrowId: input.escrowId ?? null,
        saleEscrowId: input.saleEscrowId ?? null,
        reservationEscrowId: input.reservationEscrowId ?? null,
        locationVenteEscrowId: input.locationVenteEscrowId ?? null,
        account: e.account,
        direction: e.direction,
        amountXof: e.amountXof,
        reference: e.reference,
        idempotencyKey: input.idempotencyKey,
        metadata: input.metadata,
      })),
    });
    return { posted: true };
  }

  /** Solde net par compte pour un séquestre de location (débit − crédit). */
  async soldesEscrow(escrowId: string): Promise<Record<LedgerAccount, number>> {
    return this.soldesPour({ escrowId });
  }

  /** Solde net par compte pour un séquestre de courte durée (débit − crédit). */
  async soldesReservationEscrow(
    reservationEscrowId: string,
  ): Promise<Record<LedgerAccount, number>> {
    return this.soldesPour({ reservationEscrowId });
  }

  /** Solde net par compte pour un séquestre de location-vente (débit − crédit). */
  async soldesLocationVenteEscrow(
    locationVenteEscrowId: string,
  ): Promise<Record<LedgerAccount, number>> {
    return this.soldesPour({ locationVenteEscrowId });
  }

  private async soldesPour(
    where: Prisma.LedgerEntryWhereInput,
  ): Promise<Record<LedgerAccount, number>> {
    const rows = await this.prisma.ledgerEntry.groupBy({
      by: ['account', 'direction'],
      where,
      _sum: { amountXof: true },
    });
    const soldes = {} as Record<LedgerAccount, number>;
    for (const r of rows) {
      const signe = r.direction === 'DEBIT' ? 1 : -1;
      soldes[r.account] = (soldes[r.account] ?? 0) + signe * (r._sum.amountXof ?? 0);
    }
    return soldes;
  }

  /**
   * Contrôle d'intégrité : renvoie les transactions dont Σ DEBIT ≠ Σ CREDIT.
   * Une liste non vide est une anomalie grave (à geler + alerter).
   */
  async transactionsDesequilibrees(): Promise<
    Array<{
      escrowId: string | null;
      saleEscrowId: string | null;
      reservationEscrowId: string | null;
      locationVenteEscrowId: string | null;
      ecart: number;
    }>
  > {
    // Les 4 colonnes de rattachement DOIVENT toutes figurer au GROUP BY : sinon
    // toutes les écritures d'un flux dont la colonne manque retombent dans un
    // même groupe "tout-null" commun, et une anomalie individuelle peut être
    // masquée par une autre qui la compense dans l'autre sens (faux négatif
    // silencieux sur ce filet de sécurité comptable).
    const rows = await this.prisma.$queryRaw<IntegrityRow[]>(Prisma.sql`
      SELECT
        "escrowId",
        "saleEscrowId",
        "reservationEscrowId",
        "locationVenteEscrowId",
        COALESCE(SUM(CASE WHEN "direction" = 'DEBIT'  THEN "amountXof" ELSE 0 END), 0) AS "debit",
        COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountXof" ELSE 0 END), 0) AS "credit"
      FROM "public"."LedgerEntry"
      GROUP BY "escrowId", "saleEscrowId", "reservationEscrowId", "locationVenteEscrowId"
      HAVING COALESCE(SUM(CASE WHEN "direction" = 'DEBIT'  THEN "amountXof" ELSE 0 END), 0)
           <> COALESCE(SUM(CASE WHEN "direction" = 'CREDIT' THEN "amountXof" ELSE 0 END), 0)
    `);
    return rows.map((r) => ({
      escrowId: r.escrowId,
      saleEscrowId: r.saleEscrowId,
      reservationEscrowId: r.reservationEscrowId,
      locationVenteEscrowId: r.locationVenteEscrowId,
      ecart: Number(r.debit) - Number(r.credit),
    }));
  }
}
