import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** DTO Swagger — la validation réelle passe par les schémas zod de @monbail/domain. */
const PROPERTY_TYPES = [
  'STUDIO',
  'DEUX_PIECES',
  'TROIS_PIECES',
  'QUATRE_PIECES',
  'CINQ_PIECES_PLUS',
  'APPARTEMENT',
  'VILLA_BASSE',
  'DUPLEX',
  'MAISON',
  'COUR_COMMUNE',
  'CHAMBRE_COLOCATION',
  'TERRAIN_NU',
  'TERRAIN_AGRICOLE',
  'MAGASIN',
  'LOCAL_COMMERCIAL',
  'ENTREPOT',
];

export class CreateListingDto {
  @ApiProperty() titre!: string;
  @ApiProperty() description!: string;
  @ApiProperty({ enum: ['LOCATION', 'VENTE', 'COURTE_DUREE', 'LOCATION_VENTE'] }) transactionType!: string;
  @ApiProperty({ enum: PROPERTY_TYPES })
  type!: string;
  @ApiProperty() commune!: string;
  @ApiProperty() quartier!: string;
  @ApiProperty() adresseDeclaree!: string;
  @ApiPropertyOptional() reperes?: string;
  @ApiProperty({ type: 'object', properties: { lat: { type: 'number' }, lng: { type: 'number' } } })
  geo!: { lat: number; lng: number };
  @ApiProperty() surfaceM2!: number;
  @ApiPropertyOptional({ description: 'Requis pour un logement, sans objet pour un terrain.' })
  nombrePieces?: number;
  @ApiPropertyOptional({ description: 'Location d’un logement uniquement.' }) meuble?: boolean;
  @ApiPropertyOptional({ description: 'Location : loyer mensuel (FCFA).' }) loyerMensuel?: number;
  @ApiPropertyOptional({ description: 'Location : avance demandée (FCFA).' }) avanceDemandee?: number;
  @ApiPropertyOptional({ description: 'Location : caution demandée (FCFA).' }) cautionDemandee?: number;
  @ApiPropertyOptional({ description: 'Vente : prix de vente (FCFA).' }) prixVente?: number;
  @ApiPropertyOptional({ description: 'Location-vente : prix d’achat convenu (FCFA).' }) prixConvenu?: number;
  @ApiPropertyOptional({ description: 'Location-vente : part (%) de chaque mensualité créditée vers le prix.' })
  partAchatPourcentage?: number;
  @ApiPropertyOptional({ description: 'Location-vente : durée de l’option d’achat (mois).' })
  dureeOptionMois?: number;
  @ApiProperty() indivision!: boolean;
  @ApiPropertyOptional() compteurCie?: string;
  @ApiPropertyOptional() compteurSodeci?: string;
  @ApiPropertyOptional() referenceFonciere?: string;
  @ApiProperty({ default: false }) zoneNonDesservie!: boolean;
  @ApiProperty({ type: [String] }) photos!: string[];
  @ApiPropertyOptional({
    description: 'Clé de stockage d’une vidéo de visite facultative (purpose LISTING_VIDEO).',
  })
  video?: string;
  @ApiPropertyOptional({
    description:
      'Courte durée uniquement : conditions du séjour (tarif à la journée, règlement, heures, politique d’annulation).',
    type: 'object',
    additionalProperties: true,
  })
  courteDuree?: Record<string, unknown>;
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
  @ApiPropertyOptional() prixVente?: number;
  @ApiPropertyOptional() prixConvenu?: number;
  @ApiPropertyOptional() partAchatPourcentage?: number;
  @ApiPropertyOptional() dureeOptionMois?: number;
  @ApiPropertyOptional({
    description: 'Annonce courte durée : conditions du séjour (tarif, règlement, horaires, politique).',
    type: 'object',
    additionalProperties: true,
  })
  courteDuree?: Record<string, unknown>;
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
