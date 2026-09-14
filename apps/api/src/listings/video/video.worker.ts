import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { LISTING_VIDEO_MAX_DURATION_SECONDS } from '@monbail/domain';
import { AppConfigService } from '../../config/config.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { bullConnection } from '../photo/redis-connection.js';
import { processListingVideo } from './video.util.js';
import { LISTING_VIDEO_QUEUE, type VideoJobData } from './video.constants.js';

/**
 * Worker de traitement des vidéos de visite (ré-encodage + filigrane ffmpeg).
 * Tourne dans le processus API, comme `PhotoWorker` ; concurrence volontairement
 * basse (coût CPU d'un ré-encodage vidéo).
 */
@Injectable()
export class VideoWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(VideoWorker.name);
  private worker?: Worker<VideoJobData>;

  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<VideoJobData>(
      LISTING_VIDEO_QUEUE,
      (job) => this.handle(job.data.videoId),
      {
        connection: bullConnection(this.config),
        concurrency: this.config.get('VIDEO_WORKER_CONCURRENCY'),
        lockDuration: 10 * 60 * 1000, // ré-encodage potentiellement long
      },
    );
    this.worker.on('failed', (job, err) => {
      this.logger.warn(`Traitement vidéo échoué (vidéo ${job?.data.videoId}) : ${err.message}`);
    });
  }

  private async handle(videoId: string): Promise<void> {
    const video = await this.prisma.listingVideo.findUnique({ where: { id: videoId } });
    if (!video) {
      this.logger.warn(`Vidéo ${videoId} introuvable — job ignoré`);
      return;
    }
    try {
      const original = await this.storage.getObjectBuffer(video.storageKey);
      const processed = await processListingVideo(original, {
        maxWidth: this.config.get('LISTING_VIDEO_WIDTH'),
        watermarkText: this.config.get('WATERMARK_TEXT'),
        maxDurationSeconds: LISTING_VIDEO_MAX_DURATION_SECONDS,
      });
      const watermarkedKey = this.storage.videoKey(video.listingId, video.id, 'video');
      const posterKey = this.storage.videoKey(video.listingId, video.id, 'poster');
      await Promise.all([
        this.storage.putObject(watermarkedKey, processed.video, 'video/mp4'),
        this.storage.putObject(posterKey, processed.poster, 'image/webp'),
      ]);
      await this.prisma.listingVideo.update({
        where: { id: video.id },
        data: {
          watermarkedKey,
          posterKey,
          durationSeconds: processed.durationSeconds,
          processedAt: new Date(),
          processingError: null,
        },
      });
      this.logger.debug(
        `Vidéo ${video.id} traitée (${processed.width}x${processed.height}, ${processed.durationSeconds}s) → ${watermarkedKey}`,
      );
    } catch (error) {
      await this.prisma.listingVideo.update({
        where: { id: video.id },
        data: { processingError: (error as Error).message },
      });
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
