import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AppConfigService } from '../../config/config.module.js';
import { LISTING_PHOTO_QUEUE, type WatermarkJobData } from './photo.constants.js';
import { bullConnection } from './redis-connection.js';

/**
 * File d'attente du filigranage des photos d'annonces. Un job par photo est
 * poussé à la création de l'annonce ; le worker les traite en tâche de fond.
 */
@Injectable()
export class PhotoQueue implements OnModuleDestroy {
  private readonly logger = new Logger(PhotoQueue.name);
  private readonly queue: Queue<WatermarkJobData>;

  constructor(config: AppConfigService) {
    this.queue = new Queue<WatermarkJobData>(LISTING_PHOTO_QUEUE, {
      connection: bullConnection(config),
      defaultJobOptions: {
        attempts: 4,
        backoff: { type: 'exponential', delay: 2000 },
        removeOnComplete: 1000,
        removeOnFail: 5000,
      },
    });
  }

  async enqueue(photoIds: string[]): Promise<void> {
    if (photoIds.length === 0) return;
    await this.queue.addBulk(
      photoIds.map((photoId) => ({ name: 'watermark', data: { photoId } })),
    );
    this.logger.debug(`${photoIds.length} photo(s) en file de filigranage`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
