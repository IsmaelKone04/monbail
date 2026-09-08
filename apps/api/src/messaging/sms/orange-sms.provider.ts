import { Injectable, NotImplementedException, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigService } from '../../config/config.module.js';
import type { SmsMessage, SmsProvider } from './sms.provider.js';

/**
 * Fournisseur SMS Orange (Orange Developer — « SMS API », marché Côte d'Ivoire).
 *
 * Flux : OAuth2 « client credentials » pour obtenir un jeton d'accès (mis en
 * cache tant qu'il est valide), puis `POST .../outbound/{senderAddress}/requests`.
 * Implémenté d'après la documentation publique, **non validé contre un compte
 * Orange réel** ici. Inerte tant que `ORANGE_SMS_CLIENT_ID` /
 * `ORANGE_SMS_CLIENT_SECRET` / `ORANGE_SMS_SENDER` ne sont pas renseignés.
 */
@Injectable()
export class OrangeSmsProvider implements SmsProvider {
  readonly name = 'orange';
  private token: { value: string; expiresAt: number } | null = null;

  constructor(private readonly config: AppConfigService) {}

  private get creds(): { id: string; secret: string; sender: string; base: string } {
    const id = this.config.get('ORANGE_SMS_CLIENT_ID');
    const secret = this.config.get('ORANGE_SMS_CLIENT_SECRET');
    const sender = this.config.get('ORANGE_SMS_SENDER');
    if (!id || !secret || !sender) {
      throw new NotImplementedException(
        'Fournisseur SMS Orange non configuré (ORANGE_SMS_CLIENT_ID / ORANGE_SMS_CLIENT_SECRET / ORANGE_SMS_SENDER).',
      );
    }
    return { id, secret, sender, base: this.config.get('ORANGE_SMS_BASE_URL') };
  }

  private async accessToken(): Promise<string> {
    const now = Date.now();
    if (this.token && this.token.expiresAt > now + 30_000) return this.token.value;

    const { id, secret, base } = this.creds;
    const auth = Buffer.from(`${id}:${secret}`).toString('base64');
    let res: Response;
    try {
      res = await fetch(`${base}/oauth/v3/token`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${auth}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: 'grant_type=client_credentials',
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      throw new ServiceUnavailableException(`Orange OAuth injoignable : ${(error as Error).message}`);
    }
    if (!res.ok) {
      throw new ServiceUnavailableException(`Orange OAuth a échoué (${res.status})`);
    }
    const body = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!body.access_token) throw new ServiceUnavailableException('Orange OAuth : jeton absent');
    this.token = {
      value: body.access_token,
      expiresAt: now + (body.expires_in ?? 3600) * 1000,
    };
    return this.token.value;
  }

  async send({ to, body }: SmsMessage): Promise<void> {
    const { sender, base } = this.creds;
    const token = await this.accessToken();
    const senderAddress = `tel:${sender}`;

    let res: Response;
    try {
      res = await fetch(
        `${base}/smsmessaging/v1/outbound/${encodeURIComponent(senderAddress)}/requests`,
        {
          method: 'POST',
          headers: {
            authorization: `Bearer ${token}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            outboundSMSMessageRequest: {
              address: `tel:${to}`,
              senderAddress,
              outboundSMSTextMessage: { message: body },
            },
          }),
          signal: AbortSignal.timeout(15_000),
        },
      );
    } catch (error) {
      throw new ServiceUnavailableException(`Orange SMS injoignable : ${(error as Error).message}`);
    }
    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new ServiceUnavailableException(
        `Orange a refusé l'envoi (${res.status}) ${detail}`.trim(),
      );
    }
  }
}
