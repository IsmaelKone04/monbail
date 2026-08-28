import { Controller, Headers, HttpCode, Param, Post, RawBodyRequest, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../common/decorators/public.decorator.js';
import { PaymentWebhookService, type WebhookIngestResult } from './payment-webhook.service.js';

/**
 * Réception des webhooks des prestataires de paiement. Route **publique** : elle
 * n'est protégée ni par JWT ni par CSRF — sa seule authentification est la
 * **signature HMAC** vérifiée dans `PaymentWebhookService`.
 */
@ApiExcludeController()
@Controller('webhooks/paiement')
export class PaymentWebhookController {
  constructor(private readonly webhooks: PaymentWebhookService) {}

  @Post(':provider')
  @Public()
  @HttpCode(200)
  async receive(
    @Param('provider') provider: string,
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-webhook-signature') signature: string | undefined,
    @Headers('x-webhook-timestamp') timestamp: string | undefined,
  ): Promise<WebhookIngestResult> {
    const rawBody = req.rawBody ?? Buffer.from(JSON.stringify(req.body ?? {}));
    return this.webhooks.ingest({ provider, rawBody, signature, timestamp });
  }
}
