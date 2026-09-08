import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de `@monbail/domain`. */

export class CreateReservationDto {
  @ApiProperty({ format: 'uuid' }) listingId!: string;
  @ApiProperty({ example: '2026-11-01' }) dateArrivee!: string;
  @ApiProperty({ example: '2026-11-04' }) dateDepart!: string;
  @ApiProperty({ minimum: 1, example: 2 }) nbVoyageurs!: number;
  @ApiPropertyOptional() message?: string;
}

export class DevisSejourDto {
  @ApiProperty({ format: 'uuid' }) listingId!: string;
  @ApiProperty({ example: '2026-11-01' }) dateArrivee!: string;
  @ApiProperty({ example: '2026-11-04' }) dateDepart!: string;
}

export class ReservationDecisionDto {
  @ApiProperty({ format: 'uuid' }) reservationId!: string;
  @ApiProperty({ enum: ['ACCEPTER', 'REFUSER'] }) decision!: string;
  @ApiPropertyOptional() motif?: string;
}

export class FundReservationDto {
  @ApiProperty({ format: 'uuid' }) reservationId!: string;
  @ApiProperty({ enum: ['ORANGE', 'MTN', 'MOOV', 'WAVE'] }) operator!: string;
  @ApiProperty({ example: '+2250700000000' }) payerPhone!: string;
}

export class ConfirmArriveeDto {
  @ApiProperty({ format: 'uuid' }) reservationId!: string;
}

export class CancelReservationDto {
  @ApiProperty({ format: 'uuid' }) reservationId!: string;
  @ApiPropertyOptional({ minLength: 10 }) motif?: string;
}

export class StayLitigeDto {
  @ApiProperty({ format: 'uuid' }) reservationId!: string;
  @ApiProperty({ minLength: 10 }) motif!: string;
}

export class AvailabilityBlockDto {
  @ApiProperty({ example: '2026-12-20' }) dateDebut!: string;
  @ApiProperty({ example: '2026-12-27' }) dateFin!: string;
  @ApiPropertyOptional() motif?: string;
}

export class StayArbitrageDto {
  @ApiProperty({ format: 'uuid' }) reservationEscrowId!: string;
  @ApiProperty({ enum: ['LIBERER_HOTE', 'REMBOURSER_VOYAGEUR', 'PARTAGE'] }) issue!: string;
  @ApiPropertyOptional({ minimum: 0, maximum: 1 }) partHote?: number;
  @ApiProperty({ minLength: 10 }) motivation!: string;
}
