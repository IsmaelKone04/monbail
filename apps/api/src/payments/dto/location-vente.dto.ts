import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de `@monbail/domain`. */

export class OpenLocationVenteEscrowDto {
  @ApiProperty({ format: 'uuid' }) listingId!: string;
}

export class FundLocationVenteEscrowDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] }) operator!: string;
  @ApiProperty({ example: '+2250700000000' }) payerPhone!: string;
}

export class ConfirmEntreeLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty() conforme!: boolean;
  @ApiPropertyOptional() commentaire?: string;
}

export class PayerEcheanceLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] }) operator!: string;
  @ApiProperty({ example: '+2250700000000' }) payerPhone!: string;
}

export class LeverOptionDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
}

export class MarquerActeNotarieLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ minLength: 2 }) notaireNom!: string;
  @ApiPropertyOptional() notaireContact?: string;
  @ApiPropertyOptional() reference?: string;
}

export class ConstaterOptionExpireeDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
}

export class AnnulerLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ minLength: 10 }) motif!: string;
}

export class OpenLitigeLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ minLength: 10 }) motif!: string;
  @ApiPropertyOptional({ type: [String] }) preuves?: string[];
}

export class ArbitrageLocationVenteDto {
  @ApiProperty({ format: 'uuid' }) locationVenteEscrowId!: string;
  @ApiProperty({ enum: ['LIBERER_PROPRIETAIRE', 'REMBOURSER_LOCATAIRE'] }) issue!: string;
  @ApiProperty({ minLength: 10 }) motivation!: string;
}
