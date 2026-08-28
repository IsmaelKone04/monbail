import { Module } from '@nestjs/common';
import { PaymentsModule } from '../payments/payments.module.js';
import { TrustController } from './trust.controller.js';
import { TrustService } from './trust.service.js';

@Module({
  imports: [PaymentsModule],
  controllers: [TrustController],
  providers: [TrustService],
})
export class TrustModule {}
