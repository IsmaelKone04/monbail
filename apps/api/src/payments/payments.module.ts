import { Module, forwardRef } from '@nestjs/common';
import { AppConfigService } from '../config/config.module.js';
import { BillingModule } from '../billing/billing.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { ReputationModule } from '../reputation/reputation.module.js';
import { MonetizationModule } from '../monetization/monetization.module.js';
import { AdminEscrowController } from './admin-escrow.controller.js';
import { EscrowController } from './escrow.controller.js';
import { EscrowService } from './escrow.service.js';
import { LedgerService } from './ledger.service.js';
import { MediationService } from './mediation.service.js';
import { PaymentWebhookController } from './payment-webhook.controller.js';
import { PaymentWebhookService } from './payment-webhook.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';
import { SimulatorProvider } from './providers/simulator.provider.js';
import { SimulatorSweepService } from './providers/simulator-sweep.service.js';
import { SaleEscrowController } from './sale-escrow.controller.js';
import { SaleEscrowService } from './sale-escrow.service.js';

/**
 * Séquestre (location + vente), grand livre et prestataires de paiement.
 * Le prestataire actif est choisi par `PAYMENT_PROVIDER` ; seul le simulateur
 * est implémenté à ce jalon (CinetPay / Bizao : adaptateurs à brancher plus tard,
 * le contrat `PaymentProvider` + le webhook signé sont prêts).
 */
@Module({
  imports: [
    NotificationsModule,
    ReputationModule,
    BillingModule,
    forwardRef(() => MonetizationModule),
  ],
  controllers: [
    EscrowController,
    SaleEscrowController,
    AdminEscrowController,
    PaymentWebhookController,
  ],
  providers: [
    LedgerService,
    EscrowService,
    SaleEscrowService,
    MediationService,
    PaymentWebhookService,
    SimulatorProvider,
    SimulatorSweepService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: (config: AppConfigService, simulator: SimulatorProvider): PaymentProvider => {
        const nom = config.get('PAYMENT_PROVIDER');
        if (nom === 'simulator') return simulator;
        throw new Error(
          `PAYMENT_PROVIDER="${nom}" : adaptateur non encore implémenté (seul "simulator" l'est à ce jalon)`,
        );
      },
      inject: [AppConfigService, SimulatorProvider],
    },
  ],
  exports: [LedgerService, EscrowService, SaleEscrowService, PAYMENT_PROVIDER],
})
export class PaymentsModule {}
