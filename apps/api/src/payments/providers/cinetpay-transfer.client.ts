import { Injectable, Logger, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigService } from '../../config/config.module.js';

/**
 * Client de l'**API Transfer** de CinetPay (versements sortants Mobile Money :
 * libérations aux bailleurs / vendeurs / hôtes, remboursements aux locataires /
 * acheteurs / voyageurs).
 *
 * L'API Transfer est hébergée sur un domaine distinct de l'API d'encaissement
 * (`CINETPAY_TRANSFER_BASE_URL`, par défaut `https://client.cinetpay.com`). Le
 * parcours :
 *   1. `POST /v1/auth/login` (apikey + password) → jeton de session (~5 min,
 *      mis en cache ici) ;
 *   2. `POST /v1/transfer/contact` — enregistre le bénéficiaire (idempotent :
 *      un contact déjà connu renvoie une erreur par item, sans effet) ;
 *   3. `POST /v1/transfer/money/send/contact` — déclenche l'envoi ; l'unicité
 *      est garantie par `client_transaction_id` (= notre `Payment.id`), un
 *      doublon renvoyant un code d'erreur dédié qu'on traite comme « déjà
 *      soumis » ;
 *   4. `GET /v1/transfer/check/money?client_transaction_id=…` — **statut faisant
 *      foi** (jamais un webhook), interrogé en boucle par
 *      `CinetPayTransferSweepService`.
 *
 * Les noms d'endpoints et de champs suivent la documentation publique de
 * CinetPay ; comme pour l'adaptateur d'encaissement, ils restent à confirmer en
 * bac à sable avec de vraies clés marchand.
 */
@Injectable()
export class CinetPayTransferClient {
  private readonly logger = new Logger(CinetPayTransferClient.name);
  /** Jeton de session mis en cache (renouvelé avant expiration). */
  private session: { token: string; expiresAt: number } | null = null;

  constructor(private readonly config: AppConfigService) {}

  private get creds(): { apikey: string; password: string; base: string } {
    return {
      apikey: this.config.get('CINETPAY_API_KEY'),
      password: this.config.get('CINETPAY_TRANSFER_PASSWORD'),
      base: this.config.get('CINETPAY_TRANSFER_BASE_URL').replace(/\/+$/, ''),
    };
  }

  /** Configuration minimale présente ? (sinon le sweep ne tente rien.) */
  estConfigure(): boolean {
    const { apikey, password } = this.creds;
    return Boolean(apikey && password);
  }

  // ── Authentification ──────────────────────────────────────────────────────

  private async token(): Promise<string> {
    if (this.session && this.session.expiresAt > Date.now() + 15_000) {
      return this.session.token;
    }
    const { apikey, password, base } = this.creds;
    if (!apikey || !password) {
      throw new ServiceUnavailableException(
        'API Transfer CinetPay non configurée (CINETPAY_API_KEY / CINETPAY_TRANSFER_PASSWORD).',
      );
    }
    const res = await this.form(`${base}/v1/auth/login`, { apikey, password });
    const token = String((res.data as { token?: string } | undefined)?.token ?? '');
    if (String(res.code) !== '0' || !token) {
      throw new ServiceUnavailableException(
        `Authentification API Transfer CinetPay refusée (${res.code} ${res.message ?? ''})`.trim(),
      );
    }
    // Le jeton CinetPay vit ~5 min ; on le renouvelle un peu avant.
    this.session = { token, expiresAt: Date.now() + 4 * 60_000 };
    return token;
  }

  // ── Bénéficiaire ──────────────────────────────────────────────────────────

  /**
   * Enregistre le bénéficiaire (best-effort, idempotent). Un contact déjà connu
   * fait renvoyer une erreur par item par CinetPay — sans conséquence pour
   * l'envoi qui suit.
   */
  async ensureContact(c: {
    prefix: string;
    phone: string;
    name: string;
    surname: string;
    email: string;
  }): Promise<void> {
    const { base } = this.creds;
    const token = await this.token();
    try {
      await this.form(`${base}/v1/transfer/contact?token=${encodeURIComponent(token)}&lang=fr`, {
        data: JSON.stringify([c]),
      });
    } catch (e) {
      // Non bloquant : si le contact existe déjà, l'envoi fonctionnera quand même.
      this.logger.warn(`Enregistrement du contact CinetPay non confirmé : ${(e as Error).message}`);
    }
  }

  // ── Envoi ─────────────────────────────────────────────────────────────────

  /**
   * Déclenche un virement Mobile Money. Idempotent sur `clientTransactionId` :
   * un doublon est signalé par CinetPay et traité ici comme « déjà soumis ».
   */
  async send(t: {
    prefix: string;
    phone: string;
    amount: number;
    clientTransactionId: string;
    notifyUrl: string;
  }): Promise<{ lot: string | null; alreadySubmitted: boolean }> {
    const { base } = this.creds;
    const token = await this.token();
    const res = await this.form(
      `${base}/v1/transfer/money/send/contact?token=${encodeURIComponent(token)}&lang=fr`,
      {
        data: JSON.stringify([
          {
            prefix: t.prefix,
            phone: t.phone,
            amount: t.amount,
            client_transaction_id: t.clientTransactionId,
            notify_url: t.notifyUrl,
          },
        ]),
      },
    );

    const code = String(res.code);
    // 724 : « transaction déjà existante » — l'envoi précédent a bien été pris
    // en compte, le sweep ira lire son statut via check/money.
    if (code === '724' || /already|existe|duplicat/i.test(String(res.message ?? ''))) {
      return { lot: null, alreadySubmitted: true };
    }
    if (code !== '0') {
      throw new ServiceUnavailableException(
        `Envoi CinetPay refusé (${code} ${res.message ?? ''})`.trim(),
      );
    }
    const item = Array.isArray(res.data) ? res.data[0] : undefined;
    return { lot: item?.lot ? String(item.lot) : null, alreadySubmitted: false };
  }

  // ── Statut faisant foi ────────────────────────────────────────────────────

  /**
   * Statut d'un virement par `client_transaction_id`. `unknown` = CinetPay ne
   * connaît pas (encore) la transaction — l'envoi n'a pas abouti et doit être
   * (re)tenté.
   */
  async check(
    clientTransactionId: string,
  ): Promise<{ status: 'unknown' | 'pending' | 'succeeded' | 'failed'; comment: string }> {
    const { base } = this.creds;
    const token = await this.token();
    const url = `${base}/v1/transfer/check/money?token=${encodeURIComponent(token)}&client_transaction_id=${encodeURIComponent(
      clientTransactionId,
    )}`;
    const res = await this.get(url);
    const item = Array.isArray(res.data) ? res.data[0] : (res.data as CinetPayTransferItem | undefined);
    if (String(res.code) !== '0' || !item) {
      return { status: 'unknown', comment: String(res.message ?? '') };
    }
    const raw = String(item.treatment_status ?? item.status ?? '');
    return { status: mapTransferStatus(raw), comment: String(item.comment ?? raw) };
  }

  /** Solde disponible du compte Transfer (diagnostic admin). */
  async balance(): Promise<{ amount: number; available: number; currency: string }> {
    const { base } = this.creds;
    const token = await this.token();
    const res = await this.get(`${base}/v1/transfer/check/balance?token=${encodeURIComponent(token)}`);
    if (String(res.code) !== '0' || !res.data) {
      throw new ServiceUnavailableException(
        `Solde API Transfer CinetPay indisponible (${res.code} ${res.message ?? ''})`.trim(),
      );
    }
    const d = res.data as { amount?: number; available?: number; currency?: string };
    return {
      amount: Number(d.amount ?? 0),
      available: Number(d.available ?? d.amount ?? 0),
      currency: String(d.currency ?? 'XOF'),
    };
  }

  // ── HTTP ──────────────────────────────────────────────────────────────────

  private async form(url: string, fields: Record<string, string>): Promise<CinetPayTransferResponse> {
    const body = new URLSearchParams(fields).toString();
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded', accept: 'application/json' },
      body,
      signal: AbortSignal.timeout(15_000),
    });
    return (await res.json().catch(() => ({}))) as CinetPayTransferResponse;
  }

  private async get(url: string): Promise<CinetPayTransferResponse> {
    const res = await fetch(url, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    return (await res.json().catch(() => ({}))) as CinetPayTransferResponse;
  }
}

interface CinetPayTransferItem {
  treatment_status?: string;
  status?: string;
  comment?: string;
  lot?: string | number;
  transaction_id?: string;
  client_transaction_id?: string;
}

interface CinetPayTransferResponse {
  code?: string | number;
  message?: string;
  data?: CinetPayTransferItem[] | Record<string, unknown>;
}

/**
 * Normalise le `treatment_status` de l'API Transfer vers un statut interne.
 *   - `VAL` : virement validé et débité → succès.
 *   - `REJEC` / `NO_SERVICE` / `INV_*` / `INSUFFICIENT_*` : échec définitif.
 *   - `NEW` / `REC` / `PENDING` / `WAITING` / vide : en cours.
 */
export function mapTransferStatus(raw: string): 'pending' | 'succeeded' | 'failed' {
  const v = raw.trim().toUpperCase();
  if (v === 'VAL' || v === 'VALIDATED' || v === 'SUCCESS') return 'succeeded';
  if (
    v === 'REJEC' ||
    v === 'REJECTED' ||
    v === 'NO_SERVICE' ||
    v === 'FAILED' ||
    v.startsWith('INV') ||
    v.startsWith('INSUFFICIENT') ||
    v.startsWith('ERR')
  ) {
    return 'failed';
  }
  return 'pending';
}

/**
 * Sépare un numéro ivoirien en `{ prefix, phone }` attendu par CinetPay
 * (`prefix` = indicatif pays sans « + », `phone` = numéro national tel quel,
 * zéro initial conservé).
 */
export function splitPhoneCI(phone: string): { prefix: string; phone: string } {
  let digits = (phone ?? '').replace(/\D/g, '');
  if (digits.startsWith('225')) digits = digits.slice(3);
  return { prefix: '225', phone: digits };
}
