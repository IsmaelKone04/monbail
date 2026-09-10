import { Injectable, Logger } from '@nestjs/common';
import { Interval } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import type { Payment } from '@prisma/client';
import type { PaymentWebhookInput } from '@monbail/domain';
import { AppConfigService } from '../../config/config.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { PAYOUT_PURPOSES } from '../escrow.service.js';
import { PaymentWebhookService } from '../payment-webhook.service.js';
import { CinetPayTransferClient, splitPhoneCI } from './cinetpay-transfer.client.js';

/** Montant minimal d'un virement CinetPay Transfer (XOF), et pas de 5. */
const MIN_TRANSFER_XOF = 200;

/**
 * Pendant sortant de `SimulatorSweepService` pour le prestataire **CinetPay**.
 * Actif seulement quand `PAYMENT_PROVIDER=cinetpay`. À chaque tour :
 *
 *   1. reprend les `Payment` de versement encore `EN_ATTENTE` ;
 *   2. interroge `check/money` — statut faisant foi ;
 *   3. si CinetPay ne connaît pas encore la transaction : enregistre le
 *      bénéficiaire puis déclenche l'envoi (idempotent sur `client_transaction_id`) ;
 *   4. sur statut terminal (`succeeded` / `failed`), réinjecte le résultat dans
 *      `PaymentWebhookService` — même routage métier que les webhooks
 *      d'encaissement (`onPayoutConfirmed` / `onPayoutFailed`).
 *
 * Au-delà de `CINETPAY_TRANSFER_MAX_ATTEMPTS` envois infructueux, le versement
 * est gelé en `ECHOUE` : il rejoint la file de régularisation admin
 * (`GET /admin/escrow/versements`).
 */
@Injectable()
export class CinetPayTransferSweepService {
  private readonly logger = new Logger(CinetPayTransferSweepService.name);
  /** Empêche deux passages simultanés si un tour dépasse l'intervalle. */
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly client: CinetPayTransferClient,
    private readonly webhooks: PaymentWebhookService,
  ) {}

  @Interval('cinetpay-transfer-sweep', 5_000)
  async sweep(): Promise<void> {
    if (this.config.get('PAYMENT_PROVIDER') !== 'cinetpay') return;
    if (!this.config.get('CINETPAY_TRANSFER_SWEEP_ENABLED')) return;
    if (!this.client.estConfigure()) return;
    if (this.running) return;
    this.running = true;
    try {
      await this.run();
    } catch (e) {
      this.logger.error(`Balayage des versements CinetPay en échec : ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  private async run(): Promise<void> {
    // Petite latence pour laisser la transaction d'ouverture du versement committer.
    const seuil = new Date(Date.now() - 3_000);
    const enAttente = await this.prisma.payment.findMany({
      where: {
        provider: 'cinetpay',
        status: 'EN_ATTENTE',
        purpose: { in: [...PAYOUT_PURPOSES] },
        initiatedAt: { lt: seuil },
      },
      orderBy: { initiatedAt: 'asc' },
      take: 10,
    });

    for (const p of enAttente) {
      try {
        await this.traiter(p);
      } catch (e) {
        // Erreur transitoire (réseau, auth, API) : on laisse EN_ATTENTE, retour au tour suivant.
        this.logger.warn(`Versement ${p.id} non traité ce tour : ${(e as Error).message}`);
      }
    }
  }

  private async traiter(p: Payment): Promise<void> {
    const suivi = readSuivi(p.rawWebhook);
    const check = await this.client.check(p.id);

    if (check.status === 'succeeded') {
      await this.injecter(p, true, 'virement CinetPay validé');
      return;
    }
    if (check.status === 'failed') {
      await this.injecter(p, false, check.comment || 'virement CinetPay rejeté');
      return;
    }
    if (check.status === 'pending') return;

    // check.status === 'unknown' → jamais soumis (ou pas encore visible) : (ré)envoi.
    const maxAttempts = this.config.get('CINETPAY_TRANSFER_MAX_ATTEMPTS');
    if (suivi.tentatives >= maxAttempts) {
      await this.injecter(
        p,
        false,
        `envoi CinetPay impossible après ${suivi.tentatives} tentatives (${suivi.derniereErreur ?? 'cause inconnue'})`,
      );
      return;
    }

    const montant = Math.floor(p.amount / 5) * 5;
    if (montant < MIN_TRANSFER_XOF) {
      await this.injecter(
        p,
        false,
        `montant ${p.amount} FCFA sous le minimum d'un virement CinetPay Transfer (${MIN_TRANSFER_XOF} FCFA)`,
      );
      return;
    }
    if (!p.payerPhone) {
      await this.injecter(p, false, 'aucun numéro Mobile Money bénéficiaire sur le versement');
      return;
    }

    const { prefix, phone } = splitPhoneCI(p.payerPhone);
    await this.client.ensureContact({
      prefix,
      phone,
      name: 'Bénéficiaire monbail',
      surname: p.id.slice(0, 8),
      email: `b-${phone}@transfer.monbail.ci`,
    });

    const notifyUrl = `${this.config.get('API_PUBLIC_URL')}/${this.config.get('API_GLOBAL_PREFIX')}/webhooks/paiement/cinetpay`;
    try {
      const envoi = await this.client.send({
        prefix,
        phone,
        amount: montant,
        clientTransactionId: p.id,
        notifyUrl,
      });
      await this.majSuivi(p, {
        tentatives: suivi.tentatives + 1,
        lot: envoi.lot ?? suivi.lot,
        envoyeLe: new Date().toISOString(),
        derniereErreur: null,
      });
      this.logger.log(
        `Versement ${p.id} (${p.purpose}, ${montant} FCFA) soumis à CinetPay${
          envoi.alreadySubmitted ? ' (déjà en file)' : ''
        }.`,
      );
    } catch (e) {
      await this.majSuivi(p, {
        tentatives: suivi.tentatives + 1,
        lot: suivi.lot,
        envoyeLe: suivi.envoyeLe,
        derniereErreur: (e as Error).message.slice(0, 300),
      });
      throw e;
    }
  }

  /** Réinjecte un résultat terminal dans le pipeline métier des webhooks. */
  private async injecter(p: Payment, ok: boolean, raison: string): Promise<void> {
    const payload: PaymentWebhookInput = {
      eventId: `cinetpay-transfer:${p.id}:${ok ? 'ok' : 'ko'}`,
      providerRef: p.providerRef ?? p.id,
      event: ok ? 'payment.succeeded' : 'payment.failed',
      amount: p.amount,
      currency: p.currency,
      operator: p.operator ?? undefined,
      occurredAt: new Date().toISOString(),
    };
    if (!ok) {
      this.logger.error(`Versement ${p.id} (${p.purpose}) en échec CinetPay : ${raison}`);
    }
    await this.webhooks.ingestPayoutOutcome(payload, raison);
  }

  private majSuivi(p: Payment, suivi: SuiviTransfert): Promise<unknown> {
    const base = (p.rawWebhook ?? {}) as Record<string, unknown>;
    return this.prisma.payment.update({
      where: { id: p.id },
      data: { rawWebhook: { ...base, transfert: suivi } as unknown as Prisma.InputJsonValue },
    });
  }
}

interface SuiviTransfert {
  tentatives: number;
  lot: string | null;
  envoyeLe: string | null;
  derniereErreur: string | null;
}

function readSuivi(raw: unknown): SuiviTransfert {
  const t = (raw as { transfert?: Partial<SuiviTransfert> } | null)?.transfert;
  return {
    tentatives: Number(t?.tentatives ?? 0),
    lot: t?.lot ?? null,
    envoyeLe: t?.envoyeLe ?? null,
    derniereErreur: t?.derniereErreur ?? null,
  };
}
