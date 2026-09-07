import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { AdminServicesController, ServicesController } from './services.controller.js';
import { ServicesService } from './services.service.js';

/**
 * Place de marché de services (M11) — déménagement & ménage. Étape 1 : capture
 * d'intérêt + estimation déterministe. Aucun flux d'argent au MVP (le paiement
 * plateforme viendra avec la marketplace ouverte, § 21 du cahier des charges).
 */
@Module({
  imports: [NotificationsModule],
  controllers: [ServicesController, AdminServicesController],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
