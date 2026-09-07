import { Module } from '@nestjs/common';
import { BillingController } from './billing.controller.js';
import { PricingService } from './pricing.service.js';
import { ReceiptService } from './receipt.service.js';

/**
 * Barème (`PricingConfig`) et reçus. Sans dépendance vers les paiements : les
 * autres modules (séquestre, monétisation) importent celui-ci, jamais l'inverse.
 */
@Module({
  controllers: [BillingController],
  providers: [PricingService, ReceiptService],
  exports: [PricingService, ReceiptService],
})
export class BillingModule {}
