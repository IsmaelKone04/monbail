import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de `@monbail/domain`. */

export class OpenEscrowDto {
  @ApiProperty({ format: 'uuid' }) listingId!: string;
}

export class FundEscrowDto {
  @ApiProperty({ format: 'uuid' }) escrowId!: string;
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] }) operator!: string;
  @ApiProperty({ example: '+2250700000000' }) payerPhone!: string;
}

export class ConfirmEntreeDto {
  @ApiProperty({ format: 'uuid' }) escrowId!: string;
  @ApiProperty() conforme!: boolean;
  @ApiPropertyOptional() commentaire?: string;
}

export class OpenLitigeDto {
  @ApiProperty({ format: 'uuid' }) escrowId!: string;
  @ApiProperty({ minLength: 10 }) motif!: string;
  @ApiPropertyOptional({ type: [String] }) preuves?: string[];
}

export class ArbitrageDto {
  @ApiProperty({ format: 'uuid' }) escrowId!: string;
  @ApiProperty({ enum: ['LIBERER_BAILLEUR', 'REMBOURSER_LOCATAIRE', 'PARTAGE'] }) issue!: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 1 }) partBailleur?: number;
  @ApiProperty({ minLength: 10 }) motivation!: string;
}
