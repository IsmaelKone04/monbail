import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de `@monbail/domain`. */

export class OpenSaleEscrowDto {
  @ApiProperty({ format: 'uuid' }) listingId!: string;
}

export class FundArrhesDto {
  @ApiProperty({ format: 'uuid' }) saleEscrowId!: string;
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] }) operator!: string;
  @ApiProperty({ example: '+2250700000000' }) payerPhone!: string;
}

export class EnregistrerCompromisDto {
  @ApiProperty({ format: 'uuid' }) saleEscrowId!: string;
  @ApiPropertyOptional() reference?: string;
}

export class MarquerActeNotarieDto {
  @ApiProperty({ format: 'uuid' }) saleEscrowId!: string;
  @ApiProperty({ minLength: 2 }) notaireNom!: string;
  @ApiPropertyOptional() notaireContact?: string;
  @ApiPropertyOptional() reference?: string;
}

export class AnnulerVenteDto {
  @ApiProperty({ format: 'uuid' }) saleEscrowId!: string;
  @ApiProperty({ minLength: 10 }) motif!: string;
}
