import { Module } from '@nestjs/common';
import { AnalyticsModule } from '../analytics/analytics.module.js';
import { ListingsModule } from '../listings/listings.module.js';
import { NotificationsModule } from '../notifications/notifications.module.js';
import { SearchController } from './search.controller.js';
import { SearchService } from './search.service.js';

@Module({
  imports: [ListingsModule, AnalyticsModule, NotificationsModule],
  controllers: [SearchController],
  providers: [SearchService],
})
export class SearchModule {}
