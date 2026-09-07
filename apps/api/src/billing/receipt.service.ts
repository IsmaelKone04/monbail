import { ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import type { Prisma, Receipt } from '@prisma/client';
import {
  RECEIPT_TYPE_LABEL,
  ReceiptType,
  decouperTVA,
  numeroRecu,
  type LigneReçu,
  type ReceiptListItem,
  type ReceiptView,
} from '@monbail/domain';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricingService } from './pricing.service.js';

interface EmitInput {
  userId: string;
  type: ReceiptType;
  montantTTC: number;
  lignes: LigneReçu[];
  paymentId?: string;
  escrowId?: string;
}

@Injectable()
export class ReceiptService {
  private readonly logger = new Logger(ReceiptService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly pricing: PricingService,
  ) {}

  /**
   * Émet un reçu numéroté. Idempotent sur `paymentId` : si un reçu existe déjà
   * pour ce paiement, on le renvoie sans en créer un second. Best-effort côté
   * appelant : un échec ici ne doit pas faire échouer l'encaissement.
   */
  async emit(input: EmitInput): Promise<Receipt> {
    if (input.paymentId) {
      const existant = await this.prisma.receipt.findUnique({
        where: { paymentId: input.paymentId },
      });
      if (existant) return existant;
    } else if (input.escrowId) {
      // Commission de séquestre : un seul reçu par séquestre et par type.
      const existant = await this.prisma.receipt.findFirst({
        where: { escrowId: input.escrowId, type: input.type },
      });
      if (existant) return existant;
    }

    const tvaRate = await this.pricing.tvaRate();
    const d = decouperTVA(input.montantTTC, tvaRate);
    const annee = new Date().getFullYear();

    return this.prisma.$transaction(async (tx) => {
      const brouillon = await tx.receipt.create({
        data: {
          numero: `TMP-${randomUUID()}`,
          userId: input.userId,
          type: input.type,
          lignes: input.lignes as unknown as Prisma.InputJsonValue,
          montantHT: d.montantHT,
          montantTVA: d.montantTVA,
          montantTTC: d.montantTTC,
          tvaRate: d.tvaRate,
          paymentId: input.paymentId ?? null,
          escrowId: input.escrowId ?? null,
        },
      });
      return tx.receipt.update({
        where: { id: brouillon.id },
        data: { numero: numeroRecu(annee, brouillon.sequence) },
      });
    });
  }

  async listMine(userId: string): Promise<ReceiptListItem[]> {
    const rows = await this.prisma.receipt.findMany({
      where: { userId },
      orderBy: { emisLe: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      numero: r.numero,
      type: r.type,
      typeLibelle: RECEIPT_TYPE_LABEL[r.type],
      montantTTC: r.montantTTC,
      devise: r.currency,
      emisLe: r.emisLe.toISOString(),
    }));
  }

  async view(userId: string, id: string, adminBypass = false): Promise<ReceiptView> {
    const r = await this.prisma.receipt.findUnique({
      where: { id },
      include: { user: { select: { fullName: true } } },
    });
    if (!r) throw new NotFoundException('Reçu introuvable');
    if (!adminBypass && r.userId !== userId) {
      throw new ForbiddenException('Ce reçu ne vous appartient pas');
    }
    return {
      id: r.id,
      numero: r.numero,
      type: r.type,
      typeLibelle: RECEIPT_TYPE_LABEL[r.type],
      lignes: (r.lignes as unknown as LigneReçu[]) ?? [],
      montantHT: r.montantHT,
      montantTVA: r.montantTVA,
      montantTTC: r.montantTTC,
      tvaRate: r.tvaRate,
      devise: r.currency,
      emisLe: r.emisLe.toISOString(),
      beneficiaire: r.user.fullName,
    };
  }

  async adminList(): Promise<ReceiptListItem[]> {
    const rows = await this.prisma.receipt.findMany({
      orderBy: { emisLe: 'desc' },
      take: 500,
    });
    return rows.map((r) => ({
      id: r.id,
      numero: r.numero,
      type: r.type,
      typeLibelle: RECEIPT_TYPE_LABEL[r.type],
      montantTTC: r.montantTTC,
      devise: r.currency,
      emisLe: r.emisLe.toISOString(),
    }));
  }
}
