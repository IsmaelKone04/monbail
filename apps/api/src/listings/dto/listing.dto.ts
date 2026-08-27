import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de @monbail/domain. */
export class CreateListingDto {
  @ApiProperty() titre!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ enum: ['STUDIO', 'DEUX_PIECES', 'TROIS_PIECES', 'QUATRE_PIECES', 'CINQ_PIECES_PLUS', 'VILLA_BASSE', 'DUPLEX', 'CHAMBRE_COLOCATION'] })
  type!: string;
  @ApiProperty() commune!: string;
  @ApiProperty() quartier!: string;
  @ApiProperty() adresseDeclaree!: string;
  @ApiPropertyOptional() reperes?: string;
  @ApiProperty({ type: 'object', properties: { lat: { type: 'number' }, lng: { type: 'number' } } })
  geo!: { lat: number; lng: number };
  @ApiProperty() surfaceM2!: number;
  @ApiProperty() nombrePieces!: number;
  @ApiProperty() meuble!: boolean;
  @ApiProperty() loyerMensuel!: number;
  @ApiProperty() avanceDemandee!: number;
  @ApiProperty() cautionDemandee!: number;
  @ApiProperty() indivision!: boolean;
  @ApiPropertyOptional() compteurCie?: string;
  @ApiPropertyOptional() compteurSodeci?: string;
  @ApiPropertyOptional() referenceFonciere?: string;
  @ApiProperty({ default: false }) zoneNonDesservie!: boolean;
  @ApiProperty({ type: [String] }) photos!: string[];
}

export class UpdateListingDto {
  @ApiPropertyOptional() titre?: string;
  @ApiPropertyOptional() description?: string;
  @ApiPropertyOptional() reperes?: string | null;
  @ApiPropertyOptional() adresseDeclaree?: string;
  @ApiPropertyOptional() meuble?: boolean;
  @ApiPropertyOptional() loyerMensuel?: number;
  @ApiPropertyOptional() avanceDemandee?: number;
  @ApiPropertyOptional() cautionDemandee?: number;
}

export class ListingModerationDto {
  @ApiProperty({ enum: ['PUBLIER', 'REJETER', 'SUSPENDRE'] }) decision!: string;
  @ApiPropertyOptional() motif?: string;
}

export class ListingReportDto {
  @ApiProperty({
    enum: [
      'BIEN_EN_LITIGE',
      'PHOTOS_VOLEES',
      'DEJA_LOUE',
      'FAUX_PROPRIETAIRE',
      'PRIX_ABUSIF',
      'COORDONNEES_DANS_ANNONCE',
      'AUTRE',
    ],
  })
  motif!: string;
  @ApiProperty() details!: string;
}
