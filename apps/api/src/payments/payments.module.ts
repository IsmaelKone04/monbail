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
import { LocationVenteEscrowController } from './location-vente-escrow.controller.js';
import { LocationVenteEscrowService } from './location-vente-escrow.service.js';
import { MediationService } from './mediation.service.js';
import { PaymentWebhookController } from './payment-webhook.controller.js';
import { PaymentWebhookService } from './payment-webhook.service.js';
import { CinetPayProvider } from './providers/cinetpay.provider.js';
import { CinetPayTransferClient } from './providers/cinetpay-transfer.client.js';
import { CinetPayTransferSweepService } from './providers/cinetpay-transfer-sweep.service.js';
import { PAYMENT_PROVIDER, type PaymentProvider } from './providers/payment-provider.js';
import { SimulatorProvider } from './providers/simulator.provider.js';
import { SimulatorSweepService } from './providers/simulator-sweep.service.js';
import { SaleEscrowController } from './sale-escrow.controller.js';
import { SaleEscrowService } from './sale-escrow.service.js';
import { ShortStayEscrowService } from './short-stay-escrow.service.js';

/**
 * Séquestre (location + vente), grand livre et prestataires de paiement.
 * Le prestataire actif est choisi par `PAYMENT_PROVIDER` : `simulator` (défaut,
 * pleinement fonctionnel) ou `cinetpay` — encaissements Mobile Money réels
 * (`CinetPayProvider`) **et** versements sortants via l'API Transfer
 * (`CinetPayTransferClient` + `CinetPayTransferSweepService`). `bizao` reste à
 * brancher sur le même contrat `PaymentProvider`.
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
    LocationVenteEscrowController,
    AdminEscrowController,
    PaymentWebhookController,
  ],
  providers: [
    LedgerService,
    EscrowService,
    SaleEscrowService,
    LocationVenteEscrowService,
    ShortStayEscrowService,
    MediationService,
    PaymentWebhookService,
    SimulatorProvider,
    SimulatorSweepService,
    CinetPayProvider,
    CinetPayTransferClient,
    CinetPayTransferSweepService,
    {
      provide: PAYMENT_PROVIDER,
      useFactory: (
        config: AppConfigService,
        simulator: SimulatorProvider,
        cinetpay: CinetPayProvider,
      ): PaymentProvider => {
        const nom = config.get('PAYMENT_PROVIDER');
        switch (nom) {
          case 'simulator':
            return simulator;
          case 'cinetpay':
            return cinetpay;
          default:
            throw new Error(
              `PAYMENT_PROVIDER="${nom}" : adaptateur non implémenté (choix : simulator, cinetpay).`,
            );
        }
      },
      inject: [AppConfigService, SimulatorProvider, CinetPayProvider],
    },
  ],
  exports: [
    LedgerService,
    EscrowService,
    SaleEscrowService,
    LocationVenteEscrowService,
    ShortStayEscrowService,
    PAYMENT_PROVIDER,
  ],
})
export class PaymentsModule {}
