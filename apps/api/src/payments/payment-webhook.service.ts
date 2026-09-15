import {
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
  forwardRef,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Payment } from '@prisma/client';
import type { PaymentWebhookInput } from '@monbail/domain';
import { AuditService } from '../common/audit/audit.service.js';
import { IdempotencyService } from '../common/idempotency/idempotency.service.js';
import { MonetizationService } from '../monetization/monetization.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { EscrowService } from './escrow.service.js';
import { LocationVenteEscrowService } from './location-vente-escrow.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';
import { SaleEscrowService } from './sale-escrow.service.js';
import { ShortStayEscrowService } from './short-stay-escrow.service.js';

export interface WebhookIngestInput {
  provider: string;
  rawBody: string | Buffer;
  headers: Record<string, string | undefined>;
}

export interface WebhookIngestResult {
  status: 'applique' | 'ignore_doublon' | 'ignore' | 'sans_correspondance' | 'en_revue';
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
    private readonly idempotency: IdempotencyService,
    private readonly audit: AuditService,
    private readonly escrow: EscrowService,
    private readonly saleEscrow: SaleEscrowService,
    private readonly stayEscrow: ShortStayEscrowService,
    private readonly locationVenteEscrow: LocationVenteEscrowService,
    @Inject(PAYMENT_PROVIDER)
    private readonly provider: PaymentProvider,
    @Inject(forwardRef(() => MonetizationService))
    private readonly monetization: MonetizationService,
  ) {}

  async ingest(input: WebhookIngestInput): Promise<WebhookIngestResult> {
    const raw = typeof input.rawBody === 'string' ? input.rawBody : input.rawBody.toString('utf8');

    // Un webhook destiné à un PSP non actif : on ne sait pas le vérifier.
    if (input.provider !== this.provider.name) {
      throw new NotFoundException(
        `Aucun prestataire de paiement « ${input.provider} » actif (PAYMENT_PROVIDER=${this.provider.name})`,
      );
    }

    // La vérification de signature et la normalisation sont propres au PSP.
    const parsed = await this.provider.parseWebhook({ rawBody: raw, headers: input.headers });

    if (!parsed.verified) {
      await this.prisma.paymentEvent
        .create({
          data: {
            provider: input.provider,
            providerEventId: `rejet:${Date.now()}`,
            eventType: 'inconnu',
            signatureValid: false,
            rawPayload: { raw: raw.slice(0, 2000) },
            outcome: 'SIGNATURE_INVALIDE',
          },
        })
        .catch(() => undefined);
      this.logger.warn(`Webhook ${input.provider} rejeté (${parsed.reason ?? 'signature'})`);
      await this.audit.record({
        action: 'WEBHOOK_SIGNATURE_INVALIDE',
        entityType: 'PaymentEvent',
        entityId: input.provider,
        metadata: { provider: input.provider, reason: parsed.reason ?? null },
      });
      throw new UnauthorizedException('Signature de webhook invalide');
    }

    if (parsed.ignore || !parsed.payload) {
      await this.prisma.paymentEvent
        .create({
          data: {
            provider: input.provider,
            providerEventId: `info:${Date.now()}`,
            eventType: 'info',
            signatureValid: true,
            rawPayload: { raw: raw.slice(0, 2000), reason: parsed.reason ?? null },
            outcome: 'IGNORE',
          },
        })
        .catch(() => undefined);
      return { status: 'ignore' };
    }

    const payload = parsed.payload;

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

  /**
   * Point d'entrée des **résultats de versements sortants** produits par
   * `CinetPayTransferSweepService` (API Transfer CinetPay). Le sweep obtient le
   * statut faisant foi via `check/money` : il n'y a pas de signature à vérifier,
   * on réutilise directement la déduplication, l'idempotence et le routage
   * métier (`dispatch` → `onPayoutConfirmed` / `onPayoutFailed`).
   */
  async ingestPayoutOutcome(
    payload: PaymentWebhookInput,
    reason?: string,
  ): Promise<WebhookIngestResult> {
    const deja = await this.prisma.paymentEvent.findUnique({
      where: { providerEventId: payload.eventId },
    });
    if (deja) return { status: 'ignore_doublon' };

    const { result } = await this.idempotency.run(`webhook:${payload.eventId}`, 86_400, () =>
      this.apply(this.provider.name, payload, reason),
    );
    return result;
  }

  private async apply(
    provider: string,
    payload: PaymentWebhookInput,
    reasonOverride?: string,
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
      await this.dispatch(payment, payload, reasonOverride);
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

  private async dispatch(
    payment: Payment,
    payload: PaymentWebhookInput,
    reasonOverride?: string,
  ): Promise<void> {
    const echec = payload.event === 'payment.failed';
    const raison = echec ? (reasonOverride ?? 'paiement refusé par l’opérateur') : '';

    switch (payment.purpose) {
      case 'DEPOT_SEQUESTRE': {
        // Purpose partagé entre la location classique et la location-vente,
        // qui ont toutes deux un dépôt initial (avance + caution) — routage par
        // la FK renseignée sur le Payment, comme REMBOURSEMENT ci-dessous.
        const service = payment.locationVenteEscrowId ? this.locationVenteEscrow : this.escrow;
        return echec
          ? service.onDepositFailed(payment.id, raison)
          : service.onDepositConfirmed(payment.id, payload.amount);
      }
      case 'LOYER_MENSUEL':
        // Échéance mensuelle de location-vente — un seul flux consomme ce purpose.
        return echec
          ? this.locationVenteEscrow.onEcheanceEchouee(payment.id, raison)
          : this.locationVenteEscrow.onEcheanceConfirmee(payment.id, payload.amount);
      case 'DEPOT_ARRHES':
        return echec
          ? this.saleEscrow.onArrhesFailed(payment.id, raison)
          : this.saleEscrow.onArrhesConfirmed(payment.id, payload.amount);
      case 'DEPOT_SEJOUR':
        return echec
          ? this.stayEscrow.onDepositFailed(payment.id, raison)
          : this.stayEscrow.onDepositConfirmed(payment.id, payload.amount);
      case 'LIBERATION_BAILLEUR': {
        // Réutilisé par la location-vente pour l'avance d'entrée, chaque
        // versement net mensuel et le forfait de fin d'option — routage par FK.
        const service = payment.locationVenteEscrowId ? this.locationVenteEscrow : this.escrow;
        return echec
          ? service.onPayoutFailed(payment.id, raison)
          : service.onPayoutConfirmed(payment.id, 'payout');
      }
      case 'LIBERATION_VENDEUR': {
        // Réutilisé par la location-vente pour la libération du crédit-achat à
        // l'acte notarié — routage par FK.
        const service = payment.locationVenteEscrowId ? this.locationVenteEscrow : this.saleEscrow;
        return echec
          ? service.onPayoutFailed(payment.id, raison)
          : service.onPayoutConfirmed(payment.id, 'payout');
      }
      case 'LIBERATION_HOTE':
        return echec
          ? this.stayEscrow.onPayoutFailed(payment.id, raison)
          : this.stayEscrow.onPayoutConfirmed(payment.id, 'payout');
      case 'REMBOURSEMENT': {
        const service = payment.saleEscrowId
          ? this.saleEscrow
          : payment.reservationEscrowId
            ? this.stayEscrow
            : payment.locationVenteEscrowId
              ? this.locationVenteEscrow
              : this.escrow;
        return echec
          ? service.onPayoutFailed(payment.id, raison)
          : service.onPayoutConfirmed(payment.id, 'refund');
      }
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
