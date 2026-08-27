import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle est faite par les schémas zod du domaine. */
export class SavedSearchDto {
  @ApiProperty({ example: 'Cocody 2 pièces meublé' })
  label!: string;

  @ApiProperty({ type: 'object', additionalProperties: true, example: { commune: 'COCODY', type: 'DEUX_PIECES', budget: 120000 } })
  criteres!: Record<string, unknown>;

  @ApiPropertyOptional({ default: true })
  alertesActives?: boolean;
}

export class SavedSearchUpdateDto {
  @ApiPropertyOptional({ example: 'Cocody 2 pièces' })
  label?: string;

  @ApiPropertyOptional({ example: false })
  alertesActives?: boolean;
}
