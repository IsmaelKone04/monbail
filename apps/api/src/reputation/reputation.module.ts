import { Module } from '@nestjs/common';
import { ReputationController } from './reputation.controller.js';
import { ScoreService } from './score.service.js';

@Module({
  controllers: [ReputationController],
  providers: [ScoreService],
  exports: [ScoreService],
})
export class ReputationModule {}
