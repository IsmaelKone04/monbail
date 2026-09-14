import { BadRequestException, Injectable, Logger, type OnModuleInit } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import {
  CreateBucketCommand,
  GetObjectCommand,
  HeadBucketCommand,
  PutBucketPolicyCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { Readable } from 'node:stream';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { UploadContentType, UploadPurpose, UploadSignInput, UploadTicket } from '@monbail/domain';
import { AppConfigService } from '../config/config.module.js';

const EXTENSION: Record<UploadContentType, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
  'video/mp4': 'mp4',
  'video/quicktime': 'mov',
  'video/webm': 'webm',
};

/**
 * Préfixe de stockage et visibilité par contexte d'upload.
 * Les originaux des photos/vidéos d'annonces restent PRIVÉS : seule la version
 * filigranée produite par le worker est publiée sous `public/annonces/`.
 */
const LAYOUT: Record<UploadPurpose, { prefix: string; public: boolean }> = {
  KYC: { prefix: 'kyc', public: false },
  ORG_DOC: { prefix: 'organisations', public: false },
  VISIT_PHOTO: { prefix: 'visites', public: false },
  LISTING_PHOTO: { prefix: 'annonces', public: false },
  LISTING_VIDEO: { prefix: 'annonces-video', public: false },
  // Pièces jointes de la messagerie : privées, lues uniquement via URL signée GET.
  CHAT_ATTACHMENT: { prefix: 'chat', public: false },
};

@Injectable()
export class StorageService implements OnModuleInit {
  private readonly logger = new Logger(StorageService.name);
  /** Client interne : opérations serveur → serveur (nom de service Docker `minio`). */
  private readonly client: S3Client;
  /**
   * Client de signature : les URL signées remises au navigateur doivent viser
   * l'hôte public (`S3_PUBLIC_URL`), car SigV4 signe l'en-tête Host.
   */
  private readonly signingClient: S3Client;
  private readonly bucket: string;
  private readonly publicBase: string;
  private readonly urlTtl: number;
  private readonly maxBytes: number;
  private readonly maxVideoBytes: number;

  constructor(private readonly config: AppConfigService) {
    this.bucket = config.get('S3_BUCKET');
    this.publicBase = config.get('S3_PUBLIC_URL').replace(/\/$/, '');
    this.urlTtl = config.get('UPLOAD_URL_TTL');
    this.maxBytes = config.get('UPLOAD_MAX_MB') * 1024 * 1024;
    this.maxVideoBytes = config.get('UPLOAD_VIDEO_MAX_MB') * 1024 * 1024;
    const common = {
      region: config.get('S3_REGION'),
      forcePathStyle: config.get('S3_FORCE_PATH_STYLE'),
      credentials: {
        accessKeyId: config.get('S3_ACCESS_KEY'),
        secretAccessKey: config.get('S3_SECRET_KEY'),
      },
    };
    this.client = new S3Client({ ...common, endpoint: config.get('S3_ENDPOINT') });
    this.signingClient = new S3Client({ ...common, endpoint: config.get('S3_PUBLIC_URL') });
  }

  /** Crée le bucket et ouvre en lecture publique le préfixe `public/` si besoin. */
  async onModuleInit(): Promise<void> {
    try {
      await this.client.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch {
      try {
        await this.client.send(new CreateBucketCommand({ Bucket: this.bucket }));
        this.logger.log(`Bucket « ${this.bucket} » créé`);
      } catch (error) {
        this.logger.warn(`Bucket « ${this.bucket} » non initialisé : ${(error as Error).message}`);
        return;
      }
    }
    try {
      await this.client.send(
        new PutBucketPolicyCommand({
          Bucket: this.bucket,
          Policy: JSON.stringify({
            Version: '2012-10-17',
            Statement: [
              {
                Effect: 'Allow',
                Principal: { AWS: ['*'] },
                Action: ['s3:GetObject'],
                Resource: [`arn:aws:s3:::${this.bucket}/public/*`],
              },
            ],
          }),
        }),
      );
    } catch (error) {
      this.logger.warn(`Politique publique non appliquée : ${(error as Error).message}`);
    }
  }

  private buildKey(purpose: UploadPurpose, ownerId: string): string {
    const { prefix } = LAYOUT[purpose];
    const now = new Date();
    const yyyymm = `${now.getUTCFullYear()}${String(now.getUTCMonth() + 1).padStart(2, '0')}`;
    return `${prefix}/${ownerId}/${yyyymm}/${randomUUID()}`;
  }

  /**
   * Génère une URL signée de dépôt (PUT direct navigateur → stockage objet).
   * L'API ne transporte jamais le fichier lui-même.
   */
  async createUploadTicket(input: UploadSignInput, ownerId: string): Promise<UploadTicket> {
    const limitBytes = input.purpose === 'LISTING_VIDEO' ? this.maxVideoBytes : this.maxBytes;
    if (input.sizeBytes > limitBytes) {
      const limitMb =
        input.purpose === 'LISTING_VIDEO'
          ? this.config.get('UPLOAD_VIDEO_MAX_MB')
          : this.config.get('UPLOAD_MAX_MB');
      throw new BadRequestException(`Fichier trop volumineux (${limitMb} Mo maximum)`);
    }
    const key = `${this.buildKey(input.purpose, ownerId)}.${EXTENSION[input.contentType]}`;
    const uploadUrl = await getSignedUrl(
      this.signingClient,
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        ContentType: input.contentType,
      }),
      { expiresIn: this.urlTtl },
    );
    return {
      uploadUrl,
      storageKey: key,
      publicUrl: LAYOUT[input.purpose].public ? this.publicUrl(key) : null,
      expiresIn: this.urlTtl,
      requiredHeaders: { 'Content-Type': input.contentType },
    };
  }

  /** URL de lecture temporaire d'un objet privé (revue KYC par un admin). */
  createDownloadUrl(storageKey: string, ttlSeconds = this.urlTtl): Promise<string> {
    return getSignedUrl(
      this.signingClient,
      new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
      { expiresIn: ttlSeconds },
    );
  }

  publicUrl(storageKey: string): string {
    return `${this.publicBase}/${this.bucket}/${storageKey}`;
  }

  /**
   * Clé publique d'une variante filigranée d'une photo d'annonce (C5 : trois
   * tailles générées par le worker — `thumb`/`medium`/`full`, voir `image.util.ts`).
   */
  watermarkKey(listingId: string, photoId: string, variant: 'thumb' | 'medium' | 'full'): string {
    return `public/annonces/${listingId}/${photoId}-${variant}.webp`;
  }

  /**
   * Clé publique de la vidéo de visite filigranée d'une annonce, ou de sa
   * vignette (`poster`), produites par le worker (`video.util.ts`).
   */
  videoKey(listingId: string, videoId: string, variant: 'video' | 'poster'): string {
    const ext = variant === 'video' ? 'mp4' : 'webp';
    return `public/annonces/${listingId}/${videoId}-${variant}.${ext}`;
  }

  /** Télécharge un objet complet en mémoire (worker de filigranage). */
  async getObjectBuffer(storageKey: string): Promise<Buffer> {
    const res = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: storageKey }),
    );
    const stream = res.Body as Readable;
    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  /** Écrit un objet (dérivé public généré côté serveur). */
  async putObject(storageKey: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: storageKey,
        Body: body,
        ContentType: contentType,
      }),
    );
  }

  /** Vérifie qu'une clé appartient bien au contexte et au propriétaire attendus. */
  assertOwnedKey(storageKey: string, purpose: UploadPurpose, ownerId: string): void {
    const expected = `${LAYOUT[purpose].prefix}/${ownerId}/`;
    if (!storageKey.startsWith(expected)) {
      throw new BadRequestException('Clé de stockage invalide pour ce contexte');
    }
  }
}
