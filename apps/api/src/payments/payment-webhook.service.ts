import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Payment } from '@prisma/client';
import { paymentWebhookSchema, type PaymentWebhookInput } from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { IdempotencyService } from '../common/idempotency/idempotency.service.js';
import { WebhookVerifier } from '../common/webhooks/webhook-verifier.js';
import { AppConfigService } from '../config/config.module.js';
import { MonetizationService } from '../monetization/monetization.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EscrowService } from './escrow.service.js';
import { SaleEscrowService } from './sale-escrow.service.js';

export interface WebhookIngestInput {
  provider: string;
  rawBody: string | Buffer;
  signature: string | undefined;
  timestamp: string | undefined;
}

export interface WebhookIngestResult {
  status: 'applique' | 'ignore_doublon' | 'sans_correspondance' | 'en_revue';
}

/**
 * Point d'entrée **unique** des webhooks de paiement (contrôleur HTTP et
 * simulateur). Ordre imposé :
 *   1. signature HMAC vérifiée sur le corps brut + fraîcheur (anti-rejeu) ;
 *   2. déduplication persistante sur `providerEventId` ;
 *   3. exécution unique (`IdempotencyService`) du traitement métier ;
 *   4. journalisation systématique dans `payment_event`.
 * Aucune transition d'état n'est déclenchée avant l'étape 1.
 */
@Injectable()
export class PaymentWebhookService {
  private readonly logger = new Logger(PaymentWebhookService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly verifier: WebhookVerifier,
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
    private readonly escrow: EscrowService,
    private readonly saleEscrow: SaleEscrowService,
    @Inject(forwardRef(() => MonetizationService))
    private readonly monetization: MonetizationService,
  ) {}

  async ingest(input: WebhookIngestInput): Promise<WebhookIngestResult> {
    const raw = typeof input.rawBody === 'string' ? input.rawBody : input.rawBody.toString('utf8');

    const verification = this.verifier.verify({
      rawBody: raw,
      signature: input.signature,
      timestamp: input.timestamp,
      secret: this.config.get('PAYMENT_WEBHOOK_SECRET'),
      scheme: 'timestamp.body',
      encoding: 'hex',
      toleranceSeconds: this.config.get('PAYMENT_WEBHOOK_TOLERANCE_S'),
    });

    let payload: PaymentWebhookInput;
    try {
      payload = paymentWebhookSchema.parse(JSON.parse(raw));
    } catch {
      // Corps illisible : on trace le minimum possible et on refuse.
      await this.prisma.paymentEvent
        .create({
          data: {
            provider: input.provider,
            providerEventId: `illisible:${Date.now()}`,
            eventType: 'inconnu',
            signatureValid: verification.valid,
            rawPayload: { raw: raw.slice(0, 2000) },
            outcome: 'CORPS_ILLISIBLE',
          },
        })
        .catch(() => undefined);
      throw new BadRequestException('Corps de webhook invalide');
    }

    if (!verification.valid) {
      // Clé distincte : un événement rejeté ne doit pas « réserver » l'identifiant
      // d'un événement légitime qui arriverait ensuite.
      await this.prisma.paymentEvent
        .create({
          data: {
            provider: input.provider,
            providerEventId: `rejet:${payload.eventId}:${Date.now()}`,
            eventType: payload.event,
            signatureValid: false,
            rawPayload: payload as unknown as Prisma.InputJsonValue,
            outcome: 'SIGNATURE_INVALIDE',
          },
        })
        .catch(() => undefined);
      this.logger.warn(
        `Webhook ${input.provider} rejeté (${verification.reason}) pour ${payload.eventId}`,
      );
      await this.audit.record({
        action: 'WEBHOOK_SIGNATURE_INVALIDE',
        entityType: 'PaymentEvent',
        entityId: payload.eventId,
        metadata: { provider: input.provider, reason: verification.reason },
      });
      throw new UnauthorizedException('Signature de webhook invalide');
    }

    // Déduplication persistante.
    const deja = await this.prisma.paymentEvent.findUnique({
      where: { providerEventId: payload.eventId },
    });
    if (deja) {
      this.logger.log(`Webhook ${payload.eventId} déjà traité (${deja.outcome}) — ignoré`);
      return { status: 'ignore_doublon' };
    }

    const { result } = await this.idempotency.run(`webhook:${payload.eventId}`, 86_400, () =>
      this.apply(input.provider, payload),
    );
    return result;
  }

  private async apply(
    provider: string,
    payload: PaymentWebhookInput,
  ): Promise<WebhookIngestResult> {
    const payment = await this.prisma.payment.findFirst({
      where: { providerRef: payload.providerRef },
    });
    if (!payment) {
      await this.record(provider, payload, true, 'SANS_CORRESPONDANCE');
      this.logger.warn(
        `Webhook ${payload.eventId} sans paiement correspondant (${payload.providerRef})`,
      );
      return { status: 'sans_correspondance' };
    }

    const evenement = await this.record(provider, payload, true, 'EN_COURS', payment.id);

    try {
      await this.dispatch(payment, payload);
    } catch (e) {
      await this.prisma.paymentEvent.update({
        where: { id: evenement.id },
        data: { outcome: 'ERREUR', processedAt: new Date() },
      });
      throw e;
    }

    // Relecture du paiement : a-t-il vraiment avancé, ou est-il en revue ?
    const apres = await this.prisma.payment.findUnique({ where: { id: payment.id } });
    const enRevue = apres?.status === 'EN_ATTENTE' && apres.failureReason?.includes('incohérent');
    await this.prisma.paymentEvent.update({
      where: { id: evenement.id },
      data: { outcome: enRevue ? 'MONTANT_INCOHERENT' : 'APPLIQUE', processedAt: new Date() },
    });
    return { status: enRevue ? 'en_revue' : 'applique' };
  }

  private async dispatch(payment: Payment, payload: PaymentWebhookInput): Promise<void> {
    const echec = payload.event === 'payment.failed';
    const raison = echec ? 'paiement refusé par l’opérateur' : '';

    switch (payment.purpose) {
      case 'DEPOT_SEQUESTRE':
        return echec
          ? this.escrow.onDepositFailed(payment.id, raison)
          : this.escrow.onDepositConfirmed(payment.id, payload.amount);
      case 'DEPOT_ARRHES':
        return echec
          ? this.saleEscrow.onArrhesFailed(payment.id, raison)
          : this.saleEscrow.onArrhesConfirmed(payment.id, payload.amount);
      case 'LIBERATION_BAILLEUR':
        return this.escrow.onPayoutConfirmed(payment.id, 'payout');
      case 'LIBERATION_VENDEUR':
        return this.saleEscrow.onPayoutConfirmed(payment.id, 'payout');
      case 'REMBOURSEMENT':
        return payment.saleEscrowId
          ? this.saleEscrow.onPayoutConfirmed(payment.id, 'refund')
          : this.escrow.onPayoutConfirmed(payment.id, 'refund');
      case 'BOOST_ANNONCE':
      case 'PACK_VENTE_SECURISEE':
        return this.monetization.onPaid(payment.id, echec);
      default:
        this.logger.warn(`Webhook pour un purpose non géré : ${payment.purpose}`);
    }
  }

  private record(
    provider: string,
    payload: PaymentWebhookInput,
    signatureValid: boolean,
    outcome: string,
    paymentId?: string,
  ): Promise<{ id: string }> {
    return this.prisma.paymentEvent.create({
      data: {
        provider,
        providerEventId: payload.eventId,
        eventType: payload.event,
        paymentId: paymentId ?? null,
        signatureValid,
        rawPayload: payload as unknown as Prisma.InputJsonValue,
        outcome,
      },
      select: { id: true },
    });
  }
}
