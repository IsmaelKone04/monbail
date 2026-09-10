import {
  BadRequestException,
  Injectable,
  Logger,
  NotImplementedException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { MobileMoneyOperator, type PaymentWebhookInput } from '@monbail/domain';
import { AppConfigService } from '../../config/config.module.js';
import type {
  InitiatePaymentInput,
  InitiatePaymentResult,
  ParsedWebhook,
  ParseWebhookInput,
  PaymentProvider,
} from './payment-provider.js';

/**
 * Adaptateur **CinetPay** (agrégateur Mobile Money dominant en Côte d'Ivoire :
 * Orange Money, MTN MoMo, Moov Money, Wave via un seul contrat).
 *
 * Parcours réel :
 *   1. `initiate` → `POST /v2/payment` : on obtient une **URL de paiement
 *      hébergée** (`payment_url`) vers laquelle rediriger le payeur.
 *   2. CinetPay notifie `POST {notify_url}` (form-urlencoded) avec un en-tête
 *      `x-token` (HMAC-SHA256 de la concaténation ordonnée des champs, clé =
 *      clé secrète). On vérifie ce jeton…
 *   3. …puis on interroge `POST /v2/payment/check` pour le **statut faisant
 *      foi** (ne jamais se fier au seul webhook) et on normalise au format
 *      interne.
 *
 * Les **versements sortants** (libération, remboursement) passent par l'API
 * *Transfer* de CinetPay (`CinetPayTransferClient`), exécutée de façon
 * asynchrone par `CinetPayTransferSweepService`. Ici, `initiate({ payout: true })`
 * se contente d'attribuer la référence de rapprochement (= notre `Payment.id`) ;
 * le sweep enregistre le bénéficiaire, déclenche le virement (idempotent sur
 * `client_transaction_id`) puis lit `POST /v1/transfer/check/money` pour le
 * statut faisant foi.
 */
@Injectable()
export class CinetPayProvider implements PaymentProvider {
  readonly name = 'cinetpay';
  private readonly logger = new Logger(CinetPayProvider.name);

  constructor(private readonly config: AppConfigService) {}

  private get creds(): { apikey: string; siteId: string; secret: string; base: string } {
    const apikey = this.config.get('CINETPAY_API_KEY');
    const siteId = this.config.get('CINETPAY_SITE_ID');
    const secret = this.config.get('CINETPAY_SECRET_KEY');
    if (!apikey || !siteId || !secret) {
      throw new NotImplementedException(
        'CinetPay actif (PAYMENT_PROVIDER=cinetpay) mais CINETPAY_API_KEY / CINETPAY_SITE_ID / CINETPAY_SECRET_KEY ne sont pas renseignés.',
      );
    }
    return { apikey, siteId, secret, base: this.config.get('CINETPAY_BASE_URL') };
  }

  async initiate(input: InitiatePaymentInput): Promise<InitiatePaymentResult> {
    if (input.payout) {
      // Versement asynchrone : l'exécution réelle (contact + envoi + pointage
      // du statut via l'API Transfer) est faite par CinetPayTransferSweepService.
      // On rend seulement la référence de rapprochement, comme le simulateur.
      return { providerRef: input.reference };
    }
    const { apikey, siteId, base } = this.creds;

    // CinetPay exige des montants XOF multiples de 5. On arrondit au multiple
    // supérieur pour l'appel ; l'écart (≤ 4 FCFA) est rattrapé par le contrôle
    // d'intégrité de montant côté séquestre (passe en revue manuelle si besoin).
    const amount =
      input.currency === 'XOF' ? Math.ceil(input.amount / 5) * 5 : input.amount;

    const body = {
      apikey,
      site_id: siteId,
      transaction_id: input.reference,
      amount,
      currency: input.currency,
      description: `monbail — ${input.purpose}`,
      channels: 'MOBILE_MONEY',
      lang: 'fr',
      notify_url: `${this.config.get('API_PUBLIC_URL')}/${this.config.get('API_GLOBAL_PREFIX')}/webhooks/paiement/cinetpay`,
      return_url: this.config.get('PAYMENT_RETURN_URL'),
      customer_phone_number: input.phone,
      metadata: input.purpose,
    };

    const res = await this.post(`${base}/v2/payment`, body);
    if (String(res.code) !== '201' || !res.data?.payment_url) {
      this.logger.error(`CinetPay init refusée : ${res.code} ${res.message}`);
      throw new BadRequestException(
        `Initiation du paiement refusée par CinetPay (${res.code} ${res.message ?? ''})`.trim(),
      );
    }
    return { providerRef: input.reference, redirectUrl: String(res.data.payment_url) };
  }

  async parseWebhook({ rawBody, headers }: ParseWebhookInput): Promise<ParsedWebhook> {
    const { apikey, siteId, secret, base } = this.readCredsSoft();
    if (!secret) return { verified: false, reason: 'CinetPay non configuré' };

    const form = new URLSearchParams(rawBody);
    const f = (k: string): string => form.get(k) ?? '';

    // Notification de l'API *Transfer* (versement sortant) : pas de champs
    // `cpm_*` ni d'`x-token` du même schéma. Le statut faisant foi est lu par
    // `CinetPayTransferSweepService` via `check/money` — on accuse réception
    // sans rien dispatcher ici.
    if (
      !form.has('cpm_trans_id') &&
      (form.has('client_transaction_id') || form.has('lot') || form.has('treatment_status'))
    ) {
      return { verified: true, ignore: true, reason: 'notification de virement Transfer (statut lu via check/money)' };
    }

    // x-token : HMAC-SHA256 de la concaténation ordonnée des champs de la notif.
    const message = [
      'cpm_site_id',
      'cpm_trans_id',
      'cpm_trans_date',
      'cpm_amount',
      'cpm_currency',
      'signature',
      'payment_method',
      'cel_phone_num',
      'cpm_phone_prefixe',
      'cpm_language',
      'cpm_version',
      'cpm_payment_config',
      'cpm_page_action',
      'cpm_custom',
      'cpm_designation',
      'cpm_error_message',
    ]
      .map(f)
      .join('');
    const expected = createHmac('sha256', secret).update(message).digest('hex');
    const provided = (headers['x-token'] ?? '').trim();
    if (!provided || !this.safeEqual(expected, provided)) {
      return { verified: false, reason: 'x-token invalide' };
    }

    const transId = f('cpm_trans_id');
    if (!transId) return { verified: true, ignore: true, reason: 'cpm_trans_id absent' };

    // Statut faisant foi : /v2/payment/check.
    let check: CinetPayResponse;
    try {
      check = await this.post(`${base}/v2/payment/check`, {
        apikey,
        site_id: siteId,
        transaction_id: transId,
      });
    } catch (e) {
      this.logger.error(`CinetPay /check indisponible pour ${transId} : ${(e as Error).message}`);
      throw new ServiceUnavailableException('Vérification CinetPay indisponible — nouvel essai attendu');
    }

    const status = String(check.data?.status ?? '').toUpperCase();
    const code = String(check.code);
    if (status === 'ACCEPTED' && code === '00') {
      return { verified: true, payload: this.normalise(check, transId, 'payment.succeeded') };
    }
    if (status === 'REFUSED' || code === '627') {
      return { verified: true, payload: this.normalise(check, transId, 'payment.failed') };
    }
    // PENDING / WAITING_FOR_CUSTOMER / autre : pas de transition, on trace.
    return { verified: true, ignore: true, reason: `statut CinetPay non terminal (${status || code})` };
  }

  private normalise(
    check: CinetPayResponse,
    transId: string,
    event: PaymentWebhookInput['event'],
  ): PaymentWebhookInput {
    const d = check.data ?? {};
    return {
      eventId: `cinetpay:${transId}:${event === 'payment.succeeded' ? 'ok' : 'ko'}`,
      providerRef: transId,
      event,
      amount: Math.round(Number(d.amount ?? 0)),
      currency: String(d.currency ?? 'XOF'),
      operator: mapOperator(String(d.payment_method ?? d.operator_id ?? '')),
      occurredAt: toIso(d.payment_date),
    };
  }

  private readCredsSoft(): { apikey: string; siteId: string; secret: string; base: string } {
    return {
      apikey: this.config.get('CINETPAY_API_KEY'),
      siteId: this.config.get('CINETPAY_SITE_ID'),
      secret: this.config.get('CINETPAY_SECRET_KEY'),
      base: this.config.get('CINETPAY_BASE_URL'),
    };
  }

  private async post(url: string, body: unknown): Promise<CinetPayResponse> {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
    const json = (await res.json().catch(() => ({}))) as CinetPayResponse;
    return json;
  }

  private safeEqual(a: string, b: string): boolean {
    const ba = Buffer.from(a);
    const bb = Buffer.from(b);
    return ba.length === bb.length && timingSafeEqual(ba, bb);
  }
}

interface CinetPayResponse {
  code?: string | number;
  message?: string;
  data?: {
    payment_token?: string;
    payment_url?: string;
    status?: string;
    amount?: string | number;
    currency?: string;
    payment_method?: string;
    operator_id?: string;
    payment_date?: string;
  };
}

/** Correspondance des libellés d'opérateur CinetPay vers `MobileMoneyOperator`. */
export function mapOperator(raw: string): MobileMoneyOperator | undefined {
  const v = raw.toUpperCase();
  // Ordre important : « MOMO » contient « OM », donc MTN d'abord.
  if (v.includes('MTN') || v.includes('MOMO')) return MobileMoneyOperator.MTN;
  if (v.includes('WAVE')) return MobileMoneyOperator.WAVE;
  if (v.includes('FLOOZ') || v.includes('MOOV')) return MobileMoneyOperator.MOOV;
  if (v === 'OM' || v.startsWith('OM') || v.includes('ORANGE')) return MobileMoneyOperator.ORANGE;
  return undefined;
}

function toIso(value: unknown): string {
  if (typeof value === 'string' && value) {
    const d = new Date(value.replace(' ', 'T'));
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  return new Date().toISOString();
}
