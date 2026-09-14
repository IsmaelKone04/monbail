/**
 * Dépose les photos de démonstration (jalon C5) dans le stockage objet et les
 * enregistre exactement comme le ferait un vrai dépôt d'annonce : une ligne
 * `ListingPhoto` + un job de filigranage poussé dans la même file BullMQ que
 * `PhotoQueue`. Le seed n'appelle jamais Nest (script autonome `tsx prisma/seed.ts`) ;
 * on reconstitue donc ici, en direct, les deux clients (S3, Redis) à partir des
 * mêmes variables d'environnement que `StorageService`/`PhotoQueue` — c'est le
 * seul moyen d'exercer le pipeline réel (redimensionnement, filigrane, 3
 * variantes) plutôt que de fabriquer des URL qui n'existeraient nulle part.
 *
 * Les fichiers sources (`prisma/seed-photos/*.jpg`) sont des photos réelles sous
 * licence Creative Commons (attribution requise) — voir `seed-photos/CREDITS.md`.
 * Elles ne prétendent illustrer aucune adresse réelle ; seul le jeu de données
 * de démonstration est fictif.
 */
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Queue } from 'bullmq';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { PrismaClient } from '@prisma/client';

const LISTING_PHOTO_QUEUE = 'listing-photo-watermark';
const SEED_PHOTOS_DIR = join(__dirname, 'seed-photos');

const s3 = new S3Client({
  region: process.env.S3_REGION || 'us-east-1',
  endpoint: process.env.S3_ENDPOINT || 'http://localhost:9000',
  forcePathStyle: (process.env.S3_FORCE_PATH_STYLE ?? 'true') === 'true',
  credentials: {
    accessKeyId: process.env.S3_ACCESS_KEY || 'monbail',
    secretAccessKey: process.env.S3_SECRET_KEY || 'monbail_dev_password',
  },
});
const bucket = process.env.S3_BUCKET || 'monbail-media';

const photoQueue = new Queue(LISTING_PHOTO_QUEUE, {
  connection: {
    host: process.env.REDIS_HOST || 'localhost',
    port: Number(process.env.REDIS_PORT ?? 6379),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null,
  },
});

/**
 * Dépose `fileName` (sous `prisma/seed-photos/`) comme photo de `listingId`,
 * puis enfile le job de filigranage. Best-effort : une erreur de stockage/Redis
 * (ex. worker pas encore prêt au tout premier démarrage) ne doit pas faire
 * échouer tout le seed — l'annonce reste utilisable sans photo.
 */
export async function seedListingPhoto(
  prisma: PrismaClient,
  listingId: string,
  ownerId: string,
  fileName: string,
): Promise<void> {
  try {
    const body = readFileSync(join(SEED_PHOTOS_DIR, fileName));
    const yyyymm = new Date().toISOString().slice(0, 7).replace('-', '');
    const storageKey = `annonces/${ownerId}/${yyyymm}/${randomUUID()}.jpg`;
    await s3.send(
      new PutObjectCommand({ Bucket: bucket, Key: storageKey, Body: body, ContentType: 'image/jpeg' }),
    );
    const photo = await prisma.listingPhoto.create({ data: { listingId, storageKey, ordre: 0 } });
    await photoQueue.add('watermark', { photoId: photo.id });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.warn(`Photo de démo non déposée pour l'annonce ${listingId} : ${(error as Error).message}`);
  }
}

export async function closeSeedPhotoQueue(): Promise<void> {
  await photoQueue.close();
}
