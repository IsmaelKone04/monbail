import { Module, forwardRef } from '@nestjs/common';
import { BillingModule } from '../billing/billing.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReputationModule } from '../reputation/reputation.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { BoostService } from './boost.service.js';
import { MonetizationController } from './monetization.controller.js';
import { MonetizationService } from './monetization.service.js';
import { SalePackService } from './sale-pack.service.js';

/**
 * Boosts d'annonce et pack « vente sécurisée ». Encaissements directs vers
 * `COMMISSION_MONBAIL` (grand livre), reçus, workflow admin du pack.
 *
 * `forwardRef(PaymentsModule)` : dépendance mutuelle (on a besoin du
 * `PAYMENT_PROVIDER` et de `LedgerService` ; le webhook de paiement a besoin de
 * `MonetizationService` pour router les confirmations de boost/pack).
 */
@Module({
  imports: [
    BillingModule,
    NotificationsModule,
    ReputationModule,
    forwardRef(() => PaymentsModule),
  ],
  controllers: [MonetizationController],
  providers: [BoostService, SalePackService, MonetizationService],
  exports: [MonetizationService, BoostService],
})
export class MonetizationModule {}
