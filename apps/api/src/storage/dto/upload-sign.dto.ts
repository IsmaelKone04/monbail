import { ApiProperty } from '@nestjs/swagger';

/** Documentation Swagger uniquement — la validation réelle passe par `uploadSignSchema` (Zod). */
export class UploadSignDto {
  @ApiProperty({
    enum: ['KYC', 'LISTING_PHOTO', 'LISTING_VIDEO', 'ORG_DOC', 'VISIT_PHOTO', 'CHAT_ATTACHMENT'],
  })
  purpose!: string;

  @ApiProperty({ example: 'cni-recto.jpg' })
  filename!: string;

  @ApiProperty({
    enum: [
      'image/jpeg',
      'image/png',
      'image/webp',
      'application/pdf',
      'video/mp4',
      'video/quicktime',
      'video/webm',
    ],
  })
  contentType!: string;

  @ApiProperty({ example: 1_048_576, description: 'Taille du fichier en octets' })
  sizeBytes!: number;
}
