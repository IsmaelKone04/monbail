import { Injectable, NotImplementedException, ServiceUnavailableException } from '@nestjs/common';
import { AppConfigService } from '../../config/config.module.js';
import type { SmsMessage, SmsProvider } from './sms.provider.js';

/**
 * Fournisseur SMS Twilio (API REST « Messages »).
 *
 * Implémenté d'après la documentation publique, mais **non validé contre un
 * compte Twilio réel** dans cet environnement (pas d'identifiants). Tant que
 * `TWILIO_ACCOUNT_SID` / `TWILIO_AUTH_TOKEN` / `TWILIO_FROM` ne sont pas
 * renseignés, l'adaptateur est inerte : `send` lève une erreur explicite.
 */
@Injectable()
export class TwilioSmsProvider implements SmsProvider {
  readonly name = 'twilio';

  constructor(private readonly config: AppConfigService) {}

  private get creds(): { sid: string; token: string; from: string } {
    const sid = this.config.get('TWILIO_ACCOUNT_SID');
    const token = this.config.get('TWILIO_AUTH_TOKEN');
    const from = this.config.get('TWILIO_FROM');
    if (!sid || !token || !from) {
      throw new NotImplementedException(
        'Fournisseur SMS Twilio non configuré (TWILIO_ACCOUNT_SID / TWILIO_AUTH_TOKEN / TWILIO_FROM).',
      );
    }
    return { sid, token, from };
  }

  async send({ to, body }: SmsMessage): Promise<void> {
    const { sid, token, from } = this.creds;
    const auth = Buffer.from(`${sid}:${token}`).toString('base64');
    const form = new URLSearchParams({ To: to, From: from, Body: body });

    let res: Response;
    try {
      res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
        method: 'POST',
        headers: {
          authorization: `Basic ${auth}`,
          'content-type': 'application/x-www-form-urlencoded',
        },
        body: form.toString(),
        signal: AbortSignal.timeout(15_000),
      });
    } catch (error) {
      throw new ServiceUnavailableException(`Twilio injoignable : ${(error as Error).message}`);
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      throw new ServiceUnavailableException(`Twilio a refusé l'envoi (${res.status}) ${detail}`.trim());
    }
  }
}
