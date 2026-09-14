import { Injectable, Logger, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import { AppConfigService } from '../../config/config.module.js';
import { bullConnection } from '../photo/redis-connection.js';
import { LISTING_VIDEO_QUEUE, type VideoJobData } from './video.constants.js';

/**
 * File d'attente du traitement des vidéos de visite. Un job par vidéo est
 * poussé à la création de l'annonce ; le worker les traite en tâche de fond
 * (ré-encodage ffmpeg — plus long qu'un filigranage de photo, voir
 * `VIDEO_WORKER_CONCURRENCY`).
 */
@Injectable()
export class VideoQueue implements OnModuleDestroy {
  private readonly logger = new Logger(VideoQueue.name);
  private readonly queue: Queue<VideoJobData>;

  constructor(config: AppConfigService) {
    this.queue = new Queue<VideoJobData>(LISTING_VIDEO_QUEUE, {
      connection: bullConnection(config),
      defaultJobOptions: {
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
        removeOnComplete: 500,
        removeOnFail: 2000,
      },
    });
  }

  async enqueue(videoId: string): Promise<void> {
    await this.queue.add('watermark', { videoId });
    this.logger.debug(`Vidéo ${videoId} en file de traitement`);
  }

  async onModuleDestroy(): Promise<void> {
    await this.queue.close();
  }
}
