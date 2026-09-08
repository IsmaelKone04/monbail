import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { AdminReservationsController } from './admin-reservations.controller.js';
import { ReservationsController } from './reservations.controller.js';
import { ReservationsService } from './reservations.service.js';

/**
 * Location meublée **courte durée** (M15) — réservation par dates, calendrier de
 * disponibilité, et séquestre dédié sans caution (`ShortStayEscrowService`,
 * fourni par `PaymentsModule`). Fonctionnement de type hôtel : le voyageur paie
 * le séjour, les fonds sont libérés à l'hôte 24 h après l'arrivée.
 */
@Module({
  imports: [NotificationsModule, PaymentsModule],
  controllers: [ReservationsController, AdminReservationsController],
  providers: [ReservationsService],
  exports: [ReservationsService],
})
export class ReservationsModule {}
