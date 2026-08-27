export const LISTING_PHOTO_QUEUE = 'listing-photo-watermark';

/** Jeton d'injection de la file BullMQ des photos d'annonces. */
export const PHOTO_QUEUE = Symbol('PHOTO_QUEUE');

export interface WatermarkJobData {
  photoId: string;
}
