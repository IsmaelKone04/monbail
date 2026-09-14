import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { Worker } from 'bullmq';
import { AppConfigService } from '../../config/config.module.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { StorageService } from '../../storage/storage.service.js';
import { processListingPhoto } from './image.util.js';
import { LISTING_PHOTO_QUEUE, type WatermarkJobData } from './photo.constants.js';
import { bullConnection } from './redis-connection.js';

/**
 * Worker de filigranage. Tourne dans le processus API (suffisant au MVP ; peut
 * être extrait dans un conteneur dédié plus tard sans changer le code).
 */
@Injectable()
export class PhotoWorker implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PhotoWorker.name);
  private worker?: Worker<WatermarkJobData>;

  constructor(
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  onModuleInit(): void {
    this.worker = new Worker<WatermarkJobData>(
      LISTING_PHOTO_QUEUE,
      (job) => this.handle(job.data.photoId),
      {
        connection: bullConnection(this.config),
        concurrency: this.config.get('PHOTO_WORKER_CONCURRENCY'),
      },
    );
    this.worker.on('failed', (job, err) => {
      this.logger.warn(`Filigranage échoué (photo ${job?.data.photoId}) : ${err.message}`);
    });
  }

  private async handle(photoId: string): Promise<void> {
    const photo = await this.prisma.listingPhoto.findUnique({ where: { id: photoId } });
    if (!photo) {
      this.logger.warn(`Photo ${photoId} introuvable — job ignoré`);
      return;
    }
    try {
      const original = await this.storage.getObjectBuffer(photo.storageKey);
      const { variants, phash } = await processListingPhoto(original, {
        widths: {
          thumb: this.config.get('LISTING_PHOTO_THUMB_WIDTH'),
          medium: this.config.get('LISTING_PHOTO_MEDIUM_WIDTH'),
          full: this.config.get('LISTING_PHOTO_WIDTH'),
        },
        watermarkText: this.config.get('WATERMARK_TEXT'),
      });
      const thumbnailKey = this.storage.watermarkKey(photo.listingId, photo.id, 'thumb');
      const mediumKey = this.storage.watermarkKey(photo.listingId, photo.id, 'medium');
      const fullKey = this.storage.watermarkKey(photo.listingId, photo.id, 'full');
      await Promise.all([
        this.storage.putObject(thumbnailKey, variants.thumb.webp, 'image/webp'),
        this.storage.putObject(mediumKey, variants.medium.webp, 'image/webp'),
        this.storage.putObject(fullKey, variants.full.webp, 'image/webp'),
      ]);
      await this.prisma.listingPhoto.update({
        where: { id: photo.id },
        data: {
          watermarkedKey: fullKey,
          mediumKey,
          thumbnailKey,
          phash,
          processedAt: new Date(),
          processingError: null,
        },
      });
      this.logger.debug(`Photo ${photo.id} filigranée (3 variantes) → ${fullKey}`);
    } catch (error) {
      await this.prisma.listingPhoto.update({
        where: { id: photo.id },
        data: { processingError: (error as Error).message },
      });
      throw error;
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.worker?.close();
  }
}
