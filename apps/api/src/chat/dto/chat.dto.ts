import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO de documentation OpenAPI — la validation réelle se fait par schéma Zod. */
export class StartConversationDto {
  @ApiProperty({ format: 'uuid', description: 'Annonce sur laquelle contacter le bailleur' })
  listingId!: string;

  @ApiPropertyOptional({ maxLength: 2000, description: 'Premier message (facultatif)' })
  message?: string;
}

export class SendMessageDto {
  @ApiProperty({ maxLength: 2000 })
  body!: string;

  @ApiPropertyOptional({
    type: [String],
    maxItems: 5,
    description: 'Clés de stockage S3 (purpose CHAT_ATTACHMENT) des pièces jointes',
  })
  attachments?: string[];
}
