import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module.js';
import { BarometreModule } from '../barometre/barometre.module.js';
import { UsersModule } from '../users/users.module.js';
import { AdminListingsController } from './admin-listings.controller.js';
import { ListingsController } from './listings.controller.js';
import { ListingsService } from './listings.service.js';
import { PhotoQueue } from './photo/photo.queue.js';
import { PhotoWorker } from './photo/photo.worker.js';

@Module({
  imports: [UsersModule, AnalyticsModule, BarometreModule],
  controllers: [ListingsController, AdminListingsController],
  providers: [ListingsService, PhotoQueue, PhotoWorker],
  exports: [ListingsService],
})
export class ListingsModule {}
