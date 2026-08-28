import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { ModerationDashboard, Transparence } from '@monbail/domain';
import { PrismaService } from '../prisma/prisma.service.js';
import { LedgerService } from '../payments/ledger.service.js';

function mediane(valeurs: number[]): number | null {
  if (valeurs.length === 0) return null;
  const t = [...valeurs].sort((a, b) => a - b);
  const m = Math.floor(t.length / 2);
  return t.length % 2 ? t[m]! : (t[m - 1]! + t[m]!) / 2;
}

@Injectable()
export class TrustService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ledger: LedgerService,
  ) {}

  /** Agrégats publics, arrondis, sans aucune donnée individuelle. */
  async transparence(): Promise<Transparence> {
    const [
      annoncesPubliees,
      annoncesVerifiees,
      comptesVerifies,
      locationsAbouties,
      ventesAbouties,
      sequestreRows,
      litigesOuverts,
      litigesResolus,
      disputesResolues,
      arnaquesBloquees,
      fondsGarantie,
    ] = await Promise.all([
      this.prisma.listing.count({ where: { status: 'PUBLIEE' } }),
      this.prisma.listing.count({ where: { verificationLevel: { not: 'NON_VERIFIE' } } }),
      this.prisma.user.count({ where: { kycStatus: 'VERIFIE' } }),
      this.prisma.escrowTransaction.count({ where: { state: { in: ['BAIL_ACTIF', 'CLOTUREE'] } } }),
      this.prisma.saleEscrowTransaction.count({ where: { state: 'CLOTUREE' } }),
      this.prisma.ledgerEntry.aggregate({
        where: { account: 'SEQUESTRE', direction: 'DEBIT' },
        _sum: { amountXof: true },
      }),
      this.prisma.dispute.count({ where: { status: { in: ['OUVERT', 'INSTRUCTION'] } } }),
      this.prisma.dispute.count({ where: { status: { in: ['TRANCHE', 'CLOS'] } } }),
      this.prisma.dispute.findMany({
        where: { resolvedAt: { not: null } },
        select: { createdAt: true, resolvedAt: true },
      }),
      this.prisma.fraudSignal.count(),
      this.prisma.guaranteeFundEntry.aggregate({ _sum: { montant: true } }),
    ]);

    const delais = disputesResolues.map(
      (d) => (d.resolvedAt!.getTime() - d.createdAt.getTime()) / 86_400_000,
    );
    const medianeDelai = mediane(delais);

    const montantBrut = sequestreRows._sum.amountXof ?? 0;

    return {
      genereLe: new Date().toISOString(),
      annoncesPubliees,
      annoncesVerifiees,
      comptesVerifies,
      transactionsSecurisees: locationsAbouties + ventesAbouties,
      montantSequestreCumule: Math.round(montantBrut / 100_000) * 100_000,
      litigesOuverts,
      litigesResolus,
      delaiMedianResolutionJours:
        medianeDelai == null ? null : Math.round(medianeDelai * 10) / 10,
      arnaquesBloquees,
      fondsGarantieSolde: fondsGarantie._sum.montant ?? 0,
    };
  }

  /** Compteurs de la file de modération (admin). */
  async moderationDashboard(): Promise<ModerationDashboard> {
    const [
      kycEnAttente,
      agencesEnAttente,
      annoncesAModerer,
      signalementsOuverts,
      litigesOuverts,
      ticketsOuverts,
      ticketsUrgents,
      anomalies,
      transactionsEnRevue,
    ] = await Promise.all([
      this.prisma.user.count({ where: { kycStatus: 'EN_COURS' } }),
      this.prisma.organisation.count({ where: { status: 'EN_ATTENTE' } }),
      this.prisma.listing.count({ where: { status: 'EN_MODERATION' } }),
      this.prisma.listingReport.count({ where: { status: 'OUVERT' } }),
      this.prisma.dispute.count({ where: { status: { in: ['OUVERT', 'INSTRUCTION'] } } }),
      this.prisma.supportTicket.count({
        where: { status: { in: ['OUVERT', 'EN_COURS', 'EN_ATTENTE_USAGER'] } },
      }),
      this.prisma.supportTicket.count({
        where: { priorite: 'URGENTE', status: { notIn: ['RESOLU', 'FERME'] } },
      }),
      this.ledger.transactionsDesequilibrees(),
      this.prisma.payment.count({
        where: {
          status: 'EN_ATTENTE',
          failureReason: { contains: 'incohérent', mode: Prisma.QueryMode.insensitive },
        },
      }),
    ]);

    return {
      kycEnAttente,
      agencesEnAttente,
      annoncesAModerer,
      signalementsOuverts,
      litigesOuverts,
      ticketsOuverts,
      ticketsUrgents,
      grandLivreEquilibre: anomalies.length === 0,
      transactionsEnRevue,
    };
  }
}
